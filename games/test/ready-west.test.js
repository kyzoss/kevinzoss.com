"use strict";
// Ready map, western US layer: helpers, the data file and how the viewer uses it.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const M = require("../private/ready/maplogic.js");

const DIR = path.join(__dirname, "..", "private", "ready");
const DATA = path.join(DIR, "data", "west.json");
const BUILD = path.join(__dirname, "..", "scripts", "build-west-data.js");
const DASH = String.fromCharCode(0x2014);
const raw = fs.existsSync(DATA) ? fs.readFileSync(DATA, "utf8") : null;
const W = raw ? JSON.parse(raw) : null;
const C = M.codec(M.WEST_ORIGIN, M.WEST_SCALE);
const MI = 1609.344;

// ---------------------------------------------------------------- helpers
test("route labels: TIGER names become short highway labels", () => {
  const cases = [
    ["I- 5", "I", "CA", "I-5"], ["I-15", "I", "NV", "I-15"], ["I- 15 Bus", "I", "NV", "I-15 Bus"], ["I- 10 Business Lp", "I", "NM", "I-10 Bus"],
    ["US Hwy 395", "U", "CA", "US 395"], ["E US Hwy 50", "U", "NV", "US 50"], ["US Hwy 95 Alt", "U", "NV", "US 95 Alt"], ["US Rte 6", "U", "UT", "US 6"],
    ["State Rte 14", "S", "CA", "CA 14"], ["State Hwy 99W", "S", "OR", "OR 99W"], ["State Hwy 14 E", "S", "TX", "TX 14"], ["State Loop 375", "S", "TX", "TX Loop 375"],
    ["State Rte 99 Spr", "S", "WA", "WA 99 Spur"], ["Hwy 101", "U", "CA", "US 101"], ["Hwy 20", "S", "OR", "OR 20"], ["Hwy 20", "M", "OR", "Hwy 20"],
    ["Co Hwy S22", "C", "CA", "Co Rd S22"], ["Pacific Coast Hwy", "M", "CA", "Pacific Coast Hwy"], ["N Main St", "M", "CA", "N Main St"], ["", "M", "CA", ""],
  ];
  for (const [name, rt, st, want] of cases) assert.equal(M.routeLabel(name, rt, st), want, name);
  assert.ok(!M.routeLabel("Old Rd " + DASH + " East", "M", "CA").includes(DASH));
  assert.equal(M.routeRank("I-5"), 0);
  assert.equal(M.routeRank("US 395"), 1);
  assert.equal(M.routeRank("CA 14"), 2);
  assert.equal(M.routeRank("I-15 Bus"), 2);
  assert.equal(M.routeRank("Main St"), 3);
});

test("rough drive estimate: straight line times 1.25 at 55 mph", () => {
  const d = M.driveEstimate(100 * MI);
  assert.ok(Math.abs(d.lineMi - 100) < 1e-9);
  assert.ok(Math.abs(d.roadMi - 125) < 1e-9);
  assert.ok(Math.abs(d.hours - 125 / 55) < 1e-9);
  assert.equal(d.text, "about 125 mi by road, 2 h 15 min at 55 mph");
  assert.equal(M.driveEstimate(44 * MI).text, "about 55 mi by road, 1 h at 55 mph");
  assert.equal(M.driveEstimate(10 * MI).text, "about 13 mi by road, 15 min at 55 mph");
  assert.match(M.driveEstimate(0).text, /under 5 min/);
  // El Segundo to Las Vegas: about 240 mi in a line, roughly 300 by this rule
  const lv = M.driveEstimate(M.haversine(33.9192, -118.4165, 36.1699, -115.1398));
  assert.ok(lv.roadMi > 280 && lv.roadMi < 320, String(lv.roadMi));
});

