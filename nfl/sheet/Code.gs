/**
 * Pick'em — shared board on a Google Sheet.
 *
 * Free, needs nothing but the Google account you already have, and the Sheet
 * itself becomes a readable backup of the pool.
 *
 * Three tabs, all created automatically:
 *   state   the machine record: one row per season holding the JSON document
 *   picks   a readable grid, rebuilt on every save (the old spreadsheet, basically)
 *   log     an append-only history, so a bad save can always be recovered
 *
 * Setup lives in nfl/README.md. Short version:
 *
 *   First time only: Extensions -> Apps Script, paste this in, save, then
 *   Deploy -> New deployment -> Web app, execute as *me*, access *anyone*, and
 *   put the /exec URL it gives you into nfl/config.js.
 *
 *   Updating an existing install: paste the new code in, save, then
 *   Deploy -> Manage deployments -> pencil (Edit) -> Version: New version ->
 *   Deploy. That keeps the same /exec URL, so config.js needs no change and
 *   every phone stays connected. Do NOT use New deployment for an update -- it
 *   mints a fresh /exec URL, leaves the old code serving the app, and breaks
 *   sync until config.js is changed.
 *
 * Setup -> Test the connection reports SCRIPT_VERSION, so you can tell whether
 * the deployment is actually running this file.
 *
 * The URL is the only credential. Anyone holding it can read and write the
 * pool, which is the same trust model as a shared spreadsheet link.
 */

// Bumped whenever the behaviour of this file changes -- not for comment edits,
// which would only send everyone off to redeploy for nothing. Reported back by
// doGet and doPost, so the app can tell you whether the deployment you are
// talking to is actually the current one.
var SCRIPT_VERSION = 'claimed-1';

var STATE_SHEET = 'state';
var PICKS_SHEET = 'picks';
var LOG_SHEET = 'log';
var MAX_LOG_ROWS = 400;

// A Google Sheets cell holds at most 50,000 characters, and the season's
// document grows by about 5,200 a week. Week 9 is where it crossed the line:
// from then on every save threw "more than the maximum of 50000 characters",
// nothing reached the board, and each phone's picks lived only on that phone
// until it reopened the app and took the board's copy -- which had no week 9.
// So the JSON is now spread across as many cells as it needs, left to right
// from column D. Each piece starts with "~" so that no piece can ever be read
// by Sheets as a number, a date or a formula (a piece is an arbitrary slice of
// JSON and could easily start with "=" or look like "1.5").
var CHUNK = 40000;

