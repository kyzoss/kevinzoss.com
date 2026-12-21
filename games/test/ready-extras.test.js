"use strict";
// Ready extras: other disasters, I'm OK messages, roll call, water and food,
// power planner, damage log, event log, neighbors, drills and quiz, calm kit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const C = require("../private/ready/content.js");
const L = require("../private/ready/logic.js");
const A = require("../private/ready/asklogic.js");

const DASH = String.fromCharCode(0x2014);
const DIR = path.join(__dirname, "..", "private", "ready");
const idx = L.buildIndex(C);
const routes = (q) => L.search(idx, q).map((r) => r.route);
const NEW_IDS = ["hazards", "ok", "rollcall", "supplies", "power", "damage", "log", "neighbors", "drills", "calm"];
const at = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi).getTime();

// ---------------------------------------------------------------- power
test("power bank: capacity x 0.65 / phone battery", () => {
  const r = L.powerBankCharges(10000, 3400);
  assert.equal(r.ok, true);
  assert.equal(r.usableMah, 6500);
  assert.equal(r.charges, 1.9);
  assert.equal(L.powerBankCharges(20000, 5000).charges, 2.6);
  assert.equal(L.powerBankCharges(26800, 4400).charges, 3.9);
  assert.equal(L.powerBankCharges(10000, 5000, 0.8).charges, 1.6);
});
test("power bank: rejects missing or silly sizes", () => {
  assert.equal(L.powerBankCharges(0, 3400).ok, false);
  assert.equal(L.powerBankCharges(10000, "x").ok, false);
  assert.equal(L.powerBankCharges(5e7, 3000).ok, false);
});
test("generator run time from tank, rated watts and load", () => {
  const g = L.generatorRuntime({ tankGal: 1, ratedW: 2000, loadW: 500 });
  assert.equal(g.ok, true);
  assert.equal(g.galPerHour, 0.185); // 0.05*2 + 0.17*0.5
  assert.equal(g.hours, 5.4);
  assert.equal(g.loadPct, 25);
  assert.equal(g.overload, false);
  const big = L.generatorRuntime({ tankGal: 4, ratedW: 3500, loadW: 1750 });
  assert.ok(big.hours > 8 && big.hours < 10, String(big.hours));
  assert.equal(L.generatorRuntime({ tankGal: 1, ratedW: 1000, loadW: 1500 }).overload, true);
  assert.ok(L.generatorRuntime({ tankGal: 1, ratedW: 2000, loadW: 2000 }).hours < g.hours, "more load, less time");
  assert.equal(L.generatorRuntime({ tankGal: 0, ratedW: 2000, loadW: 100 }).ok, false);
  assert.equal(L.generatorRuntime({ tankGal: 1, ratedW: 0, loadW: 100 }).ok, false);
});
test("appliance load: running total and motor start-up peak", () => {
  const byId = Object.fromEntries(C.POWER.appliances.map((a) => [a.id, a]));
  const l = L.applianceLoad([{ ...byId.fridge, qty: 1 }, { ...byId.cpap, qty: 1 }, { ...byId.phone, qty: 2 }, { ...byId.microwave, qty: 0 }]);
  assert.equal(l.running, 200 + 60 + 20);
  assert.equal(l.peak, 280 + 1000);
  assert.deepEqual(L.applianceLoad([]), { running: 0, peak: 0 });
  for (const need of ["fridge", "cpap", "phone", "lights", "router", "microwave"]) assert.ok(byId[need], need);
  assert.ok(C.POWER.phones.length >= 4 && C.POWER.phones.every((p) => p.mah > 1000));
});

