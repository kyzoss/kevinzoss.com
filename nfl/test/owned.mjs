import fs from 'node:fs';
// Load Code.gs as plain script and exercise the merge directly.
const src = fs.readFileSync('/home/user/kevinzoss.com/nfl/sheet/Code.gs', 'utf8');
const box = {};
new Function('globalThis', src + '\nglobalThis.__m = mergeState_; globalThis.__c = mergeClaimed_; globalThis.__v = SCRIPT_VERSION;')(box);
const merge = box.__m;
let pass = 0, fail = 0;
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) pass++; else { fail++; console.log(`  FAIL ${name}\n    got  ${g}\n    want ${w}`); }
};
console.log('script version:', box.__v);

const wk = (picks, lms = {}, prefs = {}) => ({
  v:1, season:2026, players:[{id:'kz'},{id:'az'},{id:'jv'},{id:'hz'}],
  weeks:{1:{games:[{id:'A@B'},{id:'C@D'}], picks, lms, dupPrefs: prefs}},
  sideBet:{predictions:{},actual:null}, adjustments:[],
});

// the actual regression: Howard has six, a device that only knows about one saves
const stored = wk({ hz: {g1:'home',g2:'away',g3:'home',g4:'away',g5:'home',g6:'away'}, kz:{g1:'home'} });
const thin  = wk({ hz: {g7:'home'}, kz:{g1:'home',g2:'home'} });
eq("another player's picks are never narrowed",
   merge(stored, thin, 'kz').weeks[1].picks.hz,
   {g1:'home',g2:'away',g3:'home',g4:'away',g5:'home',g6:'away',g7:'home'});
eq("the saver's own picks are replaced, so an unpick works",
   merge(stored, wk({ kz:{g2:'away'} }), 'kz').weeks[1].picks.kz, {g2:'away'});
eq("and everyone else is untouched by that save",
   merge(stored, wk({ kz:{g2:'away'} }), 'kz').weeks[1].picks.hz,
   {g1:'home',g2:'away',g3:'home',g4:'away',g5:'home',g6:'away'});
eq("a save with no actor can only add",
   merge(stored, wk({ kz:{} }), '').weeks[1].picks.kz, {g1:'home'});
eq("a conflicting pick for someone else keeps the stored one",
   merge(stored, wk({ hz:{g1:'away'} }), 'kz').weeks[1].picks.hz.g1, 'home');
eq("your own conflicting pick wins",
   merge(stored, wk({ kz:{g1:'away'} }), 'kz').weeks[1].picks.kz.g1, 'away');
// LMS and dup lists are whole values, not per-game maps
const s2 = wk({}, { hz:'CLE', kz:'TB' }, { hz:['TB','IND'], kz:['IND'] });
eq("your own LMS change goes through", merge(s2, wk({}, { kz:'NYJ' }, {}), 'kz').weeks[1].lms.kz, 'NYJ');
eq("someone else's LMS is not cleared", merge(s2, wk({}, {}, {}), 'kz').weeks[1].lms.hz, 'CLE');
eq("someone else's dup ranking survives", merge(s2, wk({}, {}, { kz:['TB'] }), 'kz').weeks[1].dupPrefs.hz, ['TB','IND']);
eq("your own dup ranking is replaced", merge(s2, wk({}, {}, { kz:['TB'] }), 'kz').weeks[1].dupPrefs.kz, ['TB']);
// A stored empty entry is a device that never had it, not a deliberate blank.
// Clearing a ranking deletes the key, so [] can only mean "missing" -- and
// holding it as present is how one phone's real ranking never reached the rest
// of the table, and the dup went to the next person down the order.
const sEmpty = wk({}, { hz:'' }, { hz:[], kz:['IND'] });
eq("an empty dup list is filled from another device",
   merge(sEmpty, wk({}, {}, { hz:['SF'] }), 'kz').weeks[1].dupPrefs.hz, ['SF']);
eq("an empty LMS entry is filled too",
   merge(sEmpty, wk({}, { hz:'DEN' }, {}), 'kz').weeks[1].lms.hz, 'DEN');
eq("a real entry is still never narrowed",
   merge(sEmpty, wk({}, {}, { kz:[] }), 'hz').weeks[1].dupPrefs.kz, ['IND']);
eq("and the saver may still clear their own",
   merge(sEmpty, wk({}, {}, { kz:[] }), 'kz').weeks[1].dupPrefs.kz, []);
// brown of the week is per-player data and gets the same protection
const s4 = wk({}, {}, {});
s4.weeks[1].brown = { hz: 'chubb', kz: 'flacco' };
s4.weeks[1].brownStats = { chubb: { rushTD: 1 } };
const thin4 = wk({}, {}, {});
thin4.weeks[1].brown = { kz: 'cooper' };
eq("your own brown pick can change",
   merge(s4, thin4, 'kz').weeks[1].brown.kz, 'cooper');
