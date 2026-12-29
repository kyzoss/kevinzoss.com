// State container. Local-first (localStorage), with an optional Supabase mirror so
// all four players see the same board. Whole-document, last-write-wins: with four
// people it is plenty, and it keeps the schema to one row.

const cfg = window.POOL_CONFIG;
const KEY = `pickem:${cfg.season}`;
const ME_KEY = `pickem:me`;
// Set by every edit made on this device, cleared only once the board has
// accepted a save. It outlives a reload on purpose. In week 9 every save was
// being refused (the board had outgrown a spreadsheet cell), so each phone's
// picks existed only on that phone -- and reopening the app took the board's
// copy over the phone's, because an untouched device defers to the board. A
// device holding edits the board has never seen is not untouched.
//
// What it now records is not just "something changed" but exactly what: which
// player's picks, LMS, brown or dup list in which week, a side-bet guess, the
// commissioner's adjustments, the Browns' record, a hand-set line or score.
// Automatic changes -- scores, box scores, lines pulled from a feed -- are not
// edits and never mark anything. A save tells the board exactly these entries
// to replace, and nothing else: a phone last opened Tuesday used to resend its
// whole copy of its player and overwrite picks made since on another device.
const PENDING_KEY = `pickem:pending:${cfg.season}`;   // the old yes/no flag, read once to hand over
const DIRTY_KEY = `pickem:dirty:${cfg.season}`;
const PLAYER_FIELDS = ["picks", "lms", "brown", "dupPrefs"];

const listeners = new Set();
let state = load();
let syncStatus = { enabled: false, state: "local", detail: "" };
let saveTimer = null;
let applyingRemote = false;
let edits = 0;          // bumped by every local edit, so a save knows if more came in while it was in flight
let staleRetries = 0;   // re-sends after the board said our save was older than its copy
// Why the last save failed, or "" once one gets through. Kept apart from the
// sync status on purpose: a read succeeds every 15 seconds and resets that to
// "live", which is how a board refusing every save still looked healthy.
let saveError = "";
/** Why this device's last save to the board failed, or "" if it went through. */
export function lastSaveError() { return saveError; }

// Stored as key -> the value the edit set. The value is what lets two copies
// of the app sharing this storage (two tabs) each send only the edits they
// actually hold: a tab that never saw an edit used to claim it with its own
// older copy, report it delivered, and the edit was lost.
function getDirtyMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(DIRTY_KEY) || "{}");
    if (Array.isArray(raw)) return Object.fromEntries(raw.map((k) => [k, snap(state, k)]));   // an earlier build's list
    return raw && typeof raw === "object" ? raw : {};
  } catch { return {}; }
}
function setDirtyMap(map) {
  try { if (Object.keys(map).length) localStorage.setItem(DIRTY_KEY, JSON.stringify(map)); else localStorage.removeItem(DIRTY_KEY); } catch {}
}
function getDirty() { return Object.keys(getDirtyMap()); }
/** Mark these keys as edited, with the values they now hold here. */
function markDirty(keys) {
  if (!keys.length) return;
  const map = getDirtyMap();
  for (const k of keys) map[k] = snap(state, k);
  setDirtyMap(map);
}
function setDirty(keys) { if (!keys.length) setDirtyMap({}); else markDirty(keys); }
/** The edits in storage that this copy of the app actually holds. */
function heldDirty() {
  const map = getDirtyMap();
  return Object.keys(map).filter((k) => map[k] === snap(state, k));
}
/** Drop these keys, unless they have been edited again since. */
function clearDirty(keys, held) {
  const map = getDirtyMap();
  for (const k of keys) if (map[k] === held[k]) delete map[k];
  setDirtyMap(map);
}
/** True while this device holds edits the shared board has not accepted. */
export function hasPending() { return heldDirty().length > 0; }

