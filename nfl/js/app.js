import * as S from "./store.js?v=15805195";
import * as SC from "./scoring.js?v=15805195";
import { TEAMS, teamLogo, logoAttrs, teamColor, teamName } from "./teams.js?v=15805195";
import { fetchWeek } from "./espn.js?v=15805195";
import * as BR from "./browns.js?v=dev";
import { fetchSpreads } from "./odds.js?v=15805195";
import { esc, fmtKick, fmtDayHeading, dayKey, fmtRange, toast, openModal, closeModal, modalOpen, modalHead, icon } from "./ui.js?v=15805195";

const cfg = window.POOL_CONFIG;
const app = document.getElementById("app");

let savedUntil = 0;
let savedTimer = null;
/** Flash "Saved" in the header so an entry visibly lands. */
function flashSaved() {
  savedUntil = Date.now() + 1800;
  clearTimeout(savedTimer);
  savedTimer = setTimeout(render, 1900);
}

const ui = {
  tab: "week",
  week: currentWeek(),
  busy: false,
  pickingAs: null, // commissioner can act for someone else
};

// ---- helpers ------------------------------------------------------------------
function currentWeek() {
  return SC.weekAt(Date.now(), cfg);
}
const player = (id) => S.getState().players.find((p) => p.id === id);
const me = () => S.getMe();
const commish = () => S.isCommish();
/** Who a pick action applies to. */
function actor() {
  const id = commish() && ui.pickingAs ? ui.pickingAs : me();
  S.setActor(id);
  return id;
}
function nameOf(id) { return player(id)?.name || id; }
function avatar(id, size = "") {
  const p = player(id);
  if (!p) return "";
  return `<span class="avatar ${size}" style="--c:${esc(p.color)}">${esc(p.short || p.name.slice(0, 2))}</span>`;
}
/** "Harold Fannin Jr." -> "Fannin". Suffixes are not part of the surname. */
function surname(full) {
  const parts = String(full).trim().split(/\s+/)
    .filter((w) => !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(w));
  return parts[parts.length - 1] || String(full);
}

/** "TB", "TB and IND", "TB, IND and SF" -- never "TB and IND and SF". Pass
 *  "or" for a list of alternatives rather than a list of things. */