function doGet(e) {
  try {
    var season = String((e && e.parameter && e.parameter.season) || '');
    var row = findSeasonRow_(season);
    if (!row) return json_({ state: null, version: SCRIPT_VERSION });
    return json_({ state: JSON.parse(row.json), updatedAt: Number(row.updatedAt) || 0, version: SCRIPT_VERSION });
  } catch (err) {
    return json_({ error: String(err && err.message || err), version: SCRIPT_VERSION });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    // Two phones saving at once would otherwise interleave reads and writes.
    lock.waitLock(20000);
    var body = JSON.parse(e.postData.contents);
    var season = String(body.season || '');
    var state = body.state;
    if (!season || !state) throw new Error('season and state are required');

    var incoming = Number(body.updatedAt || state.updatedAt || 0);
    var existing = findSeasonRow_(season);
    if (existing && Number(existing.updatedAt) > incoming) {
      // Someone else saved more recently. Hand back their copy instead of
      // clobbering it; the client will take whichever is newer.
      return json_({ state: JSON.parse(existing.json), updatedAt: Number(existing.updatedAt), stale: true });
    }

    // Merge rather than replace. A phone with empty storage that pulls the
    // slate has a newer timestamp but no picks, and a straight replace lets it
    // wipe everyone -- which is exactly what happened once.
    //
    // `owner` is the player doing the saving. Only their entries may be
    // replaced, which is what lets an unpick through; everyone else's are added
    // to and never narrowed. See mergeOwned_.
    var owner = String(body.actor || '');
    // A current app lists exactly what its user edited (`owned`), and only
    // those entries are replaced. An app from before that sends no list and
    // gets the old rule, which trusts the whole of the actor's copy.
    var owned = Object.prototype.toString.call(body.owned) === '[object Array]' ? body.owned : null;
    var merged = !existing ? state
      : owned ? mergeClaimed_(JSON.parse(existing.json), state, owned)
      : mergeState_(JSON.parse(existing.json), state, owner);
    writeState_(season, merged, incoming);
    writePicks_(merged);
    appendLog_(season, merged, incoming);
    // Hand the merged document back. The merge is add-only for everyone but the
    // saver, so what is stored is normally FULLER than what arrived -- and it is
    // stored under the sender's own timestamp. Without returning it, the sender
    // keeps its thinner copy, a later read sees an equal timestamp and adopts
    // nothing, and that device shows a partial board indefinitely. That is why
    // three phones could disagree while the board itself was correct.
    return json_({ ok: true, updatedAt: incoming, merged: Boolean(existing),
                   state: merged, version: SCRIPT_VERSION });
  } catch (err) {
    return json_({ error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (ignored) {}
  }
}

// ---- merging ---------------------------------------------------------------

/**
 * Merge one player-keyed block.
 *
 * Only the player who is actually saving may have their entry replaced -- that
 * is how an unpick, a changed LMS team or a re-ranked dup list gets through.
 * Everyone else's entry is only ever added to, never narrowed, because a
 * document can be missing picks for reasons that have nothing to do with anyone
 * wanting them gone: a device that read the board before they were entered, a
 * restore from an older backup, a half-finished sync. Replacing another
 * player's whole entry is how six of Howard's picks turned into one.
 *
 * `deep` unions the entry key by key (picks: one key per game). Without it the
 * entry is a scalar or a list, so it is kept whole.
 */
function blank_(v) {
  if (v == null || v === '') return true;
  if (Object.prototype.toString.call(v) === '[object Array]') return v.length === 0;
  if (typeof v === 'object') { for (var k in v) return false; return true; }
  return false;
}

function mergeOwned_(stored, incoming, owner, deep) {
  var out = {}, k;
  for (k in (stored || {})) out[k] = stored[k];
  for (k in (incoming || {})) {
    if (k === owner) { out[k] = incoming[k]; continue; }   // the saver speaks for themselves
    // An empty entry is missing, not a deliberate "nothing". Clearing a ranking
    // deletes the key, so a stored [] only ever comes from a device that never
    // had it -- and treating it as present is how a real ranking on one phone
    // could never reach the rest of the table.
    if (!deep) { if (blank_(out[k])) out[k] = incoming[k]; continue; }
    var merged = {}, g;
    for (g in (out[k] || {})) merged[g] = out[k][g];
    for (g in (incoming[k] || {})) if (merged[g] == null) merged[g] = incoming[k][g];
    out[k] = merged;
  }
  return out;
}

var PLAYER_FIELDS_ = ['picks', 'lms', 'brown', 'dupPrefs'];
// postponed ranks with post: the feed's last word on a game, never undone by a stale copy
var STAGE_ = { pre: 0, 'in': 1, post: 2, postponed: 2 };

/**
 * Merge a save that says exactly what it edited.
 *
 * Every player entry -- picks, LMS, brown, dup list, side-bet guess -- changes
 * only when the save claims it ("13.picks.az", "pred.hz"), and then it is
 * replaced outright, a clear included. Whatever else the save says about any
 * player is ignored: it is that device's copy of the board, possibly days old,
 * and it used to overwrite newer picks made on another device (the saver's own
 * entries) or undo a clear (everyone else's, added back as "missing").
 *
 * Table values work the same way: adjustments and the Browns' actual record
 * change only when claimed, so a phone that had not polled in the last few
 * seconds no longer wipes what the commissioner just entered. Games merge one
 * by one: a claimed game (a line or score set by hand) is taken as sent;
 * otherwise whichever copy is further along wins, and a hand-set line or score
 * survives a feed copy that lacks it. A dropped game stays dropped.
 */
function mergeClaimed_(stored, incoming, owned) {
  var claim = {}, i, k;
  for (i = 0; i < owned.length; i++) claim[String(owned[i])] = true;
  var out = {};
  for (k in stored) out[k] = stored[k];
  var plain = { v: 1, season: 1, players: 1, pins: 1, updatedAt: 1 };
  for (k in incoming) if (plain[k]) out[k] = incoming[k];
  if ((incoming.brownsRoster || []).length) out.brownsRoster = incoming.brownsRoster;

  out.weeks = {};
  var weeks = {};
  for (k in (stored.weeks || {})) weeks[k] = true;
  for (k in (incoming.weeks || {})) weeks[k] = true;
  for (var wk in weeks) {
    var a = (stored.weeks || {})[wk] || {};
    var b = (incoming.weeks || {})[wk] || {};
    var w = {};
    for (k in a) w[k] = a[k];
    var special = { games: 1, picks: 1, lms: 1, brown: 1, dupPrefs: 1, brownStats: 1, dropped: 1, brownFinal: 1 };
    // Other week values: a claimed one (the commissioner locking the lines)
    // as sent; a timestamp, the later of the two; anything else stays as the
    // board has it unless the board has none -- a stale phone's copy must not
    // reopen a week the commissioner locked.
    for (k in b) {
      if (special[k]) continue;
      if (claim[wk + '.' + k] || !(k in a)) w[k] = b[k];
      else if (k === 'brownTry' && b[k] && (b[k].at || 0) > ((a[k] || {}).at || 0)) w[k] = b[k];   // the latest report
      else if (typeof a[k] === 'number' && typeof b[k] === 'number') w[k] = Math.max(a[k], b[k]);
    }
    var dropped = {}, list = [];
    [a.dropped || [], b.dropped || []].forEach(function (d) { d.forEach(function (id) { if (!dropped[id]) { dropped[id] = true; list.push(id); } }); });
    if (list.length) w.dropped = list;
    w.games = mergeGames_(a.games || [], b.games || [], wk, claim);
    for (i = 0; i < PLAYER_FIELDS_.length; i++) {
      var f = PLAYER_FIELDS_[i], into = {}, pid;
      for (pid in (a[f] || {})) into[pid] = a[f][pid];
      var ids = {};
      for (pid in (a[f] || {})) ids[pid] = true;
      for (pid in (b[f] || {})) ids[pid] = true;
      for (pid in ids) {
        if (claim[wk + '.' + f + '.' + pid]) {
          if (b[f] && Object.prototype.hasOwnProperty.call(b[f], pid)) into[pid] = b[f][pid]; else delete into[pid];
          continue;
        }
        if (f !== 'picks') continue;
        // Picks are claimed one game at a time ("13.picks.az.KC@DEN"), so a tap
        // on one game cannot carry a stale copy of the rest of the week.
        var mine = null, gid2, src = (b.picks && b.picks[pid]) || {};
        var games = {};
        for (gid2 in (a.picks && a.picks[pid]) || {}) games[gid2] = true;
        for (gid2 in src) games[gid2] = true;
        for (gid2 in games) {
          if (!claim[wk + '.picks.' + pid + '.' + gid2]) continue;
          if (!mine) { mine = {}; for (var g0 in (into[pid] || {})) mine[g0] = into[pid][g0]; }
          if (src[gid2] != null) mine[gid2] = src[gid2]; else delete mine[gid2];
        }
        if (mine) into[pid] = mine;
      }
      w[f] = into;
    }
    // A box score read after the final is never replaced by one that was not
    // (a phone holding a mid-game copy, or an old export).
    w.brownStats = (a.brownFinal && !b.brownFinal) ? (a.brownStats || {})
      : Object.keys(b.brownStats || {}).length ? b.brownStats : (a.brownStats || {});
    if (a.brownFinal || b.brownFinal) w.brownFinal = true;
    if (list.length) {
      w.games = w.games.filter(function (g) { return !dropped[g.id]; });
      for (var p in (w.picks || {})) {
        var by = {}, gid;
        for (gid in (w.picks[p] || {})) if (!dropped[gid]) by[gid] = w.picks[p][gid];
        w.picks[p] = by;
      }
    }
    out.weeks[wk] = w;
  }

  var sa = stored.sideBet || {}, sb = incoming.sideBet || {};
  var preds = {};
  for (k in (sa.predictions || {})) preds[k] = sa.predictions[k];
  var who = {};
  for (k in (sa.predictions || {})) who[k] = true;
  for (k in (sb.predictions || {})) who[k] = true;
  for (k in who) {
    if (!claim['pred.' + k]) continue;
    if (sb.predictions && Object.prototype.hasOwnProperty.call(sb.predictions, k)) preds[k] = sb.predictions[k]; else delete preds[k];
  }
  out.sideBet = { predictions: preds, actual: claim.actual ? (sb.actual === undefined ? null : sb.actual) : (sa.actual === undefined ? null : sa.actual) };
  out.adjustments = claim.adjustments ? (incoming.adjustments || []) : (stored.adjustments || []);
  return out;
}

/** Game by game; see mergeClaimed_. */
function mergeGames_(ga, gb, wk, claim) {
  var byId = {}, order = [], i, k;
  for (i = 0; i < ga.length; i++) { byId[ga[i].id] = ga[i]; order.push(ga[i].id); }
  for (i = 0; i < gb.length; i++) {
    var g = gb[i], s = byId[g.id];
    if (!s) { byId[g.id] = g; order.push(g.id); continue; }
    if (claim[wk + '.game.' + g.id]) { byId[g.id] = g; continue; }
    var sg = STAGE_[g.status] || 0, ss = STAGE_[s.status] || 0;
    if (ss > sg) continue;
    var take = {};
    for (k in g) take[k] = g[k];
    // The line: a hand-set one survives a feed copy; otherwise the newer of the
    // two (lineAt), so a phone holding Monday's number cannot put it back over
    // the line the week locked on. Without a time on either, the board keeps its own.
    if (s.manualSpread && !g.manualSpread) { take.spread = s.spread; take.book = s.book; take.manualSpread = true; take.lineAt = s.lineAt; }
    else if (!g.manualSpread && (s.lineAt || 0) >= (g.lineAt || 0)) { take.spread = s.spread; take.book = s.book; take.lineAt = s.lineAt; }
    if (ss === sg) {
      if (s.manualScore && !g.manualScore) { take.homeScore = s.homeScore; take.awayScore = s.awayScore; take.status = s.status; take.manualScore = true; }
    }
    byId[g.id] = take;
  }
  var outList = order.map(function (id) { return byId[id]; });
  outList.sort(function (x, y) { return new Date(x.kickoff || 0) - new Date(y.kickoff || 0); });
  return outList;
}

function mergeState_(stored, incoming, owner) {
  var out = {};
  var k;
  for (k in stored) out[k] = stored[k];
  for (k in incoming) out[k] = incoming[k];

  out.weeks = {};
  var weeks = {};
  for (k in (stored.weeks || {})) weeks[k] = true;
  for (k in (incoming.weeks || {})) weeks[k] = true;
  for (var wk in weeks) {
    var a = (stored.weeks || {})[wk] || {};
    var b = (incoming.weeks || {})[wk] || {};
    var w = {};
    for (k in a) w[k] = a[k];
    for (k in b) w[k] = b[k];
    // the slate: whoever has more games has pulled more recently
    var ga = a.games || [], gb = b.games || [];
    w.games = gb.length >= ga.length ? gb : ga;
    w.picks = mergeOwned_(a.picks, b.picks, owner, true);
    w.lms = mergeOwned_(a.lms, b.lms, owner, false);
    w.dupPrefs = mergeOwned_(a.dupPrefs, b.dupPrefs, owner, false);
    // Brown of the week is one player per person, so it is per-player data and
    // gets the same protection: only the saver's own entry may be replaced.
    w.brown = mergeOwned_(a.brown, b.brown, owner, false);
    // The box score belongs to the table, not to anyone. Keep whichever
    // document has lines rather than letting a blank one erase them.
    w.brownStats = (a.brownFinal && !b.brownFinal) ? (a.brownStats || {})
      : Object.keys(b.brownStats || {}).length ? b.brownStats : (a.brownStats || {});
    if (a.brownFinal || b.brownFinal) w.brownFinal = true;
    out.weeks[wk] = w;
  }

  // The roster is table data too, and a device that has not loaded it must not
  // clear it for everyone.
  if (!(out.brownsRoster || []).length && (stored.brownsRoster || []).length) out.brownsRoster = stored.brownsRoster;

  // Values that belong to the table rather than to a player -- the Browns'
  // actual record, the adjustments -- cannot be merged key by key, and a blank
  // document's nulls are indistinguishable from a deliberate clear. So they are
  // only honoured from a document that carries some player data, which a device
  // with empty storage never does.
  var sa = stored.sideBet || {}, sb = incoming.sideBet || {};
  var live = hasPlayerData_(incoming);
  out.sideBet = {
    predictions: mergeOwned_(sa.predictions, sb.predictions, owner, false),
    actual: live ? (sb.actual !== undefined ? sb.actual : sa.actual) : sa.actual,
  };
  out.adjustments = live ? (incoming.adjustments || []) : (stored.adjustments || []);
  return out;
}

/** Does this document contain anything a player actually entered? */
function hasPlayerData_(doc) {
  var weeks = (doc && doc.weeks) || {};
  for (var wk in weeks) {
    var w = weeks[wk] || {};
    var pid;
    for (pid in (w.picks || {})) if (w.picks[pid] && Object.keys(w.picks[pid]).length) return true;
    for (pid in (w.lms || {})) if (w.lms[pid]) return true;
    for (pid in (w.dupPrefs || {})) if ((w.dupPrefs[pid] || []).length) return true;
    for (pid in (w.brown || {})) if (w.brown[pid]) return true;
  }
  var preds = ((doc && doc.sideBet) || {}).predictions || {};
  for (var p in preds) if (preds[p]) return true;
  return false;
}

// ---- recovery --------------------------------------------------------------

/**
 * Rebuild the board from the log, then save it.
 *
 * Run this by hand from the Apps Script editor (pick it in the function
 * dropdown and press Run) after picks have gone missing. It walks every logged
 * save oldest-first and unions in any pick, LMS team, dup ranking or Browns
 * guess that the current board is missing, so nothing that was ever saved can
 * stay lost. It never removes anything.
 *
 * The one thing to know before running it: a pick somebody deliberately undid
 * will come back, because the log cannot tell an undo apart from a loss. Undo
 * it again afterwards if that happens.
 *
 * Reports what it restored in the execution log.
 */
function recoverPicksFromLog() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var log = sheet_(LOG_SHEET, ['savedAtLocal', 'season', 'updatedAt', 'json']);
    var rows = log.getDataRange().getValues();
    if (rows.length < 2) { Logger.log('The log is empty -- nothing to recover from.'); return; }

    // Every season present in the log, newest board first.
    var seasons = {};
    for (var i = 1; i < rows.length; i++) if (rows[i][1]) seasons[String(rows[i][1])] = true;

    for (var season in seasons) {
      var current = findSeasonRow_(season);
      var board = current ? JSON.parse(current.json) : null;
      var added = { picks: 0, lms: 0, dupPrefs: 0, predictions: 0 };

      for (var r = 1; r < rows.length; r++) {
        if (String(rows[r][1]) !== season || !rows[r][3]) continue;
        var past;
        try { past = JSON.parse(joinJson_(rows[r].slice(3))); } catch (err) { continue; }
        if (!board) { board = past; continue; }
        added = absorb_(board, past, added);
      }
      if (!board) continue;

      board.updatedAt = Date.now();
      writeState_(season, board, board.updatedAt);
      writePicks_(board);
      appendLog_(season, board, board.updatedAt);
      Logger.log('Season %s: restored %s pick(s), %s LMS pick(s), %s dup ranking(s), %s Browns guess(es), %s brown-of-week pick(s).',
                 // String(): Logger prints a bare number as "0.0"
                 season, String(added.picks), String(added.lms), String(added.dupPrefs),
                 String(added.predictions), String(added.brown || 0));
      Logger.log('Board now holds: %s', census_(board));
    }
  } finally {
    try { lock.releaseLock(); } catch (ignored) {}
  }
}