/** The value a key names, as a string, so two copies can compare. */
function snap(s, key) {
  const [a, b, c, d] = key.split(".");
  let v;
  if (a === "adjustments") v = s.adjustments;
  else if (a === "actual") v = s.sideBet?.actual;
  else if (a === "pred") v = s.sideBet?.predictions?.[b];
  else if (b === "game") v = manualView((s.weeks?.[a]?.games || []).find((g) => g.id === c));
  else if (b === "picks" && d !== undefined) v = s.weeks?.[a]?.picks?.[c]?.[d];
  else if (c !== undefined) v = s.weeks?.[a]?.[b]?.[c];
  else v = s.weeks?.[a]?.[b];
  return JSON.stringify(v ?? null);
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** What of a game was set by hand. Everything else is the feed's. */
function manualView(g) {
  if (!g) return null;
  return {
    line: g.manualSpread ? [g.spread ?? null, g.book ?? null] : null,
    score: g.manualScore ? [g.awayScore ?? null, g.homeScore ?? null, g.status ?? null] : null,
  };
}

/** Which entries an edit changed: the keys a save will claim. */
function editedKeys(prev, next) {
  const out = [];
  const weeks = new Set([...Object.keys(prev.weeks || {}), ...Object.keys(next.weeks || {})]);
  for (const wk of weeks) {
    const a = prev.weeks?.[wk] || {}, b = next.weeks?.[wk] || {};
    const gone = new Set(b.dropped || []);
    for (const f of PLAYER_FIELDS) {
      const ids = new Set([...Object.keys(a[f] || {}), ...Object.keys(b[f] || {})]);
      for (const pid of ids) {
        if (f !== "picks") { if (!same(a[f]?.[pid], b[f]?.[pid])) out.push(`${wk}.${f}.${pid}`); continue; }
        // Picks are claimed one game at a time. Claiming a player's whole week
        // let a phone that was behind wipe picks made since on another device
        // with a single tap. A pick removed only because its game was dropped
        // is not anybody's edit: the board drops those picks itself.
        const ga = a.picks?.[pid] || {}, gb = b.picks?.[pid] || {};
        for (const gid of new Set([...Object.keys(ga), ...Object.keys(gb)])) {
          if (ga[gid] !== gb[gid] && !(gone.has(gid) && gb[gid] == null)) out.push(`${wk}.picks.${pid}.${gid}`);
        }
      }
    }
    // A line or score set by hand -- judged on the hand-set values themselves,
    // so a feed refresh of a game that happens to carry a hand-set line is not
    // an edit, and never turns into a claim.
    const before = new Map((a.games || []).map((g) => [g.id, g]));
    for (const g of b.games || []) {
      if (!same(manualView(before.get(g.id)), manualView(g))) out.push(`${wk}.game.${g.id}`);
    }
    // The commissioner's week-level calls: locking or reopening the lines, and
    // dropping a game. Claimed so a failed save is retried and a stale phone
    // cannot put them back.
    if (!same(a.linesLocked, b.linesLocked)) out.push(`${wk}.linesLocked`);
    if (!same(a.dropped, b.dropped)) out.push(`${wk}.dropped`);
  }
  const preds = new Set([...Object.keys(prev.sideBet?.predictions || {}), ...Object.keys(next.sideBet?.predictions || {})]);
  for (const pid of preds) if (!same(prev.sideBet?.predictions?.[pid], next.sideBet?.predictions?.[pid])) out.push(`pred.${pid}`);
  if (!same(prev.adjustments, next.adjustments)) out.push("adjustments");
  if (!same(prev.sideBet?.actual, next.sideBet?.actual)) out.push("actual");
  return out;
}

export function defaultState() {
  return {
    v: 1,
    season: cfg.season,
    players: cfg.players.map((p) => ({ ...p })),
    weeks: {},
    sideBet: { predictions: {}, actual: null },
    adjustments: [],
    pins: {},
    updatedAt: 0,
  };
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return migrate(JSON.parse(raw));
  } catch (e) { console.warn("local state unreadable, starting fresh", e); }
  return defaultState();
}

function migrate(s) {
  const d = defaultState();
  const out = { ...d, ...s };
  out.weeks = restableGameIds(s.weeks || {});
  // Player list follows config (names/colours), but never drops a player who has data.
  const byId = Object.fromEntries((s.players || []).map((p) => [p.id, p]));
  out.players = cfg.players.map((p) => ({ ...byId[p.id], ...p }));
  for (const p of s.players || []) if (!out.players.find((x) => x.id === p.id)) out.players.push(p);
  out.sideBet = { predictions: {}, actual: null, ...(s.sideBet || {}) };
  return out;
}

/**
 * Rewrite any legacy random game id to its matchup id, moving that game's picks
 * and keeping whichever pick was already on the matchup id. Idempotent.
 */
function restableGameIds(weeks) {
  const out = {};
  for (const [wk, week] of Object.entries(weeks)) {
    if (!week || !Array.isArray(week.games)) { out[wk] = week; continue; }
    const renames = new Map();
    const games = week.games.map((g) => {
      const want = gameId(g);
      if (g.id && g.id !== want) renames.set(g.id, want);
      return g.id === want ? g : { ...g, id: want };
    });
    if (!renames.size) { out[wk] = { ...week, games }; continue; }
    const picks = {};
    for (const [pid, byGame] of Object.entries(week.picks || {})) {
      const moved = {};
      for (const [gid, side] of Object.entries(byGame || {})) {
        moved[renames.get(gid) || gid] ??= side;
      }
      picks[pid] = moved;
    }
    out[wk] = { ...week, games, picks };
  }
  return out;
}

export function getState() { return state; }
export function getSync() { return syncStatus; }
/** True when the shared board is running code older than this app expects. */
export function scriptStale() {
  return Boolean(syncStatus.enabled && readOk && !SAFE_SCRIPTS.includes(scriptVersion));
}
/** The board runs a safe script, just not the newest: an upgrade, not an alarm. */
export function scriptUpgrade() {
  return Boolean(syncStatus.enabled && readOk && SAFE_SCRIPTS.includes(scriptVersion) && scriptVersion !== EXPECTED_SCRIPT_VERSION);
}
/** What the deployed script reported, or "" before the first read. */
export function scriptReported() { return scriptVersion; }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { for (const fn of listeners) fn(state); }