// ---------------------------------------------------------------- water and food
const H4 = { adults: 2, kids: 2, smallPets: 0, largePets: 0 };
test("daily need: 1 gallon a person, pets extra, 2,000 / 1,600 kcal", () => {
  assert.deepEqual(L.dailyNeed(H4), { people: 4, water: 4, kcal: 7200 });
  assert.equal(L.dailyNeed({ adults: 1, kids: 0, smallPets: 1, largePets: 1 }).water, 2);
  // same figures as the Kits page
  assert.equal(L.dailyNeed(H4).water * 3, L.supplies(H4, 3).waterGallons);
  assert.equal(L.dailyNeed(H4).kcal * 3, L.supplies(H4, 3).calories);
});
test("forecast: days of water and food for the household", () => {
  const f = L.supplyForecast({ water: [{ gal: 10 }, { gal: 8 }], food: [{ servings: 30, kcal: 480 }] }, H4, []);
  assert.equal(f.waterDays, 4.5);
  assert.equal(f.foodDays, 2);
  assert.equal(L.forecastText(f), "Water lasts 4.5 days, food 2 days at this rate.");
});
test("forecast: pets add water, pet food is not counted for people", () => {
  const h = { adults: 2, kids: 0, smallPets: 0, largePets: 2 };
  const f = L.supplyForecast({ water: [{ gal: 35 }], food: [{ servings: 10, kcal: 400 }, { servings: 100, kcal: 400, pet: true }] }, h, []);
  assert.equal(f.need.water, 3.5);
  assert.equal(f.waterDays, 10);
  assert.equal(f.storedKcal, 4000);
  assert.equal(f.foodDays, 1);
});
test("forecast: zero supply is 0 days, nobody counted is no forecast", () => {
  const z = L.supplyForecast({ water: [], food: [] }, H4, []);
  assert.equal(z.waterDays, 0);
  assert.equal(z.foodDays, 0);
  assert.equal(L.forecastText(z), "Water lasts 0 days, food 0 days at this rate.");
  const nobody = L.supplyForecast({ water: [{ gal: 5 }] }, { adults: 0, kids: 0 }, []);
  assert.equal(nobody.waterDays, null);
  assert.match(L.forecastText(nobody), /Add the people/);
  assert.equal(L.supplyForecast(null, null, null).waterDays, null);
});
test("forecast: logged use is subtracted, and the higher rate wins (never plan on rationing)", () => {
  const inv = { water: [{ gal: 40 }], food: [{ servings: 100, kcal: 360 }] };
  const heavy = L.supplyForecast(inv, H4, [{ date: "2026-12-20", gal: 6, kcal: 9000 }, { date: "2026-12-21", gal: 6, kcal: 9000 }]);
  assert.equal(heavy.leftWater, 28);
  assert.equal(heavy.waterRate, 6);
  assert.equal(heavy.waterDays, 4.6);
  assert.equal(heavy.loggedDays, 2);
  const light = L.supplyForecast(inv, H4, [{ date: "2026-12-20", gal: 1, kcal: 1000 }]);
  assert.equal(light.waterRate, 4, "uses the planned 4 gallons, not the logged 1");
  assert.equal(light.waterDays, 9.7);
});
test("expiry warnings for rotation", () => {
  const now = at(2026, 12, 21, 10, 0);
  assert.equal(L.expiryStatus("2026-12-01", now), "expired");
  assert.equal(L.expiryStatus("2026-12-21", now), "soon");
  assert.equal(L.expiryStatus("2027-01-15", now), "soon");
  assert.equal(L.expiryStatus("2027-06-01", now), "ok");
  assert.equal(L.expiryStatus("", now), "");
  assert.equal(L.expiryStatus("soon", now), "");
});

// ---------------------------------------------------------------- roll call
test("roll call summary line", () => {
  const t = at(2026, 12, 21, 14, 14);
  const list = [{ status: "safe", t: t - 60000 }, { status: "safe", t }, { status: "safe" }, { status: "unknown" }];
  assert.equal(L.rollcallSummary(list), "3 of 4 safe, 1 unknown, last update 2:14 pm");
  const mixed = [{ status: "safe", t: at(2026, 12, 21, 9, 5) }, { status: "injured" }, { status: "missing" }, { status: "bogus" }];
  assert.equal(L.rollcallSummary(mixed), "1 of 4 safe, 1 injured, 1 missing, 1 unknown, last update 9:05 am");
});
test("roll call: pets counted apart, empty and no updates", () => {
  const t = at(2026, 12, 21, 0, 30);
  assert.equal(L.rollcallSummary([{ status: "safe", t }, { status: "safe", pet: true }, { status: "missing", pet: true }]), "1 of 1 safe, last update 12:30 am. Pets: 1 of 2 safe, 1 missing");
  assert.match(L.rollcallSummary([]), /No one listed yet/);
  assert.equal(L.rollcallSummary([{ status: "unknown" }]), "0 of 1 safe, 1 unknown, no updates yet");
  assert.deepEqual(L.ROLL, ["safe", "injured", "missing", "unknown"]);
});