/** Fold anything `past` has and `board` is missing into `board`. Adds only. */
function absorb_(board, past, added) {
  board.weeks = board.weeks || {};
  for (var wk in (past.weeks || {})) {
    var from = past.weeks[wk] || {};
    var into = board.weeks[wk] || (board.weeks[wk] = { games: [], picks: {}, lms: {}, dupPrefs: {} });
    into.picks = into.picks || {}; into.lms = into.lms || {}; into.dupPrefs = into.dupPrefs || {};
    if ((from.games || []).length > (into.games || []).length) into.games = from.games;

    var pid;
    for (pid in (from.picks || {})) {
      into.picks[pid] = into.picks[pid] || {};
      for (var gid in from.picks[pid]) {
        if (into.picks[pid][gid] == null && from.picks[pid][gid] != null) {
          into.picks[pid][gid] = from.picks[pid][gid]; added.picks++;
        }
      }
    }
    for (pid in (from.lms || {})) if (into.lms[pid] == null && from.lms[pid]) { into.lms[pid] = from.lms[pid]; added.lms++; }
    into.brown = into.brown || {};
    for (pid in (from.brown || {})) if (into.brown[pid] == null && from.brown[pid]) { into.brown[pid] = from.brown[pid]; added.brown = (added.brown || 0) + 1; }
    if (!Object.keys(into.brownStats || {}).length && Object.keys(from.brownStats || {}).length) into.brownStats = from.brownStats;
    for (pid in (from.dupPrefs || {})) {
      if ((into.dupPrefs[pid] || []).length === 0 && (from.dupPrefs[pid] || []).length) {
        into.dupPrefs[pid] = from.dupPrefs[pid]; added.dupPrefs++;
      }
    }
  }
  board.sideBet = board.sideBet || { predictions: {}, actual: null };
  board.sideBet.predictions = board.sideBet.predictions || {};
  var preds = (past.sideBet || {}).predictions || {};
  for (var p in preds) if (board.sideBet.predictions[p] == null && preds[p]) { board.sideBet.predictions[p] = preds[p]; added.predictions++; }
  if (!(board.adjustments || []).length && (past.adjustments || []).length) board.adjustments = past.adjustments;
  return added;
}