/** Mutate through here. `fn` receives a draft (the live object; we clone first). */
export function update(fn, { silent = false } = {}) {
  const next = structuredClone(state);
  const r = fn(next);
  if (r === false) return;
  // Always later than the copy this edit was made on. A board stamped a little
  // in this phone's future (another phone's clock runs fast) used to refuse
  // every edit made here as stale, costing a round trip each time.
  next.updatedAt = Math.max(Date.now(), Number(state.updatedAt || 0) + 1);
  const prev = state;
  state = next;
  if (!applyingRemote) {
    touched = true; edits++;
    markDirty(editedKeys(prev, next));
  }
  persist();
  if (!silent) emit();
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn("localStorage write failed", e); }
  if (backend && !applyingRemote) {
    clearTimeout(saveTimer);
    // Cleared when it fires: flush() pushes only while a save is still waiting,
    // and a spent timer id used to make every trip to the background re-send
    // the last save.
    saveTimer = setTimeout(() => { saveTimer = null; pushRemote(); }, 350);
  }
}

export function replaceState(next) {
  setDirty([]);   // an import is this device's copy, not a list of edits to claim
  state = migrate(next);
  state.updatedAt = Date.now();
  persist();
  emit();
}

/**
 * Fold a document into the current one instead of replacing it: per-player
 * entries are unioned, so restoring a backup can only ever add back what is
 * missing. Mirrors the merge the Apps Script does server-side.
 */
export function mergeIn(incoming) {
  const before = countPicks(state);
  update((d) => {
    const src = migrate(incoming);
    for (const [wk, w] of Object.entries(src.weeks || {})) {
      const mine = ensureWeek(d, wk);
      // keep whichever slate is fuller; a backup may predate a re-pull
      if ((w.games || []).length > (mine.games || []).length) mine.games = w.games;
      for (const [pid, by] of Object.entries(w.picks || {})) {
        mine.picks[pid] = { ...(by || {}), ...(mine.picks[pid] || {}) };
      }
      for (const [pid, team] of Object.entries(w.lms || {})) mine.lms[pid] ??= team;
      mine.brown ||= {};
      for (const [pid, who] of Object.entries(w.brown || {})) mine.brown[pid] ??= who;
      if (w.brownStats && !mine.brownStats) mine.brownStats = w.brownStats;
      mine.dupPrefs ||= {};
      // An empty list counts as missing, not as a deliberate "nothing". Clearing
      // a ranking deletes the key, but a stored [] would otherwise block the
      // restore -- and the Sheet's own recovery already treats it this way.
      for (const [pid, list] of Object.entries(w.dupPrefs || {})) {
        if (!(mine.dupPrefs[pid] || []).length && (list || []).length) mine.dupPrefs[pid] = list;
      }
    }
    d.sideBet ||= { predictions: {}, actual: null };
    for (const [pid, pr] of Object.entries(src.sideBet?.predictions || {})) {
      d.sideBet.predictions[pid] ??= pr;
    }
    if (d.sideBet.actual == null && src.sideBet?.actual != null) d.sideBet.actual = src.sideBet.actual;
    if (!(d.adjustments || []).length && (src.adjustments || []).length) d.adjustments = src.adjustments;
  });
  return { before, after: countPicks(state) };
}

function countPicks(s) {
  let n = 0;
  for (const w of Object.values(s.weeks || {})) {
    for (const by of Object.values(w.picks || {})) n += Object.keys(by || {}).length;
  }
  return n;
}

export function resetState() {
  setDirty([]);
  state = defaultState();
  state.updatedAt = Date.now();
  persist();
  emit();
}

// ---- identity -------------------------------------------------------------
export function getMe() { return localStorage.getItem(ME_KEY) || ""; }
/** Tell the store who is picking, so a save says whose entries it may replace. */
export function setActor(id) { actorId = id || ""; }
export function setMe(id) { if (id) localStorage.setItem(ME_KEY, id); else localStorage.removeItem(ME_KEY); emit(); }
export function isCommish(id = getMe()) { return Boolean(id) && id === cfg.commissioner; }

// ---- week helpers ----------------------------------------------------------
export function ensureWeek(draft, week) {
  draft.weeks[week] ||= { games: [], picks: {}, lms: {}, brown: {} };
  draft.weeks[week].games ||= [];
  draft.weeks[week].picks ||= {};
  draft.weeks[week].lms ||= {};
  draft.weeks[week].brown ||= {};
  return draft.weeks[week];
}

let idCounter = 0;
export function newId(prefix = "a") {
  return `${prefix}_${Date.now().toString(36)}${(idCounter++).toString(36)}`;
}

/**
 * A game's id is derived from the matchup, not generated. Two teams meet at most
 * once in a week, so this is unique, and it is identical on every device and
 * across every re-pull -- which is what keeps picks attached to their game.
 * Earlier builds used a random id; migrate() below moves those picks over.
 */
export function gameId(game) {
  return `${game.away}@${game.home}`;
}