// ---------------------------------------------------------------- I'm OK messages
const plan = (() => {
  const p = L.defaultPlan();
  p.address = "123 Example St, El Segundo";
  p.meetHome = "the big tree"; p.meetHood = "Library Park"; p.meetOut = "Grandma's in Torrance";
  p.outName = "Aunt Rosa"; p.outPhone = "+1 (602) 555-0144";
  p.members.push({ name: "Alex", phone: "310 555 0101", kid: false }, { name: "Sam", phone: "310-555-0102", kid: false }, { name: "Maya", phone: "", kid: true });
  return L.validatePlan(p);
})();
test("sms link: Android uses ?body=, several recipients joined with commas", () => {
  const u = L.smsLink(["310 555 0101", "+1 (602) 555-0144"], "We are OK & safe?", false);
  assert.equal(u, "sms:3105550101,+16025550144?body=We%20are%20OK%20%26%20safe%3F");
});
test("sms link: iOS uses &body=, drops blanks and duplicates, works with no numbers", () => {
  assert.equal(L.smsLink(["310-555-0101", "", "(310) 555-0101", null], "Hi", true), "sms:3105550101&body=Hi");
  assert.equal(L.smsLink([], "OK", true), "sms:&body=OK");
  assert.equal(L.smsLink(null, "", false), "sms:?body=");
  const body = "Line 1\nGPS: 33.91920, -118.41650 #1";
  assert.equal(decodeURIComponent(L.smsLink(["1"], body, true).split("&body=")[1]), body);
});
test("recipients come from the plan, out-of-area contact first", () => {
  const r = L.planRecipients(plan);
  assert.deepEqual(r.map((x) => x.name), ["Aunt Rosa", "Alex", "Sam"]);
  assert.equal(r[0].out, true);
  assert.deepEqual(L.planRecipients(L.defaultPlan()), []);
  assert.deepEqual(L.planRecipients(null), []);
});
test("message templates use plan names, meeting places and address", () => {
  assert.equal(L.okMessage("home", plan), "Alex, Sam and Maya: We are OK at home. (123 Example St, El Segundo) Text, do not call.");
  assert.equal(L.okMessage("meet1", plan, { who: ["Alex"] }), "Alex: We are OK. Going to meeting place 1: the big tree. Text, do not call.");
  assert.match(L.okMessage("meet2", plan), /meeting place 2: Library Park/);
  assert.match(L.okMessage("meet3", plan), /meeting place 3: Grandma's in Torrance/);
  assert.match(L.okMessage("leaving", plan, { place: "the shelter", time: "3:30 pm" }), /Leaving for the shelter at 3:30 pm\./);
  assert.match(L.okMessage("leaving", plan), /Leaving for Grandma's in Torrance at now/);
});
test("help message lists needs, address and GPS", () => {
  const m = L.okMessage("help", plan, { needs: ["injured", "trapped", "water", "nonsense"], gps: { lat: 33.9192, lon: -118.4165 } });
  assert.equal(m, "Alex, Sam and Maya: WE NEED HELP: someone is injured, someone is trapped and we have no water. We are at 123 Example St, El Segundo. GPS: 33.91920, -118.41650.");
});
test("message templates handle an empty plan", () => {
  const e = L.defaultPlan();
  assert.equal(L.okMessage("home", e), "We are OK at home. Text, do not call.");
  assert.equal(L.okMessage("meet1", e), "We are OK. Going to meeting place 1: our meeting place near the house. Text, do not call.");
  assert.equal(L.okMessage("help", e), "WE NEED HELP.");
  assert.equal(L.okMessage("leaving", e), "We are OK. Leaving for a safe place at now. Text, do not call.");
  assert.equal(L.okMessage("home", null, null), "We are OK at home. Text, do not call.");
  for (const k of ["home", "meet1", "meet2", "meet3", "leaving", "help"]) assert.ok(!/undefined|null|NaN/.test(L.okMessage(k, e, { gps: { lat: NaN, lon: 1 } })), k);
});

// ---------------------------------------------------------------- event log
test("event log counts per day split at local midnight", () => {
  const entries = [
    { t: at(2026, 12, 20, 23, 50), kind: "aftershock" },
    { t: at(2026, 12, 20, 23, 59), kind: "power" },
    { t: at(2026, 12, 21, 0, 10), kind: "aftershock" },
    { t: at(2026, 12, 21, 0, 0), kind: "aftershock" },
    { t: NaN, kind: "aftershock" }, null,
  ];
  assert.deepEqual(L.logCounts(entries), [
    { day: "2026-12-21", total: 2, aftershocks: 2 },
    { day: "2026-12-20", total: 2, aftershocks: 1 },
  ]);
  assert.deepEqual(L.logCounts([]), []);
});
test("event log exports as text in time order", () => {
  const txt = L.logText([
    { t: at(2026, 12, 21, 14, 14), kind: "aftershock", strength: "strong" },
    { t: at(2026, 12, 21, 9, 5), kind: "water", note: "boil notice" },
    { t: at(2026, 12, 21, 10, 0), kind: "weird" },
  ]);
  assert.equal(txt, "2026-12-21 9:05 am  Water off: boil notice\n2026-12-21 10:00 am  Note\n2026-12-21 2:14 pm  Aftershock (strong)");
  assert.equal(L.fmtTime(at(2026, 1, 1, 0, 5)), "12:05 am");
  assert.equal(L.fmtTime(at(2026, 1, 1, 12, 0)), "12:00 pm");
});

// ---------------------------------------------------------------- neighbors
const NB = [
  { name: "Lee", skills: [], tools: [], needs: ["elderly", "alone", "medical"], status: "" },
  { name: "Garcia", skills: ["spanish", "construction"], tools: ["ladder", "generator"], needs: ["infant"], status: "ok" },
  { name: "Patel", skills: ["medical"], tools: ["firstaid"], needs: [], status: "checked" },
  { name: "Okafor", skills: ["ham"], tools: ["water"], needs: ["disability"], status: "help" },
  { name: "Brown", skills: [], tools: [], needs: ["pets"], status: "away" },
  { name: "Adams", skills: [], tools: [], needs: ["elderly"], status: "checked" },
];
test("neighbor filter: who can help with", () => {
  assert.deepEqual(L.neighborFilter(NB, "skills", "medical").map((n) => n.name), ["Patel"]);
  assert.deepEqual(L.neighborFilter(NB, "tools", "generator").map((n) => n.name), ["Garcia"]);
  assert.deepEqual(L.neighborFilter(NB, "needs", "medical").map((n) => n.name), ["Lee"]);
  assert.deepEqual(L.neighborFilter(NB, "skills", "nope"), []);
  assert.deepEqual(L.neighborFilter([{ name: "x" }, null], "skills", "ham"), []);
});
test("neighbor check-first order: needs help, unchecked, not home, checked; OK left out", () => {
  assert.deepEqual(L.checkFirst(NB).map((n) => n.name), ["Okafor", "Lee", "Brown", "Adams"]);
  const tags = C.NEIGHBOR_TAGS;
  for (const g of ["skills", "tools", "needs", "status"]) assert.ok(tags[g].length >= 4, g);
  for (const k of ["medical", "ham", "construction"]) assert.ok(tags.skills.some((t) => t[0] === k), k);
  for (const k of ["generator", "chainsaw", "ladder", "water"]) assert.ok(tags.tools.some((t) => t[0] === k), k);
  for (const k of ["elderly", "disability", "infant", "pets", "medical"]) assert.ok(tags.needs.some((t) => t[0] === k), k);
});

// ---------------------------------------------------------------- quiz
test("quiz: 20+ questions, kids and adults, exactly one correct answer each with an explanation", () => {
  assert.ok(C.QUIZ.length >= 20, String(C.QUIZ.length));
  assert.ok(C.QUIZ.filter((q) => q.level === "kids").length >= 10);
  assert.ok(C.QUIZ.filter((q) => q.level === "adults").length >= 10);
  const seen = new Set();
  const allRoutes = new Set(idx.map((e) => e.route));
  for (const q of C.QUIZ) {
    assert.ok(["kids", "adults"].includes(q.level), q.q);
    assert.ok(!seen.has(q.q), "dup " + q.q); seen.add(q.q);
    assert.ok(Array.isArray(q.a) && q.a.length === 3, q.q);
    assert.equal(new Set(q.a).size, q.a.length, "options differ: " + q.q);
    assert.ok(Number.isInteger(q.c) && q.c >= 0 && q.c < q.a.length, "one valid correct index: " + q.q);
    assert.ok(typeof q.why === "string" && q.why.length > 20, "explanation: " + q.q);
    if (q.route) assert.ok(allRoutes.has(q.route), "route " + q.route);
  }
  // answers are not always in the same slot
  assert.ok(new Set(C.QUIZ.map((q) => q.c)).size === 3);
});
test("quiz answers agree with the guide", () => {
  const ans = (re) => { const q = C.QUIZ.find((x) => re.test(x.q)); return q.a[q.c]; };
  assert.equal(ans(/water.*per person per day/), "1 gallon");
  assert.equal(ans(/drops of 6%/), L.BLEACH["6"].clear + " drops");
  assert.match(ans(/run a generator/), /20 feet/);
  assert.match(ans(/downed power line/), /30 feet/);
  assert.match(ans(/Tsunami Advisory/), /out of the water/);
  assert.match(ans(/doorway/), /^No/);
  assert.match(ans(/CPR compressions/), /100 to 120/);
  assert.match(ans(/tourniquet/), /2 to 3 inches above the wound, not on a joint/);
  assert.equal(ans(/suicide/), "988");
  assert.match(ans(/ground starts shaking/), /Drop, Cover, Hold On/);
  assert.match(ans(/rotten eggs/), /get outside/);
  // the guide says the same things
  const fa = (id) => C.FIRST_AID.find((x) => x.id === id).steps.join(" ");
  assert.match(fa("cpr"), /100 to 120/);
  assert.match(L.flatten(C.SECTIONS.find((s) => s.id === "home").articles).join(" "), /at least 20 feet/);
});
test("quiz stars and question picking", () => {
  assert.equal(L.quizStars(10, 10), 3);
  assert.equal(L.quizStars(9, 10), 3);
  assert.equal(L.quizStars(7, 10), 2);
  assert.equal(L.quizStars(4, 10), 1);
  assert.equal(L.quizStars(3, 10), 0);
  assert.equal(L.quizStars(0, 0), 0);
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const ids = L.pickQuiz(C.QUIZ, "kids", 10, rand);
  assert.equal(ids.length, 10);
  assert.equal(new Set(ids).size, 10);
  assert.ok(ids.every((i) => C.QUIZ[i].level === "kids"));
  assert.equal(L.pickQuiz(C.QUIZ, "adults").length, C.QUIZ.filter((q) => q.level === "adults").length);
  assert.deepEqual(L.pickQuiz(C.QUIZ, "nobody", 5), []);
});

// ---------------------------------------------------------------- drills
test("drills: five drills with timed steps and a quarterly .ics reminder", () => {
  const d = C.EXTRAS.find((s) => s.id === "drills").articles.filter((a) => a.minutes);
  assert.deepEqual(d.map((x) => x.id), ["dcho", "evac", "shutoffs", "kit", "sdr"]);
  for (const x of d) assert.equal(x.times.length, x.blocks[0].steps.length, x.id);
  assert.match(L.flatten(d.find((x) => x.id === "shutoffs").blocks).join(" "), /Do not turn the valve/);
  const ics = L.makeDrillIcs(new Date("2026-12-21T10:00:00Z"), ["Drop, Cover, Hold On", "Kit check"]);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.trim().endsWith("END:VCALENDAR"));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 1);
  assert.match(ics, /RRULE:FREQ=MONTHLY;INTERVAL=3/);
  assert.match(ics, /DTSTART;VALUE=DATE:20270322/);
  for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, line);
  assert.match(ics.replace(/\r\n /g, ""), /Ideas: Drop\\, Cover\\, Hold On\\, Kit check/);
});