/** "kz 16, az 15, hz 6" -- a quick readable count per player per week. */
function census_(board) {
  var out = [];
  for (var wk in (board.weeks || {})) {
    var picks = (board.weeks[wk] || {}).picks || {};
    var bits = [];
    for (var pid in picks) bits.push(pid + ' ' + Object.keys(picks[pid] || {}).length);
    if (bits.length) out.push('week ' + wk + ': ' + bits.join(', '));
  }
  return out.length ? out.join(' | ') : 'no picks at all';
}

// ---- storage ---------------------------------------------------------------

/** The document as cells: "~" plus up to CHUNK characters each. */
function splitJson_(obj) {
  var s = JSON.stringify(obj), out = [];
  for (var i = 0; i < s.length; i += CHUNK) out.push('~' + s.slice(i, i + CHUNK));
  return out.length ? out : ['~'];
}

/** The reverse. A row written before chunking holds bare JSON in one cell. */
function joinJson_(cells) {
  var s = '';
  for (var i = 0; i < cells.length; i++) {
    var c = cells[i];
    if (c === '' || c == null) continue;
    c = String(c);
    s += c.charAt(0) === '~' ? c.slice(1) : c;
  }
  return s;
}

function findSeasonRow_(season) {
  var sh = sheet_(STATE_SHEET, ['season', 'updatedAt', 'savedAtLocal', 'json']);
  var values = sh.getDataRange().getValues();
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === season && values[i][3]) {
      return { rowIndex: i + 1, updatedAt: values[i][1], json: joinJson_(values[i].slice(3)) };
    }
  }
  return null;
}