// ---- shared board ----------------------------------------------------------
// Two backends, both free. A Google Sheet needs nothing but the Google account
// you already have and doubles as a readable backup; Supabase adds realtime but
// caps the free tier at two projects and pauses one after a week idle.
// Whichever is configured, the whole pool is one JSON document, last write wins.

let backend = null;      // { name, read(), write(state), watch?(onRemote) }
let pollTimer = null;
let listening = false;
let readOk = false;      // has this device seen the shared board yet?
let scriptVersion = "";  // reported by the Apps Script, so a stale deploy shows up
let actorId = "";        // who is entering picks on this device, sent with every save
// Has anyone actually changed anything on THIS device since it loaded? A device
// that has not been touched has no business overwriting its own player's
// entries on the board -- and a thin local copy pushing over a fuller board is
// how a player's own picks vanished. Only a real edit makes this device
// authoritative about itself.
let touched = false;
// What sheet/Code.gs says in this checkout. If the deployment reports anything
// else it is running older code, which last time meant the pool's picks were
// one blank device away from being wiped.
const EXPECTED_SCRIPT_VERSION = "claimed-1";
// Scripts this app is safe with. chunked-1 predates claimed edits, so saves to
// it read the board first and send an up-to-date copy (see pushRemote); only a
// script older than that -- one that cannot hold the season, or does not merge
// -- is worth an alarm on every phone.
const SAFE_SCRIPTS = ["chunked-1", EXPECTED_SCRIPT_VERSION];
/** What this app expects the deployment to report. Exported so the banner can
 *  name it even before a read has landed. */
export const EXPECTED_SCRIPT = EXPECTED_SCRIPT_VERSION;

export async function initSync() {
  backend = pickBackend();
  if (!backend) return syncStatus;
  syncStatus = { ...syncStatus, enabled: true, state: "connecting", detail: "", via: backend.name };
  emit();
  // Polling starts whatever happens: a home-screen app cold-starting before the
  // network is up used to fail once and stay disconnected for the whole session,
  // which on a fresh install means the board never arrives at all.
  if (!backend.watch) startPolling();
  await connect(3);
  return syncStatus;
}

/** Try the first read, retrying a few times before settling into polling. */
async function connect(tries) {
  for (let attempt = 1; attempt <= tries; attempt++) {
    if (!backend) return;
    try {
      await backend.open?.();
      const remote = await backend.read();
      readOk = true;   // only now may this device write to the board
      if (remote?.state) {
        const incoming = migrate(remote.state);
        const theirs = Number(remote.updatedAt || incoming.updatedAt || 0);
        const mine = Number(state.updatedAt || 0);
        // Edits the board has never seen -- from a save that failed, or one that
        // never got sent -- are kept and sent again, whichever copy is newer.
        handOver(incoming);
        const unsaved = mine && hasPending();
        if (unsaved) { adopt(incoming); reassert(theirs); }
        else if (theirs > mine || !mine) applyRemote(incoming);
        // A newer local timestamp is not the same as a better local copy. Until
        // someone actually edits something here, the board wins outright --
        // including for our own player. Pushing first is how a stale device
        // erased its own picks: the server, correctly, lets a player speak for
        // themselves, so a thin copy of yourself is read as an unpick.
        else if (mine > theirs) { if (hasPending()) await pushRemote(); else applyRemote(incoming); }
        // Equal timestamps used to mean "nothing to do", which is how a device
        // that had pushed a thin copy stayed thin forever. Judge by content as
        // well: if the board knows more about the OTHER players than we do,
        // take theirs for them. Our own entries are never overwritten this way,
        // so an unpick made here still stands and still gets pushed.
        else if (foreignDepth(incoming) > foreignDepth(state)) adopt(incoming);
      } else {
        await pushRemote();
      }
      if (backend.watch) {
        backend.watch((next, at) => {
          if (next && Number(at || next.updatedAt || 0) > Number(state.updatedAt || 0)) applyRemote(migrate(next));
        }, (st) => { syncStatus = { ...syncStatus, state: st }; emit(); });
      }
      // Spread, not replaced: replacing it dropped the script version the read
      // had just recorded, and the old-code banner then said "no version at all"
      // about a board that had reported one.
      syncStatus = { ...syncStatus, enabled: true, state: "live", detail: "", via: backend.name };
      emit();
      return;
    } catch (e) {
      console.error(`sync attempt ${attempt} failed`, e);
      syncStatus = { ...syncStatus, enabled: true, state: attempt < tries ? "connecting" : "error",
                     detail: e.message || String(e), via: backend.name };
      emit();
      if (attempt < tries) await new Promise((r) => setTimeout(r, attempt * 1200));
    }
  }
  // The backend is deliberately kept: polling and the next save can still
  // recover once the network comes back.
}

if (typeof window !== "undefined") {
  addEventListener("online", () => { if (backend && syncStatus.state === "error") connect(1); });
}

function pickBackend() {
  const sheet = cfg.sheet || {};
  if (sheet.url) return sheetBackend(sheet);
  const sb = cfg.supabase || {};
  if (sb.url && sb.anonKey) return supabaseBackend(sb);
  return null;
}