eq("someone else's brown pick survives a save that omits it",
   merge(s4, thin4, 'kz').weeks[1].brown.hz, 'chubb');
eq("nobody can overwrite another player's brown",
   merge(s4, (() => { const d = wk({}, {}, {}); d.weeks[1].brown = { hz: 'njoku' }; return d; })(), 'kz').weeks[1].brown.hz,
   'chubb');
eq("a blank save cannot erase the box score",
   Object.keys(merge(s4, wk({}, {}, {}), 'kz').weeks[1].brownStats), ['chubb']);
eq("the roster is not cleared by a device that lacks it",
   (() => { const st = wk({ kz: { g1: 'home' } }); st.brownsRoster = [{ id: '1' }];
            return merge(st, wk({}), 'kz').brownsRoster.length; })(), 1);

// a blank device still cannot touch the table-level values
const s3 = wk({ kz:{g1:'home'} }); s3.sideBet.actual = {w:5,l:12};
eq("a device with no player data cannot clear the record",
   merge(s3, wk({}), '').sideBet.actual, {w:5,l:12});
// ---- the claimed merge: a save replaces exactly what it says it edited -------
const claimed = box.__c;
const G = (id, status, extra = {}) => ({ id, away: id.split('@')[0], home: id.split('@')[1], status, kickoff: '2026-12-06T18:00Z', ...extra });
const doc = (weeks, extra = {}) => ({ v:1, season:2026, players:[{id:'kz'},{id:'az'},{id:'jv'},{id:'hz'}], weeks,
  sideBet:{predictions:{},actual:null}, adjustments:[], ...extra });
{
  const stored = doc({ 12: { games:[G('A@B','pre'),G('C@D','pre')], picks:{ az:{'A@B':'away','C@D':'home'} }, lms:{ az:'NYJ' }, brown:{}, dupPrefs:{} } });
  // Andrew's Safari copy from Tuesday, saving a score refresh: claims nothing
  const stale = doc({ 12: { games:[G('A@B','pre'),G('C@D','pre')], picks:{ az:{'A@B':'home'} }, lms:{}, brown:{}, dupPrefs:{} } });
  eq("an unclaimed copy of a player's picks changes nothing", claimed(stored, stale, []).weeks[12].picks.az, {'A@B':'away','C@D':'home'});
  eq("nor their LMS", claimed(stored, stale, []).weeks[12].lms.az, 'NYJ');
  eq("a claimed edit replaces the entry outright, unpicks included",
     claimed(stored, stale, ['12.picks.az']).weeks[12].picks.az, {'A@B':'home'});
  const cleared = doc({ 12: { games:[], picks:{}, lms:{ az:null }, brown:{}, dupPrefs:{ az:[] } } });
  const c1 = claimed(stored, cleared, ['12.lms.az', '12.dupPrefs.az']);
  eq("a claimed clear sticks", [c1.weeks[12].lms.az, c1.weeks[12].dupPrefs.az], [null, []]);
  eq("and a later unclaimed copy cannot undo it", claimed(c1, stale.weeks[12].lms.az = 'NYJ' && stale, []).weeks[12].lms.az, null);
  eq("a claimed key the save lacks is deleted", 'az' in claimed(stored, doc({ 12: { picks:{}, lms:{} } }), ['12.lms.az']).weeks[12].lms, false);
  eq("the commissioner picking as Howard claims Howard",
     claimed(stored, doc({ 12: { picks:{ hz:{'A@B':'home'} } } }), ['12.picks.hz']).weeks[12].picks.hz, {'A@B':'home'});
}
{ // table values change only when claimed
  const stored = doc({}, { adjustments:[{ id:'a1', player:'hz', amount:5 }], sideBet:{ predictions:{ az:{w:9} }, actual:{ w:9, l:8 } } });
  const phone = doc({});
  const m = claimed(stored, phone, []);
  eq("a phone that never saw the adjustment does not wipe it", m.adjustments.length, 1);
  eq("nor the Browns' record", m.sideBet.actual, { w:9, l:8 });
  eq("nor anybody's guess", m.sideBet.predictions.az, { w:9 });
  eq("the commissioner's claimed adjustments go through", claimed(stored, doc({}, { adjustments:[] }), ['adjustments']).adjustments, []);
  eq("and a claimed guess", claimed(stored, doc({}, { sideBet:{ predictions:{ az:{w:10} }, actual:null } }), ['pred.az']).sideBet.predictions.az, { w:10 });
}
{ // games, one at a time
  const stored = doc({ 13: { games:[G('CIN@CLE','post',{awayScore:10,homeScore:27}), G('LV@KC','pre',{spread:-7,manualSpread:true,book:'hand'})], picks:{} } });
  const older = doc({ 13: { games:[G('CIN@CLE','in',{awayScore:7,homeScore:14}), G('LV@KC','pre',{spread:-6.5,book:'DK'})], picks:{} } });
  const m = claimed(stored, older, []);
  eq("a final game is not put back to live", m.weeks[13].games.find(g=>g.id==='CIN@CLE').status, 'post');
  eq("a hand-set line survives a feed copy", m.weeks[13].games.find(g=>g.id==='LV@KC').spread, -7);
  eq("a claimed hand edit is taken as sent",
     claimed(stored, doc({ 13: { games:[G('LV@KC','pre',{spread:-3,manualSpread:true})] } }), ['13.game.LV@KC']).weeks[13].games.find(g=>g.id==='LV@KC').spread, -3);
  const drop = claimed(doc({ 13: { games:[G('A@B','pre'),G('C@D','pre')], picks:{ az:{'A@B':'home','C@D':'away'} } } }),
                       doc({ 13: { games:[G('C@D','pre')], dropped:['A@B'], picks:{} } }), []);
  eq("a dropped game stays dropped", drop.weeks[13].games.map(g=>g.id), ['C@D']);
  eq("with everybody's pick on it", drop.weeks[13].picks.az, {'C@D':'away'});
  eq("and stays dropped when a phone still has it", claimed(drop, doc({ 13: { games:[G('A@B','pre'),G('C@D','pre')] } }), []).weeks[13].games.map(g=>g.id), ['C@D']);
  eq("the box score and its final-read mark are kept", (() => { const x = claimed(doc({ 13: { brownStats:{p:{rushTD:1}}, brownFinal:true } }), doc({ 13: {} }), []).weeks[13]; return [Object.keys(x.brownStats), x.brownFinal]; })(), [['p'], true]);
}
{ // second review: picks per game, week values, lines by time, final box score, postponed
  const stored = doc({ 15: { games:[G('A@B','pre'),G('C@D','pre'),G('E@F','pre')], picks:{ kz:{'A@B':'home','C@D':'away'} }, linesLocked:true, lastLinesPull:500 } });
  const sunday = doc({ 15: { games:[G('A@B','pre'),G('C@D','pre'),G('E@F','pre')], picks:{ kz:{'E@F':'home'} }, linesLocked:false, lastLinesPull:400 } });
  const m = claimed(stored, sunday, ['15.picks.kz.E@F']);
  eq("a tap on one game claims that game only", m.weeks[15].picks.kz, {'A@B':'home','C@D':'away','E@F':'home'});
  eq("a claimed unpick removes that game only", claimed(stored, doc({ 15: { picks:{ kz:{} } } }), ['15.picks.kz.A@B']).weeks[15].picks.kz, {'C@D':'away'});
  eq("a stale phone cannot reopen locked lines", m.weeks[15].linesLocked, true);
  eq("the commissioner's claimed reopen goes through", claimed(stored, sunday, ['15.linesLocked']).weeks[15].linesLocked, false);
  eq("a timestamp keeps the later of the two", m.weeks[15].lastLinesPull, 500);
  const lines = doc({ 15: { games:[G('A@B','pre',{spread:7.5,lineAt:2000})] } });
  eq("an older line does not replace a newer one", claimed(lines, doc({ 15: { games:[G('A@B','pre',{spread:6.5,lineAt:1000})] } }), []).weeks[15].games[0].spread, 7.5);
  eq("a newer line does", claimed(lines, doc({ 15: { games:[G('A@B','pre',{spread:8,lineAt:3000})] } }), []).weeks[15].games[0].spread, 8);
  eq("with no time on either, the board keeps its own", claimed(doc({ 15: { games:[G('A@B','pre',{spread:7})] } }), doc({ 15: { games:[G('A@B','pre',{spread:6})] } }), []).weeks[15].games[0].spread, 7);
  const fin = doc({ 13: { brownStats:{ p:{ rushTD:2 } }, brownFinal:true } });
  eq("a mid-game box score cannot replace the final one", claimed(fin, doc({ 13: { brownStats:{ p:{ rushTD:1 } } } }), []).weeks[13].brownStats, { p:{ rushTD:2 } });
  eq("nor through the old rule", box.__m(fin, doc({ 13: { brownStats:{ p:{ rushTD:1 } } } }), 'kz').weeks[13].brownStats, { p:{ rushTD:2 } });
  eq("a postponed game is not put back to live", claimed(doc({ 13: { games:[G('A@B','postponed')] } }), doc({ 13: { games:[G('A@B','in')] } }), []).weeks[13].games[0].status, 'postponed');
  eq("and live can become postponed", claimed(doc({ 13: { games:[G('A@B','in')] } }), doc({ 13: { games:[G('A@B','postponed')] } }), []).weeks[13].games[0].status, 'postponed');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