function writeState_(season, state, updatedAt) {
  var sh = sheet_(STATE_SHEET, ['season', 'updatedAt', 'savedAtLocal', 'json']);
  var payload = [season, updatedAt, new Date()].concat(splitJson_(state));
  var existing = findSeasonRow_(season);
  if (existing) {
    // Blank out any pieces left over from a longer earlier save, or they would
    // be glued onto the end of this one when it is read back.
    var width = Math.max(payload.length, sh.getLastColumn());
    while (payload.length < width) payload.push('');
    sh.getRange(existing.rowIndex, 1, 1, width).setValues([payload]);
  } else {
    sh.appendRow(payload);
  }
}

function appendLog_(season, state, updatedAt) {
  var sh = sheet_(LOG_SHEET, ['savedAtLocal', 'season', 'updatedAt', 'json']);
  sh.appendRow([new Date(), season, updatedAt].concat(splitJson_(state)));
  var extra = sh.getLastRow() - 1 - MAX_LOG_ROWS;
  if (extra > 0) sh.deleteRows(2, extra);
}

// ---- the readable grid -----------------------------------------------------

function writePicks_(state) {
  var sh = sheet_(PICKS_SHEET, []);
  sh.clear();

  var players = state.players || [];
  var header = ['Week', 'Kickoff', 'Away', 'Home', 'Line'];
  for (var p = 0; p < players.length; p++) header.push(players[p].name || players[p].id);
  header.push('Score', 'Result');
  var rows = [header];

  var weeks = Object.keys(state.weeks || {}).map(Number).sort(function (a, b) { return a - b; });
  for (var w = 0; w < weeks.length; w++) {
    var week = state.weeks[weeks[w]] || {};
    var games = week.games || [];
    for (var g = 0; g < games.length; g++) {
      var game = games[g];
      var row = [
        weeks[w],
        game.kickoff ? new Date(game.kickoff) : '',
        game.away,
        game.home,
        lineText_(game),
      ];
      for (var i = 0; i < players.length; i++) {
        var pid = players[i].id;
        var dup = dupFor_(state, weeks[w], pid);
        var side = (week.picks && week.picks[pid] && week.picks[pid][game.id]) || '';
        if (dup && (game.home === dup || game.away === dup)) {
          side = game.home === dup ? 'home' : 'away';
          row.push((side === 'home' ? game.home : game.away) + ' (dup)');
        } else {
          row.push(side ? (side === 'home' ? game.home : game.away) : '');
        }
      }
      var final = game.status === 'post' && game.homeScore != null && game.awayScore != null;
      row.push(final ? game.awayScore + '-' + game.homeScore : (game.status === 'in' ? 'live' : ''));
      row.push(final ? wonBy_(game) : '');
      rows.push(row);
    }
    // one blank row between weeks, so the grid stays skimmable
    if (games.length) rows.push(new Array(header.length).fill(''));
  }

  // The LMS pick is per player per week, not per game, so it gets its own block.
  rows.push(new Array(header.length).fill(''));
  var lmsHeader = ['Week', 'Last man standing'];
  for (var q = 0; q < players.length; q++) lmsHeader.push(players[q].name || players[q].id);
  rows.push(padTo_(lmsHeader, header.length));
  for (var x = 0; x < weeks.length; x++) {
    var lms = (state.weeks[weeks[x]] || {}).lms || {};
    var lmsRow = [weeks[x], ''];
    for (var y = 0; y < players.length; y++) lmsRow.push(lms[players[y].id] || '');
    rows.push(padTo_(lmsRow, header.length));
  }

  sh.getRange(1, 1, rows.length, header.length).setValues(rows);
  sh.getRange(1, 1, 1, header.length).setFontWeight('bold');
  sh.setFrozenRows(1);
  for (var c = 1; c <= header.length; c++) sh.autoResizeColumn(c);
}