/** No push channel from a Sheet, so ask for changes while the tab is in front. */
function startPolling() {
  const every = Math.max(5, Number(cfg.sheet?.pollSeconds) || 15) * 1000;
  clearInterval(pollTimer);
  pollTimer = setInterval(() => { if (!document.hidden) pull(); }, every);
  // Once only: "Try again" runs initSync again, and each run used to add
  // another pair of listeners, so one return to the app read the board 2-3x.
  if (listening) return;
  listening = true;
  document.addEventListener("visibilitychange", () => { if (!document.hidden) pull(); });
  // A Home Screen app resumed from the page cache does not reliably fire
  // visibilitychange, so an open could otherwise show yesterday's board.
  // Guarded: this module is also loaded outside a browser by the tests.
  globalThis.addEventListener?.("pageshow", () => pull());
}

/** Read the shared board right now, rather than waiting out the poll interval. */
export function refresh() { return pull(); }

/**
 * How much this document knows about players OTHER than whoever is using this
 * device. Comparing totals would let a device that has just unpicked something
 * look "behind" and pull its own removal back.
 */
function foreignDepth(doc) {
  let n = 0;
  const mine = actorId || getMe();
  for (const w of Object.values(doc.weeks || {})) {
    for (const [pid, by] of Object.entries(w.picks || {})) if (pid !== mine) n += Object.keys(by || {}).length;
    for (const [pid, v] of Object.entries(w.lms || {})) if (pid !== mine && v) n++;
    for (const [pid, v] of Object.entries(w.brown || {})) if (pid !== mine && v) n++;
    for (const [pid, v] of Object.entries(w.dupPrefs || {})) if (pid !== mine && (v || []).length) n++;
  }
  for (const [pid, v] of Object.entries(doc.sideBet?.predictions || {})) if (pid !== mine && v) n++;
  return n;
}

/**
 * One-time handover from the old yes/no pending flag, which was set by every
 * change including score updates, so it says almost nothing. Only an entry of
 * this player's that the board has nothing at all for is treated as unsaved --
 * that can only be a save that never landed -- and everything else defers to
 * the board.
 */
function handOver(board) {
  let legacy = false;
  try { legacy = localStorage.getItem(PENDING_KEY) === "1"; localStorage.removeItem(PENDING_KEY); } catch {}
  const mine = actorId || getMe();
  if (!legacy || !mine) return;
  const keys = [];
  const full = (v) => v != null && v !== "" && (typeof v !== "object" || Object.keys(v).length > 0);
  // This week and later only: an older week is settled, and a blank there may
  // be a clear made on purpose on another device.
  const thisWeek = Math.floor((Date.now() - Date.parse(`${cfg.week1Tuesday}T08:00:00Z`)) / 604800000) + 1;
  for (const [wk, w] of Object.entries(state.weeks || {})) {
    if (Number(wk) < thisWeek) continue;
    for (const f of PLAYER_FIELDS) {
      if (!full(w[f]?.[mine]) || full(board.weeks?.[wk]?.[f]?.[mine])) continue;
      if (f === "picks") for (const gid of Object.keys(w.picks[mine])) keys.push(`${wk}.picks.${mine}.${gid}`);
      else keys.push(`${wk}.${f}.${mine}`);
    }
  }
  markDirty(keys);
}

/** Stamp the local copy newer than `after` and queue a save of it. */
function reassert(after) {
  state = { ...state, updatedAt: Math.max(Date.now(), Number(after || 0) + 1) };
  persist();
}

/**
 * Game by game, whichever copy is further along: a game this phone already has
 * as final is not put back to "in progress" by an older board. Same slate on
 * both sides, so the order and ids match; anything that does not line up keeps
 * the board's copy.
 */
// "postponed" ranks with "post": it is the feed's last word on that game, and a
// stale "pre" or "in" copy must not bring it back.
const STAGE = { pre: 0, in: 1, post: 2, postponed: 2 };
function laterGames(local, board) {
  const mineById = new Map(local.map((g) => [g.id, g]));
  return board.map((g) => {
    const l = mineById.get(g.id);
    if (!l) return g;
    // Further along wins: a later stage, and within a live game the higher
    // score (scores only go up). The board's copy used to win every tie of
    // stage, so each save -- which reads the board first -- put the board's
    // stale live score back over the one this phone had just fetched: on Dec 27
    // the Browns game sat at 6-7 in the second quarter on the board all game.
    const sl = STAGE[l.status] ?? 0, sg = STAGE[g.status] ?? 0;
    const total = (x) => Number(x.homeScore || 0) + Number(x.awayScore || 0);
    const pick = sl > sg || (sl === sg && l.status === "in" && total(l) > total(g)) ? { ...l } : { ...g };
    // and the newer line, whichever copy has it
    const newer = (l.lineAt || 0) > (g.lineAt || 0) ? l : g;
    if (!pick.manualSpread) { pick.spread = newer.spread; pick.book = newer.book; pick.lineAt = newer.lineAt; }
    return pick;
  });
}

