// The week 9 outage, from a phone's side. Every save was refused (the board had
// outgrown a spreadsheet cell), so each phone's picks lived only on that phone;
// then reopening the app, or anyone else's save arriving, replaced the phone's
// copy with the board's -- which had no week 9. Picks gone, for everyone.
//
// This drives the real store.js against a fake Sheet that refuses saves the way
// the real one did, and checks a phone never lets go of picks the board has not
// accepted: not on a poll, not on a reload, not on a refused save.
import fs from "node:fs";
const disk = new Map();
globalThis.localStorage = {
  getItem: (k) => (disk.has(k) ? disk.get(k) : null),
  setItem: (k, v) => disk.set(k, String(v)),
  removeItem: (k) => disk.delete(k),
};
let listeners = [];
globalThis.document = { hidden: false, addEventListener: (ev, fn) => listeners.push([ev, fn]) };
globalThis.addEventListener = () => {};
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
globalThis.window = {};
new Function("window", fs.readFileSync("/home/user/kevinzoss.com/nfl/config.js", "utf8"))(globalThis.window);
const cfg = globalThis.window.POOL_CONFIG;
cfg.sheet.url = "https://script.google.com/macros/s/FAKE/exec";

let pass = 0, fail = 0;
const eq = (n, got, want) => { JSON.stringify(got) === JSON.stringify(want) ? pass++
  : (fail++, console.log(`  FAIL ${n}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`)); };
const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms));   // past the 350ms save debounce

// ---- the fake Sheet: merges with Code.gs itself, or refuses like it did in week 9
const GS = {};
new Function("globalThis", fs.readFileSync("/home/user/kevinzoss.com/nfl/sheet/Code.gs", "utf8") +
  "\nglobalThis.claimed = mergeClaimed_; globalThis.legacy = mergeState_;")(GS);
let board = null;      // { state, updatedAt }
let broken = false;
let legacy = false;    // play the board still deployed today: chunked-1, no claimed edits
let posts = 0;
globalThis.fetch = async (url, opts = {}) => {
  if (!opts.method || opts.method === "GET") {
    return { ok: true, json: async () => (board ? { state: board.state, updatedAt: board.updatedAt, version: legacy ? "chunked-1" : "claimed-1" } : { state: null }) };
  }
  posts++;
  const body = JSON.parse(opts.body);
  if (broken) return { ok: true, json: async () => ({ error: "Your input contains more than the maximum of 50000 characters in a single cell." }) };
  if (board && board.updatedAt > body.updatedAt) {
    return { ok: true, json: async () => ({ state: board.state, updatedAt: board.updatedAt, stale: true }) };
  }
  // the board's real merge, from sheet/Code.gs: claimed edits when the save
  // lists them, the old actor rule when it does not
  const next = !board ? JSON.parse(JSON.stringify(body.state))
    : Array.isArray(body.owned) && !legacy ? GS.claimed(JSON.parse(JSON.stringify(board.state)), body.state, body.owned)
    : GS.legacy(JSON.parse(JSON.stringify(board.state)), body.state, body.actor || "");
  next.updatedAt = body.updatedAt;
  board = { state: next, updatedAt: body.updatedAt };
  return { ok: true, json: async () => ({ ok: true, updatedAt: body.updatedAt, state: next }) };
};

const games9 = [{ id: "MIA@BUF", away: "MIA", home: "BUF" }, { id: "KC@DEN", away: "KC", home: "DEN" }];
const base = (at, weeks) => ({ v: 1, season: 2026, players: cfg.players, weeks, sideBet: { predictions: {}, actual: null }, adjustments: [], updatedAt: at });
const week8 = { 8: { games: [{ id: "A@B", away: "A", home: "B" }], picks: { kz: { "A@B": "home" }, az: { "A@B": "away" } }, lms: {} } };

let n = 0;
async function openApp(who) {
  // A fresh copy of the module is a phone opening the app: memory gone, disk kept.
  listeners = [];
  const S = await import(`/home/user/kevinzoss.com/nfl/js/store.js?open=${++n}`);
  localStorage.setItem("pickem:me", who);
  S.setActor(who);
  await S.initSync();
  const poll = async () => { listeners.filter(([ev]) => ev === "visibilitychange").at(-1)[1](); await wait(30); };
  return { S, poll };
}
const mine9 = (S) => S.getState().weeks?.[9]?.picks?.kz || {};

