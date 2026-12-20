"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const C = require("../private/ready/content.js");
const L = require("../private/ready/logic.js");

const DASH = String.fromCharCode(0x2014);
const DIR = path.join(__dirname, "..", "private", "ready");
const OWN = ["index.html", "style.css", "app.js", "content.js", "logic.js"];
const idx = L.buildIndex(C);
const routes = (q) => L.search(idx, q).map((r) => r.route);

// ---------------------------------------------------------------- bleach
test("bleach: 6% table, clear and cloudy, per gallon", () => {
  assert.equal(L.bleachDose({ strength: 6, amount: 1, unit: "gal", cloudy: false }).drops, 8);
  assert.equal(L.bleachDose({ strength: 6, amount: 1, unit: "gal", cloudy: true }).drops, 16);
  assert.equal(L.bleachDose({ strength: "6", amount: 2, unit: "gal" }).drops, 16);
  assert.equal(L.bleachDose({ strength: 6, amount: 5, unit: "gal", cloudy: true }).drops, 80);
});

test("bleach: 8.25% table, clear and cloudy, per gallon", () => {
  assert.equal(L.bleachDose({ strength: 8.25, amount: 1, unit: "gal" }).drops, 6);
  assert.equal(L.bleachDose({ strength: "8.25", amount: 1, unit: "gal", cloudy: true }).drops, 12);
  assert.equal(L.bleachDose({ strength: 8.25, amount: 4, unit: "gal" }).drops, 24);
  assert.equal(L.bleachDose({ strength: 8.25, amount: 10, unit: "gal", cloudy: true }).drops, 120);
});

test("bleach: litres convert and never under-dose by more than a quarter drop", () => {
  const cases = [[6, false], [6, true], [8.25, false], [8.25, true]];
  for (const [s, cloudy] of cases) {
    for (const litres of [1, 2, 3.785, 10, 20]) {
      const r = L.bleachDose({ strength: s, amount: litres, unit: "L", cloudy });
      const exact = L.BLEACH[String(s)][cloudy ? "cloudy" : "clear"] * litres / 3.78541;
      assert.ok(r.drops >= exact - 0.25 && r.drops <= exact + 1, s + "% " + litres + "L " + r.drops + " vs " + exact);
    }
  }
  assert.equal(L.bleachDose({ strength: 6, amount: 3.78541, unit: "L" }).drops, 8);
  assert.equal(L.bleachDose({ strength: 8.25, amount: 3.78541, unit: "L", cloudy: true }).drops, 12);
  assert.equal(L.bleachDose({ strength: 6, amount: 1, unit: "L" }).drops, 2);
  assert.equal(L.bleachDose({ strength: 6, amount: 1, unit: "L", cloudy: true }).drops, 4);
});

test("bleach: rejects bad input and reports wait times", () => {
  assert.equal(L.bleachDose({ strength: 6, amount: 0 }).ok, false);
  assert.equal(L.bleachDose({ strength: 6, amount: "abc" }).ok, false);
  assert.equal(L.bleachDose({ strength: 6, amount: -2 }).ok, false);
  const r = L.bleachDose({ strength: 6, amount: 1 });
  assert.equal(r.waitMinutes, 30);
  assert.equal(r.retestMinutes, 15);
  assert.match(L.bleachDose({ strength: 6, amount: 10, unit: "gal" }).teaspoons, /teaspoon/);
});

// ---------------------------------------------------------------- supplies
test("household water and food: 1 gallon per person per day, 3 days and 2 weeks", () => {
  const h = { adults: 2, kids: 2 };
  const a = L.supplies(h, 3), b = L.supplies(h, 14);
  assert.equal(a.waterGallons, 12);
  assert.equal(b.waterGallons, 56);
  assert.equal(a.meals, 36);
  assert.equal(b.meals, 168);
  assert.equal(a.people, 4);
});

test("household supplies add pet water and clamp silly input", () => {
  const s = L.supplies({ adults: 1, kids: 0, smallPets: 1, largePets: 1 }, 3);
  assert.equal(s.personWaterGallons, 3);
  assert.equal(s.petWaterGallons, 3); // (0.25 + 0.75) * 3
  assert.equal(s.waterGallons, 6);
  assert.equal(s.petFoodDays, 3);
  const z = L.supplies({ adults: -5, kids: "x" }, 3);
  assert.equal(z.people, 0);
  assert.equal(z.waterGallons, 0);
});