/**
 * Take everyone else's entries from `incoming`, keep our own from local. The
 * mirror of the server rule: nobody speaks for another player's picks, and this
 * device is the authority on its own.
 */
function adopt(incoming) {
  const next = JSON.parse(JSON.stringify(incoming));
  next.weeks = next.weeks || {};
  for (const [wk, w] of Object.entries(state.weeks || {})) {
    const into = next.weeks[wk];
    if (!into) { next.weeks[wk] = structuredClone(w); continue; }
    const dropped = [...new Set([...(into.dropped || []), ...(w.dropped || [])])];
    if (dropped.length) into.dropped = dropped;
    if ((w.games || []).length > (into.games || []).length) into.games = w.games;
    else if ((w.games || []).length === (into.games || []).length) into.games = laterGames(w.games || [], into.games || []);
    // A box score read after the final is never replaced by one that was not;
    // otherwise the fuller one wins, since a box score only grows during a
    // game. The board's copy used to win whenever it had any, so a phone's
    // fresher live read -- and on Dec 27 its final one -- was thrown away on
    // the way out and the board kept a second-quarter box score all evening.
    const wStats = Object.keys(w.brownStats || {}).length;
    if (w.brownFinal && !into.brownFinal && wStats) {
      into.brownStats = w.brownStats; into.brownFinal = true;
    } else if (wStats && Boolean(w.brownFinal) === Boolean(into.brownFinal) && boxVolume(w.brownStats) > boxVolume(into.brownStats)) {
      into.brownStats = w.brownStats;
    }
    if (w.brownTry && (w.brownTry.at || 0) > (into.brownTry?.at || 0)) into.brownTry = w.brownTry;
    // The box score belongs to the table, not to a player, so it used to be
    // dropped here along with everything else that was not "mine". A save
    // refused as stale then threw away a box score this phone had just read.
    // Keep ours when theirs has none, the way the board's own merge does.
    if (!Object.keys(into.brownStats || {}).length && Object.keys(w.brownStats || {}).length) into.brownStats = w.brownStats;
  }
  if (!(next.brownsRoster || []).length && (state.brownsRoster || []).length) next.brownsRoster = state.brownsRoster;
  // Then exactly what this device edited and the board has not taken yet --
  // whoever it belongs to, and including a deliberate clear.
  next.sideBet = next.sideBet || { predictions: {}, actual: null };
  next.sideBet.predictions = next.sideBet.predictions || {};
  const weekOf = (wk) => next.weeks[wk] || (next.weeks[wk] = { games: [], picks: {}, lms: {}, brown: {} });
  for (const key of heldDirty()) {
    const [a, b, c, d] = key.split(".");
    if (a === "adjustments") next.adjustments = structuredClone(state.adjustments || []);
    else if (a === "actual") next.sideBet.actual = structuredClone(state.sideBet?.actual ?? null);
    else if (a === "pred") next.sideBet.predictions[b] = structuredClone(state.sideBet?.predictions?.[b] ?? null);
    else if (b === "game") {
      const mineG = (state.weeks?.[a]?.games || []).find((g) => g.id === c);
      const into = weekOf(a);
      if (mineG) into.games = (into.games || []).some((g) => g.id === c)
        ? into.games.map((g) => (g.id === c ? structuredClone(mineG) : g)) : [...(into.games || []), structuredClone(mineG)];
    } else if (b === "picks" && d !== undefined) {
      const into = weekOf(a);
      into.picks = into.picks || {};
      const v = state.weeks?.[a]?.picks?.[c]?.[d];
      const by = { ...(into.picks[c] || {}) };
      if (v == null) delete by[d]; else by[d] = v;
      into.picks[c] = by;
    } else if (PLAYER_FIELDS.includes(b)) {
      const into = weekOf(a);
      into[b] = into[b] || {};
      const v = state.weeks?.[a]?.[b]?.[c];
      if (v === undefined) delete into[b][c]; else into[b][c] = structuredClone(v);
    } else if (b && c === undefined) {
      // a week-level call such as linesLocked; `dropped` is unioned above
      if (b !== "dropped") { const v = state.weeks?.[a]?.[b]; const into = weekOf(a); if (v === undefined) delete into[b]; else into[b] = structuredClone(v); }
    }
  }
  for (const w of Object.values(next.weeks)) dropGames(w);
  applyRemote(next);
}

/** How much a box score holds: every stat on every line, added up. */
function boxVolume(stats) {
  let n = 0;
  for (const line of Object.values(stats || {})) for (const v of Object.values(line || {})) n += Math.abs(Number(v) || 0);
  return n;
}

/** Take a dropped game out of a week, and everybody's pick on it. */
export function dropGames(w) {
  const gone = new Set(w?.dropped || []);
  if (!gone.size) return w;
  w.games = (w.games || []).filter((g) => !gone.has(g.id));
  for (const by of Object.values(w.picks || {})) for (const id of gone) if (by) delete by[id];
  return w;
}