console.log("— the board is refusing saves; Kevin makes his week 9 picks");
board = { state: base(1000, JSON.parse(JSON.stringify(week8))), updatedAt: 1000 };
broken = true;
let { S, poll } = await openApp("kz");
S.update((d) => { const w = S.ensureWeek(d, 9); w.games = games9; w.picks.kz = { "MIA@BUF": "home", "KC@DEN": "away" }; });
await wait();
eq("one failure is retried quietly, not an alarm", S.getSync().state, "live");
await wait(3300);   // the automatic retry, 3s later, fails too
eq("the save failed and the app knows", S.getSync().state, "error");
eq("the picks are marked as not on the board", S.hasPending(), true);
eq("the picks are still on this phone", mine9(S), { "MIA@BUF": "home", "KC@DEN": "away" });

console.log("— somebody else's save lands on the board meanwhile");
board = { state: base(2000, { ...JSON.parse(JSON.stringify(week8)), 9: { games: games9, picks: { az: { "MIA@BUF": "away" } }, lms: {} } }), updatedAt: 2000 };
await poll();
eq("a poll of a newer board keeps Kevin's unsaved picks", mine9(S), { "MIA@BUF": "home", "KC@DEN": "away" });
eq("and shows Andrew's", S.getState().weeks[9].picks.az, { "MIA@BUF": "away" });
await wait();

console.log("— Kevin closes the app and opens it again (the step that wiped everyone)");
({ S, poll } = await openApp("kz"));
eq("reopening keeps the unsaved picks", mine9(S), { "MIA@BUF": "home", "KC@DEN": "away" });
eq("still pending, because the board still refuses", S.hasPending(), true);
await wait();

console.log("— the board is fixed (redeployed); the next attempt goes through");
broken = false;
({ S, poll } = await openApp("kz"));
await wait();
eq("Kevin's week 9 picks reach the board", board.state.weeks[9].picks.kz, { "MIA@BUF": "home", "KC@DEN": "away" });
eq("Andrew's are still there", board.state.weeks[9].picks.az, { "MIA@BUF": "away" });
eq("nothing pending any more", S.hasPending(), false);
eq("the app says synced", S.getSync().state, "live");

console.log("— a refused-as-stale save keeps what it carried");
board = { state: { ...board.state, updatedAt: Date.now() + 60_000 }, updatedAt: Date.now() + 60_000 };   // a phone with a fast clock
S.update((d) => { d.weeks[9].picks.kz["KC@DEN"] = "home"; });
await wait(); await wait();
eq("the pick survives the refusal", mine9(S)["KC@DEN"], "home");
eq("and is re-sent stamped after the board, so it lands", board.state.weeks[9].picks.kz["KC@DEN"], "home");
eq("nothing pending after it lands", S.hasPending(), false);

console.log("— a phone left holding unsaved picks under the old yes/no flag");
disk.clear();
disk.set("pickem:pending:2026", "1");
board = { state: base(5000, JSON.parse(JSON.stringify(week8))), updatedAt: 5000 };
// the rescue covers this week and later only; an older week is settled
const NOW_WK = Math.floor((Date.now() - Date.parse(`${cfg.week1Tuesday}T08:00:00Z`)) / 604800000) + 1;
disk.set("pickem:2026", JSON.stringify(base(3000, { ...JSON.parse(JSON.stringify(week8)),
  [NOW_WK]: { games: games9, picks: { kz: { "MIA@BUF": "away" } }, lms: {} },
  7: { games: games9, picks: { kz: { "MIA@BUF": "home" } }, lms: {} } })));
({ S, poll } = await openApp("kz"));
await wait();
eq("its picks are kept though the board is newer", S.getState().weeks[NOW_WK]?.picks?.kz, { "MIA@BUF": "away" });
eq("and sent to the board", board.state.weeks[NOW_WK]?.picks?.kz, { "MIA@BUF": "away" });
eq("but nothing from a week already played", board.state.weeks[7]?.picks?.kz ?? null, null);