// ---------------------------------------------------------------- morse
test("morse: SOS and words", () => {
  assert.equal(L.toMorse("SOS"), "... --- ...");
  assert.equal(L.toMorse("sos"), "... --- ...");
  assert.equal(L.toMorse("Help me"), ".... . .-.. .--. / -- .");
  assert.equal(L.toMorse("911"), "----. .---- .----");
  assert.equal(L.toMorse(""), "");
});

test("morse timeline uses standard unit lengths", () => {
  const tl = L.morseTimeline("... ---");
  const on = tl.filter((s) => s[0]).map((s) => s[1]);
  assert.deepEqual(on, [1, 1, 1, 3, 3, 3]);
  assert.ok(tl.some((s) => !s[0] && s[1] === 3), "letter gap of 3 units");
  assert.ok(L.morseTimeline("... / ...").some((s) => !s[0] && s[1] === 7), "word gap of 7 units");
});

// ---------------------------------------------------------------- coordinates
test("DMS for El Segundo, including negative longitude", () => {
  assert.equal(L.dms(33.92, true).text, "33° 55' 12.0\" N");
  assert.equal(L.dms(-118.42, false).text, "118° 25' 12.0\" W");
  const f = L.formatCoords(33.92, -118.42);
  assert.equal(f.decimal, "33.92000, -118.42000");
  assert.equal(f.ddm, "33° 55.200' N, 118° 25.200' W");
  assert.match(f.spoken, /118\.42000 west/);
});

test("DMS edge cases: rounding to 60 seconds, south and east", () => {
  const d = L.dms(10.99999999, true);
  assert.equal(d.text, "11° 0' 0.0\" N");
  assert.equal(L.dms(-33.8688, true).hemi, "S");
  assert.equal(L.dms(151.2093, false).hemi, "E");
  assert.equal(L.dms(0, false).text, "0° 0' 0.0\" E");
});

test("compass cardinal directions", () => {
  assert.equal(L.cardinal(0), "N");
  assert.equal(L.cardinal(359), "N");
  assert.equal(L.cardinal(90), "E");
  assert.equal(L.cardinal(225), "SW");
  assert.equal(L.cardinal(-90), "W");
});

// ---------------------------------------------------------------- search
test("search finds tourniquet under bleeding", () => {
  assert.equal(routes("tourniquet")[0], "firstaid/bleeding");
});
test("search finds gas under home and utilities", () => {
  assert.equal(routes("gas")[0], "home/gas");
  assert.ok(routes("gas meter").includes("home/gas"));
});
test("search finds tsunami under right now", () => {
  assert.equal(routes("tsunami")[0], "now/tsunami");
});
test("search covers other sections and handles junk", () => {
  assert.ok(routes("bleach").includes("water/purify"));
  assert.ok(routes("choking").includes("firstaid/choking"));
  assert.ok(routes("bowline").includes("library/bowline"));
  assert.ok(routes("myshake").includes("phone/steps"));
  assert.ok(routes("go bag").includes("kits/gobag"));
  assert.ok(routes("compass").includes("tools/compass"));
  assert.ok(routes("KFI").includes("comms/radio"));
  assert.deepEqual(routes(""), []);
  assert.deepEqual(routes("zzqqxx"), []);
  const r = L.search(idx, "water");
  assert.equal(new Set(r.map((x) => x.route)).size, r.length, "no duplicate routes");
});

// ---------------------------------------------------------------- content
test("every first aid topic has steps, a call-for-help line and unique ids", () => {
  assert.ok(C.FIRST_AID.length >= 23, "topics " + C.FIRST_AID.length);
  const ids = new Set();
  for (const t of C.FIRST_AID) {
    assert.ok(!ids.has(t.id), "dup " + t.id); ids.add(t.id);
    assert.ok(Array.isArray(t.steps) && t.steps.length >= 3, t.id + " steps");
    assert.ok(typeof t.call === "string" && t.call.length > 20, t.id + " call");
    assert.ok(t.kw && t.kw.length, t.id + " keywords");
  }
  for (const need of ["cpr", "aed", "choking", "choking-infant", "bleeding", "shock", "crush", "fracture", "head", "burns", "cuts", "eye", "heart", "stroke", "seizure", "asthma", "allergy", "diabetic", "heat", "cold", "co", "bites", "panic"]) assert.ok(ids.has(need), need);
});