function padTo_(row, len) {
  while (row.length < len) row.push('');
  return row.slice(0, len);
}

function lineText_(game) {
  if (game.spread == null) return '';
  if (game.spread === 0) return 'PK';
  var fav = game.spread < 0 ? game.home : game.away;
  return fav + ' -' + Math.abs(game.spread);
}

/** Straight up: who won. The spread is not part of grading. A tie is nobody. */
function wonBy_(game) {
  if (game.homeScore == null || game.awayScore == null) return '';
  if (game.homeScore === game.awayScore) return 'tie';
  return game.homeScore > game.awayScore ? game.home : game.away;
}

/** Mirrors the app's ranked-choice dup draft closely enough for the grid. */
function dupFor_(state, week, pid) {
  var wk = state.weeks[week] || {};
  var prefs = wk.dupPrefs || {};
  var order = wk.dupOrder || (state.players || []).map(function (p) { return p.id; });
  var taken = {};
  for (var i = 0; i < order.length; i++) {
    var list = prefs[order[i]] || [];
    for (var j = 0; j <= i && j < list.length; j++) {
      if (!taken[list[j]]) { taken[list[j]] = order[i]; break; }
    }
  }
  for (var team in taken) if (taken[team] === pid) return team;
  return null;
}

// ---- helpers ---------------------------------------------------------------

function sheet_(name, header) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (header && header.length) {
      sh.appendRow(header);
      sh.getRange(1, 1, 1, header.length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