test("level of detail: region, mid and street scale", () => {
  const far = M.lodFor(0.0002);
  assert.equal(far.sb, false);
  assert.deepEqual(far.roads, ["wi"]);
  assert.equal(far.placeClass, 0);
  assert.ok(far.coarse);
  const mid = M.lodFor(0.002);
  assert.deepEqual(mid.roads, ["wi", "wp", "ws"]);
  assert.equal(mid.sb, false);
  assert.equal(mid.placeClass, 2);
  const near = M.lodFor(0.05);
  assert.equal(near.sb, true);
  assert.deepEqual(near.roads, ["wi", "wp", "ws", "wc"]);
  assert.equal(near.placeClass, 4);
  assert.equal(M.lodFor(M.SB_DETAIL).sb, true);
  assert.equal(M.lodFor(M.SB_DETAIL * 0.99).sb, false);
  // more zoom never shows less
  let prev = M.lodFor(0.0001);
  for (let s = 0.0001; s < 5; s *= 1.3) { const l = M.lodFor(s); assert.ok(l.roads.length >= prev.roads.length && l.placeClass >= prev.placeClass); prev = l; }
});

test("dedupe: the same hospital from both files is kept once", () => {
  const base = [{ kind: "hospital", name: "Torrance Memorial Medical Center", lat: 33.8124, lon: -118.3443 }, { kind: "fuel", name: "Shell", lat: 34, lon: -118 }];
  const extra = [
    { kind: "hospital", name: "Torrance Memorial", lat: 33.8140, lon: -118.3460 }, // same place, near, similar name
    { kind: "hospital", name: "Some Other Hospital", lat: 33.8150, lon: -118.3470 }, // near, different name: kept
    { kind: "hospital", name: "Unnamed", lat: 33.81242, lon: -118.34432 }, // within a few metres: same place
    { kind: "hospital", name: "Torrance Memorial", lat: 33.90, lon: -118.30 }, // far: kept
    { kind: "pharmacy", name: "Torrance Memorial", lat: 33.8124, lon: -118.3443 }, // different kind: kept
  ];
  const out = M.dedupeNear(base, extra, 600, 80).map((e) => e.name + "@" + e.lat);
  assert.deepEqual(out, ["Some Other Hospital@33.815", "Torrance Memorial@33.9", "Torrance Memorial@33.8124"]);
  assert.ok(M.nameSimilar("St. Mary Medical Center", "Saint Mary Medical Center") || M.nameSimilar("St Mary Medical Center", "Saint Mary Medical Center"));
  assert.ok(!M.nameSimilar("Desert Regional Medical Center", "Eisenhower Health"));
});

test("western codec: round trip within half a unit, new origin and scale", () => {
  assert.deepEqual(M.WEST_ORIGIN, [-125, 31]);
  const pts = [[-124.9, 31.0], [-118.4165, 33.9192], [-115.1398, 36.1699], [-104.0, 49.05], [-122.3321, 47.6062]];
  const enc = C.encodeLine(pts);
  assert.ok(enc.every(Number.isInteger));
  assert.equal(enc[0], Math.round((-124.9 + 125) * M.WEST_SCALE));
  assert.equal(enc[2], C.encLon(pts[1][0]) - C.encLon(pts[0][0]));
  const dec = C.decodeLine([5].concat(enc), 1);
  assert.equal(dec.length, pts.length);
  dec.forEach((p, i) => {
    assert.ok(Math.abs(p[0] - pts[i][0]) <= 0.5 / M.WEST_SCALE + 1e-12, "lon " + i);
    assert.ok(Math.abs(p[1] - pts[i][1]) <= 0.5 / M.WEST_SCALE + 1e-12, "lat " + i);
  });
  // the South Bay codec is the same code with the old origin
  const sb = M.codec(M.ORIGIN, M.SCALE);
  assert.deepEqual(sb.encodeLine(pts), M.encodeLine(pts));
});