test("first aid key facts match guidance", () => {
  const t = (id) => C.FIRST_AID.find((x) => x.id === id).steps.join(" ").replace(/\*\*/g, "");
  assert.match(t("cpr"), /100 to 120 per minute/);
  assert.match(t("cpr"), /2 inches/);
  assert.match(t("cpr"), /hands-only/i);
  assert.match(t("bleeding"), /2 to 3 inches above the wound/);
  assert.match(t("bleeding"), /not on a joint/);
  assert.match(t("bleeding"), /Note the time/);
  assert.match(t("burns"), /20 minutes/);
  assert.match(t("heart"), /325 mg aspirin/);
  assert.match(t("allergy"), /outer thigh/);
  assert.match(t("allergy"), /5 to 15 minutes/);
  assert.match(t("diabetic"), /15 grams/);
  assert.match(t("stroke"), /Balance/);
  const burnsDont = C.FIRST_AID.find((x) => x.id === "burns").dont.join(" ");
  assert.match(burnsDont, /No ice, no butter/);
});

test("checklists and kits are non-empty with unique ids", () => {
  const ids = new Set();
  for (const k of C.KITS) {
    assert.ok(k.items.length >= 5, k.id);
    for (const it of k.items) { assert.ok(!ids.has(it.id), "dup " + it.id); ids.add(it.id); assert.ok(it.t.length > 2); }
  }
  for (const need of ["home", "gobag", "car", "kids", "pets", "docs", "meds", "work"]) assert.ok(C.KITS.some((k) => k.id === need), need);
  // tickable lists inside sections
  for (const s of C.SECTIONS) for (const a of s.articles || []) for (const b of a.blocks) if (b.check) {
    assert.ok(b.items.length > 0);
    for (const [id, text] of b.items) { const full = b.check + "-" + id; assert.ok(!ids.has(full), "dup " + full); ids.add(full); assert.ok(text.length > 5); }
  }
  assert.ok(ids.has("first10-gas") && ids.has("phone-myshake"));
});

test("sections: twelve with unique ids and articles with unique ids", () => {
  assert.deepEqual(C.SECTIONS.map((s) => s.id), ["now", "firstaid", "water", "home", "comms", "tools", "plan", "kits", "phone", "after", "library", "kids"]);
  for (const s of C.SECTIONS) {
    const a = (s.articles || []).map((x) => x.id);
    assert.equal(new Set(a).size, a.length, s.id);
    assert.ok(s.title && s.short && s.intro, s.id);
  }
  assert.equal(new Set(C.TOOLS.map((t) => t.id)).size, C.TOOLS.length);
  assert.ok(C.KNOTS.length >= 5 && C.PHRASES.length >= 10);
});

test("right now covers tsunami, gas, doorway myth and the 10 minute list", () => {
  const now = C.SECTIONS.find((s) => s.id === "now");
  const txt = L.flatten(now.articles).join(" ").replace(/\*\*/g, "");
  assert.match(txt, /sea suddenly pull back/i);
  assert.match(txt, /without waiting|Do not wait for an official warning/i);
  assert.match(txt, /series for hours/);
  assert.match(txt, /doorway/i);
  assert.match(txt, /elevators/i);
  assert.match(txt, /shut off the gas at the meter only then/);
});

test("water facts: hot tub not for drinking, food safety times", () => {
  const w = L.flatten(C.SECTIONS.find((s) => s.id === "water").articles).join(" ");
  assert.match(w, /hot tub/i);
  assert.match(w, /flushing toilets/);
  assert.match(w, /rolling boil for 1 minute/);
  assert.match(w, /about \*\*4 hours/);
  assert.match(w, /\*\*48 hours\*\*/);
  assert.match(w, /When in doubt, throw it out/);
});