async function pull() {
  if (!backend) return;
  try {
    const remote = await backend.read();
    readOk = true;
    if (!remote?.state) return;
    const incoming = migrate(remote.state);
    const theirs = Number(remote.updatedAt || incoming.updatedAt || 0);
    if (theirs > Number(state.updatedAt || 0)) {
      // Someone else saved. If our own last edit has not reached the board, take
      // their entries but keep ours and send them again; replacing everything
      // here is exactly how picks that failed to save disappeared.
      if (hasPending()) { adopt(incoming); reassert(theirs); }
      else applyRemote(incoming);
    }
    // Same blind spot as the first connect: equal timestamps are not the same
    // as equal content, and this poll is what runs every 15 seconds.
    else if (foreignDepth(incoming) > foreignDepth(state)) adopt(incoming);
    if (syncStatus.state === "error") { syncStatus = { ...syncStatus, state: "live", detail: "" }; emit(); }
  } catch (e) {
    syncStatus = { ...syncStatus, state: "error", detail: e.message || String(e) };
    emit();
  }
}

function applyRemote(remote) {
  applyingRemote = true;
  state = remote;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  applyingRemote = false;
  emit();
}

// One save at a time. Quick taps used to start a save each -- four in five
// seconds on Dec 19, each reading the board first and then queueing on the
// Sheet's lock -- and one of them failed. A tap that arrives while a save is in
// flight now rides on the next one, which sends whatever is newest.
let pushing = null;
let pushAgain = false;
// A failed save is retried on its own -- in 3, 10, 30 and then every 60
// seconds -- instead of waiting for the next tap. And one failure that the
// retry fixes is not an alarm: "did NOT reach the board" only shows once two
// attempts in a row have failed.
let failures = 0;
let retryTimer = null;
const RETRY_MS = [3000, 10000, 30000, 60000];

function pushRemote() {
  if (pushing) { pushAgain = true; return pushing; }
  pushing = (async () => {
    try { await pushOnce(); }
    finally {
      pushing = null;
      if (pushAgain) { pushAgain = false; pushRemote(); }
    }
  })();
  return pushing;
}

async function pushOnce() {
  if (!backend) return;
  if (!readOk) {
    // Everything is still saved locally and will go up as soon as a read lands.
    console.warn("holding the save: this device has not read the shared board yet");
    return;
  }
  try {
    // Two phones can save at almost the same moment. The backend keeps whichever
    // is newer and hands the winner back; take it rather than carrying on with a
    // copy that has already been superseded.
    // A board on the script before claimed edits takes the actor's entries and
    // the table values from whatever copy is sent. So read it first and send
    // an up-to-date copy with only this device's edits laid over it -- then
    // nothing older than a second or two can reach it.
    if (scriptVersion && scriptVersion !== EXPECTED_SCRIPT_VERSION) {
      const fresh = await backend.read();
      if (fresh?.state) {
        const at = Number(fresh.updatedAt || fresh.state.updatedAt || 0);
        adopt(migrate(fresh.state));
        state = { ...state, updatedAt: Math.max(Date.now(), at + 1) };
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
      }
    }
    const sentAt = edits;
    const owned = heldDirty();
    const map = getDirtyMap();
    const held = Object.fromEntries(owned.map((k) => [k, map[k]]));
    const reply = await backend.write(state, owned);
    if (reply?.stale) {
      // Not saved: the board holds a newer copy. Take everyone else's entries
      // from it, keep ours, and send again stamped after it -- a few times at
      // most. This used to take the board's copy outright, which dropped the
      // very picks the save was carrying. (If it is not newer than what we hold
      // now, a later edit already superseded this save and is on its way.)
      if (reply.state && Number(reply.updatedAt || 0) > Number(state.updatedAt || 0)) {
        adopt(migrate(reply.state));
        if (staleRetries++ < 3) reassert(reply.updatedAt);
      }
      return;
    }
    staleRetries = 0;
    failures = 0;
    clearTimeout(retryTimer); retryTimer = null;
    if (saveError) { saveError = ""; emit(); }
    // Saved. Only now is nothing pending -- unless another edit came in while
    // this one was in flight, which its own save will carry.
    // What went is delivered, unless it was edited again while in flight --
    // its stored value then differs and it stays to go with the next save.
    clearDirty(owned, held);
    if (reply?.state) {
      // The board merged our save into something fuller. Take it, or this
      // device sits on its own partial copy: the timestamps now match, so no
      // later read would ever adopt it.
      adopt(migrate(reply.state));
    }
    if (syncStatus.state === "error") { syncStatus = { ...syncStatus, state: "live", detail: "" }; emit(); }
  } catch (e) {
    console.error("push failed", e);
    failures++;
    if (failures >= 2) {
      saveError = e.message || String(e);
      syncStatus = { ...syncStatus, state: "error", detail: e.message || String(e) };
      emit();
    }
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = null; pushRemote(); }, RETRY_MS[Math.min(failures, RETRY_MS.length) - 1]);
  }
}

/**
 * Read the shared board once and report what came back, without touching local
 * state. The Setup tab uses this to prove the backend is wired up.
 */