test("viewer plane: Mercator round trip, true scale at the South Bay", () => {
  for (const [lon, lat] of [[-118.4165, 33.9192], [-122.33, 47.61], [-106.49, 31.76], [-104, 49]]) {
    const [x, y] = M.plane(lon, lat), [lon2, lat2] = M.unplane(x, y);
    assert.ok(Math.abs(lon2 - lon) < 1e-9 && Math.abs(lat2 - lat) < 1e-9);
  }
  assert.ok(Math.abs(M.planeK(M.LAT0) - 1) < 1e-12);
  // within the South Bay the plane matches the old metric projection to a few metres
  const a = M.plane(-118.4165, 33.9192), b = M.project(-118.4165, 33.9192);
  assert.ok(Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 6, a[1] - b[1]);
  // one plane unit at Seattle is fewer ground metres (Mercator stretch)
  assert.ok(M.planeK(47.6) > 1.2 && M.planeK(47.6) < 1.25);
});

// ---------------------------------------------------------------- data file
test("west.json exists, parses, is under 8 MB and carries attribution", () => {
  assert.ok(W, "data/west.json missing");
  assert.ok(Buffer.byteLength(raw) < 8 * 1024 * 1024, "size " + raw.length);
  assert.equal(W.kind, "west");
  assert.deepEqual(W.origin, M.WEST_ORIGIN);
  assert.equal(W.scale, M.WEST_SCALE);
  assert.match(W.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(W.attribution, /U\.S\. Census Bureau TIGER\/Line/);
  assert.match(W.attribution, /OpenStreetMap contributors, ODbL/);
  assert.match(W.note, /Mexico not included/);
  assert.ok(!raw.includes(DASH), "em dash in west.json");
  assert.ok(!/https?:\/\//.test(raw), "web address in west.json");
});

test("west.json: every feature is a name index and an even count of integers", () => {
  for (const k of Object.keys(W.layers)) for (const f of W.layers[k]) {
    assert.ok(Number.isInteger(f[0]) && f[0] >= -1 && f[0] < W.names.length, k);
    assert.equal((f.length - 1) % 2, 0, k);
    for (let i = 1; i < f.length; i++) if (!Number.isInteger(f[i])) assert.fail(k + " non-integer");
  }
});

test("west.json: primary and secondary roads, state lines, land and ocean", () => {
  for (const k of ["wi", "wp", "ws", "land", "landc", "st", "mx"]) assert.ok(W.layers[k].length > 0, "empty layer " + k);
  assert.ok(W.layers.wi.length > 50 && W.layers.ws.length > 500);
  // the Pacific is open water (outside every land ring); towns are on land
  const rings = W.layers.land.map((f) => C.decodeLine(f, 1));
  const wind = (pt, poly) => { let w = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i]; const cr = (b[0] - a[0]) * (pt[1] - a[1]) - (pt[0] - a[0]) * (b[1] - a[1]); if (a[1] <= pt[1]) { if (b[1] > pt[1] && cr > 0) w++; } else if (b[1] <= pt[1] && cr < 0) w--; } return w; };
  const onLand = (lon, lat) => rings.reduce((s, r) => s + wind([lon, lat], r), 0) !== 0;
  for (const [lon, lat] of [[-124.0, 36.0], [-121.5, 33.5], [-126.5, 45.0], [-118.6, 33.85]]) assert.ok(!onLand(lon, lat), "ocean at " + lon + "," + lat);
  for (const [lon, lat] of [[-118.24, 34.05], [-122.42, 37.77], [-115.14, 36.17], [-122.68, 45.52], [-104.99, 39.74], [-112.07, 33.45]]) assert.ok(onLand(lon, lat), "land at " + lon + "," + lat);
  const states = W.states.map((s) => s[0]);
  for (const s of ["California", "Nevada", "Arizona", "Utah", "Oregon", "Washington", "Idaho", "New Mexico", "Colorado", "Wyoming"]) assert.ok(states.includes(s), s);
});

test("west.json: the big lakes are water", () => {
  const lakes = new Set(W.layers.wl.map((f) => W.names[f[0]]));
  for (const n of ["Lake Tahoe", "Salton Sea", "Great Salt Lake", "Lake Mead", "Lake Powell", "Mono Lake", "Utah Lake"]) assert.ok(lakes.has(n), n);
});