// ---------------------------------------------------------------- phone numbers
const ALLOWED = new Set(["911", "988", "1-800-222-1222", "1-800-621-3362", "1-800-733-2767", "1-800-611-1911", "1-800-427-2200"]);
test("phone numbers in the app are exactly the listed national ones", () => {
  const found = new Set();
  const pat = /(?:\+?1[-. ]?)?\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g;
  for (const f of fs.readdirSync(DIR).filter((f) => OWN.includes(f) || /^(content|logic)\w*\.js$/.test(f))) {
    const txt = fs.readFileSync(path.join(DIR, f), "utf8");
    for (const m of txt.match(pat) || []) found.add(m.trim());
  }
  for (const n of found) assert.ok(ALLOWED.has(n), "unexpected phone number " + n);
  for (const n of ALLOWED) if (n.length > 3) assert.ok(found.has(n), "missing " + n);
  const nums = L.defaultPlan().numbers.filter((n) => n.number).map((n) => n.number);
  assert.deepEqual(new Set(nums), ALLOWED);
  // local numbers are blank prompts, never invented
  assert.ok(L.defaultPlan().numbers.some((n) => /El Segundo Police non-emergency \(look up and save\)/.test(n.label) && n.number === ""));
});

// ---------------------------------------------------------------- plan
test("plan export and import round trip", () => {
  const p = L.defaultPlan();
  p.address = "123 Main St, El Segundo";
  p.members.push({ name: "Sam", phone: "555", birthday: "", blood: "O+", meds: "none", allergies: "peanuts", conditions: "", doctor: "", kid: true });
  p.pets.push({ name: "Rex", kind: "dog", vet: "", chip: "985", meds: "" });
  p.numbers.push({ label: "Grandma", number: "555 0100", fixed: false });
  const checks = { items: { "home-water3": true, bogus: "yes" }, dates: { home: "2026-12-01" }, house: { adults: 2, kids: 2 } };
  const text = L.exportPlan(p, checks, Date.UTC(2026, 11, 6));
  const r = L.importPlan(text);
  assert.equal(r.ok, true);
  assert.equal(r.plan.address, p.address);
  assert.equal(r.plan.members[0].name, "Sam");
  assert.equal(r.plan.members[0].kid, true);
  assert.equal(r.plan.pets[0].chip, "985");
  assert.ok(r.plan.numbers.some((n) => n.label === "Grandma" && n.number === "555 0100"));
  assert.deepEqual(r.checks.items, { "home-water3": true });
  assert.equal(r.checks.house.kids, 2);
  assert.equal(r.checks.dates.home, "2026-12-01");
});

test("plan import rejects junk and cannot tamper with fixed national numbers", () => {
  assert.equal(L.importPlan("not json").ok, false);
  assert.equal(L.importPlan(JSON.stringify({ app: "other" })).ok, false);
  const evil = { app: "ready", plan: { numbers: [{ label: "Poison Control", number: "1-900-000-0000", fixed: true }], members: "x", notes: 42 } };
  const r = L.importPlan(JSON.stringify(evil));
  assert.equal(r.ok, true);
  assert.ok(r.plan.numbers.some((n) => n.label === "Poison Control" && n.number === "1-800-222-1222"));
  assert.ok(!r.plan.numbers.some((n) => n.number === "1-900-000-0000"));
  assert.deepEqual(r.plan.members, []);
  assert.equal(r.plan.notes, "42");
  assert.deepEqual(L.validatePlan(null), L.defaultPlan());
});

// ---------------------------------------------------------------- ics
test("ics contains all reminders with recurrence rules", () => {
  const ics = L.makeIcs(new Date("2026-12-06T10:00:00Z"));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.trim().endsWith("END:VCALENDAR"));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 5);
  assert.match(ics, /RRULE:FREQ=MONTHLY;INTERVAL=6/);
  assert.match(ics, /RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU/);
  assert.match(ics, /RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU/);
  assert.match(ics, /RRULE:FREQ=MONTHLY\r\n/);
  const unfolded = ics.replace(/\r\n /g, "");
  for (const s of ["rotate stored water", "check batteries and flashlights", "replace kit food", "test smoke and CO alarms"]) assert.ok(unfolded.includes(s), s);
  // DST dates: 2027-03-14 (second Sunday) and the first Sunday of November 2027 after today
  assert.match(ics, /DTSTART;VALUE=DATE:20270314/);
  assert.match(ics, /DTSTART;VALUE=DATE:20271107/);
  for (const line of ics.split("\r\n")) assert.ok(line.length <= 75, "folded: " + line);
});