console.log("— but an untouched phone with nothing unsaved still defers to the board");
disk.clear();
board = { state: base(7000, { 8: { games: week8[8].games, picks: { kz: { "A@B": "away" } }, lms: {} } }), updatedAt: 7000 };
disk.set("pickem:2026", JSON.stringify(base(6000, JSON.parse(JSON.stringify(week8)))));
({ S, poll } = await openApp("kz"));
await wait();
eq("a change Kevin made on another device wins", S.getState().weeks[8].picks.kz, { "A@B": "away" });
eq("and this phone sent nothing over it", board.state.weeks[8].picks.kz, { "A@B": "away" });

console.log("— a box score read here survives a save the board refuses as stale");
disk.clear();
board = { state: base(9000, { 13: { games: [{ id: "CIN@CLE", away: "CIN", home: "CLE", status: "post" }], picks: {}, lms: {} } }), updatedAt: 9000 };
({ S, poll } = await openApp("kz"));
await wait();
// another phone saves meanwhile, stamped ahead of us
board = { state: { ...board.state, updatedAt: Date.now() + 60_000 }, updatedAt: Date.now() + 60_000 };
S.update((d) => { S.ensureWeek(d, 13).brownStats = { "4870653": { receptions: 3 } }; });
await wait(); await wait();
eq("the phone still has the box score", Object.keys(S.getState().weeks[13].brownStats || {}), ["4870653"]);
eq("and it reached the board on the re-send", Object.keys(board.state.weeks[13].brownStats || {}), ["4870653"]);

console.log("— a game this phone has as final is not put back by an older board");
board.state.weeks[13].games = [{ id: "CIN@CLE", away: "CIN", home: "CLE", status: "in" }];
board = { state: { ...board.state, updatedAt: Date.now() + 120_000 }, updatedAt: Date.now() + 120_000 };
S.update((d) => { d.weeks[13].picks.kz = { "CIN@CLE": "home" }; });
await wait(); await wait();
eq("still final here", S.getState().weeks[13].games[0].status, "post");

console.log("— putting the app away does not re-send a save that already went");
await wait();
const before = posts;
listeners.filter(([ev]) => ev === "visibilitychange").forEach(([, fn]) => { document.hidden = true; fn(); document.hidden = false; });
await wait(60);
eq("no extra save on backgrounding", posts - before, 0);

console.log("— a phone last opened days ago cannot overwrite picks made since on another");
disk.clear();
const games12 = [{ id: "A@B", away: "A", home: "B", status: "pre" }, { id: "C@D", away: "C", home: "D", status: "pre" }];
board = { state: base(20_000, { 12: { games: games12, picks: { az: { "A@B": "away", "C@D": "home" } }, lms: { az: "NYJ" } } }), updatedAt: 20_000 };
disk.set("pickem:2026", JSON.stringify(base(10_000, { 12: { games: games12, picks: { az: { "A@B": "home" } }, lms: {} } })));
disk.set("pickem:pending:2026", "1");   // the old flag, set by a score refresh
({ S, poll } = await openApp("az"));
S.update((d) => { d.weeks[12].games[0].status = "in"; });   // a score refresh, not an edit
await wait();
eq("Andrew's newer picks survive his stale Safari", board.state.weeks[12].picks.az, { "A@B": "away", "C@D": "home" });
eq("and his LMS", board.state.weeks[12].lms.az, "NYJ");
eq("which now shows them too", S.getState().weeks[12].picks.az, { "A@B": "away", "C@D": "home" });

console.log("— clearing a pick reaches the board and stays cleared");
S.update((d) => { d.weeks[12].lms.az = null; });
await wait();
eq("the board has the clear", board.state.weeks[12].lms.az, null);
await poll();
eq("and the phone keeps it", S.getState().weeks[12].lms.az, null);