test("west.json: the main interstates and US 395 are there and long", () => {
  const km = {};
  for (const L of ["wi", "wp"]) for (const f of W.layers[L]) {
    const nm = W.names[f[0]]; const pts = C.decodeLine(f, 1);
    let d = 0; for (let i = 1; i < pts.length; i++) d += M.haversine(pts[i - 1][1], pts[i - 1][0], pts[i][1], pts[i][0]);
    km[nm] = (km[nm] || 0) + d / 1000;
  }
  for (const [r, min] of [["I-5", 1500], ["I-10", 900], ["I-15", 900], ["I-40", 900], ["I-80", 900], ["I-25", 600], ["I-84", 600], ["US 395", 900], ["US 95", 600]]) {
    assert.ok((km[r] || 0) > min, r + " " + Math.round(km[r] || 0) + " km");
  }
});

test("west.json: towns and highways are findable by search", () => {
  const cities = W.places.map((p) => ({ type: "city", name: p[1], kind: "wcity", x: M.encLon(C.decLon(p[2])), y: M.encLat(C.decLat(p[3])), alt: String(p[5]).replace("*", "") }));
  const routes = [...new Set(["wi", "wp", "ws"].flatMap((L) => W.layers[L].map((f) => W.names[f[0]])))].filter((n) => n && M.routeRank(n) <= 2).map((n) => ({ type: "route", name: n, kind: "route", x: 0, y: 0 }));
  const idx = M.buildSearchIndex({ places: [], poi: [] }, [], cities.concat(routes));
  const want = { "Los Angeles": "CA", "San Diego": "CA", "Las Vegas": "NV", Phoenix: "AZ", "Salt Lake City": "UT", Reno: "NV", Sacramento: "CA", "San Francisco": "CA", Portland: "OR",
    Boise: "ID", Albuquerque: "NM", Denver: "CO", "El Paso": "TX", Bishop: "CA", Seattle: "WA", Barstow: "CA", Tonopah: "NV" };
  for (const [name, st] of Object.entries(want)) {
    const r = M.search(idx, name)[0];
    assert.ok(r, name);
    assert.equal(r.name, name);
    assert.equal(r.type, "city");
    assert.equal(r.alt, st, name);
  }
  assert.equal(M.search(idx, "Portland OR")[0].name, "Portland");
  for (const q of ["I-15", "I 15", "i-5", "US 395", "I-40", "I-80", "CA 14"]) {
    const r = M.search(idx, q)[0];
    assert.ok(r && r.type === "route", q);
    assert.equal(M.norm(r.name), M.norm(q), q);
  }
  // big cities first in the label order, with a sensible size class
  const byName = Object.fromEntries(W.places.map((p) => [p[1] + "|" + String(p[5]).replace("*", ""), p]));
  assert.equal(byName["Los Angeles|CA"][0], 0);
  assert.ok(byName["Los Angeles|CA"][4] > 3000000);
  assert.equal(byName["Bishop|CA"][0], 0, "Bishop is a highway hub");
  // San Francisco sits on the peninsula, not out at the Farallon Islands
  const sf = byName["San Francisco|CA"]; assert.ok(C.decLon(sf[2]) > -122.55, String(C.decLon(sf[2])));
  // no towns from Mexico
  assert.ok(!W.places.some((p) => C.decLat(p[3]) < 32.4 && C.decLon(p[2]) < -114.9), "a place south of the border");
  assert.ok(!W.places.some((p) => ["Victoria", "Saanich", "Tijuana", "Mexicali", "Ciudad Juarez"].includes(p[1])), "a town in Canada or Mexico");
  assert.ok(W.places.some((p) => p[1] === "Port Angeles") && W.places.some((p) => p[1] === "Calexico"), "border towns on the US side");
  assert.ok(W.places.length > 1000 && W.places.length < 3000);
});