// ---------------------------------------------------------------- units, misc
test("unit conversions", () => {
  assert.equal(L.convert(100, "temperature", "C", "F"), 212);
  assert.equal(Math.round(L.convert(40, "temperature", "F", "C") * 10) / 10, 4.4);
  assert.ok(Math.abs(L.convert(1, "volume", "gal", "L") - 3.785) < 0.001);
  assert.equal(Math.round(L.convert(1, "volume", "tsp", "drop")), 99);
  assert.ok(Math.abs(L.convert(1, "distance", "mi", "km") - 1.609) < 0.001);
  assert.ok(Math.abs(L.convert(1, "weight", "kg", "lb") - 2.2046) < 0.001);
  assert.ok(Number.isNaN(L.convert(1, "volume", "gal", "kg")));
});

test("night hours, clock formatting and CPR state", () => {
  assert.equal(L.isNightHour(20), true);
  assert.equal(L.isNightHour(23), true);
  assert.equal(L.isNightHour(3), true);
  assert.equal(L.isNightHour(12), false);
  assert.equal(L.isNightHour(19), false);
  assert.equal(L.fmtClock(125000), "2:05");
  assert.equal(L.fmtClock(3725000), "1:02:05");
  assert.equal(L.cprState(60000, 110).count, 110);
  assert.equal(L.cprState(121000, 110).swapDue, true);
  assert.equal(L.cprState(60000, 110).swapDue, false);
});

// ---------------------------------------------------------------- hygiene and page contract
test("no em dash and no http(s) URLs in any Ready file", () => {
  for (const f of fs.readdirSync(DIR)) {
    const full = path.join(DIR, f);
    if (fs.statSync(full).isDirectory()) continue;
    if (!OWN.includes(f)) continue; // the map files belong to another module
    const txt = fs.readFileSync(full, "utf8");
    assert.ok(!txt.includes(DASH), "em dash in " + f);
    assert.ok(!/https?:\/\//.test(txt.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "")), "external URL in " + f);
    assert.ok(!/fetch\(\s*["']http|<script[^>]+src=["']\/\//.test(txt), "external fetch in " + f);
  }
  assert.ok(!fs.readFileSync(__filename, "utf8").includes(DASH));
});

test("page contract: base href, noindex, theme color, fonts, relative assets, logic has no DOM", () => {
  const html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
  const head = html.slice(html.indexOf("<head>") + 6);
  assert.match(head.replace(/\s+/g, " ").trim(), /^<meta charset="utf-8" \/> <base href="\/play\/ready\/" \/>/);
  assert.ok(html.includes('name="robots" content="noindex"'));
  assert.ok(html.includes('<meta name="theme-color" content="#F3EDE3" />'));
  assert.ok(html.includes('href="/play/"'));
  assert.ok(html.includes("<title>Ready</title>"));
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1];
    assert.ok(u === "/play/" || u === "/play/ready/" || u.startsWith("#") || /^[a-z0-9-]+\.(js|css)$/.test(u), "asset path " + u);
  }
  const css = fs.readFileSync(path.join(DIR, "style.css"), "utf8");
  const fonts = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
  assert.deepEqual(fonts.sort(), ["/fonts/jost-400.woff2", "/fonts/jost-500.woff2", "/fonts/jost-600.woff2", "/fonts/marcellus.woff2"]);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /@media print/);
  assert.match(css, /data-theme="night"/);
  const logic = fs.readFileSync(path.join(DIR, "logic.js"), "utf8");
  assert.ok(!/document\.|window\.|localStorage/.test(logic), "logic has no DOM access");
  const app = fs.readFileSync(path.join(DIR, "app.js"), "utf8");
  for (const k of ["kz.ready.plan.v1", "kz.ready.checks.v1", "kz.ready.prefs.v1"]) assert.ok(app.includes(k), k);
  assert.ok(app.includes("map.html") && app.includes("caches.match"));
  // links to the map module use only the supported deep links
  const all = OWN.map((f) => fs.readFileSync(path.join(DIR, f), "utf8")).join("\n");
  for (const m of all.matchAll(/map\.html\?([a-z_=0-9]+)/g)) assert.match(m[1], /^(near=(hospital|fire_station|pharmacy|drinking_water|shelter|police|supermarket)|pins=1)$/);
});