console.log("— a tap on Sunday from a phone last opened Tuesday keeps Thursday's picks");
disk.clear();
const g15 = [{ id: "A@B", away: "A", home: "B", status: "pre" }, { id: "C@D", away: "C", home: "D", status: "pre" }, { id: "E@F", away: "E", home: "F", status: "pre" }];
board = { state: base(40_000, { 15: { games: g15, picks: { kz: { "A@B": "home", "C@D": "away" } }, lms: {} } }), updatedAt: 40_000 };
disk.set("pickem:2026", JSON.stringify(base(30_000, { 15: { games: g15, picks: { kz: {} }, lms: {} } })));
({ S, poll } = await openApp("kz"));
board = { state: { ...board.state, updatedAt: Date.now() + 90_000 }, updatedAt: Date.now() + 90_000 };   // and it moves on again
S.update((d) => { d.weeks[15].picks.kz = { ...(d.weeks[15].picks.kz || {}), "E@F": "home" }; });
await wait(); await wait();
eq("all three picks on the board", board.state.weeks[15].picks.kz, { "A@B": "home", "C@D": "away", "E@F": "home" });

console.log("— the commissioner removing a game does not claim anyone's picks");
S.update((d) => { d.weeks[15].dropped = ["A@B"]; S.dropGames(d.weeks[15]); });
await wait(); await wait();
eq("the removal is the only claim it made", posts > 0 && board.state.weeks[15].dropped, ["A@B"]);
eq("and the rest of Kevin's picks are intact", board.state.weeks[15].picks.kz, { "C@D": "away", "E@F": "home" });

console.log("— a score refresh on a game with a hand-set line is not an edit");
S.update((d) => { d.weeks[15].games[0].manualSpread = true; d.weeks[15].games[0].spread = -3; });
await wait(); await wait();
S.update((d) => { d.weeks[15].games[0].status = "in"; d.weeks[15].games[0].homeScore = 7; });
eq("nothing pending after an automatic update", S.hasPending(), false);

console.log("— on the script deployed today (chunked-1): saves read the board first");
legacy = true;
disk.clear();
const g16 = [{ id: "A@B", away: "A", home: "B", status: "pre" }, { id: "C@D", away: "C", home: "D", status: "pre" }, { id: "E@F", away: "E", home: "F", status: "pre" }];
board = { state: base(50_000, { 16: { games: g16, picks: { kz: { "A@B": "home", "C@D": "away" } }, lms: {} } }), updatedAt: 50_000 };
disk.set("pickem:2026", JSON.stringify(base(40_000, { 16: { games: g16, picks: { kz: {} }, lms: {} } })));
({ S, poll } = await openApp("kz"));
eq("no alarm for a safe script", S.scriptStale(), false);
eq("but the upgrade is noted", [S.scriptUpgrade(), S.scriptReported()], [true, "chunked-1"]);
// the board moves on after this phone read it: Kevin picks on his laptop
board = { state: JSON.parse(JSON.stringify({ ...board.state, updatedAt: 60_000 })), updatedAt: 60_000 };
board.state.weeks[16].picks.kz = { "A@B": "home", "C@D": "away", "B@Z": "home" };
S.update((d) => { d.weeks[16].picks.kz = { ...(d.weeks[16].picks.kz || {}), "E@F": "home" }; });
await wait(); await wait();
eq("a tap from a stale copy keeps every newer pick", board.state.weeks[16].picks.kz, { "A@B": "home", "C@D": "away", "B@Z": "home", "E@F": "home" });
// the commissioner adds an adjustment just after another phone saved a score
board = { state: JSON.parse(JSON.stringify({ ...board.state, updatedAt: Date.now() + 1000 })), updatedAt: Date.now() + 1000 };
board.state.weeks[16].games[0].status = "in";
S.update((d) => { d.adjustments = [{ id: "a1", player: "hz", amount: 5 }]; });
await wait(); await wait();
eq("the adjustment reaches the board", board.state.adjustments, [{ id: "a1", player: "hz", amount: 5 }]);
eq("and the other phone's score is not undone", board.state.weeks[16].games[0].status, "in");
legacy = false;

console.log("— two tabs on one phone share storage, and neither loses the other's edit");
disk.clear();
const g17 = [{ id: "A@B", away: "A", home: "B", status: "pre" }, { id: "C@D", away: "C", home: "D", status: "pre" }];
board = { state: base(70_000, { 17: { games: g17, picks: {}, lms: {} } }), updatedAt: 70_000 };
const tabA = (await openApp("kz")).S;
const tabB = (await openApp("kz")).S;
tabB.update((d) => { d.weeks[17].picks.kz = { "A@B": "home" }; });
tabA.update((d) => { d.adjustments = [{ id: "t1", player: "az", amount: 2 }]; });   // tab A saves first, without B's pick
await wait(); await wait();
eq("tab B's pick reaches the board", board.state.weeks[17].picks.kz, { "A@B": "home" });
eq("and tab A's edit too", board.state.adjustments, [{ id: "t1", player: "az", amount: 2 }]);
eq("nothing left pending in either", [tabA.hasPending(), tabB.hasPending()], [false, false]);