test("west.json: hospitals across the western states, and rest areas", () => {
  const hosp = W.poi.filter((p) => p[0] === "hospital");
  const rest = W.poi.filter((p) => p[0] === "rest");
  assert.ok(hosp.length > 800, "hospitals " + hosp.length);
  assert.ok(rest.length > 200, "rest areas " + rest.length);
  const rows = hosp.map((p) => [p[0], p[1], M.encLon(C.decLon(p[2])), M.encLat(C.decLat(p[3]))]);
  const towns = { "Bishop CA": [37.3635, -118.3951, 5], "Las Vegas NV": [36.17, -115.14, 5], "Phoenix AZ": [33.45, -112.07, 5], "Salt Lake City UT": [40.76, -111.89, 5], "Boise ID": [43.62, -116.2, 5],
    "Portland OR": [45.52, -122.68, 5], "Seattle WA": [47.61, -122.33, 5], "Denver CO": [39.74, -104.99, 5], "Albuquerque NM": [35.08, -106.65, 5], "El Paso TX": [31.76, -106.49, 6], "Cheyenne WY": [41.14, -104.82, 6], "Reno NV": [39.53, -119.81, 5] };
  for (const [t, [lat, lon, mi]] of Object.entries(towns)) {
    const r = M.nearest(rows, ["hospital"], lat, lon, 1)[0];
    assert.ok(r && r.m < mi * MI, t + ": " + (r ? r.text : "none"));
  }
  // nothing from Tijuana, Mexicali, Juarez or Victoria BC
  for (const [lat, lon] of [[32.51, -117.03], [32.62, -115.45], [31.69, -106.42], [48.43, -123.37]]) {
    const r = M.nearest(W.poi.map((p) => [p[0], p[1], M.encLon(C.decLon(p[2])), M.encLat(C.decLat(p[3]))]), ["hospital", "fuel", "rest"], lat, lon, 1)[0];
    assert.ok(!r || r.m > 1500, "a point in Mexico near " + lat + "," + lon + ": " + (r && r.poi[1]));
  }
  for (const p of W.poi) {
    assert.ok(M.KINDS[p[0]], p[0]);
    assert.equal(typeof p[1], "string");
    assert.ok(Number.isInteger(p[2]) && Number.isInteger(p[3]));
  }
  assert.ok(M.NEAR.rest_area && M.NEAR.rest_area.kinds.includes("rest"));
});

test("west.json: everything sits inside the covered box", () => {
  const b = W.bbox;
  for (const p of W.poi.concat(W.places)) {
    const lon = C.decLon(p[2]), lat = C.decLat(p[3]);
    assert.ok(lon >= b[0] - 1e-6 && lon <= b[2] + 1e-6 && lat >= b[1] - 1e-6 && lat <= b[3] + 1e-6, p[1]);
  }
});

// ---------------------------------------------------------------- viewer contract
test("map viewer loads the western layer and says what it covers", () => {
  const js = fs.readFileSync(path.join(DIR, "map.js"), "utf8");
  assert.match(js, /fetch\("data\/west\.json"/);
  assert.match(js, /fetch\("data\/southbay\.json"/);
  assert.match(js, /Loading western US\.\.\./);
  assert.match(js, /South Bay in full street detail; the western US \(about a 15 hour drive: California to Washington, Colorado, New Mexico and El Paso\) with highways, towns, hospitals and rest areas\. No street detail outside the South Bay\. Mexico not included\./);
  assert.match(js, /U\.S\. Census Bureau TIGER\/Line/);
  assert.match(js, /OpenStreetMap contributors, ODbL/);
  assert.match(js, /driveEstimate/);
  assert.match(js, /roads may be closed after a disaster/i);
  const html = fs.readFileSync(path.join(DIR, "map.html"), "utf8");
  assert.match(html, /id="westNote"/);
  for (const f of [BUILD, __filename, path.join(DIR, "map.js"), path.join(DIR, "map.css"), path.join(DIR, "map.html"), path.join(DIR, "maplogic.js")]) {
    const s = fs.readFileSync(f, "utf8");
    assert.ok(!s.includes(DASH), "em dash in " + path.basename(f));
    const SVGNS = "http" + "://www.w3.org/2000/svg";
    assert.deepEqual((s.match(/https?:\/\/[^\s"')]+/g) || []).filter((u) => !u.startsWith(SVGNS)), [], "web address in " + path.basename(f));
  }
});