export async function testSync() {
  const chosen = pickBackend();
  if (!chosen) return { ok: false, detail: "No shared board configured in config.js." };
  try {
    await chosen.open?.();
    const remote = await chosen.read();
    const at = Number(remote?.updatedAt || remote?.state?.updatedAt || 0);
    const guard = !scriptVersion
      ? "Script has no version, so it predates the merge guard. Re-deploy sheet/Code.gs."
      : scriptVersion === EXPECTED_SCRIPT_VERSION
        ? `Script ${scriptVersion} — up to date.`
        : `Script ${scriptVersion}, but this app expects ${EXPECTED_SCRIPT_VERSION}. Re-deploy sheet/Code.gs (Manage deployments → pencil → New version).`;
    return {
      ok: true,
      via: chosen.name,
      empty: !remote?.state,
      detail: (remote?.state
        ? `Read the board, last saved ${at ? new Date(at).toLocaleString() : "at an unknown time"}. `
        : "Connected. The board is empty, so the first save will seed it. ") + guard,
    };
  } catch (e) {
    return { ok: false, via: chosen.name, detail: e.message || String(e) };
  }
}

/** Push immediately instead of waiting out the debounce. */
export function flush() {
  if (!backend || !saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  pushRemote();
}

if (typeof document !== "undefined") {
  // pagehide is the one that fires reliably when a phone backgrounds the tab.
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
}

// ---- Google Sheet (via an Apps Script web app) ------------------------------
function sheetBackend(conf) {
  const url = conf.url;
  const season = String(cfg.season);
  return {
    name: "sheet",
    async read() {
      // A cache-buster matters here: Apps Script responses are aggressively cached.
      const res = await fetch(`${url}?season=${encodeURIComponent(season)}&t=${Date.now()}`, {
        method: "GET", redirect: "follow",
      });
      if (!res.ok) throw new Error(`Sheet read failed (${res.status})`);
      const body = await res.json();
      if (body.error) throw new Error(body.error);
      // The deployed script's version, carried on the sync status so a stale
      // deploy is visible to the whole table instead of only to whoever thinks
      // to tap "Test the connection". An old script does not merge, and a board
      // that does not merge quietly eats people's picks.
      //
      // Set on the first read, not only when it changes: a deployment old
      // enough to report no version at all reads as "" -- which is what
      // scriptVersion already was -- so the banner came up with an empty chip
      // where the expected version should be. The one case that matters most is
      // the one that said least.
      const seen = body.version || "";
      if (seen !== scriptVersion || !syncStatus.expect) {
        scriptVersion = seen;
        syncStatus = { ...syncStatus, script: seen, expect: EXPECTED_SCRIPT_VERSION };
        emit();
      }
      return body.state ? { state: body.state, updatedAt: body.updatedAt } : null;
    },
    async write(next, owned = []) {
      // text/plain keeps this a "simple" request, so the browser skips the
      // preflight that Apps Script will not answer.
      const res = await fetch(url, {
        method: "POST", redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        // Whose save this is. The script replaces only this player's entries and
        // merely adds to everyone else's, so one device can never delete another
        // player's picks by not knowing about them.
        //
        // `owned` lists exactly the entries this device edited, and only those
        // are replaced; an up-to-date board ignores everything else this save
        // says about any player. `actor` is for a board still running the
        // script from before that: it replaces all of the actor's entries, so
        // it is only named when this save actually carries an edit of theirs.
        body: JSON.stringify({ season, updatedAt: next.updatedAt, state: next, owned,
          actor: owned.some((k) => { const p = k.split("."); return (p[0] === "pred" ? p[1] : p[2]) === actorId; }) ? actorId : "" }),
      });
      if (!res.ok) throw new Error(`Sheet write failed (${res.status})`);
      const body = await res.json().catch(() => ({}));
      if (body.error) throw new Error(body.error);
      return body;
    },
  };
}

// ---- Supabase --------------------------------------------------------------
function supabaseBackend(conf) {
  let sb = null;   // was never declared: a ReferenceError the moment Supabase was configured
  return {
    name: "supabase",
    async open() {
      await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js");
      sb = window.supabase.createClient(conf.url, conf.anonKey);
    },
    async read() {
      const { data, error } = await sb.from("pool_state").select("state, updated_at").eq("id", String(cfg.season)).maybeSingle();
      if (error) throw error;
      return data?.state ? { state: data.state, updatedAt: data.state.updatedAt } : null;
    },
    async write(next) {
      const { error } = await sb.from("pool_state").upsert({ id: String(cfg.season), state: next, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    watch(onRemote, onStatus) {
      sb.channel("pool_state_changes")
        .on("postgres_changes", { event: "*", schema: "public", table: "pool_state", filter: `id=eq.${cfg.season}` },
            (payload) => onRemote(payload.new?.state, payload.new?.state?.updatedAt))
        .subscribe((st) => onStatus(st === "SUBSCRIBED" ? "live" : "connecting"));
    },
  };
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src; el.async = true;
    el.onload = resolve; el.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.appendChild(el);
  });
}