// ---------------------------------------------------------------- damage log
test("damage: photo resize maths, money and totals", () => {
  assert.deepEqual(L.fitSize(4032, 3024, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(L.fitSize(3024, 4032, 1600), { w: 1200, h: 1600 });
  assert.deepEqual(L.fitSize(800, 600, 1600), { w: 800, h: 600 });
  assert.deepEqual(L.fitSize(0, 600), { w: 0, h: 0 });
  assert.equal(L.fmtMoney(1234567.4), "$1,234,567");
  assert.equal(L.fmtMoney(0), "$0");
  assert.equal(L.damageTotal([{ value: 1200 }, { value: "650" }, { value: -5 }, null]), 1850);
});
test("damage: JSON backup round trip keeps photos, import rejects junk and unsafe data", () => {
  const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==";
  const text = L.exportDamage([{ id: "a1", ts: 1, room: "Garage", desc: "Crack", value: 1200, photo, thumb: photo }], Date.UTC(2026, 11, 21));
  const r = L.importDamage(text);
  assert.equal(r.ok, true);
  assert.equal(r.entries[0].photo, photo);
  assert.equal(r.entries[0].room, "Garage");
  assert.equal(L.importDamage("nope").ok, false);
  assert.equal(L.importDamage(JSON.stringify({ app: "ready", kind: "family-plan", plan: {} })).ok, false);
  const evil = L.importDamage(JSON.stringify({ app: "ready", kind: "damage-log", entries: [{ id: "x", photo: "javascript:alert(1)", thumb: "data:text/html;base64,AAAA", room: 5 }, "junk"] }));
  assert.equal(evil.entries.length, 1);
  assert.equal(evil.entries[0].photo, "");
  assert.equal(evil.entries[0].thumb, "");
  assert.equal(evil.entries[0].room, "5");
});

// ---------------------------------------------------------------- content and search
test("extra sections: ten, unique ids, no clash with the twelve, articles with blocks", () => {
  assert.deepEqual(C.EXTRAS.map((s) => s.id), NEW_IDS);
  const main = new Set(C.SECTIONS.map((s) => s.id));
  for (const s of C.EXTRAS) {
    assert.ok(!main.has(s.id), s.id);
    assert.ok(s.title && s.short && s.intro && s.kw.length, s.id);
    const ids = (s.articles || []).map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length, s.id);
    for (const a of s.articles) assert.ok(a.blocks.length && a.title, s.id + "/" + a.id);
  }
});
test("other disasters: shelter in place, smoke, heat, floods and tsunami alerts say the right things", () => {
  const h = C.EXTRAS.find((s) => s.id === "hazards");
  const art = (id) => L.flatten(h.articles.find((a) => a.id === id).blocks).join(" ").replace(/\*\*/g, "");
  assert.deepEqual(h.articles.map((a) => a.id), ["refinery", "lax", "smoke", "wildfire", "heat", "outage", "flood", "tsunami-alerts", "pandemic"]);
  const r = art("refinery");
  for (const re of [/Go inside/, /Close and lock all windows and doors/, /Turn off the heating, air conditioning and all fans/, /few or no windows/, /wet towels/, /KNX 1070 AM or KFI 640 AM/, /Do not go outside to look/]) assert.match(r, re);
  assert.match(art("lax"), /same shelter-in-place steps/);
  const smoke = h.articles.find((a) => a.id === "smoke");
  assert.equal(smoke.blocks.find((b) => b.table).table.rows.length, 6);
  assert.match(art("smoke"), /N95/);
  assert.match(art("smoke"), /Cloth masks.*do not protect/);
  assert.match(art("smoke"), /MERV 13/);
  assert.match(art("wildfire"), /Ready \(now\).*Set.*Go \(leave early\)/);
  assert.match(art("heat"), /Never leave children, older people or pets in a parked car/);
  assert.match(art("heat"), /103 F/);
  assert.match(art("flood"), /6 inches of moving water/);
  const t = art("tsunami-alerts");
  assert.match(t, /Tsunami Warning.*high ground or inland now/);
  assert.match(t, /Tsunami Advisory.*Get out of the water and off the beach/);
  assert.match(t, /Tsunami Watch.*be ready to act/);
  assert.match(t, /sea suddenly pull back/);
  // aftershock wording is the guide's own, not a new claim
  const logA = L.flatten(C.EXTRAS.find((s) => s.id === "log").articles[0].blocks[0]).join(" ");
  const afterA = L.flatten(C.SECTIONS.find((s) => s.id === "after").articles.find((a) => a.id === "aftershocks").blocks).join(" ");
  assert.ok(afterA.includes(logA.split(". ")[0].replace(/\*\*/g, "**")), "aftershock text reused");
  // planning figures stated as estimates
  assert.match(L.flatten(C.EXTRAS.find((s) => s.id === "supplies").articles).join(" "), /planning estimates/);
  assert.match(L.flatten(C.EXTRAS.find((s) => s.id === "neighbors").articles).join(" "), /Community Emergency Response Team/);
  assert.match(L.flatten(C.EXTRAS.find((s) => s.id === "damage").articles).join(" "), /disasterassistance\.gov or 1-800-621-3362/);
  assert.match(L.flatten(C.EXTRAS.find((s) => s.id === "calm").articles).join(" "), /call or text 988/);
});
test("search finds every new section by its keywords", () => {
  const want = {
    smoke: "hazards/smoke", refinery: "hazards/refinery", "shelter in place": "hazards/refinery", "power bank": "power", insurance: "damage",
    aftershock: "log", neighbor: "neighbors", drill: "drills", grounding: "calm/grounding", "roll call": "rollcall",
    "im ok": "ok", sms: "ok", "days left": "supplies", generator: "power/generator", cert: "neighbors/organize",
    quiz: "drills", heat: "hazards/heat", flood: "hazards/flood", "tsunami advisory": "hazards/tsunami-alerts", lax: "hazards/lax", "box breathing": "calm/breathing",
  };
  for (const [q, r] of Object.entries(want)) assert.ok(routes(q).slice(0, 10).some((x) => x === r || x.startsWith(r + "/")), q + " -> " + r + " got " + routes(q).slice(0, 10).join(" "));
  // the original top answers are unchanged
  assert.equal(routes("tsunami")[0], "now/tsunami");
  assert.equal(routes("gas")[0], "home/gas");
});
test("Ask grounds answers in the new sections too", () => {
  for (const e of idx) assert.ok(A.cardFor(C, e.route), "card for " + e.route);
  const card = A.cardFor(C, "hazards/refinery");
  assert.match(A.cardText(card), /KNX 1070/);
  assert.ok(A.cardFor(C, "power").lines.length > 0);
});

// ---------------------------------------------------------------- hub wiring and hygiene
test("app wiring: tiles for every new section, extras.js loaded and kept offline", () => {
  const app = fs.readFileSync(path.join(DIR, "app.js"), "utf8");
  const groups = app.slice(app.indexOf("var GROUPS"), app.indexOf("var SPECIAL_TILES"));
  for (const id of NEW_IDS) assert.ok(groups.includes('"' + id + '"'), "tile " + id);
  assert.ok(groups.indexOf('"hazards"') < groups.indexOf("Track and coordinate"), "hazards next to Right now");
  assert.ok(app.includes('"/play/ready/extras.js"'), "offline check covers extras.js");
  const html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
  assert.ok(html.indexOf('src="extras.js"') > 0 && html.indexOf('src="extras.js"') < html.indexOf('src="app.js"'));
  assert.ok(html.indexOf('src="extras.js"') > html.indexOf('src="logic.js"'));
  const x = fs.readFileSync(path.join(DIR, "extras.js"), "utf8");
  for (const k of ["kz.ready.rollcall.v1", "kz.ready.supplies.v1", "kz.ready.log.v1", "kz.ready.neighbors.v1", "kz.ready.calm.v1", '"kz-ready"', '"damage"']) assert.ok(x.includes(k), k);
  assert.match(x, /capture="environment"/);
  assert.match(x, /image\/jpeg/);
});
test("no em dash, no http(s), no unknown phone numbers in the new and changed files", () => {
  const ALLOWED = new Set(["1-800-222-1222", "1-800-621-3362", "1-800-733-2767", "1-800-611-1911", "1-800-427-2200"]);
  const pat = /(?:\+?1[-. ]?)?\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g;
  for (const f of ["extras.js", "app.js", "logic.js", "content.js", "style.css", "index.html", "asklogic.js"]) {
    const txt = fs.readFileSync(path.join(DIR, f), "utf8");
    assert.ok(!txt.includes(DASH), "em dash in " + f);
    assert.ok(!/https?:\/\//.test(txt.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "")), "URL in " + f);
    assert.ok(!/fetch\(/.test(txt) || f === "asklogic.js", "fetch in " + f);
    for (const m of txt.match(pat) || []) assert.ok(ALLOWED.has(m.trim()), "phone " + m + " in " + f);
  }
  assert.ok(!fs.readFileSync(__filename, "utf8").includes(DASH));
  const logic = fs.readFileSync(path.join(DIR, "logic.js"), "utf8");
  assert.ok(!/document\.|window\.|localStorage|Date\.now/.test(logic), "logic stays pure");
});
test("styles: night mode, print door sign and photos, reduced motion, 48px targets", () => {
  const css = fs.readFileSync(path.join(DIR, "style.css"), "utf8");
  assert.match(css, /\.printplan\.sign \.ds-t/);
  assert.match(css, /\.printplan \.pp-photo/);
  assert.match(css, /:root\[data-theme="night"\] \.seg\.status/);
  assert.match(css, /prefers-reduced-motion/);
  for (const m of css.matchAll(/min-height:\s*(\d+)px/g)) assert.ok(+m[1] >= 44 || +m[1] === 0, "small target " + m[0]);
});

// ---------------------------------------------------------------- render every route (fake DOM)
function fakeEl(sel) {
  const t = { innerHTML: "", textContent: "", value: "", dataset: {}, style: {}, hidden: false, sel,
    classList: { add() {}, remove() {}, toggle() { return false; }, contains() { return false; } } };
  return new Proxy(t, { get: (o, k) => (k in o ? o[k] : k === "getBoundingClientRect" ? () => ({ top: 0 }) : () => undefined), set: (o, k, v) => { o[k] = v; return true; } });
}
function makeExtras(stored) {
  const ctx = { window: null, navigator: { userAgent: "test", maxTouchPoints: 0 }, document: { getElementById: (id) => fakeEl("#" + id), createElement: () => fakeEl("new") },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, scrollY: 0, scrollTo() {}, scrollBy() {}, confirm: () => true, console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIR, "extras.js"), "utf8"), ctx);
  const els = new Map();
  const $ = (sel, root) => { const k = (root && root.sel ? root.sel + " " : "") + sel; if (!els.has(k)) els.set(k, fakeEl(k)); return els.get(k); };
  const view = fakeEl("view"), printEl = fakeEl("print");
  const api = {
    C, L, view, esc: (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"), md: (s) => String(s), $, $$: () => [], toast() {},
    load: (k, d) => (k in stored ? JSON.parse(JSON.stringify(stored[k])) : d), store: () => true, download() {}, copyText() {},
    renderBlocks: (b) => "<p>" + L.flatten(b).join(" ") + "</p>", mountEmbeds() {}, onLeave() {}, getPlan: () => plan,
    household: () => ({ adults: 2, kids: 1, smallPets: 0, largePets: 1 }), today: () => "2026-12-21", telHref: (n) => "tel:" + n,
    vibrate() {}, beep() {}, keepAwake: () => Promise.resolve(false), mountBreathing() {}, printEl, setPrint() {},
  };
  const X = ctx.ReadyExtras(api);
  return { X, html: () => view.innerHTML + [...els.values()].map((e) => e.innerHTML).join("") + printEl.innerHTML, reset: () => els.clear() };
}
test("every new route renders without throwing, empty and with data", () => {
  const now = Date.now();
  const full = {
    "kz.ready.rollcall.v1": { s: { "m:Alex": { status: "safe", place: "Home", t: now, hist: [{ t: now, status: "safe", place: "Home" }] } }, extra: [{ id: "g1", name: "Guest", pet: false }] },
    "kz.ready.supplies.v1": { water: [{ id: "w", name: "Jug", gal: 5, expires: "2026-01-01" }], food: [{ id: "f", name: "Bars", servings: 10, kcal: 300, expires: "" }], usage: [{ id: "u", date: "2026-12-20", gal: 3, kcal: 2000 }] },
    "kz.ready.log.v1": { entries: [{ id: "e", t: now, kind: "aftershock", strength: "strong", note: "" }, { id: "f", t: now - 9e7, kind: "note", note: "x" }] },
    "kz.ready.neighbors.v1": { list: [{ id: "n", name: "Lee", needs: ["elderly"], skills: ["medical"], tools: [], status: "help", st: now }] },
    "kz.ready.calm.v1": { entries: [{ id: "c", t: now, mood: 2, note: "hard day" }, { id: "d", t: now, mood: 1 }, { id: "e", t: now, mood: 2 }] },
    "kz.ready.drills.v1": { done: { dcho: "2026-01-01" }, best: { kids: { score: 8, total: 10 } } },
    "kz.ready.ok.v1": { kind: "help", needs: ["injured"], sign: { type: "help", names: "A" } },
    "kz.ready.power.v1": { bank: 20000, phone: "android", tank: 2, rated: 3000, qty: { fridge: 1 } },
  };
  for (const stored of [{}, full, { "kz.ready.log.v1": "garbage", "kz.ready.supplies.v1": [1, 2], "kz.ready.neighbors.v1": { list: "x" } }]) {
    const { X, html, reset } = makeExtras(stored);
    for (const id of NEW_IDS) {
      assert.equal(X.has(id), true, id);
      for (const sub of ["", (C.EXTRAS.find((s) => s.id === id).articles[0] || {}).id, "quiz"]) {
        reset();
        assert.doesNotThrow(() => X.render(id, sub), id + "/" + sub);
        const out = html();
        assert.ok(out.includes(X.title(id).replace(/'/g, "&#39;")), "title " + id);
        assert.ok(!/undefined|NaN|\[object/.test(out), "bad text in " + id + ": " + (out.match(/.{40}(undefined|NaN|\[object).{20}/) || [""])[0]);
      }
    }
    assert.equal(X.has("now"), false);
    assert.equal(X.has("nope"), false);
  }
});