console.log("— one failed save is retried on its own and lands, with no alarm");
disk.clear();
board = { state: base(80_000, { 15: { games: [{ id: "NYJ@ARI", away: "NYJ", home: "ARI", status: "pre" }, { id: "NE@KC", away: "NE", home: "KC", status: "pre" }], picks: {}, lms: {} } }), updatedAt: 80_000 };
({ S, poll } = await openApp("kz"));
let failNext = 1, postDelay = 0, inFlight = 0, maxInFlight = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  if (o.method === "POST") {
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    try {
      await new Promise((r) => setTimeout(r, postDelay));
      if (failNext-- > 0) throw new TypeError("Load failed");
      return await realFetch(u, o);
    } finally { inFlight--; }
  }
  return realFetch(u, o);
};
S.update((d) => { d.weeks[15].picks.kz = { "NYJ@ARI": "away" }; });   // one tap, and the phone is put down
await wait();
eq("no alarm after one failure", [S.lastSaveError(), S.getSync().state], ["", "live"]);
await wait(3500);
eq("the retry, with no further tap, put it on the board", board.state.weeks[15].picks.kz, { "NYJ@ARI": "away" });
eq("nothing left pending", S.hasPending(), false);

console.log("— quick taps never put two saves in flight at once");
postDelay = 900; maxInFlight = 0;
S.update((d) => { d.weeks[15].picks.kz = { ...d.weeks[15].picks.kz, "NE@KC": "home" }; });
await wait();   // the first save is on its way, and takes a while
S.update((d) => { d.weeks[15].picks.kz = { ...d.weeks[15].picks.kz, "NE@KC": "away" }; });
await wait(2600);
eq("one save at a time", maxInFlight, 1);
eq("and the latest tap is what the board has", board.state.weeks[15].picks.kz, { "NYJ@ARI": "away", "NE@KC": "away" });
globalThis.fetch = realFetch;

console.log("— Dec 27: live scores and box scores reach the board through read-first saves");
legacy = true;
disk.clear();
const cleG = (st, a, h, clock) => ({ id: "CLE@BAL", away: "CLE", home: "BAL", status: st, awayScore: a, homeScore: h, clock, espnId: "401873149" });
board = { state: base(90_000, { 16: { games: [cleG("in", 6, 7, "12:02 - 2nd")], picks: {}, lms: {},
  brownStats: { p1: { receptions: 2, recYards: 20 } } } }), updatedAt: 90_000 };
({ S, poll } = await openApp("kz"));
S.update((d) => { d.weeks[16].games = [cleG("in", 13, 10, "5:00 - 3rd")]; });   // the score poll
await wait(); await wait();
eq("the board gets the later live score", [board.state.weeks[16].games[0].awayScore, board.state.weeks[16].games[0].homeScore], [13, 10]);
S.update((d) => { d.weeks[16].brownStats = { p1: { receptions: 5, recYards: 60, recTD: 1 } }; });   // a later live box score
await wait(); await wait();
eq("and the later live box score", board.state.weeks[16].brownStats.p1, { receptions: 5, recYards: 60, recTD: 1 });
S.update((d) => { d.weeks[16].games = [cleG("post", 20, 23, "Final/OT")]; d.weeks[16].brownStats = { p1: { receptions: 7, recYards: 88, recTD: 1 } }; d.weeks[16].brownFinal = true;
  d.weeks[16].brownTry = { at: Date.now(), what: "read 1 players via this site" }; });
await wait(); await wait();
eq("and the final box score, marked final", [board.state.weeks[16].brownStats.p1.receptions, board.state.weeks[16].brownFinal], [7, true]);
eq("and the note of how it was read", board.state.weeks[16].brownTry?.what, "read 1 players via this site");
eq("the game is final on the board", board.state.weeks[16].games[0].status, "post");
legacy = false;

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