function listOf(items, word = "and") {
  if (items.length < 3) return items.join(` ${word} `);
  return `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`;
}
function ordinal(n) { return n + (["th", "st", "nd", "rd"][((n % 100) - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th"); }
function gameById(week, id) { return SC.weekGames(S.getState(), week).find((g) => g.id === id); }
function anyPickOn(wk, gameId) { return Object.values(wk.picks || {}).some((p) => p && p[gameId]); }

// ---- data pulls ---------------------------------------------------------------
async function pullSlate(week, { lines = true, forceLines = false, quiet = false } = {}) {
  if (ui.busy) return;
  ui.busy = true; render();
  let fetched = null, odds = null, oddsErr = null;
  try {
    fetched = await fetchWeek(cfg.season, week);
  } catch (e) {
    ui.busy = false; render();
    if (!quiet) toast(`ESPN unavailable: ${e.message}`, { bad: true });
    return;
  }
  if (lines && cfg.oddsApiKey) {
    try { odds = await fetchSpreads(cfg.oddsApiKey, cfg.oddsBooks || []); }
    catch (e) { oddsErr = e; }
  }
  let added = 0, lined = 0;
  const locked = SC.linesLocked(S.getState(), week, cfg);
  S.update((d) => {
    const wk = S.ensureWeek(d, week);
    // What the slate looked like before, so a poll that changed nothing can
    // save nothing. This used to stamp wk.lastPull unconditionally -- a value
    // nothing ever read -- which meant every score refresh wrote the whole
    // board to the Sheet. Once a minute, from every open phone, during games.
    const before = JSON.stringify(wk.games);
    const gone = new Set(wk.dropped || []);
    for (const f of fetched) {
      const id = S.gameId(f);
      if (gone.has(id)) continue;   // dropped by the commissioner: never put back
      let g = wk.games.find((x) => x.id === id) || wk.games.find((x) => x.espnId === f.espnId);
      if (!g) { g = { id, spread: null, manualSpread: false }; wk.games.push(g); added++; }
      g.id = id;
      Object.assign(g, {
        espnId: f.espnId, kickoff: f.kickoff, home: f.home, away: f.away,
        clock: f.clock, homeRecord: f.homeRecord, awayRecord: f.awayRecord, broadcast: f.broadcast,
      });
      // A score the commissioner set by hand stays until he changes it. The
      // feed used to put a postponed game back to "postponed" a minute after
      // he had finished it by hand.
      if (!g.manualScore) Object.assign(g, { status: f.status, homeScore: f.homeScore, awayScore: f.awayScore });
      // Lines: the pool plays one number, and once the week's lines lock it does
      // not move at all. That last part used to have a hole -- a game with no
      // line yet could still be given one afterwards -- and a line appearing
      // late is how the dup pool changed underneath a draft that had already
      // happened. A game still without a number by then simply has none, and is
      // not dup-eligible; the commissioner can reopen the week if that is wrong.
      const frozenByGame = g.manualSpread || anyPickOn(wk, g.id) || g.status !== "pre";
      const canSet = forceLines || (!locked && (!frozenByGame || g.spread == null));
      if (!canSet) continue;
      const o = odds?.games.find((x) => x.home === g.home && x.away === g.away && Math.abs(new Date(x.commence) - new Date(g.kickoff)) < 3 * 86400e3);
      // lineAt: when this game's number last moved, so the board can tell a
      // fresh line from a stale phone's copy of an older one.
      if (o && o.spread != null) { if (g.spread !== o.spread) { lined++; g.lineAt = Date.now(); } g.spread = o.spread; g.book = o.book; }
      else if (g.spread == null && f.spread != null) { g.spread = f.spread; g.book = "ESPN"; g.lineAt = Date.now(); lined++; }
    }
    wk.games.sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
    const changed = JSON.stringify(wk.games) !== before;
    // lastLinesPull is read, to throttle the hourly lines pull, so it is worth
    // a save. Nothing else here is.
    if (lines) wk.lastLinesPull = Date.now();
    else if (!changed) return false;
  });
  ui.busy = false; render();
  // The box score has to be read AFTER the scores land, from here. Every other
  // caller asked before this pull finished, so a game that went from "not
  // started" to final in one pull -- nobody had the app open during it -- was
  // judged unplayed and never read. That is why week 10's brown of the week
  // did not settle. refreshBrownStats throttles itself and skips a non-Browns
  // week, so calling it on every pull costs nothing.
  refreshBrownStats(week).catch(() => {});
  if (quiet) return;
  const bits = [`${fetched.length} games`];
  if (added) bits.push(`${added} new`);
  if (lines) {
    if (odds) bits.push(`${lined} lines from ${odds.games.find((x) => x.book)?.book || "the book"}${odds.remaining != null ? ` · ${odds.remaining} calls left` : ""}`);
    else if (oddsErr) bits.push(`lines: ${oddsErr.message}`);
  }
  toast(bits.join(" · "));
}

/**
 * Fetch what a week is missing without burning odds calls: the schedule whenever it
 * is absent, and lines only for the current week, when a game has no number and
 * nobody has pulled in the last hour (the timestamp is shared, so one pull serves all).
 */
function autoPull(week) {
  const state = S.getState();
  const wk = state.weeks?.[week];
  const games = wk?.games || [];
  const needSchedule = !games.length;
  const needLines = week === currentWeek() && !SC.linesLocked(state, week, cfg) && (needSchedule || games.some((g) => g.spread == null && g.status === "pre")) && Date.now() - (wk?.lastLinesPull || 0) > 3600e3;
  // A game that kicked off but never reached us as final. Score polling only
  // runs while a game is live, so a week nobody had open at the right minute
  // keeps a game stuck "in" for good -- and a week that never completes never
  // settles: the pot does not pay, and LMS cannot knock anybody out, including
  // the man who forgot to pick. Opening the week is enough to finish it now.
  const stale = !needSchedule && games.some((g) => SC.hasStarted(g) && !SC.isFinal(g));
  const needScores = stale && Date.now() - (scorePulled.get(week) || 0) > SCORE_PULL_MS;
  if (needScores) scorePulled.set(week, Date.now());
  if (needSchedule || needLines || needScores) pullSlate(week, { lines: needLines, quiet: true });
  // The box score cannot ride on the score poll alone. Polling stops the moment
  // every game is final, so opening the app on Monday -- which is when people
  // actually look -- pulled no box score at all, and Brown of the week sat
  // blank for the whole week with nothing saying why. Try it on the way in;
  // refreshBrownStats decides for itself whether there is anything to fetch.
  refreshBrownStats(week).catch(() => {});
}

/**
 * Chase every week that is over but has not finished -- not just the one on
 * screen.
 *
 * This is why weeks 1, 4 and 6 all stuck. Monday night's game ends after
 * everybody has gone to bed. By the next time anyone opens the app it is
 * Tuesday, the screen shows the new week, and results only ever got chased for
 * the week on screen -- so last week's final game sat at "in progress" for
 * good, and nothing in that week paid: not the pot, not LMS, not a round
 * ending. Throttled per week, and quiet: normally there is nothing to chase.
 */
async function chaseStuck() {
  for (const { week } of stuckWeeks(S.getState())) {
    if (Date.now() - (scorePulled.get(week) || 0) < SCORE_PULL_MS) continue;
    // pullSlate refuses to run while another pull is in flight, so wait for the
    // one on screen to finish rather than spend this week's turn on a no-op.
    for (let i = 0; i < 40 && ui.busy; i++) await new Promise((r) => setTimeout(r, 250));
    if (ui.busy) return;
    scorePulled.set(week, Date.now());
    await pullSlate(week, { lines: false, quiet: true });
    refreshBrownStats(week).catch(() => {});
  }
}

/**
 * Every week whose Browns game has kicked off but whose box score never made
 * it onto the board, not just the week on screen. Week 13 went unsettled
 * because the box score was only ever read for the week being looked at, once
 * per visit: a visit cut short mid-download left nothing, and from Tuesday the
 * app shows the new week and never went back. Now every open, every return to
 * the app and a minute's tick while it is open all ask again, until it lands.
 */
function unscoredBrownWeeks(state) {
  const out = [];
  const team = cfg.sideBet?.team || "CLE";
  for (let w = 1; w <= cfg.weeks; w++) {
    const wk = state.weeks?.[w];
    const game = BR.brownsGame(state, w, team);
    if (!wk || !game?.espnId) continue;
    if (game.status !== "in" && !SC.isFinal(game)) continue;
    if (Object.keys(wk.brownStats || {}).length && SC.isFinal(game) && brownSettledRead(state, w)) continue;
    out.push(w);
  }
  return out;
}

function chaseBrown() {
  if (!cfg.brownOfWeek) return;
  for (const w of unscoredBrownWeeks(S.getState())) refreshBrownStats(w).catch(() => {});
}

async function refreshScores(week, quiet = true) {
  const out = await pullSlate(week, { lines: false, quiet });
  // Brown of the week rides along: while the Browns are playing, their box score
  // is as live as the scoreboard, so the points tick over with everything else.
  refreshBrownStats(week).catch(() => {});
  return out;
}

/**
 * Pull the box score while the Browns' game is in progress, so brown-of-week
 * points are live rather than waiting on the commissioner afterwards.
 *
 * Only writes when a number actually moved. Every open device polls, and each
 * write goes to the shared board -- storing an identical payload every minute
 * would be a save a minute per phone for nothing.
 */
// When we last read a box score, and what the feed looked like if it gave us
// nothing. Both are per session and deliberately off the board: a diagnosis is
// not pool data, and it must not sync round the table as though it were.
const brownPulled = new Map();
const brownFinalPulled = new Set();   // weeks read at least once since their game went final
const brownSeq = new Map();           // newest read started, per week
const brownShape = new Map();
// When we last chased a week's unfinished scores, so opening a week does not
// re-ask ESPN on every render.
const scorePulled = new Map();
const SCORE_PULL_MS = 60_000;
// Renders happen far more often than polls, so a read needs a floor. It has to
// sit well under the 60s score poll, though, or an arriving poll lands inside
// the window and the live points skip a minute.
const BROWN_LIVE_MS = 20_000;
const BROWN_IDLE_MS = 60_000;

/** Positions you may draft from. */
const draftPositions = () => cfg.brownOfWeek?.positions || [];
/** Positions the roster loads -- wider, so every box-score line has a name. */
const rosterPositions = () => cfg.brownOfWeek?.rosterPositions || draftPositions();
/** Can this player be picked, or is he only here so his score reads properly? */
const draftable = (m) => draftPositions().includes(m.pos);

async function refreshBrownStats(week) {
  if (!cfg.brownOfWeek) return;
  const state = S.getState();
  const game = BR.brownsGame(state, week, cfg.sideBet?.team || "CLE");
  if (!game?.espnId) return;
  const live = game.status === "in";
  if (!live && !SC.isFinal(game)) return;                     // nothing to read yet
  const have = Object.keys(state.weeks?.[week]?.brownStats || {}).length;
  const last = brownPulled.get(week) || 0;
  // A finished game is read once AFTER it finished and then left alone. It
  // used to count any read at all, so a box score last read with a minute to
  // go stood as the final one -- a touchdown on the last drive never counted.
  if (!live && have && brownSettledRead(state, week)) return;
  // The first read after the final whistle is never held back by the throttle:
  // the live read a few seconds earlier is exactly the one it must replace.
  const firstFinal = !live && !brownFinalPulled.has(week);
  if (!firstFinal && Date.now() - last < (live ? BROWN_LIVE_MS : BROWN_IDLE_MS)) return;
  brownPulled.set(week, Date.now());
  if (!live) brownFinalPulled.add(week);
  // Reads can overlap -- a live one still in flight when the final one starts
  // -- and the older must not land last and stand as the final box score.
  const seq = (brownSeq.get(week) || 0) + 1;
  brownSeq.set(week, seq);
  let lines, shape, via;
  try {
    ({ lines, shape, via } = await BR.fetchGameLines(game.espnId, cfg.sideBet?.team || "CLE"));
    if (brownSeq.get(week) !== seq) return;
  } catch (e) {
    // Say what went wrong where the commissioner can see it, and let the next
    // chase (a minute on, or the next open) try again.
    brownShape.set(week, `the read failed: ${e.message || e}`);
    noteBrown(week, `read failed: ${e.message || e}`);
    reportBrown(week, `read failed: ${e.message || e}`);
    render();
    throw e;
  }
  if (!Object.keys(lines).length) {
    brownShape.set(week, shape); noteBrown(week, `ESPN sent nothing usable: ${shape}`);
    reportBrown(week, `nothing usable: ${shape}`); render(); return;
  }
  noteBrown(week, `read ${Object.keys(lines).length} players via ${via}${SC.isFinal(game) ? " after the final" : " live"}; saving`);
  brownShape.delete(week);
  const final = SC.isFinal(game);
  const before = JSON.stringify(state.weeks?.[week]?.brownStats || {});
  if (before === JSON.stringify(lines) && (!final || state.weeks?.[week]?.brownFinal)) return;   // nothing moved
  S.update((d) => {
    const wk = S.ensureWeek(d, week);
    wk.brownStats = lines;
    if (final) wk.brownFinal = true;
    wk.brownTry = { at: Date.now(), what: `read ${Object.keys(lines).length} players via ${via}`, device: deviceTag() };
  });
}

/**
 * Put a failed box-score read on the board itself, so whoever looks at the
 * Sheet can see which phone tried, when, and what it got -- weeks 13 and 15
 * failed on phones that told nobody why. Once per reason per ten minutes, so a
 * phone retrying every minute does not save every minute.
 */
function reportBrown(week, what) {
  const prev = S.getState().weeks?.[week]?.brownTry;
  if (prev && prev.what === what && Date.now() - (prev.at || 0) < 600_000) return;
  S.update((d) => { S.ensureWeek(d, week).brownTry = { at: Date.now(), what: String(what).slice(0, 200), device: deviceTag() }; }, { silent: true });
}
function deviceTag() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const kind = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "other";
  const app = globalThis.matchMedia?.("(display-mode: standalone)")?.matches || globalThis.navigator?.standalone ? "home screen" : "browser";
  return `${me() || "?"} · ${kind} ${app}`;
}

/** Has this week's box score been read since the game ended? Marked on the board so one phone's read serves all four. */
function brownSettledRead(state, week) {
  // Only a real post-game read counts, and phones keep chasing until one
  // lands. A rolling "older than last week" exemption used to let a mid-game
  // box score stand -- and pay -- once nine days had passed.
  return Boolean(state.weeks?.[week]?.brownFinal) || SC.premark(BR.brownsGame(state, week, cfg.sideBet?.team || "CLE"), cfg);
}

let pollTimer = null;
function schedulePolling() {
  clearInterval(pollTimer);
  pollTimer = null;
  if (ui.tab !== "week") return;
  const games = SC.weekGames(S.getState(), ui.week);
  const active = games.some((g) => g.status === "in" || (g.status === "pre" && SC.hasStarted(g)));
  if (active) pollTimer = setInterval(() => refreshScores(ui.week), 60_000);
}

// ---- mutations ----------------------------------------------------------------
/** Optimistic paint: move the selected style before any state work happens. */
function paintPick(el) {
  const row = el.closest(".grow");
  if (!row || el.disabled) return;
  const already = el.classList.contains("cell--mine");
  for (const cell of row.querySelectorAll(".cell--team")) cell.classList.remove("cell--mine");
  if (!already) el.classList.add("cell--mine");   // tapping your own pick clears it
}

function setPick(gameId, side) {
  const pid = actor();
  flashSaved();
  if (!pid) return toast("Pick who you are first", { bad: true });
  const g = gameById(ui.week, gameId);
  if (!g) return;
  if (SC.pickLocked(g, ui.week, cfg) && !commish()) {
    return toast(SC.hasStarted(g) ? "Kicked off. That pick is locked." : `Picks closed ${cutoffLabel(ui.week)}.`, { bad: true });
  }
  const dups = SC.resolveDups(S.getState(), cfg, ui.week);
  const dup = dups.assigned[pid];
  if (dup && (g.home === dup || g.away === dup)) return toast(`${dup} is your dup this week. That pick is locked in.`, { bad: true });
  S.update((d) => {
    const wk = S.ensureWeek(d, ui.week);
    wk.picks[pid] ||= {};
    if (wk.picks[pid][gameId] === side) delete wk.picks[pid][gameId];
    else wk.picks[pid][gameId] = side;
  });
}

/**
 * Set this team's dup priority. `rank` is 1-based; 0 clears it. Your list is
 * capped at your draft position, so choosing a rank inserts at that spot and
 * pushes the rest down, dropping anything past the cap.
 */
function setDupRank(team, rank) {
  const pid = actor();
  if (!pid) return toast("Pick who you are first", { bad: true });
  flashSaved();
  const state = S.getState();
  const dups = SC.resolveDups(state, cfg, ui.week);
  if (dups.lockAt && Date.now() >= dups.lockAt && !commish()) return toast("Dup draft is locked for this week.", { bad: true });
  if (!dups.byTeam[team]) return toast(`${team} isn't a dup this week.`, { bad: true });
  const cap = dups.order.indexOf(pid) + 1;
  const current = (state.weeks?.[ui.week]?.dupPrefs?.[pid] || []).filter((t) => dups.byTeam[t]);
  const without = current.filter((t) => t !== team);
  let next;
  if (!rank) {
    next = without;
  } else {
    const at = Math.min(Math.max(rank, 1), cap) - 1;
    next = [...without.slice(0, at), team, ...without.slice(at)].slice(0, cap);
  }
  // A dog whose game has kicked off stays exactly where it is in your list:
  // not added, not dropped, not moved, not pushed down by an insert above it.
  // Otherwise Saturday's ranking could promote Thursday's winner or bury
  // Thursday's loser -- drafting a result you already watched.
  if (!commish()) {
    const kicked = (t) => { const c = dups.byTeam[t]; return c && SC.hasStarted(c.game); };
    const moved = [...new Set([...current, ...next])].find((t) => kicked(t) && current.indexOf(t) !== next.indexOf(t));
    if (moved) return toast(`${moved} has kicked off. Its place in your list is locked, and so is everything that would move it.`, { bad: true, ms: 6000 });
  }
  S.update((d) => {
    const wk = S.ensureWeek(d, ui.week);
    wk.dupPrefs ||= {};
    // Stored as an empty list, not deleted: a missing key never reached the
    // board, so clearing your last dup used to leave it drafted.
    wk.dupPrefs[pid] = next;
  });
}

function setLms(team) {
  const pid = actor();
  flashSaved();
  if (!pid) return toast("Pick who you are first", { bad: true });
  const state = S.getState();
  const used = SC.lmsUsed(state, cfg, ui.week, pid).find((u) => u.team === team);
  if (used) return toast(`You already used ${team} in week ${used.week} this round.`, { bad: true });
  const g = SC.weekGames(state, ui.week).find((x) => x.home === team || x.away === team);
  if (team && g && SC.pickLocked(g, ui.week, cfg) && !commish()) {
    return toast(SC.hasStarted(g) ? "That game already kicked off." : `Picks closed ${cutoffLabel(ui.week)}.`, { bad: true });
  }
  S.update((d) => {
    const wk = S.ensureWeek(d, ui.week);
    // A clear is stored as an explicit blank. Deleting the key meant the save
    // said nothing about it, so the board kept the old pick and sent it back.
    wk.lms[pid] = team || null;
  });
  closeModal();
}

// ---- rendering ----------------------------------------------------------------
function render() {
  const state = S.getState();
  if (!me()) { app.innerHTML = renderGate(state); return; }
  let body = "";
  if (ui.tab === "week") body = renderWeek(state);
  else if (ui.tab === "standings") body = renderStandings(state);
  else if (ui.tab === "money") body = renderMoney(state);
  else if (ui.tab === "browns") body = renderSideBet(state);
  else body = renderSettings(state);
  app.innerHTML = `${renderTopbar(state)}<main class="page">${staleScript()}${unsavedAlarm()}${body}</main>${renderBottomNav()}`;
  schedulePolling();
}

/**
 * The shared board running older code than this app expects.
 *
 * This mattered enough to put on every tab: an old script does not merge, it
 * replaces -- so one device with a thin copy of the board wipes what everyone
 * else entered, which is how six of Howard's picks became one. It used to be
 * visible only behind the commissioner's "Test the connection" button, which
 * is no use at all when the symptom is picks quietly going missing.
 */
function staleScript() {
  if (!S.scriptStale()) return "";
  return `<div class="alarm">
    <b>The shared board is running old code.</b>
    <span>It reports <code>${esc(S.scriptReported() || "no version at all")}</code>; this app expects <code>${esc(S.EXPECTED_SCRIPT)}</code>.
    Until it is re-deployed, one device can overwrite what somebody else entered.
    ${commish() ? "Apps Script → Deploy → Manage deployments → pencil → New version." : "Tell Kevin."}</span>
  </div>`;
}

/**
 * Say so, loudly, when this device's edits are not on the board. In week 9
 * every save was refused for days and the only sign was a small "Sync off"
 * chip -- so four people made picks that existed only on their own phones.
 * Only shown once a save has actually failed; a save in flight is normal.
 */
let alarmedFor = "";
function unsavedAlarm() {
  const sync = S.getSync();
  const why = S.lastSaveError();
  if (!sync.enabled || !why || !S.hasPending()) { alarmedFor = ""; return ""; }
  // The banner is at the top of the page and a pick is usually made further
  // down, so say it where they are looking too -- once per failure, not per render.
  if (alarmedFor !== why) {
    alarmedFor = why;
    setTimeout(() => toast("That pick did NOT reach the shared board. It is kept on this phone.", { bad: true, ms: 7000 }), 0);
  }
  return `<div class="alarm">
    <b>Your latest picks are NOT on the shared board yet.</b>
    <span>They are safe on this phone and it keeps trying, but nobody else can see them until a save gets through.
    ${commish() ? "" : "Tell Kevin."}<br><span class="mute" style="font-size:12px">${esc(why)}</span></span>
    <div class="toolbar" style="margin-top:8px"><button class="btn btn--px" data-action="resync">${icon("refresh")}Try again</button></div>
  </div>`;
}

const TABS = [
  ["week", "Week", "week"], ["standings", "Standings", "board"], ["money", "Money", "money"],
  ["browns", cfg.sideBet?.label?.split(" ")[0] || "Side bet", "helmet"], ["settings", "Setup", "gear"],
];

function renderTopbar() {
  const sync = S.getSync();
  const saved = Date.now() < savedUntil;
  let syncHtml;
  // "Saved" used to flash on every tap, before the save had even been sent --
  // so through week 9 it said Saved over picks the board was refusing.
  if (sync.enabled && S.lastSaveError() && S.hasPending()) {
    syncHtml = `<span class="sync sync--error" title="${esc(S.lastSaveError())}"><i class="sync__dot"></i>Not saved</span>`;
  } else if (saved) {
    syncHtml = `<span class="sync sync--live" title="Your entry is stored"><i class="sync__dot"></i>Saved</span>`;
  } else if (sync.enabled) {
    const label = sync.state === "live" ? "Synced" : sync.state === "error" ? "Sync off" : "Syncing";
    syncHtml = `<span class="sync sync--${esc(sync.state)}" title="${esc(sync.detail || "Shared board")}"><i class="sync__dot"></i>${label}</span>`;
  } else {
    syncHtml = `<span class="sync" title="Picks are stored in this browser only. Add Supabase in config.js to share one board."><i class="sync__dot"></i>This device</span>`;
  }
  const who = actor();
  return `<header class="topbar">
    <a class="wordmark" href="./"><span class="wordmark__mark"></span><span class="wordmark__text">${esc(cfg.poolName)}</span><span class="wordmark__season">${cfg.season}</span></a>
    <nav class="tabs" role="tablist">${TABS.map(([id, label]) => `<button class="tab" role="tab" aria-selected="${ui.tab === id}" data-action="tab" data-tab="${id}">${esc(label)}</button>`).join("")}</nav>
    <div class="topbar__right">${syncHtml}
      <button class="me" data-action="whoami" title="Switch player">${avatar(who)}<span class="me__label">${commish() && who !== me() ? "Picking as" : "You"}</span><span>${esc(nameOf(who))}</span></button>
    </div></header>`;
}

function renderBottomNav() {
  return `<nav class="bottomnav"><div class="bottomnav__inner">${TABS.map(([id, label, ic]) => `<button class="tab" aria-selected="${ui.tab === id}" data-action="tab" data-tab="${id}">${icon(ic)}<span>${esc(label)}</span></button>`).join("")}</div></nav>`;
}

function renderGate(state) {
  return `<div class="gate"><div class="gate__box">
    <h1 class="gate__title"><small>${esc(cfg.poolName)} · ${cfg.season}</small>Pick'em</h1>
    <div class="gate__prompt">▶ Who's playing?</div>
    <div class="gate__who">${state.players.map((p) => `<button class="who" style="--c:${esc(p.color)}" data-action="me" data-id="${esc(p.id)}">${avatar(p.id, "avatar--xl")}<b>${esc(p.name)}</b><small>${esc(p.short || "")}</small></button>`).join("")}</div>
    <p class="mute" style="font-size:13px;max-width:44ch">Honor system, same as the sheet. Your choice sticks on this device.</p>
  </div></div>`;
}

// ---- week view ----------------------------------------------------------------
function renderWeekStrip(state) {
  const now = currentWeek();
  return `<div class="weekstrip" role="tablist">${Array.from({ length: cfg.weeks }, (_, i) => i + 1).map((w) => {
    const games = SC.weekGames(state, w);
    const live = games.some((g) => g.status === "in");
    const done = games.length && games.every(SC.isFinal);
    const cls = ["wk", live ? "wk--live" : done ? "wk--done" : "", w === now ? "wk--now" : ""].join(" ");
    return `<button class="${cls}" role="tab" aria-selected="${ui.week === w}" data-action="week" data-week="${w}" aria-label="Week ${w}">${w}</button>`;
  }).join("")}</div>`;
}

function renderWeek(state) {
  const week = ui.week;
  const wk = state.weeks?.[week] || {};
  const games = wk.games || [];
  const tally = SC.weekTally(state, week, cfg);
  const dups = SC.resolveDups(state, cfg, week);
  const finals = games.filter(SC.isFinal).length;
  const live = games.filter((g) => g.status === "in").length;
  const complete = SC.weekComplete(state, week);
  const led = SC.ledger(state, cfg);
  const wrow = led.weekly.rows[week];
  const lrow = led.lms.rows[week];
  const best = Math.max(0, ...state.players.map((p) => tally[p.id].points));
  const linesFrozen = SC.linesLocked(state, week, cfg);
  const lockAt = SC.lineLockAt(week, cfg);
  const lockLabel = lockAt && !linesFrozen ? lockLabelFor(week) : "";
  const anyPicks = state.players.some((p) => tally[p.id].picks);

  // Where each player stands this week. Standard competition ranking, so a tie
  // shares a place and the next one down skips: 1, 2, 2, 4.
  const byPoints = [...state.players].sort((a2, b2) => tally[b2.id].points - tally[a2.id].points);
  const place = {};
  byPoints.forEach((p, i) => {
    const prev = byPoints[i - 1];
    place[p.id] = prev && tally[prev.id].points === tally[p.id].points ? place[prev.id] : i + 1;
  });

  const tiles = state.players.map((p) => {
    const t = tally[p.id];
    const pos = dups.order.indexOf(p.id) + 1;
    const lead = anyPicks && t.points === best && t.picks > 0 && state.players.filter((q) => tally[q.id].points === best).length === 1;
    // This badge used to be the dup draft seat, labelled nowhere but a tooltip.
    // Next to a big score a bare ordinal reads as the standings, so Howard led
    // the week on 13.5 and his card said "4th". It is the standings now, and
    // the draft seat has moved down to the dup line where it belongs.
    return `<div class="tile ${lead ? "tile--lead" : ""}" style="--c:${esc(p.color)}">
      <div class="tile__name">${avatar(p.id)}<span>${esc(p.name)}</span>${finals && t.picks
        ? `<span class="tile__pos" title="${esc(p.name)} is ${ordinal(place[p.id])} this week">${ordinal(place[p.id])}</span>` : ""}</div>
      <div class="tile__big">${t.picks ? fmtPts(t.points) : "—"}<small>${t.w}-${t.l}</small></div>
      <div class="tile__sub"><span>${t.picks}/${games.length} picked</span>${dups.candidates.length
        ? `<span title="Dup draft seat ${pos} this week">Dup #${pos}${t.dup ? ` · <b>${esc(t.dup)}</b>` : ""}</span>` : ""}</div>
    </div>`;
  }).join("");

  let weeklyTxt;
  if (!games.length) weeklyTxt = "Pull the slate to open the week.";
  else if (complete && wrow) {
    weeklyTxt = wrow.winners.length && !wrow.rolled
      ? `<b>${wrow.winners.map(nameOf).join(" & ")}</b> ${wrow.winners.length > 1 ? "split" : "takes"} it with ${fmtPts(best)}.`
      : `Tie at ${fmtPts(best)} between ${wrow.winners.map(nameOf).join(", ")}. Pot rolls to week ${week + 1}.`;
  } else if (anyPicks && finals) {
    const leaders = state.players.filter((p) => tally[p.id].points === best && tally[p.id].picks);
    const shortOf = (p) => esc(p.short || p.name.slice(0, 2).toUpperCase());
    weeklyTxt = leaders.length === 1
      ? `<b>${shortOf(leaders[0])}</b> leads with ${fmtPts(best)}. ${games.length - finals} to play.`
      : `${leaders.map(shortOf).join(" & ")} tied at ${fmtPts(best)}. ${games.length - finals} to play.`;
  } else weeklyTxt = `Best score takes it. Any tie at the top rolls the whole pot${week === cfg.weeks ? ", except in the last week, which splits" : " into next week"}.`;

  const lmsAlive = lrow ? lrow.aliveEntering : state.players.map((p) => p.id);
  const lmsTxt = lrow
    ? (lrow.complete && lrow.ended
      ? `Round ${lrow.round} paid: ${Object.entries(lrow.payouts).map(([id, amt]) => `<b>${esc(player(id)?.short || nameOf(id))}</b> ${SC.money(amt)}`).join(", ")}.`
      : `Round ${lrow.round} · weeks ${lrow.roundStart}–${lrow.roundEnd} · <b>${lmsAlive.length}</b> still standing${lrow.complete ? ` · ${lrow.eliminated.length} out this week` : ""}.`)
    : `Pick a team to lose. ${SC.money(cfg.lmsPerPlayer ?? 1)} each every week, in or out.`;

  return `${renderWeekStrip(state)}
  <section class="field">
    <div>
      <h1 class="hero__title"><small>${esc(cfg.poolName)} · ${cfg.season}</small>Week ${String(week).padStart(2, "0")}</h1>
      <div class="hero__meta">
        ${games.length ? `<span>${esc(fmtRange(games))}</span><span><span class="num">${games.length}</span> games</span>` : `<span>No slate yet</span>`}
        ${finals ? `<span><span class="num">${finals}</span> final</span>` : ""}
        ${live ? `<span class="livepill">${live} live</span>` : ""}
        ${linesFrozen ? `<span>Lines locked</span>` : lockLabel ? `<span>Lines lock ${esc(lockLabel)}</span>` : ""}
      </div>
    </div>
    <div class="tiles">${tiles}</div>
  </section>

  <div class="pots">
    <div class="pot"><div class="pot__amt">${SC.money(wrow ? wrow.total : cfg.weeklyPot)}<small>weekly pot${wrow?.carry ? ` · ${SC.money(wrow.carry)} rolled in` : ""}</small></div><div class="pot__txt"><span class="pot__k">Weekly</span>${weeklyTxt}</div></div>
    <div class="pot"><div class="pot__amt">${SC.money(lrow ? lrow.pot : SC.lmsWeekly(state, cfg))}<small>LMS pot</small></div><div class="pot__txt"><span class="pot__k">Last man standing</span>${lmsTxt}</div></div>
  </div>

  <div class="toolbar">
    <button class="btn btn--px" data-action="refresh" ${ui.busy ? "disabled" : ""}>${icon("refresh", ui.busy ? "spin" : "")}${games.length ? "Refresh scores" : "Pull slate"}</button>
  </div>


  <section class="section">
    <div class="section__head"><h2 class="section__title">The slate</h2><span class="section__sub">${games.length && SC.pickLocked({}, week, cfg) ? "Picks are closed for this week." : ""}</span></div>
    ${games.length ? renderDupBar(state, week, dups, tally) + renderSlate(state, week, games, tally, dups) : renderEmptySlate()}
  </section>

  ${games.length ? renderLms(state, week, lrow, games, led.lms) + renderBrown(state, week) : ""}`;
}

/** When this week's lines freeze, in the pool's zone -- not the phone's. */
function lockLabelFor(week) {
  const at = SC.lineLockAt(week, cfg);
  if (at == null) return "";
  return new Date(at).toLocaleString(undefined, {
    timeZone: cfg.timeZone || "America/Los_Angeles",
    weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
}

/** The week's pick deadline, in the pool's zone, e.g. "Sun 10:00 AM PDT". */
function cutoffLabel(week) {
  const at = SC.pickCutoffAt(week, cfg);
  if (at == null) return "at the deadline";
  return new Date(at).toLocaleString(undefined, {
    timeZone: cfg.timeZone || "America/Los_Angeles",
    weekday: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
}

function fmtPts(n) { return Number.isInteger(n) ? String(n) : n.toFixed(1); }

function renderEmptySlate() {
  // An empty board and a failed sync look identical, and on a Home Screen app
  // -- which starts with its own empty storage and has to fetch everything --
  // that is the difference between "nobody has pulled week 3 yet" and "this
  // device cannot reach the pool". Say which.
  const sync = S.getSync();
  if (sync.enabled && sync.state !== "live") {
    const bad = sync.state === "error";
    return `<div class="empty"><h3>${bad ? "Can't reach the shared board" : "Getting the board…"}</h3>
      <p>${bad
        ? `This device has its own storage, so everything comes from the pool's board — and that read failed. Nothing is lost; it is all still on the board.${sync.detail ? ` <br><span class="mute" style="font-size:12px">${esc(sync.detail)}</span>` : ""}`
        : "Reading everyone's picks. This is a fresh install, so it starts with nothing until that lands."}</p>
      <div class="toolbar" style="justify-content:center">
        <button class="btn btn--primary btn--px" data-action="resync">${icon("refresh", bad ? "" : "spin")}Try again</button>
        <button class="btn btn--px" data-action="tab" data-tab="settings">Setup</button>
      </div></div>`;
  }
  return `<div class="empty"><h3>No games loaded</h3><p>Pull this week's schedule and lines. ESPN provides the games and scores; the book provides the spreads that set the dup dogs.</p>
    <button class="btn btn--primary btn--px" data-action="refresh" ${ui.busy ? "disabled" : ""}>${icon("refresh", ui.busy ? "spin" : "")}Pull week ${ui.week}</button></div>`;
}

// ---- the slate --------------------------------------------------------------
// The sheet's shape, because it was the right shape: Fav | Spr | Dog reading
// across, all four players' picks beside it, and the dup priority picker on the
// same line. One row per game, no second screen, no horizontal scroll.

/** Favorite and dog sides of a game. Pick'em games have no favorite. */
function sides(g) {
  const fav = SC.favorite(g);
  if (!fav) return { favSide: "away", dogSide: "home", pk: true };
  return { favSide: fav, dogSide: fav === "home" ? "away" : "home", pk: false };
}
const abbrOf = (g, side) => (side === "home" ? g.home : g.away);

/** A slim header: your draft slot, and who holds which dup. */
function renderDupBar(state, week, dups, tally) {
  const pid = actor();
  const pos = dups.order.indexOf(pid) + 1;
  const locked = dups.lockAt && Date.now() >= dups.lockAt;
  const mine = dups.assigned[pid];
  const held = dups.order.map((id) => {
    const team = dups.assigned[id];
    const grade = team ? tally[id]?.dupGrade : null;
    // Nothing ranked and ranked-but-missed-out are not the same thing, and an
    // em dash said both. A blank seat is the one worth chasing before Sunday.
    const none = !(dups.prefs[id] || []).length;
    const cls = ["dupchip", team ? "" : "dupchip--none", none ? "dupchip--unranked" : "",
                 grade ? `dupchip--${grade}` : "", id === pid ? "dupchip--me" : ""].join(" ");
    const ordered = (dups.prefs[id] || []).map((t, i) => `${i + 1}. ${t}`).join(" · ");
    const tip = `${nameOf(id)}${ordered ? ` — ranked ${ordered}` : " — nothing ranked"}`;
    return `<span class="${cls}" style="--c:${esc(player(id)?.color)}" title="${esc(tip)}">
      ${avatar(id)}<b>${team ? esc(team) : none ? "none" : "—"}</b></span>`;
  }).join("");
  // Your seat, and then in plain words where your dup actually stands. The row
  // of chips says who holds what, but only if you know how to read it -- and
  // "did not reflect your dup" turned out to be unanswerable from this screen:
  // holding it, losing it to someone ahead of you, and never having ranked at
  // all were three different things that all looked the same.
  let note = "";
  if (pid && dups.candidates.length) {
    const ranked = dups.prefs[pid] || [];
    let said;
    if (mine) {
      said = `<b>${esc(mine)}</b> is yours.`;
    } else if (ranked.length) {
      // you ranked, but everything you ranked went to someone picking earlier
      const held = (t) => nameOf(dups.byOwner[t]) || "nobody";
      said = ranked.length === 1
        ? `You ranked ${esc(ranked[0])}, but ${esc(held(ranked[0]))} has it. No dup this week.`
        : `You ranked ${esc(listOf(ranked))}, all taken (${esc(ranked.map((t) => `${t} to ${held(t)}`).join(", "))}). No dup this week.`;
    } else if (locked) {
      said = "You didn't rank a dup this week.";
    } else {
      said = "You haven't ranked a dup yet — tap a number in the Dup column.";
    }
    note = `Dup #${pos} · ${said}`;
  }
  return `<div class="dupbar">
    <div class="dupbar__note">${note}</div>
    <div class="dupbar__held">${held}</div>
  </div>`;
}

function renderSlate(state, week, games, tally, dups) {
  const pid = actor();
  const myColor = player(pid)?.color || "var(--accent)";
  const pos = dups.order.indexOf(pid) + 1;
  const dupLocked = Boolean(dups.lockAt && Date.now() >= dups.lockAt && !commish());
  const myPrefs = dups.prefs[pid] || [];

  const head = `<div class="grow grow--head" role="row">
    <span>Fav</span><span class="ctr">Spr</span><span>Dog</span>
    ${state.players.map((p) => `<span class="ctr pname" style="--c:${esc(p.color)}" title="${esc(p.name)}">${esc(p.short || p.name.slice(0, 2))}</span>`).join("")}
    <span class="ctr">Dup</span>${commish() ? `<span></span>` : ""}
  </div>`;

  let lastSlot = null;
  const rows = [];
  for (const g of games) {
    const slot = `${dayKey(g.kickoff)}|${fmtKick(g.kickoff)}`;
    if (slot !== lastSlot) {
      rows.push(`<div class="slate__slot">${g.kickoff ? esc(fmtKick(g.kickoff)) : "TBD"}${g.broadcast ? ` <i>${esc(g.broadcast)}</i>` : ""}</div>`);
      lastSlot = slot;
    }
    rows.push(renderRow(state, g, tally, dups, pid, myColor, { pos, dupLocked, myPrefs, week }));
  }
  return `<div class="slate ${commish() ? "slate--commish" : ""}" role="table">${head}${rows.join("")}</div>`;
}

function renderRow(state, g, tally, dups, pid, myColor, ctx) {
  const { favSide, dogSide, pk } = sides(g);
  const favAbbr = abbrOf(g, favSide);
  const dogAbbr = abbrOf(g, dogSide);
  const started = SC.hasStarted(g);
  const shut = SC.pickLocked(g, ctx.week, cfg);
  const final = SC.isFinal(g);
  const live = g.status === "in";
  const winner = SC.straightUpWinner(g);
  const wonSide = !final || winner === "tie" || !winner ? null : winner === g.home ? "home" : "away";

  const mySide = pid ? tally[pid]?.sides[g.id] : null;
  const mySource = pid ? tally[pid]?.sources[g.id] : null;
  // Nobody may take a team that someone drafted as a dup, so a dupped game is
  // settled for the whole table: the owner holds the dog, everyone else the
  // favorite, and there is nothing left to tap.
  const dupOwner = dups.byOwner[dogAbbr] || null;
  const canPick = pid && (!shut || commish()) && !dupOwner;

  const teamCell = (side, abbr, isDog) => {
    const cls = [
      "cell", "cell--team", isDog ? "cell--dog" : "cell--fav",
      mySide === side ? "cell--mine" : "",
      final && winner && winner !== abbr && winner !== "tie" ? "cell--lost" : "",
      wonSide === side ? "cell--won" : "",
    ].join(" ");
    const prefix = isDog ? (side === "home" ? "@" : "vs") : "";
    return `<button class="${cls}" data-action="pick" data-game="${esc(g.id)}" data-side="${side}"
      ${canPick ? "" : "disabled"} aria-pressed="${mySide === side}"
      title="${esc(teamName(abbr))}${dupOwner ? ` · ${esc(dogAbbr)} is ${esc(nameOf(dupOwner))}'s dup, so this game is set` : started ? "" : ` · ${esc(fmtKick(g.kickoff))}`}">
      ${prefix ? `<i>${prefix}</i>` : ""}<span class="cell__abbr">${esc(abbr)}</span>
      <span class="cell__name">${esc(teamName(abbr))}</span>
    </button>`;
  };

  // One middle column: the line before kickoff, the score over the line after,
  // always read favourite-first so it lines up with the columns either side.
  const sprText = g.spread == null ? "\u2014" : pk ? "PK" : `-${fmtPts(Math.abs(g.spread))}`;
  const favIsAway = favSide === "away";
  const scoreText = started && g.awayScore != null && g.homeScore != null
    ? (favIsAway ? `${g.awayScore}-${g.homeScore}` : `${g.homeScore}-${g.awayScore}`)
    : null;
  const midInner = scoreText
    ? `<b>${esc(scoreText)}</b><i>${esc(sprText)}</i>`
    : `<b class="mid__line">${esc(sprText)}</b>`;
  const midTitle = `${esc(SC.lineText(g))}${g.book ? ` \u00b7 ${esc(g.book)}` : ""}${live ? ` \u00b7 ${esc(g.clock || "live")}` : final ? " \u00b7 final" : ""}`;
  const spr = commish()
    ? `<button class="cell cell--mid" data-action="edit-line" data-game="${esc(g.id)}" title="${midTitle} \u2014 tap to edit">${midInner}</button>`
    : `<span class="cell cell--mid" title="${midTitle}">${midInner}</span>`;

  const picks = state.players.map((p) => {
    const t = tally[p.id];
    const side = t.sides[g.id];
    const grade = t.grades[g.id];
    const src = t.sources[g.id];
    const isDup = src === "dup";
    const auto = t.auto[g.id];
    // A dup reads as the team, marked D. The draft has handed it over, so it is
    // a pick now rather than a preference; which choice it was is in the title.
    const rank = isDup ? (dups.prefs[p.id] || []).indexOf(dogAbbr) + 1 : 0;
    const cls = ["cell", "cell--pick", grade ? `is-${grade}` : "", isDup ? "cell--isdup" : "",
                 isDup ? "cell--dupset" : "",
                 auto ? "cell--auto" : "", p.id === pid ? "cell--self" : ""].join(" ");
    const why = isDup ? ` — their dup${rank ? `, pick #${rank}` : ""}`
      : src === "locked" ? ` — on the favorite: ${esc(auto)} is a dup, so it is off limits`
      : src === "default" ? ` — the favorite by default, they ranked ${esc(auto)} and nobody got it`
      : "";
    const title = `${esc(p.name)}${side ? `: ${esc(abbrOf(g, side))}${why}` : " — no pick"}`;
    const face = !side ? "·" : esc(abbrOf(g, side));
    return `<span class="${cls}" style="--c:${esc(p.color)}" title="${title}">${face}</span>`;
  }).join("");

  // The dup picker lives in the row. Only the week's eligible underdogs get one.
  const cand = dups.byTeam[dogAbbr];
  let dup;
  if (!cand) {
    dup = `<span class="cell cell--dup cell--dup-off">—</span>`;
  } else {
    const rank = ctx.myPrefs.indexOf(dogAbbr) + 1;   // 0 when unranked
    const owner = Object.entries(dups.assigned).find(([, t]) => t === dogAbbr)?.[0];
    const disabled = ctx.dupLocked || !pid || (started && !commish());
    const opts = [`<option value="0"${rank ? "" : " selected"}>—</option>`]
      .concat(Array.from({ length: ctx.pos }, (_, i) => i + 1).map((n) =>
        `<option value="${n}"${n === rank ? " selected" : ""}>${n}</option>`))
      .join("");
    const heldByOther = owner && owner !== pid;
    // This column is yours: it holds your ranking of this dog and nothing else.
    // Everyone else's choices now read across the row, as a number in their own
    // column, so there is nothing to duplicate here.
    const ranked = state.players
      .map((p) => ({ p, n: (dups.prefs[p.id] || []).indexOf(dogAbbr) + 1 }))
      .filter((r) => r.n > 0)
      .sort((a, b) => dups.order.indexOf(a.p.id) - dups.order.indexOf(b.p.id));
    dup = `<span class="cell cell--dup ${rank ? "cell--dup-on" : ""} ${owner ? "cell--dup-taken" : ""}"
      style="--c:${owner ? esc(player(owner)?.color) : "var(--accent-lift)"}"
      title="${esc(dogAbbr)} +${fmtPts(cand.points)} dup${owner ? ` — ${esc(nameOf(owner))} has it` : ""}${ranked.length ? ` · ranked by ${ranked.map((r) => `${r.p.short || r.p.name} #${r.n}`).join(", ")}` : ""}">
      ${heldByOther && !rank ? `<span class="cell__owner">${esc(player(owner)?.short || nameOf(owner).slice(0, 2))}</span>` : ""}
      <select data-action="dup-rank" data-team="${esc(dogAbbr)}" ${disabled ? "disabled" : ""} aria-label="Dup priority for ${esc(dogAbbr)}">${opts}</select>
    </span>`;
  }

  const menu = commish() ? `<button class="cell cell--menu" data-action="row-menu" data-game="${esc(g.id)}" aria-label="Game options">${icon("edit")}</button>` : "";
  const cls = ["grow", live ? "grow--live" : "", final ? "grow--final" : "",
               mySource === "dup" ? "grow--mydup" : "", dupOwner ? "grow--dupped" : ""].join(" ");
  return `<div class="${cls}" style="--me-c:${esc(myColor)}" role="row" data-row="${esc(g.id)}">
    ${teamCell(favSide, favAbbr, false)}${spr}${teamCell(dogSide, dogAbbr, true)}${picks}${dup}${menu}
  </div>`;
}

/** Brown of the week: one Cleveland player, scored on their game. */
function renderBrown(state, week) {
  const cfg2 = cfg.brownOfWeek;
  if (!cfg2) return "";
  const pid = actor();
  const team = cfg.sideBet?.team || "CLE";
  const game = BR.brownsGame(state, week, team);
  const wk = state.weeks?.[week] || {};
  const picks = wk.brown || {};
  const stats = wk.brownStats || {};
  const bye = SC.brownBye(state, cfg, week);
  const locked = Boolean(game && SC.hasStarted(game));
  const live = Boolean(game && game.status === "in");
  const done = Boolean(game && SC.isFinal(game));
  const { round, start, end } = SC.brownRound(week, cfg);
  const bow = SC.brownOfWeek(state, cfg);
  const row = bow.rows[week];

  const roster = state.brownsRoster || [];
  const nameOfPlayer = (id) => roster.find((r) => r.id === id)?.name || id;

  const rows = state.players.map((p) => {
    // On a bye there is nothing to pick, for anyone -- the commissioner too.
    const who = bye ? null : picks[p.id];
    const line = who ? stats[who] : null;
    const pts = line ? SC.scoreBrownLine(line, cfg).total : null;
    const won = row?.payouts?.[p.id];
    const canEdit = !bye && p.id === pid && (!locked || commish());
    return `<div class="lmsrow" style="--c:${esc(p.color)}">${avatar(p.id, "avatar--lg")}
      <button class="lmsrow__pick" data-action="brown-open" ${canEdit ? "" : "disabled"}>
        <div><div class="lmsrow__team">${who ? esc(nameOfPlayer(who)) : esc(p.name)}</div>
        <div class="lmsrow__sub">${who
          ? (pts != null ? `${fmtPts(pts)} point${pts === 1 ? "" : "s"}${live ? " · live" : ""}` : done ? "box score coming" : locked ? "playing" : "locked in")
          : bye ? "Bye week" : (canEdit ? "Tap to choose" : "No pick")}</div></div>
      </button>
      <div style="display:grid;gap:4px;justify-items:end">${won ? `<span class="badge badge--money">${SC.money(won)}</span>` : row?.leaders?.includes(p.id) ? `<span class="badge badge--win">${row.settled ? "Best" : "Leading"}</span>` : ""}</div>
    </div>`;
  }).join("");

  const dry = (live || done) && !Object.keys(stats).length;
  const when = bye ? `The ${esc(teamName(team))} are on a bye this week, so there is no pick. Everyone's ${SC.money(SC.brownWeekly(state, cfg))} still goes in and rides on to the next ${esc(teamName(team))} game, which pays double.`
    : (row?.fromBye?.length ? `Double pot: week ${row.fromBye.join(" and ")} was a bye, so its money is on this one. ` : "")
      + (row?.fromSplit?.length ? `Includes ${row.fromSplit.map((s) => `${SC.money(s.amount)} that would not split in week ${s.week}`).join(" and ")}. ` : "")
      + (row?.leftover ? `Split ${row.winners.length} ways at ${SC.money(row.payouts[row.winners[0]])} each; the ${SC.money(row.leftover)} that would not split rolls on to the next Browns game. ` : "") + (!game ? "No Browns game this week."
    : dry ? `${done ? "Final" : "Live"} — no box score yet. It is read from ESPN every time this opens; if it stays empty tell Kevin.`
    : live ? `Live${game.clock ? ` — ${esc(game.clock)}` : ""}; points update as they play.`
    : done ? "Final."
    : locked ? "Locked — they have kicked off."
    : `Locks at ${esc(fmtKick(game.kickoff))}.`);

  // Who took the week, said plainly, once the game is over. The row counts as
  // "settled" the moment the first stat lands -- which is mid-game, when the
  // lead means nothing yet -- so this waits for the game itself to be final.
  const won = done && row?.settled && row.winners.length ? `<div class="brownwon">
    <span class="brownwon__k">${row.winners.length > 1 ? "Split" : "Winner"}</span>
    <div class="brownwon__who">${row.winners.map((id) => {
      const s = row.picks[id];
      return `<span class="brownwon__one">${avatar(id)}<b>${esc(nameOf(id))}</b>
        <em>${esc(nameOfPlayer(s.who))} · ${fmtPts(s.points)} pt${s.points === 1 ? "" : "s"}</em>
        ${row.payouts[id] ? `<span class="badge badge--money">${SC.money(row.payouts[id])}</span>` : ""}</span>`;
    }).join("")}</div></div>` : "";

  return `<section class="section${live ? " section--live" : ""}">
    <div class="section__head"><h2 class="section__title">Brown of the week · ${SC.money(row && !bye ? row.pot : SC.brownWeekly(state, cfg))}${row?.fromBye?.length ? ` <span class="badge badge--money">Double</span>` : ""}${live ? ` <span class="badge badge--live">Live</span>` : ""}</h2>
      <span class="section__sub">One ${esc(teamName(team))} player — ${esc(listOf(draftPositions(), "or"))}, never a quarterback — and the best score takes the pot; a tie splits it. Round ${round} · weeks ${start}–${end}: a player you have used is spent until it resets. ${when}</span></div>
    ${dry && commish() && brownShape.get(week) ? `<div class="commish" style="margin:0 0 10px">
      <span class="commish__k">Commissioner</span>
      <p>ESPN answered, but nothing in it scored. It sent: <code>${esc(brownShape.get(week))}</code></p></div>` : ""}
    ${won}
    <div class="lms">${rows}</div>
  </section>`;
}

/** Why this player is out, looking back through the block. */
function wentOut(lms, week, pid) {
  const row = lms?.rows?.[week];
  if (!row) return "";
  const WHY = { busted: "their team won", nopick: "no pick", nogame: "team wasn't playing", reused: "already used" };
  for (let w = row.roundStart; w < week; w++) {
    const r = lms.rows[w];
    if (!r?.complete || r.rolled) continue;
    const why = WHY[r.results?.[pid]];
    if (why && r.eliminated.includes(pid)) return `${why}, week ${w}`;
  }
  return "";
}

function renderLms(state, week, lrow, games, lms) {
  const pid = actor();
  const picks = state.weeks[week]?.lms || {};
  const rows = state.players.map((p) => {
    const team = picks[p.id];
    const res = lrow?.results[p.id] || "pending";
    const out = res === "out";
    const g = team ? games.find((x) => x.home === team || x.away === team) : null;
    // Two different questions now, and the row asks both: `started` decides
    // whether to show a score or a kickoff time, `shut` whether the pick can
    // still be changed. Since the cutoff, a game can be shut without having
    // started.
    const started = g ? SC.hasStarted(g) : false;
    const shut = g ? SC.pickLocked(g, week, cfg) : SC.pickLocked({}, week, cfg);
    const canEdit = p.id === pid && !out && (!shut || commish());
    const badge = out ? `<span class="badge">Out</span>`
      : res === "safe" ? `<span class="badge badge--win">Safe</span>`
      : res === "busted" ? `<span class="badge badge--loss">Busted</span>`
      : res === "nopick" ? `<span class="badge badge--loss">No pick</span>`
      : res === "nogame" ? `<span class="badge badge--loss">Not playing</span>`
      : res === "reused" ? `<span class="badge badge--loss">Already used</span>`
      : team ? `<span class="badge">${g && g.status === "in" ? "Live" : "Locked in"}</span>` : `<span class="badge">Needs a pick</span>`;
    const pay = lrow?.payouts?.[p.id] ? `<span class="badge badge--money">${SC.money(lrow.payouts[p.id])}</span>` : "";
    // A bare "Out" invites the question, so the row answers it: which week it
    // was and what happened. It is also the receipt when somebody is sure they
    // should still be in.
    const sub = out ? (wentOut(lms, week, p.id) || "out for this block")
      : g ? `${g.home === team ? `vs ${g.away}` : `@ ${g.home}`} · ${started && g.homeScore != null ? `${g.awayScore}-${g.homeScore}` : fmtKick(g.kickoff)}`
      : team ? "Not on this week's slate" : (canEdit ? "Tap to choose" : "");
    return `<div class="lmsrow ${out ? "lmsrow--out" : ""}" style="--c:${esc(p.color)}">${avatar(p.id, "avatar--lg")}
      <button class="lmsrow__pick" data-action="lms-open" ${canEdit ? "" : "disabled"}>${team ? `<img ${logoAttrs(team)}>` : ""}<div><div class="lmsrow__team">${team ? `${esc(team)} <span>to lose</span>` : esc(p.name)}</div><div class="lmsrow__sub">${esc(sub)}</div></div></button>
      <div style="display:grid;gap:4px;justify-items:end">${badge}${pay}</div></div>`;
  }).join("");
  return `<section class="section">
    <div class="section__head"><h2 class="section__title">Last man standing</h2><span class="section__sub">Round ${lrow?.round || 1} · weeks ${lrow?.roundStart || 1}–${lrow?.roundEnd || cfg.lmsRoundWeeks} · pot ${SC.money(lrow?.pot ?? SC.lmsWeekly(state, cfg))}</span></div>
    <div class="lms">${rows}</div>
  </section>`;
}

// ---- standings ----------------------------------------------------------------
function renderStandings(state) {
  const led = SC.ledger(state, cfg);
  const rec = SC.seasonRecords(state, cfg);
  const weeksPlayed = Object.keys(state.weeks || {}).map(Number).filter((w) => SC.weekGames(state, w).length);
  const ranked = [...state.players].sort((a, b) => led.totals[b.id].won - led.totals[a.id].won || rec[b.id].points - rec[a.id].points || rec[b.id].w - rec[a.id].w);
  const bestByWeek = {};
  for (const w of weeksPlayed) bestByWeek[w] = Math.max(...state.players.map((p) => rec[p.id].byWeek[w] ?? -Infinity));
  const maxPts = Math.max(1, ...state.players.flatMap((p) => Object.values(rec[p.id].byWeek).filter((v) => v != null)));

  const rows = ranked.map((p, i) => {
    const r = rec[p.id], t = led.totals[p.id];
    const pct = r.w + r.l ? (r.w / (r.w + r.l) * 100).toFixed(0) : "—";
    const spark = Array.from({ length: cfg.weeks }, (_, k) => k + 1).map((w) => {
      const v = r.byWeek[w];
      if (v == null) return `<i class="spark--none" title="Week ${w}"></i>`;
      const h = Math.max(6, Math.round((Math.max(v, 0) / maxPts) * 100));
      return `<i style="height:${h}%" class="${v === bestByWeek[w] ? "spark--best" : ""}" title="Week ${w}: ${fmtPts(v)}"></i>`;
    }).join("");
    return `<div class="row ${i === 0 && t.won > 0 ? "row--lead" : ""}" style="--c:${esc(p.color)}">
      <div class="row__rank">${i + 1}</div>${avatar(p.id, "avatar--lg")}
      <div class="row__name">${esc(p.name)}<small>${r.w}-${r.l} · ${pct}%</small></div>
      <div class="stat stat--money"><div class="stat__v money">${SC.money(t.won)}</div><div class="stat__k">Won</div></div>
      <div class="stat"><div class="stat__v">${fmtPts(r.points)}</div><div class="stat__k">Points</div></div>
      <div class="stat stat--wide"><div class="stat__v">${t.weeklyWins}</div><div class="stat__k">Weeks</div></div>
      <div class="stat stat--wide"><div class="stat__v">${SC.money(t.lmsWon)}</div><div class="stat__k">LMS</div></div>
      <div class="spark">${spark}</div>
    </div>`;
  }).join("");

  const sheet = `<div class="grid"><table class="sheet"><thead><tr><th>Wk</th>${state.players.map((p) => `<th class="pname" style="--c:${esc(p.color)}">${esc(p.short || p.name)}</th>`).join("")}<th>Dups</th></tr></thead><tbody>
    ${Array.from({ length: cfg.weeks }, (_, k) => k + 1).map((w) => {
      const tally = state.weeks?.[w] ? SC.weekTally(state, w, cfg) : null;
      const dupTxt = tally ? state.players.map((p) => tally[p.id].dup ? `${esc(p.short || p.name)} ${esc(tally[p.id].dup)}${tally[p.id].dupGrade === "win" ? " ✓" : tally[p.id].dupGrade === "loss" ? " ✗" : ""}` : null).filter(Boolean).join(" · ") : "";
      return `<tr><td>${w}</td>${state.players.map((p) => {
        const v = rec[p.id].byWeek[w];
        const cls = v == null ? "dim" : v === bestByWeek[w] && state.players.filter((q) => rec[q.id].byWeek[w] === v).length === 1 ? "best" : "";
        return `<td class="${cls}">${v == null ? "·" : fmtPts(v)}</td>`;
      }).join("")}<td class="dim" style="text-align:left;font-size:11px">${dupTxt}</td></tr>`;
    }).join("")}
  </tbody><tfoot><tr><td>Total</td>${state.players.map((p) => `<td>${fmtPts(rec[p.id].points)}</td>`).join("")}<td></td></tr></tfoot></table></div>`;

  return `<section class="section" style="margin-top:6px"><div class="section__head"><h2 class="section__title">Standings</h2><span class="section__sub">Ranked by money, then points.</span></div><div class="board">${rows}</div></section>
  <section class="section"><div class="section__head"><h2 class="section__title">Last man standing</h2><span class="section__sub">${SC.money(cfg.lmsPerPlayer ?? 1)} each every week, in or out · last one standing takes the pot, and a new round starts the next week · a round that reaches ${cfg.lmsRoundWeeks} weeks splits among whoever is left</span></div>
    ${renderLmsTracker(state, led)}</section>
  <section class="section"><div class="section__head"><h2 class="section__title">Week by week</h2><span class="section__sub">Points per week. Bold is the week's outright winner.</span></div>${sheet}</section>`;
}

// ---- money --------------------------------------------------------------------
/**
 * Weeks that are over but have not finished.
 *
 * Nothing settles until every game in a week is final: not the weekly pot, not
 * LMS, not the end-of-block split. One game stuck on "in" since Sunday holds
 * the whole week open, and the only sign of it was the word "open" in a table
 * and nobody's money moving. A week still being played is not stuck -- the test
 * is that every game has kicked off and some still has no result.
 */
function stuckWeeks(state) {
  const out = [];
  for (let w = 1; w <= cfg.weeks; w++) {
    const games = state.weeks?.[w]?.games || [];
    if (!games.length || !games.every((g) => SC.hasStarted(g))) continue;
    const open = games.filter((g) => !SC.isFinal(g));
    if (open.length) out.push({ week: w, open });
  }
  return out;
}

function renderStuck(state) {
  const stuck = stuckWeeks(state);
  if (!stuck.length) return "";
  const rows = stuck.map(({ week, open }) => `<div class="stuck__row">
    <div><b>Week ${week}</b> <span>${open.map((g) => esc(g.id)).join(", ")} ${open.length === 1 ? "has" : "have"} no final score</span></div>
    <button class="btn btn--sm btn--px" data-action="chase" data-week="${week}">${icon("refresh")}Finish week ${week}</button>
  </div>`).join("");
  return `<section class="section" style="margin-top:6px"><div class="alarm">
    <b>${stuck.length === 1 ? "A week has" : `${stuck.length} weeks have`} not settled.</b>
    <span>Every game has to be final before a week pays anything: the weekly pot, Last man standing, and the end-of-block split all wait on it. Tap to pull the result again.${commish() ? " If ESPN has nothing for a game that was never played, open the week, tap the pencil on that row and set it final by hand or remove it." : ""}</span>
    <div class="stuck">${rows}</div>
  </div></section>`;
}

/**
 * Every game the pool runs, as a money row. The tiles at the top of the tab are
 * these added up, and until now the only one broken out was the weekly pot --
 * so a tile reading $2 with nothing on the page to explain it was a fair
 * question with no answer on the screen.
 */
const SOURCES = [
  { key: "weeklyWon", label: "Weekly pot", wins: "weeklyWins",
    note: () => `${SC.money(cfg.weeklyPot)} a week, most wins` },
  { key: "lmsWon", label: "Last man standing", wins: "lmsWins",
    note: (st) => `${SC.money(SC.lmsWeekly(st, cfg))} a week, last one standing` },
  { key: "brownWon", label: "Brown of the week", wins: "brownWins",
    note: (st) => `${SC.money(SC.brownWeekly(st, cfg))} a week, best score` },
  { key: "betWon", label: esc(cfg.sideBet?.label || "Side bet"),
    note: (st) => `${SC.money(SC.sideBetPot(st, cfg))}, settled at the end` },
  { key: "adjustments", label: "Adjustments", note: () => "side action and corrections" },
];

function renderMoney(state) {
  const led = SC.ledger(state, cfg);
  const P = state.players;
  const tiles = P.map((p) => {
    const t = led.totals[p.id];
    return `<div class="mt" style="--c:${esc(p.color)}"><div class="mt__name">${avatar(p.id)}${esc(p.name)}</div><div class="mt__big">${SC.money(t.won)}</div>
      <div class="mt__sub"><span>In ${SC.money(t.buyIn)}</span> · <span class="${t.net >= 0 ? "pos" : "neg"}">${t.net >= 0 ? "+" : ""}${SC.money(t.net)}</span></div></div>`;
  }).join("");

  const weeklyRows = Object.values(led.weekly.rows).filter((r) => r.inPlay).map((r) => `<tr><td>${r.week}</td>${P.map((p) => {
    const v = r.payouts[p.id];
    return `<td class="${v ? "money" : r.rolled && r.winners.includes(p.id) ? "roll" : "dim"}">${v ? SC.money(v) : r.rolled && r.winners.includes(p.id) ? "tie" : r.pending ? "" : "·"}</td>`;
  }).join("")}<td class="dim">${r.pending ? "open" : r.rolled ? `rolls ${SC.money(r.total)}` : ""}</td></tr>`).join("");
  const weeklyTotals = P.map((p) => `<td>${SC.money(led.totals[p.id].weeklyWon)}</td>`).join("");


  const adj = (state.adjustments || []).map((a) => `<tr><td>${a.week || ""}</td><td style="text-align:left">${esc(nameOf(a.player))}</td><td class="${a.amount >= 0 ? "win" : "dim"}">${SC.money(a.amount)}</td><td style="text-align:left;color:var(--ink-soft)">${esc(a.note || "")}</td>${commish() ? `<td><button class="btn btn--ghost btn--sm btn--danger" data-action="adj-del" data-id="${esc(a.id)}">${icon("trash")}</button></td>` : ""}</tr>`).join("");

  return `${renderStuck(state)}
  <section class="section" style="margin-top:6px"><div class="section__head"><h2 class="section__title">Money</h2><span class="section__sub">Season buy-in ${SC.money(led.seasonBuyIn)} across the table · ${SC.money(led.seasonBuyIn / P.length)} each</span></div><div class="moneytiles">${tiles}</div></section>
  <section class="section"><div class="section__head"><h2 class="section__title">Weekly pot · ${SC.money(cfg.weeklyPot)}/wk</h2><span class="section__sub">Best score takes it, and a dup that comes in is worth ${fmtPts(cfg.dup.win)} &mdash; so this is points, not wins. Any tie at the top pays nobody and rolls the whole pot into next week. Week ${cfg.weeks} has nowhere to roll, so it splits.</span></div>
    <div class="grid"><table class="sheet sheet--weekly"><thead><tr><th>Wk</th>${P.map((p) => `<th class="pname" style="--c:${esc(p.color)}">${esc(p.short || p.name)}</th>`).join("")}<th></th></tr></thead><tbody>${weeklyRows || `<tr><td colspan="${P.length + 2}" class="dim">Nothing settled yet.</td></tr>`}</tbody><tfoot><tr><td>Total</td>${weeklyTotals}<td>${SC.money(P.reduce((s, p) => s + led.totals[p.id].weeklyWon, 0))}</td></tr></tfoot></table></div></section>
  <section class="section"><div class="section__head"><h2 class="section__title">Where it came from</h2>
      <span class="section__sub">Every game the pool runs, in one place. The tiles above are these added up.</span></div>
    <div class="grid"><table class="sheet sheet--src">
      <thead><tr><th>Game</th>${P.map((p) => `<th class="pname" style="--c:${esc(p.color)}">${esc(p.short || p.name)}</th>`).join("")}<th>Pot</th></tr></thead>
      <tbody>${SOURCES.map(({ key, label, wins, note }) => `<tr>
        <td><b>${label}</b>${note ? `<i>${note(state, led)}</i>` : ""}</td>
        ${P.map((p) => { const v = led.totals[p.id][key]; const n = wins ? led.totals[p.id][wins] : 0;
          return `<td class="${v > 0 ? "money" : v < 0 ? "neg" : "dim"}">${v ? SC.money(v) : "·"}${n ? `<i>${n}×</i>` : ""}</td>`; }).join("")}
        <td class="dim">${SC.money(P.reduce((t, p) => t + led.totals[p.id][key], 0))}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td>Won</td>${P.map((p) => `<td>${SC.money(led.totals[p.id].won)}</td>`).join("")}<td>${SC.money(P.reduce((t, p) => t + led.totals[p.id].won, 0))}</td></tr>
        <tr><td>In</td>${P.map((p) => `<td class="dim">${SC.money(led.totals[p.id].buyIn)}</td>`).join("")}<td class="dim">${SC.money(led.seasonBuyIn)}</td></tr>
        <tr><td>Net</td>${P.map((p) => { const nt = led.totals[p.id].net; return `<td class="${nt >= 0 ? "win" : "dim"}">${nt >= 0 ? "+" : ""}${SC.money(nt)}</td>`; }).join("")}<td></td></tr>
      </tfoot></table></div></section>
  <section class="section"><div class="section__head"><h2 class="section__title">Adjustments</h2><span class="section__sub">Side action, corrections, whatever needs squaring.</span>${commish() ? `<button class="btn btn--sm btn--px" data-action="adj-add">${icon("plus")}Add</button>` : ""}</div>
    ${adj ? `<div class="grid"><table class="sheet"><thead><tr><th>Wk</th><th style="text-align:left">Who</th><th>Amt</th><th style="text-align:left">Note</th>${commish() ? "<th></th>" : ""}</tr></thead><tbody>${adj}</tbody></table></div>` : `<p class="mute" style="font-size:13px;margin:0">None.</p>`}</section>`;
}

/**
 * Last man standing, week by week. The point of the tracker is to answer three
 * things at a glance: what everyone picked, who it knocked out, and which teams
 * each player has spent in the current block.
 */
function renderLmsTracker(state, led) {
  const P = state.players;
  const now = currentWeek();
  const rows = Object.values(led.lms.rows).filter((r) => r.inPlay);
  if (!rows.length) {
    return `<p class="mute" style="font-size:13px;margin:0">Nothing picked yet. The tracker fills in as weeks are played.</p>`;
  }

  const byRound = new Map();
  for (const r of rows) {
    if (!byRound.has(r.round)) byRound.set(r.round, []);
    byRound.get(r.round).push(r);
  }

  const OUT = { busted: "their team won", nopick: "no pick", nogame: "team wasn't playing", reused: "already used this block" };
  const standing = (r) => r.aliveEntering.filter((id) => !r.eliminated.includes(id)).length;
  const blocks = [...byRound.entries()].map(([round, weeks]) => {
    const last = weeks[weeks.length - 1];
    // A block can pay out more than once: if the whole field busts early the pot
    // is settled there and the contest restarts for the rest of the four weeks.
    const paid = weeks.filter((r) => r.ended);
    let outcome;
    if (paid.length) {
      const parts = paid.map((r) => {
        const winners = Object.keys(r.payouts);
        const each = SC.money(r.payouts[winners[0]] || 0);
        const who = winners.length === 1
          ? `<b>${esc(nameOf(winners[0]))}</b> ${each}`
          : `${winners.map((id) => esc(nameOf(id))).join(" & ")} ${each} each`;
        const left = r.leftover ? ` (${SC.money(r.leftover)} that would not split rolls into the next round)` : "";
        return (paid.length > 1 ? `wk ${r.week} ${who}` : who) + left;
      });
      outcome = parts.join(" · ");
      // and the block may still be running after the last payout
      const after = weeks.filter((r) => r.week > paid[paid.length - 1].week);
      if (after.length) {
        outcome += ` · ${standing(after[after.length - 1])} still standing for ${SC.money(last.pot)}`;
      }
    } else if (weeks.some((r) => r.complete) && weeks.every((r) => r.rolled || !r.complete)) {
      // Only once a week has actually been played out with nobody picking. A
      // round that has just started has settled nothing either, but nothing has
      // rolled -- and new rounds now start mid-season, every time a pot pays.
      outcome = `nothing settled · ${SC.money(last.pot)} rolls on`;
    } else {
      outcome = `${standing(last)} still standing · ${SC.money(last.pot)} in the pot`;
    }
    const head = `<tr class="round"><td colspan="${P.length + 1}">Round ${round} · weeks ${last.roundStart}–${last.roundEnd} · ${outcome}</td></tr>`;

    const body = weeks.map((r) => {
      const cells = P.map((p) => {
        const res = r.results[p.id];
        const pick = r.picks[p.id];
        const paid = r.payouts[p.id];
        if (res === "out") return `<td class="lmst lmst--gone" title="${esc(nameOf(p.id))} was already out">out</td>`;
        // On a rolled week nothing was settled, so nobody is struck out.
        const knocked = r.rolled ? null : OUT[res];
        const cls = ["lmst", knocked ? "lmst--knocked" : "", !r.rolled && res === "safe" ? "lmst--safe" : "",
                     r.rolled ? "lmst--void" : "", paid ? "lmst--paid" : ""].join(" ");
        const why = r.rolled ? " — nothing settled, the pot rolled" : knocked ? ` — out, ${knocked}` : res === "safe" ? " — through" : "";
        const title = `${esc(nameOf(p.id))}: ${pick ? esc(pick) : "no pick"}${why}`;
        const label = pick ? esc(pick) : res === "nopick" ? `<span class="lmst__none">no pick</span>` : "—";
        return `<td class="${cls}" title="${title}">${label}${paid ? `<i>${SC.money(paid)}</i>` : ""}</td>`;
      }).join("");
      const flag = r.week === now ? `<i class="lmst__now">now</i>` : r.rolled ? `<i class="lmst__roll">rolled</i>` : "";
      return `<tr class="${r.rolled ? "lmst-rolled" : ""}"><td>${r.week}${flag ? ` ${flag}` : ""}</td>${cells}</tr>`;
    }).join("");
    return head + body;
  }).join("");

  const totals = P.map((p) => `<td>${SC.money(led.totals[p.id].lmsWon)}</td>`).join("");
  const rolled = rows.some((r) => r.rolled);
  return `<div class="grid"><table class="sheet sheet--lms">
      <thead><tr><th>Wk</th>${P.map((p) => `<th class="pname" style="--c:${esc(p.color)}">${esc(p.short || p.name)}</th>`).join("")}</tr></thead>
      <tbody>${blocks}</tbody>
      <tfoot><tr><td>Won</td>${totals}</tr></tfoot>
    </table></div>
    <p class="legend"><span class="legend__x">struck through</span> knocked out that week &middot; a column is the teams that player has spent in the block &middot; each team is good once per block${rolled ? " &middot; <b>rolled</b> means nobody made a live pick, so the pot carried and nobody went out" : ""}</p>`;
}

// ---- side bet -----------------------------------------------------------------
function renderSideBet(state) {
  const bet = SC.sideBet(state, cfg);
  const team = cfg.sideBet.team;
  // Guesses close when the Browns themselves first play, and closed means
  // closed: no commissioner override. The override existed so a guess could be
  // fixed, but the fix and the cheat are the same edit, and the man who can
  // make it is the one running the pool.
  const firstGame = SC.firstGameFor(state, team);
  const locked = SC.betLocked(state, cfg);
  const pid = actor();
  const manual = Boolean(state.sideBet?.actual);

  const rows = state.players.map((p) => {
    const pr = bet.predictions[p.id];
    const r = bet.ranked.find((x) => x.id === p.id);
    const canEdit = p.id === pid && !locked;
    const pay = bet.payouts[p.id];
    const mine = p.id === pid;
    return `<div class="pred ${mine ? "pred--me" : ""}" style="--c:${esc(p.color)}">${avatar(p.id, "avatar--lg")}
      <div class="pred__big">${pr ? `${pr.wins}-${pr.losses ?? (17 - pr.wins)}${pr.points != null ? ` <span class="mute" style="font-size:11px">· ${pr.points} pts</span>` : ""}` : `<span class="mute">No guess</span>`}<small>${esc(p.name)}${mine ? " · you" : ""}${r && bet.actual ? ` · off by ${r.winDiff} win${r.winDiff === 1 ? "" : "s"}${bet.settled ? "" : ` today · ${r.reach === "in" ? "still in reach" : r.reach === "passed" ? "already passed" : "out of reach"}`}` : ""}</small></div>
      <div style="display:grid;gap:4px;justify-items:end">${pay ? `<span class="badge badge--money">${SC.money(pay)}</span>` : bet.winners.includes(p.id) ? `<span class="badge badge--win">Winner</span>` : bet.leaders?.includes(p.id) ? `<span class="badge badge--win">Leading</span>` : ""}${canEdit ? `<button class="btn btn--sm btn--px ${pr ? "" : "btn--primary"}" data-action="bet-edit" data-id="${esc(p.id)}">${pr ? "Edit my guess" : "Make my guess"}</button>` : ""}</div></div>`;
  }).join("");

  const a = bet.actual;
  const status = bet.settled ? "Settled."
    : locked ? "Guesses are final — nobody can change one now, the commissioner included. This updates as games go final."
    : firstGame ? `Guesses open until ${esc(teamName(team))} kick off — ${esc(fmtKick(firstGame.kickoff))}.`
    : "Guesses open until their first game.";
  return `<section class="section" style="margin-top:6px"><div class="section__head"><h2 class="section__title">${esc(cfg.sideBet.label)} · ${SC.money(SC.sideBetPot(state, cfg))}</h2><span class="section__sub">${SC.money(cfg.sideBet.perPlayer ?? 0)} each, one guess before the ${esc(teamName(team))} first play. Closest record wins, over or under; points scored breaks ties.</span></div>

    <div class="card actual">
      <span class="actual__mark">${esc(team)}</span>
      <div>
        <h4>${esc(TEAMS[team]?.city || "")} ${esc(teamName(team))} &middot; actual record</h4>
        <div class="actual__rec">${a ? `${a.w}-${a.l}${a.t ? `-${a.t}` : ""}` : "0-0"} <span class="mute">&middot; ${a?.pf ?? 0} pts &middot; ${bet.derived?.played ?? 0} played</span></div>
        <div class="actual__note">${esc(status)}${manual ? ` <b>Entered by hand.</b>` : ""}</div>
      </div>
    </div>

    <div class="cards" style="margin-top:8px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${rows}</div>

    ${commish() ? `<div class="commish">
      <span class="commish__k">Commissioner</span>
      <p>This is the <b>Browns' real record</b>, not a guess — leave it alone and it fills in from results as games go final. To enter your own prediction use <b>Make my guess</b> above.</p>
      <div class="toolbar" style="margin:0">
        <button class="btn btn--sm btn--px" data-action="bet-actual">${icon("edit")}Set the final record by hand</button>
        ${manual ? `<button class="btn btn--sm btn--px btn--danger" data-action="bet-actual-clear">Clear it, use live results</button>` : ""}
      </div>
    </div>` : ""}
  </section>
  ${renderBrownHistory(state)}
  ${renderBrownScores(state)}`;
}

/**
 * Brown of the week, all of it: the money, and every week's picks and scores.
 * The picking happens on the week view; this is the record.
 */
function renderBrownHistory(state) {
  if (!cfg.brownOfWeek) return "";
  const bow = SC.brownOfWeek(state, cfg);
  const P = state.players;
  const roster = state.brownsRoster || [];
  // Surname only. The table is table-layout:fixed, so anything wider than the
  // column spills over its neighbour rather than widening it -- "H. Fannin Jr."
  // ran into the next name on a phone. Four columns of surnames fit.
  const nameFor = (id) => {
    const r = roster.find((x) => x.id === id);
    if (!r) return id;
    return surname(r.name || r.short || id);
  };
  const weeks = Object.values(bow.rows);

  // Winnings only. The buy-in is the same for everyone every week, so a net
  // figure just shows the same number counting down until somebody wins, which
  // reads as a loss rather than as "nothing yet".
  const money = P.map((p) => {
    const t = bow.totals[p.id];
    return `<div class="pred" style="--c:${esc(p.color)}">${avatar(p.id, "avatar--lg")}
      <div class="pred__big">${SC.money(t.won)}<small>${esc(p.name)} · ${t.weeks} week${t.weeks === 1 ? "" : "s"} won · ${fmtPts(t.points)} pts</small></div>
      <div style="display:grid;justify-items:end">${t.weeks ? `<span class="badge badge--win">${t.weeks}×</span>` : ""}</div></div>`;
  }).join("");

  const body = weeks.length ? weeks.map((r) => {
    const cells = P.map((p) => {
      const s = r.picks[p.id];
      const paid = r.payouts[p.id];
      const win = (r.leaders || r.winners).includes(p.id);
      const cls = ["lmst", win ? "lmst--safe" : s && s.points != null ? "lmst--out" : ""].join(" ");
      if (!s) return `<td class="${cls}">—</td>`;
      return `<td class="${cls}" title="${esc(nameFor(s.who))}${s.points != null ? `: ${fmtPts(s.points)} points` : " — not scored yet"}">
        ${esc(nameFor(s.who))}${s.points != null ? `<i>${fmtPts(s.points)}</i>` : ""}${paid ? `<i>${SC.money(paid)}</i>` : ""}</td>`;
    }).join("");
    return `<tr><td>${r.week}${r.settled ? "" : ` <i class="lmst__now">open</i>`}</td>${cells}</tr>`;
  }).join("") : `<tr><td colspan="${P.length + 1}" class="mute">Nothing picked yet.</td></tr>`;

  return `<section class="section">
    <div class="section__head"><h2 class="section__title">Brown of the week</h2>
      <span class="section__sub">${SC.money(cfg.brownOfWeek.perPlayer)} each a week, best score takes it, a tie splits it. Picked on the Week tab.</span></div>
    <div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${money}</div>
    <div class="grid" style="margin-top:8px"><table class="sheet sheet--lms sheet--brown">
      <thead><tr><th>Wk</th>${P.map((p) => `<th class="pname" style="--c:${esc(p.color)}">${esc(p.short || p.name)}</th>`).join("")}</tr></thead>
      <tbody>${body}</tbody></table></div>
    ${commish() ? `<div class="commish" style="margin-top:8px">
      <span class="commish__k">Commissioner</span>
      <p>Scores come from the ESPN box score for that week's Browns game. Every phone reads it on its own when the app opens; this is for when that has not happened.</p>
      ${(() => {
        const missing = unscoredBrownWeeks(state);
        if (!missing.length) return `<p class="mute" style="font-size:12px">Every finished Browns game has its box score.</p>`;
        const saveWhy = S.lastSaveError();
        return `<p style="font-size:13px"><b>Missing:</b> ${missing.map((w) => {
          const n = brownNote(w);
          return `week ${w}${n ? ` <span class="mute">(last try ${esc(new Date(n.at).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" }))}: ${esc(n.what)})</span>` : ` <span class="mute">(not tried on this phone yet)</span>`}`;
        }).join("; ")}${saveWhy ? `<br><span class="mute">Last save problem: ${esc(saveWhy)}</span>` : ""}</p>`;
      })()}
      <div class="toolbar" style="margin:0">
        <button class="btn btn--sm btn--px btn--primary" data-action="brown-missing">${icon("refresh")}Read missing box scores</button>
        <button class="btn btn--sm btn--px" data-action="brown-stats">${icon("refresh")}Pull week ${ui.week} box score</button>
        <button class="btn btn--sm btn--px" data-action="brown-roster">${icon("refresh")}Reload the roster</button>
      </div>
    </div>` : ""}
  </section>`;
}

/**
 * Every Brown and what they scored, for the week being looked at. The week view
 * only shows the four players who were actually picked, and the first question
 * after losing the pot is always "well what did so-and-so get" -- this is the
 * answer, and it is also the check on the box-score mapping: a column of zeroes
 * against a position means the feed changed shape, not that nobody played.
 */
function renderBrownScores(state) {
  if (!cfg.brownOfWeek) return "";
  const roster = state.brownsRoster || [];
  const stats0 = (w) => Object.keys(state.weeks?.[w]?.brownStats || {}).length;
  // The week on the strip if it has a box score, otherwise the last week that
  // does: opening this page on Tuesday should show Sunday's numbers, not an
  // empty table for a game that has not been played.
  const scoredWeeks = Object.keys(state.weeks || {}).map(Number).filter(stats0);
  const week = stats0(ui.week) ? ui.week : (scoredWeeks.length ? Math.max(...scoredWeeks) : ui.week);
  const stats = state.weeks?.[week]?.brownStats || {};
  const picks = state.weeks?.[week]?.brown || {};
  const row = SC.brownOfWeek(state, cfg).rows[week];

  const pickedBy = {};
  for (const [pid, who] of Object.entries(picks)) {
    if (who) (pickedBy[who] = pickedBy[who] || []).push(pid);
  }

  // Everyone the pool can draft, plus anyone the box score scored who is not on
  // our cached roster -- a mid-week signing, or a lineman on a tackle-eligible
  // catch. Showing them as an id is ugly, but silently dropping a scoring line
  // would be worse.
  const known = new Set(roster.map((r) => r.id));
  const extras = Object.keys(stats).filter((id) => !known.has(id))
    .map((id) => ({ id, name: `#${id}`, short: id, pos: "", number: "" }));
  const rank = Object.fromEntries(rosterPositions().map((p, i) => [p, i]));
  const men = [...roster, ...extras]
    .map((m) => ({ ...m, points: stats[m.id] ? SC.scoreBrownLine(stats[m.id], cfg).total : null }))
    .sort((a, b) => (b.points ?? -1) - (a.points ?? -1)
      || (rank[a.pos] ?? 9) - (rank[b.pos] ?? 9)
      || (Number(a.number || 999) - Number(b.number || 999))
      || String(a.name).localeCompare(String(b.name)));

  // Positions we list and score but nobody may pick -- the quarterback, because
  // one man throws for the whole team, so he is not a choice between Browns.
  const offPool = rosterPositions().filter((p) => !draftPositions().includes(p));
  const head = `<div class="section__head"><h2 class="section__title">Week ${week} · every Brown</h2>
    <span class="section__sub">Every Brown, and what the box score gave them on the pool's table. The row that took the pot is marked — the top score on the day often belongs to nobody.${offPool.length
      ? ` ${esc(listOf(offPool, "and"))} ${offPool.length === 1 ? "is listed but is" : "are listed but are"} not in the pool to draft.` : ""}</span></div>`;

  if (!men.length) {
    return `<section class="section">${head}
      <p class="mute" style="margin:0;font-size:13px">The roster has not loaded yet — pull it with <b>Reload the roster</b> above.</p></section>`;
  }

  const best = row?.best ?? null;
  const body = men.map((m) => {
    const line = stats[m.id];
    const by = (pickedBy[m.id] || []).map((id) => avatar(id)).join("");
    // `best` is the best score among the four picks, not on the roster: the row
    // that took the pot is the one worth marking, and a huge game from a player
    // nobody chose is exactly the thing the table exists to show.
    const top = m.points != null && best != null && m.points === best && by;
    // A position the pool does not draft from is still listed and still scored --
    // the table's job is "what did the man you could not have get" -- but it has
    // to say why he was never an option.
    const off = m.pos && !draftable(m);
    return `<tr class="${m.points ? "" : "brownsc--zero"}${top ? " brownsc--won" : ""}">
      <td><b>${esc(m.name)}</b>${m.pos ? `<i>${esc(m.pos)}${m.number ? ` · ${esc(m.number)}` : ""}${off ? ` · <u>not in the pool</u>` : ""}</i>` : ""}</td>
      <td class="line">${line ? esc(SC.brownStatLine(line)) || "no counting stats" : "—"}</td>
      <td class="num${top ? " best" : ""}">${m.points != null ? fmtPts(m.points) : "—"}</td>
      <td class="by">${by}</td></tr>`;
  }).join("");

  const none = Object.keys(stats).length === 0;
  return `<section class="section">${head}
    ${none ? `<p class="mute" style="margin:0 0 8px;font-size:13px">No box score for week ${week} yet — every line fills in once the game is played.${brownShape.get(week) ? ` ESPN answered but nothing in it scored: <code>${esc(brownShape.get(week))}</code>` : ""}</p>` : ""}
    <div class="grid grid--tall"><table class="sheet sheet--scores">
      <thead><tr><th>Player</th><th>Line</th><th>Pts</th><th>Picked</th></tr></thead>
      <tbody>${body}</tbody></table></div>
  </section>`;
}

// ---- settings -----------------------------------------------------------------
function renderSettings(state) {
  const sync = S.getSync();
  return `<section class="section" style="margin-top:6px"><div class="section__head"><h2 class="section__title">Setup</h2></div>
    <div class="cards">
      <div class="card"><h4>You</h4><div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">${avatar(me(), "avatar--lg")}<b>${esc(nameOf(me()))}</b>${commish() ? `<span class="badge badge--accent">Commish</span>` : ""}</div>
        <div class="toolbar" style="margin:0"><button class="btn btn--sm btn--px" data-action="whoami">Switch player</button>${commish() ? `<button class="btn btn--sm btn--px" data-action="pick-as">Pick as…</button>
          <button class="btn btn--sm btn--px" data-action="lock-lines" title="${SC.linesLocked(state, ui.week, cfg) ? `Reopen week ${ui.week} so the lines can move again` : `Freeze week ${ui.week} now — otherwise they lock ${esc(lockLabelFor(ui.week))}`}">${icon("lock")}${SC.linesLocked(state, ui.week, cfg) ? `Reopen week ${ui.week} lines` : `Lock week ${ui.week} lines`}</button>` : ""}</div></div>
      <div class="card"><h4>Sync</h4>
        ${commish() && S.scriptUpgrade() ? `<p style="margin:0 0 10px;font-size:13px;color:var(--ink-soft)"><b>Optional update.</b> The Sheet runs <code>${esc(S.scriptReported())}</code>, which is safe: saves read the board first. <code>${esc(S.EXPECTED_SCRIPT)}</code> also keeps a removed game removed and protects the board from phones still on an old app build. Apps Script → paste nfl/sheet/Code.gs → Deploy → Manage deployments → pencil → New version.</p>` : ""}<p style="margin:0 0 10px;font-size:13px;color:var(--ink-soft)">${sync.enabled ? `Shared board via ${sync.via === "sheet" ? "a Google Sheet" : "Supabase"} · <b>${esc(sync.state)}</b>${sync.detail ? ` · ${esc(sync.detail)}` : ""}` : "This device only. Everyone's picks live here, like the sheet did. To put all four phones on one board, fill in the Supabase block in config.js (see README)."}</p>
        <div class="toolbar" style="margin:0">${sync.enabled ? `<button class="btn btn--sm btn--px" data-action="test-sync">Test the connection</button>` : ""}<button class="btn btn--sm btn--px btn--primary" data-action="restore">Restore picks from backup</button><button class="btn btn--sm btn--px" data-action="export">Export JSON</button><button class="btn btn--sm btn--px" data-action="import">Import JSON</button>${commish() ? `<button class="btn btn--sm btn--px btn--danger" data-action="reset">Reset season</button>` : ""}</div></div>
      <div class="card"><h4>Sources</h4><dl class="kv"><dt>Schedule & scores</dt><dd>ESPN</dd><dt>Lines</dt><dd>${cfg.oddsApiKey ? esc((cfg.oddsBooks || [])[0] || "the book") : "ESPN"}</dd><dt>Season</dt><dd>${cfg.season}</dd><dt>Week 1</dt><dd>${esc(cfg.week1Tuesday)}</dd>
      <dt>Picks close</dt><dd>${esc(cutoffLabel(ui.week))}</dd>
      <dt>Build</dt><dd>${esc(BUILD)}</dd></dl></div>
    </div></section>
  <section class="section"><div class="section__head"><h2 class="section__title">House rules</h2></div><div class="rules">
    <p><b>Picks.</b> Every game, straight up: pick the team you think wins. A win is 1 point and nothing else scores — a tie counts as a loss. The spread is not part of it — it only sets which dogs go up for the dup draft. Everything locks at <b>${esc(cutoffLabel(ui.week))}</b> on Sunday, and any game that kicks off before then locks at its own kickoff instead.</p>
    <p><b>Dups.</b> The week's big underdogs (${fmtPts(cfg.dup.minSpread)}+ points, never the ${esc(teamName(cfg.dup.exclude?.[0] || "CLE"))}, at least one per player) go up for a draft whose order rotates a seat every week: whoever picked first last week drops to last and everyone moves up. Position 1 ranks one team, position 2 ranks two, and so on; each player gets their highest-ranked team still available. Your dup is your pick in that game, and it has to win outright: +${cfg.dup.win} if it does, ${cfg.dup.loss} if it doesn't. A team you ranked but lost to someone above you reconciles to the favorite, so the game is never left unpicked while you wait on the draft &mdash; tap the dog yourself if you want it anyway. The draft closes with the picks, at <b>${esc(cutoffLabel(ui.week))}</b> on Sunday, except that a dog whose own game has already kicked off can no longer be ranked.</p>
    <p><b>Weekly pot.</b> ${SC.money(cfg.weeklyPot)} a week. Best score takes it &mdash; score, not wins, since a dup that comes in is worth ${fmtPts(cfg.dup.win)}. <b>Any tie at the top pays nobody</b>: two of you level, or all four, and the whole pot rolls into next week and keeps stacking until somebody wins outright. The only exception is week ${cfg.weeks}, which has no next week to roll to, so a tie there splits.</p>
    <p><b>Last man standing.</b> ${SC.money(cfg.lmsPerPlayer ?? 1)} from everyone, every week &mdash; <b>including the weeks you're already out</b>, which is what makes the pot worth chasing. That's ${SC.money(SC.lmsWeekly(state, cfg))} a week with ${state.players.length} playing. Name a team to lose; if it wins (or ties, or you forget), you're out for the round. Each team is good once per round. <b>The last one standing takes the pot the week it happens</b>, and a new round starts the following week with everybody back in and every team available again. A round that reaches ${cfg.lmsRoundWeeks} weeks with more than one still standing ends there, and they split it. If every live pick busts in the same week, the players who actually picked split it and the round ends &mdash; a forfeit never shares, so entering nothing gets you nothing. And if nobody picked at all, nothing is settled: the pot rolls into next week and marks no one. (Weeks 1&ndash;${(cfg.lmsFloatFrom || 1) - 1} were played as fixed ${cfg.lmsRoundWeeks}-week blocks and stay settled that way.) The week-by-week tracker is on the Standings tab.</p>
    <p><b>Brown of the week.</b> ${SC.money(cfg.brownOfWeek?.perPlayer ?? 1)} from everyone, every week &mdash; ${SC.money(SC.brownWeekly(state, cfg))} a week with ${state.players.length} playing. Name one ${esc(teamName(cfg.sideBet.team))} player and score his game on the pool's table. You may draft a <b>${esc(listOf(draftPositions(), "or"))}</b> &mdash; <b>no quarterbacks</b>, since one man throws for the whole team, so he is not a choice between Browns. Best score takes the pot and a tie splits it in whole dollars; a dollar that will not split rolls on to the next ${esc(teamName(cfg.sideBet.team))} game. On their bye everyone still pays in and there is no pick, so their next game pays double. Rounds are ${cfg.brownOfWeek?.roundWeeks ?? 4} weeks like LMS: a player you have used is spent until the round resets, and only a week that actually got scored spends him. It locks when the ${esc(teamName(cfg.sideBet.team))} kick off. Every Brown's line, including the ones nobody could pick, is on the ${esc(cfg.sideBet?.label?.split(" ")[0] || "Browns")} tab.</p>
    <p><b>${esc(cfg.sideBet.label)}.</b> ${SC.money(cfg.sideBet.perPlayer ?? 0)} from everyone, so ${SC.money(SC.sideBetPot(state, cfg))} on the table. One guess each at the ${esc(teamName(cfg.sideBet.team))}' final record, in before they first take the field. The moment they kick off every guess is final &mdash; there is no commissioner edit, because the fix and the cheat are the same edit. Closest wins, points scored breaks ties.</p>
  </div></section>`;
}

// ---- modals -------------------------------------------------------------------
function whoModal() {
  const state = S.getState();
  openModal(`${modalHead("Who are you?")}<div class="gate__who">${state.players.map((p) => `<button class="who" style="--c:${esc(p.color)}" data-action="me" data-id="${esc(p.id)}">${avatar(p.id, "avatar--xl")}<b>${esc(p.name)}</b></button>`).join("")}</div>`);
}
function pickAsModal() {
  const state = S.getState();
  openModal(`${modalHead("Pick as")}<p class="mute" style="margin:0 0 12px;font-size:13px">Commissioner mode: enter picks for someone else.</p><div class="gate__who">${state.players.map((p) => `<button class="who" style="--c:${esc(p.color)}" data-action="pick-as-set" data-id="${esc(p.id)}">${avatar(p.id, "avatar--xl")}<b>${esc(p.name)}</b>${ui.pickingAs === p.id || (!ui.pickingAs && p.id === me()) ? `<small>current</small>` : ""}</button>`).join("")}</div>`);
}
function lmsModal() {
  const state = S.getState();
  const pid = actor();
  const games = SC.weekGames(state, ui.week);
  const current = state.weeks?.[ui.week]?.lms?.[pid];
  const lms = SC.lastManStanding(state, cfg).rows[ui.week];
  const used = SC.lmsUsed(state, cfg, ui.week, pid);
  const usedMap = Object.fromEntries(used.map((u) => [u.team, u.week]));

  // Biggest underdog first: the pick is a team to lose, so that is the order
  // you actually shop in. Teams without a line sit at the bottom.
  const teams = games
    .flatMap((g) => [{ abbr: g.away, g, opp: `@ ${g.home}` }, { abbr: g.home, g, opp: `vs ${g.away}` }])
    .map((t) => ({ ...t, spread: SC.ownSpread(t.g, t.abbr) }))
    .sort((a, b) => {
      if ((a.spread == null) !== (b.spread == null)) return a.spread == null ? 1 : -1;
      return (b.spread ?? 0) - (a.spread ?? 0) || a.abbr.localeCompare(b.abbr);
    });

  const usedStrip = used.length
    ? `<div class="usedstrip"><span class="usedstrip__k">Spent this round</span>
        ${used.map((u) => `<span class="usedchip">${esc(u.team)}<i>wk ${u.week}</i></span>`).join("")}</div>`
    : "";

  return openModal(`${modalHead("Pick a team to lose")}
    <p class="mute" style="margin:0 0 12px;font-size:13px">Round ${lms?.round || 1}${lms ? `, weeks ${lms.roundStart}&ndash;${lms.roundEnd}` : ""}. Biggest underdogs first &mdash; a big <span style="color:var(--accent-lift)">+number</span> is likeliest to lose. One team per round: once a week settles, that team is spent.</p>
    ${usedStrip}
    <div class="teamgrid">${teams.map((t) => {
      const spent = usedMap[t.abbr];
      const started = SC.hasStarted(t.g);
      const off = Boolean(spent) || (SC.pickLocked(t.g, ui.week, cfg) && !commish());
      return `<button class="teamtile ${current === t.abbr ? "teamtile--on" : ""} ${spent ? "teamtile--spent" : ""}"
        style="--c:${teamColor(t.abbr)}" data-action="lms-pick" data-team="${esc(t.abbr)}" ${off ? "disabled" : ""}
        title="${esc(teamName(t.abbr))}${spent ? ` — used in week ${spent}` : started ? " — kicked off" : ""}">
        <img ${logoAttrs(t.abbr)}><b>${esc(t.abbr)}</b>
        <span class="teamtile__spr ${t.spread != null && t.spread > 0 ? "is-dog" : ""}">${t.spread == null ? "no line" : t.spread === 0 ? "PK" : SC.formatSpread(t.spread)}</span>
        <small>${spent ? `used wk ${spent}` : esc(t.opp)}</small>
      </button>`;
    }).join("")}</div>
    ${current ? `<div class="form__actions"><button type="button" class="btn btn--ghost btn--danger btn--sm" data-action="lms-pick" data-team="">Clear pick</button></div>` : ""}`, { wide: true });
}

function lineModal(gameId) {
  const g = gameById(ui.week, gameId);
  openModal(`${modalHead(`${g.away} @ ${g.home} · line`)}<form data-form="line" data-game="${g.id}">
    <div class="fields"><label class="field-row"><span>Favorite</span><select class="input" name="fav"><option value="home" ${g.spread == null || g.spread <= 0 ? "selected" : ""}>${esc(g.home)} (home)</option><option value="away" ${g.spread > 0 ? "selected" : ""}>${esc(g.away)} (away)</option></select></label>
    <label class="field-row"><span>Points</span><input class="input" name="pts" type="number" step="0.5" min="0" value="${g.spread == null ? "" : Math.abs(g.spread)}" placeholder="3.5" inputmode="decimal"></label></div>
    <p class="mute" style="font-size:12px;margin:10px 0 0">Setting a line by hand pins it; pulls won't overwrite it.</p>
    <div class="form__actions"><button type="button" class="btn btn--ghost btn--danger btn--sm" data-action="line-clear" data-game="${g.id}">Clear line</button><button type="button" class="btn" data-action="modal-close">Cancel</button><button class="btn btn--primary" type="submit">Save line</button></div></form>`);
}
/**
 * The commissioner's pencil on a game row. It was wired to a rowMenu that was
 * never written, so tapping it threw and the score and remove options -- which
 * the stuck-week banner points people to -- could not be reached at all.
 */
function rowMenu(gameId) {
  const g = gameById(ui.week, gameId);
  if (!g) return;
  openModal(`${modalHead(`${g.away} @ ${g.home}`)}
    <div class="form__actions" style="flex-direction:column;align-items:stretch;gap:8px">
      <button type="button" class="btn" data-action="edit-line" data-game="${esc(g.id)}">Edit the line</button>
      <button type="button" class="btn" data-action="edit-score" data-game="${esc(g.id)}">Edit the score</button>
      <button type="button" class="btn btn--ghost btn--danger" data-action="del-game" data-game="${esc(g.id)}">Remove this game</button>
      <button type="button" class="btn btn--ghost" data-action="modal-close">Cancel</button>
    </div>`);
}
function scoreModal(gameId) {
  const g = gameById(ui.week, gameId);
  openModal(`${modalHead(`${g.away} @ ${g.home} · score`)}<form data-form="score" data-game="${g.id}">
    <div class="fields"><label class="field-row"><span>${esc(g.away)}</span><input class="input" name="away" type="number" min="0" inputmode="numeric" value="${g.awayScore ?? ""}"></label>
    <label class="field-row"><span>${esc(g.home)}</span><input class="input" name="home" type="number" min="0" inputmode="numeric" value="${g.homeScore ?? ""}"></label>
    <label class="field-row"><span>Status</span><select class="input" name="status"><option value="pre" ${g.status === "pre" ? "selected" : ""}>Not started</option><option value="in" ${g.status === "in" ? "selected" : ""}>In progress</option><option value="post" ${g.status === "post" ? "selected" : ""}>Final</option><option value="postponed" ${g.status === "postponed" ? "selected" : ""}>Postponed</option></select></label></div>
    <p class="mute" style="font-size:12px;margin:10px 0 0">A score set here stays; ESPN no longer changes this game until you do.</p>
    <div class="form__actions"><button type="button" class="btn" data-action="modal-close">Cancel</button><button class="btn btn--primary" type="submit">Save</button></div></form>`);
}
/**
 * Finish a week by hand: every game still without a result, in one form.
 *
 * This is the end of the line for a week ESPN will not close -- a game that was
 * never played, or a row the feed has stopped carrying. Until the last game is
 * final the week settles nothing at all, so one stuck row holds up the weekly
 * pot, Last man standing and the end-of-block split together.
 */
function finishModal(week) {
  const left = (S.getState().weeks?.[week]?.games || []).filter((g) => !SC.isFinal(g));
  if (!left.length) return;
  const rows = left.map((g) => `<div class="finish__row">
    <b>${esc(g.away)} @ ${esc(g.home)}</b>
    <div class="finish__in">
      <label><span>${esc(g.away)}</span><input class="input" name="a:${esc(g.id)}" type="number" min="0" inputmode="numeric" value="${g.awayScore ?? ""}"></label>
      <label><span>${esc(g.home)}</span><input class="input" name="h:${esc(g.id)}" type="number" min="0" inputmode="numeric" value="${g.homeScore ?? ""}"></label>
    </div>
    <label class="finish__skip"><input type="checkbox" name="skip:${esc(g.id)}"> Never played &mdash; drop it from the week</label>
  </div>`).join("");
  openModal(`${modalHead(`Finish week ${week}`)}
    <p class="mute" style="margin:0 0 12px;font-size:13px">ESPN has no result for ${left.length === 1 ? "this game" : `these ${left.length} games`}. Nothing in week ${week} pays until every game is final: the weekly pot, Last man standing and the block split all wait on it. Enter the scores, or drop a game that was never played.</p>
    <form data-form="finish" data-week="${week}"><div class="finish">${rows}</div>
    <div class="form__actions"><button type="button" class="btn" data-action="modal-close">Cancel</button>
    <button class="btn btn--primary" type="submit">Finish week ${week}</button></div></form>`);
}

/** The depth chart, grouped by position, with spent players greyed out. */
function brownModal() {
  const state = S.getState();
  const pid = actor();
  const week = ui.week;
  if (SC.brownBye(state, cfg, week)) return toast(`The ${teamName(cfg.sideBet?.team || "CLE")} are on a bye in week ${week}. No pick this week.`, { bad: true });
  const roster = state.brownsRoster || [];
  const current = state.weeks?.[week]?.brown?.[pid] || "";
  const used = Object.fromEntries(SC.brownUsed(state, cfg, week, pid).map((u) => [u.id, u.week]));
  const { round, start, end } = SC.brownRound(week, cfg);

  if (!roster.length) {
    return openModal(`${modalHead("Brown of the week")}
      <p class="mute" style="margin:0 0 14px;font-size:13px">The roster has not loaded yet. It comes from ESPN and is cached on the board once anyone pulls it.</p>
      <div class="form__actions"><button type="button" class="btn" data-action="modal-close">Cancel</button>
      <button type="button" class="btn btn--primary" data-action="brown-roster">Load the roster</button></div>`);
  }

  const spent = Object.keys(used).length
    ? `<p class="mute" style="margin:0 0 10px;font-size:12px">Spent this round: ${Object.entries(used).map(([id, w]) => `${esc(roster.find((r) => r.id === id)?.short || id)} (wk ${w})`).join(" · ")}</p>`
    : "";

  const groups = draftPositions().map((pos) => {
    const men = roster.filter((r) => r.pos === pos);
    if (!men.length) return "";
    return `<div class="depth"><h5>${esc(pos)}</h5><div class="teamgrid">${men.map((m) => {
      const off = Boolean(used[m.id]);
      return `<button class="teamtile ${current === m.id ? "teamtile--on" : ""} ${off ? "teamtile--spent" : ""}"
        data-action="brown-pick" data-who="${esc(m.id)}" ${off ? "disabled" : ""}
        title="${esc(m.name)}${off ? ` — used in week ${used[m.id]}` : ""}">
        <b>${esc(m.short || m.name)}</b><span class="teamtile__spr">${esc(m.pos)}${m.number ? ` · ${esc(m.number)}` : ""}</span>
      </button>`;
    }).join("")}</div></div>`;
  }).join("");

  openModal(`${modalHead(`Brown of the week · week ${week}`)}
    <p class="mute" style="margin:0 0 10px;font-size:13px">Round ${round}, weeks ${start}–${end}. One player, and you cannot come back to them until the round resets.</p>
    ${spent}
    <div class="depths">${groups}</div>
    <div class="form__actions">${current ? `<button type="button" class="btn btn--ghost btn--danger btn--sm" data-action="brown-pick" data-who="">Clear</button>` : ""}
    <button type="button" class="btn" data-action="modal-close">Close</button></div>`);
}

function betModal(pid) {
  const pr = S.getState().sideBet?.predictions?.[pid] || {};
  const n = seasonGames();
  openModal(`${modalHead(`${nameOf(pid)} · ${cfg.sideBet.label}`)}<form data-form="bet" data-id="${esc(pid)}">
    <div class="fields"><label class="field-row"><span>Wins</span><input class="input" name="wins" type="number" min="0" max="${n}" inputmode="numeric" value="${pr.wins ?? ""}" required></label>
    <div class="field-row"><span>Losses</span><div class="input input--derived" data-losses>${lossesLabel(pr.wins)}</div></div>
    <label class="field-row"><span>Points scored</span><input class="input" name="points" type="number" min="0" inputmode="numeric" value="${pr.points ?? ""}" placeholder="tiebreaker"></label></div>
    <p class="mute" style="margin:12px 0 0;font-size:12px">${n}-game season, so the losses follow from the wins. Points scored only matters as a tiebreaker.</p>
    <div class="form__actions"><button type="button" class="btn" data-action="modal-close">Cancel</button><button class="btn btn--primary" type="submit">Lock it in</button></div></form>`);
}

/** Games in a season, so the 17 is not sprinkled through the file. */
function seasonGames() { return Number(cfg.sideBet?.gamesInSeason) || 17; }

/** What the derived losses box shows for a given win total. */
function lossesLabel(wins) {
  const n = seasonGames();
  const w = wins === "" || wins == null ? null : Number(wins);
  return w == null || !Number.isFinite(w) || w < 0 || w > n ? "—" : String(n - w);
}
function betActualModal() {
  const a = S.getState().sideBet?.actual || {};
  openModal(`${modalHead(`${cfg.sideBet.label} · actual`)}<form data-form="bet-actual">
    <p class="mute" style="margin:0 0 12px;font-size:13px">Normally computed from finals. Set it here to settle the bet by hand.</p>
    <div class="fields"><label class="field-row"><span>Wins</span><input class="input" name="w" type="number" min="0" value="${a.w ?? ""}"></label><label class="field-row"><span>Losses</span><input class="input" name="l" type="number" min="0" value="${a.l ?? ""}"></label><label class="field-row"><span>Ties</span><input class="input" name="t" type="number" min="0" value="${a.t ?? 0}"></label><label class="field-row"><span>Points</span><input class="input" name="pf" type="number" min="0" value="${a.pf ?? ""}"></label></div>
    <div class="form__actions"><button type="button" class="btn btn--ghost btn--danger btn--sm" data-action="bet-actual-clear">Back to automatic</button><button type="button" class="btn" data-action="modal-close">Cancel</button><button class="btn btn--primary" type="submit">Save</button></div></form>`);
}
function adjModal() {
  const state = S.getState();
  openModal(`${modalHead("Adjustment")}<form data-form="adj">
    <div class="fields"><label class="field-row"><span>Who</span><select class="input" name="player">${state.players.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
    <label class="field-row"><span>Amount ($, negative to dock)</span><input class="input" name="amount" type="number" step="0.5" inputmode="decimal" required></label>
    <label class="field-row"><span>Week</span><input class="input" name="week" type="number" min="1" max="${cfg.weeks}" value="${ui.week}"></label></div>
    <label class="field-row" style="margin-top:12px"><span>Note</span><input class="input" name="note" type="text" placeholder="Side bet on the coin toss" style="font-family:var(--body)"></label>
    <div class="form__actions"><button type="button" class="btn" data-action="modal-close">Cancel</button><button class="btn btn--primary" type="submit">Add</button></div></form>`);
}
function importModal() {
  openModal(`${modalHead("Import JSON")}<form data-form="import"><p class="mute" style="margin:0 0 10px;font-size:13px">Paste an export. This replaces everything on this device${S.getSync().enabled ? ". The shared board only takes what this device has edited since, so to put picks back on the board use Restore picks from backup instead" : ""}.</p>
    <textarea class="input" name="json" placeholder='{"v":1,...}' required></textarea>
    <div class="form__actions"><button type="button" class="btn" data-action="modal-close">Cancel</button><button class="btn btn--primary" type="submit">Import</button></div></form>`);
}

// ---- events -------------------------------------------------------------------
document.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const a = el.dataset.action;
  switch (a) {
    case "tab": {
      ui.tab = el.dataset.tab; window.scrollTo({ top: 0 }); render();
      // The tabs where an unsettled week shows up as money not moving.
      if (ui.tab === "standings" || ui.tab === "money") chaseStuck().catch(() => {});
      break;
    }
    case "week": ui.week = Number(el.dataset.week); render(); autoPull(ui.week); break;
    case "me": S.setMe(el.dataset.id); ui.pickingAs = null; closeModal(); render(); autoPull(ui.week); break;
    case "whoami": whoModal(); break;
    case "pick-as": pickAsModal(); break;
    case "pick-as-set": ui.pickingAs = el.dataset.id === me() ? null : el.dataset.id; closeModal(); render(); break;
    case "pick": {
      // Colour the tapped side now. The re-render that follows produces the same
      // result, so there is nothing left to flash in.
      paintPick(el);
      requestAnimationFrame(() => setPick(el.dataset.game, el.dataset.side));
      break;
    }
    case "chase": {
      const w = Number(el.dataset.week);
      ui.week = w; ui.tab = "week"; render();
      toast(`Reading week ${w}'s results…`);
      await refreshScores(w, false);
      // ESPN is the first answer, not the only one. A game it has nothing for
      // -- one that was never played, or a row the feed no longer carries --
      // would otherwise hold the week open for good, so the commissioner gets
      // the stragglers in one place instead of hunting row menus for them.
      const left = (S.getState().weeks?.[w]?.games || []).filter((g) => !SC.isFinal(g));
      if (!left.length) { toast(`Week ${w} is finished.`); break; }
      if (commish()) finishModal(w);
      else toast(`${left.length} game${left.length === 1 ? "" : "s"} still without a result. Kevin can set ${left.length === 1 ? "it" : "them"} by hand.`, { bad: true, ms: 7000 });
      break;
    }
    case "row-menu": rowMenu(el.dataset.game); break;
    case "brown-open": brownModal(); break;
    case "brown-pick": setBrown(el.dataset.who || null); break;
    case "brown-roster": loadRoster(); break;
    case "brown-stats": pullBrownStats(ui.week); break;
    case "brown-missing": pullMissingBrown(); break;
    case "lms-open": lmsModal(); break;
    case "lms-pick": setLms(el.dataset.team || null); break;
    case "refresh": pullSlate(ui.week, { lines: !SC.weekGames(S.getState(), ui.week).length || ui.week === currentWeek() && SC.weekGames(S.getState(), ui.week).some((g) => g.spread == null && g.status === "pre") }); break;
    case "lock-lines": {
      const was = SC.linesLocked(S.getState(), ui.week, cfg);
      S.update((d) => { S.ensureWeek(d, ui.week).linesLocked = !was; });
      toast(was ? "Lines reopened" : "Lines locked for the week");
      break;
    }
    case "edit-line": lineModal(el.dataset.game); break;   // also reached from the row menu
    case "edit-score": scoreModal(el.dataset.game); break;
    case "line-clear": S.update((d) => { const g = d.weeks[ui.week].games.find((x) => x.id === el.dataset.game); if (g) { g.spread = null; g.manualSpread = false; g.book = null; g.lineAt = Date.now(); } }); closeModal(); break;
    case "del-game": if (confirm("Remove this game and everyone's picks on it?")) S.update((d) => {
      // Remembered as dropped, so the board and the next score pull agree it is
      // gone. Taking it out of the list alone was undone by the very next save.
      const wk = d.weeks[ui.week];
      wk.dropped = [...new Set([...(wk.dropped || []), el.dataset.game])];
      S.dropGames(wk);
    }); closeModal(); break;
    case "bet-edit": {
      if (SC.betLocked(S.getState(), cfg)) return toast(`Guesses closed when the ${teamName(cfg.sideBet.team)} kicked off.`, { bad: true });
      betModal(el.dataset.id);
      break;
    }
    case "bet-actual": betActualModal(); break;
    case "bet-actual-clear": S.update((d) => { d.sideBet.actual = null; }); closeModal(); break;
    case "adj-add": adjModal(); break;
    case "adj-del": S.update((d) => { d.adjustments = d.adjustments.filter((x) => x.id !== el.dataset.id); }); break;
    case "resync": S.initSync().then(() => { S.refresh(); toast("Re-reading the board…"); }); break;
    case "test-sync": testSync(); break;
    case "restore": restoreBackup(); break;
    case "export": exportJson(); break;
    case "import": importModal(); break;
    case "reset": if (confirm("Wipe every pick, line and payout for this season? Export first if you want a copy.")) { S.resetState(); toast("Season reset"); } break;
    case "modal-close": closeModal(); break;
  }
});

document.addEventListener("submit", (e) => {
  const form = e.target.closest("[data-form]");
  if (!form) return;
  e.preventDefault();
  const f = new FormData(form);
  const num = (k) => { const v = f.get(k); return v === "" || v == null ? null : Number(v); };
  switch (form.dataset.form) {
    case "line": {
      const pts = num("pts");
      S.update((d) => { const g = d.weeks[ui.week].games.find((x) => x.id === form.dataset.game); if (!g) return false; g.spread = pts == null ? null : (f.get("fav") === "home" ? -Math.abs(pts) : Math.abs(pts)); g.manualSpread = true; g.book = "Commish"; g.lineAt = Date.now(); });
      break;
    }
    case "score": {
      S.update((d) => { const g = d.weeks[ui.week].games.find((x) => x.id === form.dataset.game); if (!g) return false; g.awayScore = num("away"); g.homeScore = num("home"); g.status = f.get("status"); g.manualScore = true; });
      break;
    }
    case "finish": {
      const week = Number(form.dataset.week);
      let done = 0, dropped = 0, missing = [];
      S.update((d) => {
        const wk = d.weeks[week];
        if (!wk) return false;
        const drop = new Set();
        for (const g of wk.games) {
          if (SC.isFinal(g)) continue;
          if (f.get(`skip:${g.id}`)) { drop.add(g.id); dropped++; continue; }
          const a2 = num(`a:${g.id}`), h2 = num(`h:${g.id}`);
          // A half-entered score is worse than none: it would read as final with
          // a blank on one side and grade every pick on that game wrong.
          if (a2 == null || h2 == null) { missing.push(g.id); continue; }
          g.awayScore = a2; g.homeScore = h2; g.status = "post"; g.manualScore = true;
          done++;
        }
        if (drop.size) {
          wk.dropped = [...new Set([...(wk.dropped || []), ...drop])];
          S.dropGames(wk);
        }
        if (!done && !dropped) return false;
      });
      if (missing.length) return toast(`Both scores are needed for ${missing.join(", ")}.`, { bad: true, ms: 7000 });
      closeModal();
      const bits = [];
      if (done) bits.push(`${done} game${done === 1 ? "" : "s"} set final`);
      if (dropped) bits.push(`${dropped} dropped`);
      toast(`Week ${week}: ${bits.join(", ")}.`);
      break;
    }
    case "bet": {
      // A modal left open across kickoff, or a stale tab, still lands here.
      if (SC.betLocked(S.getState(), cfg)) { closeModal(); return toast("Guesses are closed.", { bad: true }); }
      const n = seasonGames();
      const wins = num("wins") == null ? null : Math.min(n, Math.max(0, num("wins")));
      if (wins == null) return;
      S.update((d) => { d.sideBet.predictions[form.dataset.id] = { wins, losses: n - wins, points: num("points"), at: Date.now() }; });
      toast("Locked in");
      break;
    }
    case "bet-actual": {
      S.update((d) => { d.sideBet.actual = { w: num("w") || 0, l: num("l") || 0, t: num("t") || 0, pf: num("pf") }; });
      break;
    }
    case "adj": {
      S.update((d) => { d.adjustments.push({ id: S.newId("a"), player: f.get("player"), amount: num("amount") || 0, week: num("week"), note: f.get("note") || "", at: Date.now() }); });
      break;
    }
    case "import": {
      try { const obj = JSON.parse(f.get("json")); if (!obj || typeof obj !== "object" || !obj.weeks) throw new Error("not a pool export"); S.replaceState(obj); toast("Imported"); }
      catch (err) { return toast(`Import failed: ${err.message}`, { bad: true }); }
      break;
    }
  }
  closeModal();
});

// Losses are not a question on a fixed-length season: fill them in as wins is typed.
document.addEventListener("input", (e) => {
  const el = e.target;
  if (!el || el.name !== "wins") return;
  const out = el.closest('[data-form="bet"]')?.querySelector("[data-losses]");
  if (out) out.textContent = lossesLabel(el.value);
});

document.addEventListener("change", (e) => {
  const el = e.target.closest('[data-action="dup-rank"]');
  if (!el) return;
  setDupRank(el.dataset.team, Number(el.value) || 0);
});

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modalOpen()) closeModal(); });

/**
 * Fold the committed backup back in. It only ever adds what is missing, so it
 * is safe to press even if some picks have since been re-entered.
 */
async function restoreBackup() {
  try {
    toast("Fetching the backup…");
    const res = await fetch(`./recover-week1.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) throw new Error(`backup not found (${res.status})`);
    const doc = await res.json();
    const { before, after } = S.mergeIn(doc);
    const added = after - before;
    toast(added > 0 ? `Restored ${added} pick${added === 1 ? "" : "s"} — ${after} on the board.`
                    : `Nothing missing: ${after} picks already here.`, { ms: 6000 });
  } catch (e) {
    toast(`Restore failed: ${e.message}`, { bad: true, ms: 6000 });
  }
}

async function testSync() {
  toast("Checking the shared board…");
  const r = await S.testSync();
  toast(r.ok ? r.detail : `Sync failed: ${r.detail}`, { bad: !r.ok, ms: 6000 });
}

/**
 * Take a Brown for the week. Refused once they have kicked off, and refused for
 * a player already spent in this round -- the same shape as the LMS rule.
 */
function setBrown(who) {
  const pid = actor();
  if (!pid) return toast("Pick who you are first", { bad: true });
  const state = S.getState();
  const game = BR.brownsGame(state, ui.week, cfg.sideBet?.team || "CLE");
  // The screen no longer offers it, but an old tab still could, so the save
  // refuses too. Clearing a pick is still allowed.
  if (who && SC.brownBye(state, cfg, ui.week)) return toast(`Bye week. No pick in week ${ui.week}.`, { bad: true });
  if (game && SC.hasStarted(game) && !commish()) return toast("They have kicked off. This week is locked.", { bad: true });
  if (who) {
    const spent = SC.brownUsed(state, cfg, ui.week, pid).find((u) => u.id === who);
    if (spent) return toast(`Already used in week ${spent.week} this round.`, { bad: true });
    // The picker cannot offer one, but a stale tab or an old board can still
    // send one through, and the rule belongs on the save rather than the screen.
    const man = (state.brownsRoster || []).find((r) => r.id === who);
    if (man && !draftable(man)) return toast(`${man.pos} is not in the pool.`, { bad: true });
  }
  flashSaved();
  S.update((d) => {
    const wk = S.ensureWeek(d, ui.week);
    wk.brown = wk.brown || {};
    wk.brown[pid] = who || null;   // an explicit blank, as with LMS
  });
  closeModal();
}

/** Fetch the roster once and keep it on the board, so nobody else has to. */
async function loadRoster() {
  try {
    toast("Loading the roster…");
    const load = rosterPositions();
    const roster = await BR.fetchRoster(cfg.sideBet?.team || "CLE", load);
    if (!roster.length) throw new Error("ESPN returned no players in those positions");
    S.update((d) => { d.brownsRoster = roster; });
    const missing = BR.missingPositions(roster, load);
    const census = BR.rosterCensus(roster, load);
    toast(missing.length
      ? `${roster.length} loaded — ${census}. No ${missing.join(" or ")}: tell Kevin, ESPN may label them differently.`
      : `${roster.length} players loaded — ${census}.`, { bad: missing.length > 0, ms: 8000 });
    closeModal();
    brownModal();
  } catch (e) {
    toast(`Roster failed: ${e.message}`, { bad: true, ms: 7000 });
  }
}

/** Pull the box score for the Browns' game and store every line for the week. */
async function pullBrownStats(week) {
  const state = S.getState();
  const game = BR.brownsGame(state, week, cfg.sideBet?.team || "CLE");
  if (!game) return toast("No Browns game that week.", { bad: true });
  if (!game.espnId) return toast("That game has no ESPN id — pull the slate first.", { bad: true });
  try {
    toast("Reading the box score…");
    const { lines, shape } = await BR.fetchGameLines(game.espnId, cfg.sideBet?.team || "CLE");
    const n = Object.keys(lines).length;
    // What ESPN sent, not just that it came to nothing: the first time this
    // failed it failed silently, and there was no way to tell a quiet Sunday
    // from a feed we had stopped being able to read.
    if (!n) { brownShape.set(week, shape); render(); throw new Error(`no ${cfg.sideBet?.team || "CLE"} lines — feed sent ${shape}`); }
    brownShape.delete(week);
    brownPulled.set(week, Date.now());
    // Marked as read after the final, or under the rule that only a post-final
    // read pays, the commissioner's own pull would never settle the week.
    const final = SC.isFinal(game);
    if (final) brownFinalPulled.add(week);
    S.update((d) => { const wk = S.ensureWeek(d, week); wk.brownStats = lines; if (final) wk.brownFinal = true; });
    noteBrown(week, `read ${n} players by hand`);
    toast(`${n} player lines stored for week ${week}.`);
  } catch (e) {
    noteBrown(week, `read by hand failed: ${e.message || e}`);
    toast(`Box score failed: ${e.message}`, { bad: true, ms: 7000 });
  }
}

/** Read every box score still missing, by hand, with a toast for each. */
async function pullMissingBrown() {
  const weeks = unscoredBrownWeeks(S.getState());
  if (!weeks.length) return toast("Every finished Browns game has its box score.");
  for (const w of weeks) await pullBrownStats(w);
}

// What happened the last time each week's box score was read on this device,
// kept across visits. Week 13 failed on a phone with nothing to show why; the
// commissioner's card now says, so the next miss can be diagnosed, not guessed.
const BROWN_NOTE_KEY = `pickem:brownnote:${cfg.season}`;
function noteBrown(week, what) {
  try {
    const all = JSON.parse(localStorage.getItem(BROWN_NOTE_KEY) || "{}");
    all[week] = { what, at: Date.now() };
    localStorage.setItem(BROWN_NOTE_KEY, JSON.stringify(all));
  } catch {}
}
function brownNote(week) {
  try { return JSON.parse(localStorage.getItem(BROWN_NOTE_KEY) || "{}")[week] || null; } catch { return null; }
}

function exportJson() {
  const blob = new Blob([JSON.stringify(S.getState(), null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pickem-${cfg.season}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---- staying current ----------------------------------------------------------
// A Home Screen app resumes instead of reloading, so an open can hand you stale
// data *and* stale code. The store pulls the board on resume; this covers the
// code. app.js's own URL carries the build stamp, so it knows what it is.
const BUILD = new URL(import.meta.url).searchParams.get("v") || "dev";
window.__BUILD__ = BUILD;   // so the boot error screen can report it
let lastBuildCheck = 0;

async function checkBuild() {
  if (BUILD === "dev") return;                       // unstamped local copy
  if (Date.now() - lastBuildCheck < 10000) return;   // don't thrash on app switching
  // Never yank the page out from under someone mid-choice. It will be checked
  // again on the next tick, and on the next time the app is opened.
  if (modalOpen()) return;
  lastBuildCheck = Date.now();
  try {
    const res = await fetch(`./version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const { v } = await res.json();
    if (!v || v === BUILD) return;
    // Reload once per target build. During a deploy the HTML and version.json
    // can disagree for a moment; without this the app would reload on every
    // resume until that settled.
    try {
      if (sessionStorage.getItem("pickem:reloadedFor") === v) return;
      sessionStorage.setItem("pickem:reloadedFor", v);
    } catch { /* private mode: one reload attempt is still better than none */ }
    location.reload();
  } catch { /* offline: keep running what we have */ }
}

// ---- boot ---------------------------------------------------------------------
S.subscribe(() => render());
render();
S.initSync().then(() => { if (me()) { autoPull(ui.week); chaseStuck().catch(() => {}); chaseBrown(); } });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  checkBuild();
  if (ui.tab === "week" && SC.weekGames(S.getState(), ui.week).length) refreshScores(ui.week);
  chaseBrown();
});
globalThis.addEventListener?.("pageshow", () => {
  checkBuild();
  if (ui.tab === "week" && SC.weekGames(S.getState(), ui.week).length) refreshScores(ui.week);
  chaseBrown();
});
// While the app sits open, keep asking for any box score still missing. Free
// when there is none: unscoredBrownWeeks is a walk over local data, and
// refreshBrownStats throttles each week to one read a minute.
setInterval(() => { if (!document.hidden) chaseBrown(); }, 60_000);

// A device that is opened and closed picks up a new build on resume. One left
// sitting open would never notice, so it also checks on a timer -- because the
// alternative is asking four people to hard-refresh whenever anything ships,
// and that is not a thing a pool of four friends is going to reliably do.
const BUILD_CHECK_MS = Math.max(30, Number(cfg.buildCheckMinutes ?? 10) * 60) * 1000;
let buildTimer = setInterval(checkBuild, BUILD_CHECK_MS);
document.addEventListener("visibilitychange", () => {
  clearInterval(buildTimer);
  // Only while it is actually on screen; a backgrounded tab is handled by the
  // resume hooks above.
  if (!document.hidden) buildTimer = setInterval(checkBuild, BUILD_CHECK_MS);
});
