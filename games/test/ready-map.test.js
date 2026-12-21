"use strict";
// Ready map: pure helpers, the data file and the page contract.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const M = require("../private/ready/maplogic.js");

const DIR = path.join(__dirname, "..", "private", "ready");
const DATA = path.join(DIR, "data", "southbay.json");
const DASH = String.fromCharCode(0x2014);
const OWN = ["map.html", "map.js", "map.css", "maplogic.js", "data/southbay.json", "data/west.json"];
const BUILD = path.join(__dirname, "..", "scripts", "build-map-data.js");

// ---------------------------------------------------------------- coordinates
test("coordinates: encode and decode round trip within half a unit", () => {
  const pts = [[-118.4165, 33.9192], [-118.4081, 33.9425], [-118.53, 33.76], [-118.25, 34.06], [-118.4000049, 33.9000051]];
  const enc = M.encodeLine(pts);
  assert.ok(enc.every(Number.isInteger));
  const dec = M.decodeLine(enc);
  assert.equal(dec.length, pts.length);
  dec.forEach((p, i) => {
    assert.ok(Math.abs(p[0] - pts[i][0]) <= 0.5e-5 + 1e-12, "lon " + i);
    assert.ok(Math.abs(p[1] - pts[i][1]) <= 0.5e-5 + 1e-12, "lat " + i);
  });
  // delta encoding: second pair is the difference from the first
  assert.equal(enc[2], M.encLon(pts[1][0]) - M.encLon(pts[0][0]));
  assert.equal(M.encLon(M.ORIGIN[0]), 0);
  assert.equal(M.encLat(M.ORIGIN[1]), 0);
});

test("coordinates: repeated points are dropped and decodeLine honours an offset", () => {
  const enc = M.encodeLine([[-118.4, 33.9], [-118.4, 33.9], [-118.39, 33.91]]);
  assert.equal(enc.length, 4);
  const withName = [7].concat(enc);
  assert.deepEqual(M.decodeLine(withName, 1), M.decodeLine(enc));
});

test("projection: metres plane round trip and data-unit shortcut agree", () => {
  const [x, y] = M.project(-118.4165, 33.9192);
  const [lon, lat] = M.unproject(x, y);
  assert.ok(Math.abs(lon + 118.4165) < 1e-9 && Math.abs(lat - 33.9192) < 1e-9);
  const ux = M.encLon(-118.4165), uy = M.encLat(33.9192);
  assert.ok(Math.abs(ux * M.UX - x) < 1 && Math.abs(M.OY + uy * M.UY - y) < 1.2);
});

// ---------------------------------------------------------------- distance and bearing
test("haversine: El Segundo City Hall to LAX is about 1.7 mi", () => {
  const m = M.haversine(33.9192, -118.4165, 33.9425, -118.4081);
  const mi = m / 1609.344;
  assert.ok(mi > 1.6 && mi < 1.8, String(mi));
  assert.equal(M.haversine(33.9, -118.4, 33.9, -118.4), 0);
  // one degree of latitude is about 69 miles
  assert.ok(Math.abs(M.haversine(33, -118, 34, -118) / 1609.344 - 69.1) < 0.3);
});

test("bearing: compass words for known directions", () => {
  const b = M.bearing(33.9192, -118.4165, 33.9425, -118.4081);
  assert.equal(M.compass(b), "NNE");
  assert.equal(M.compassWords(b), "north-northeast");
  assert.equal(M.compass(M.bearing(33.9, -118.4, 34.0, -118.4)), "N");
  assert.equal(M.compass(M.bearing(33.9, -118.4, 33.9, -118.3)), "E");
  assert.equal(M.compass(M.bearing(33.9, -118.4, 33.8, -118.4)), "S");
  assert.equal(M.compass(M.bearing(33.9, -118.4, 33.9, -118.5)), "W");
  assert.equal(M.compass(M.bearing(33.9, -118.4, 33.85, -118.46)), "SW");
  assert.equal(M.compass(359), "N");
  assert.equal(M.compass(-45), "NW");
});

test("distBearing text: miles with one decimal, feet when close", () => {
  const r = M.distBearing(33.9192, -118.4165, 33.9425, -118.4081);
  assert.equal(r.text, "1.7 mi NNE");
  assert.equal(M.formatDist(100), "330 ft");
  assert.equal(M.formatDist(1609.344 * 12.4), "12 mi");
  assert.equal(M.distBearing(33.9, -118.4, 33.9, -118.4).text, "10 ft");
  assert.ok(M.walkMinutes(1609.344 * 2.5) === 60);
});

test("DMS and decimal formatting", () => {
  assert.equal(M.toDMS(33.9192, -118.4165), "33\u00B0 55' 09.1\" N, 118\u00B0 24' 59.4\" W");
  assert.equal(M.toDMS(-12.5, 45.25), "12\u00B0 30' 00.0\" S, 45\u00B0 15' 00.0\" E");
  assert.equal(M.toDecimal(33.9192, -118.4165), "33.91920, -118.41650");
  // rounding never shows 60 seconds
  assert.ok(!/60\.0"/.test(M.toDMS(33.99999999, -118.99999999)));
});

// ---------------------------------------------------------------- simplification
test("Douglas-Peucker keeps endpoints and drops near-straight points", () => {
  const line = []; for (let i = 0; i <= 100; i++) line.push([i * 10, (i % 2) * 0.5]);
  const s = M.simplify(line, 2.5);
  assert.deepEqual(s[0], line[0]);
  assert.deepEqual(s[s.length - 1], line[100]);
  assert.equal(s.length, 2);
  const corner = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100]];
  assert.deepEqual(M.simplify(corner, 2.5), [[0, 0], [100, 0], [100, 100]]);
  assert.deepEqual(M.simplify([[1, 1], [2, 2]], 5), [[1, 1], [2, 2]]);
});

test("nearestLine finds the closest street and its distance", () => {
  const lines = [{ name: "A St", pts: [0, 0, 100, 0] }, { name: "B Ave", pts: [0, 50, 100, 50] }];
  const r = M.nearestLine(lines, 40, 10);
  assert.equal(r.line.name, "A St");
  assert.ok(Math.abs(r.d - 10) < 1e-9);
  assert.equal(M.nearestLine(lines, 40, 400, 100), null);
});

// ---------------------------------------------------------------- nearest and search
const fake = {
  poi: [
    ["hospital", "Far Hospital", M.encLon(-118.30), M.encLat(33.80), "1 Far Rd", "", ""],
    ["hospital", "Near Hospital", M.encLon(-118.41), M.encLat(33.92), "2 Near St", "310-555-0100", "24/7"],
    ["fire", "Station 1", M.encLon(-118.415), M.encLat(33.921)],
    ["hospital", "Mid Hospital", M.encLon(-118.38), M.encLat(33.88)],
    ["pharmacy", "Corner Pharmacy", M.encLon(-118.4166), M.encLat(33.9193)],
  ],
  places: [["city", "El Segundo", M.encLon(-118.416), M.encLat(33.919)], ["neighbourhood", "Hollywood Riviera", M.encLon(-118.39), M.encLat(33.81)]],
};
test("nearest: sorted by distance, limited, filtered by kind", () => {
  const r = M.nearest(fake.poi, ["hospital"], 33.9192, -118.4165, 2);
  assert.deepEqual(r.map((x) => x.poi[1]), ["Near Hospital", "Mid Hospital"]);
  assert.ok(r[0].m < r[1].m);
  assert.match(r[0].text, /mi|ft/);
  assert.equal(M.nearest(fake.poi, ["police"], 33.9, -118.4, 5).length, 0);
  assert.equal(M.nearest(fake.poi, M.NEAR.hospital.kinds, 33.9192, -118.4165, 5).length, 3);
});

test("find-nearest groups cover every deep link the hub uses", () => {
  for (const k of ["hospital", "fire_station", "pharmacy", "drinking_water", "shelter", "police", "supermarket", "urgent_care"]) {
    assert.ok(M.NEAR[k] && M.NEAR[k].kinds.length, k);
    M.NEAR[k].kinds.forEach((kind) => assert.ok(M.KINDS[kind], kind));
  }
});

test("search: streets, places and POIs with abbreviations and prefixes", () => {
  const streets = [{ name: "Main Street", cls: "q", x: 100, y: 100 }, { name: "Sepulveda Boulevard", cls: "t", x: 2000, y: 1500 }, { name: "Mariposa Avenue", cls: "r", x: 120, y: 90 }];
  const idx = M.buildSearchIndex(fake, streets);
  assert.equal(M.search(idx, "main st")[0].name, "Main Street");
  assert.equal(M.search(idx, "sepulveda blvd")[0].name, "Sepulveda Boulevard");
  assert.equal(M.search(idx, "MARIP")[0].name, "Mariposa Avenue");
  assert.equal(M.search(idx, "el segundo")[0].type, "place");
  assert.equal(M.search(idx, "riviera")[0].name, "Hollywood Riviera");
  const h = M.search(idx, "hospital");
  assert.ok(h.length >= 3 && h.every((e) => e.type === "poi"));
  assert.equal(M.search(idx, "pharmacy")[0].name, "Corner Pharmacy");
  assert.deepEqual(M.search(idx, ""), []);
  assert.deepEqual(M.search(idx, "zzzz"), []);
  assert.equal(M.search(idx, "station 1")[0].name, "Station 1");
  const idx2 = M.buildSearchIndex({ poi: [["worship", "Main Street Church", 10, 10]], places: [] }, [{ name: "Main Street", cls: "r", x: 5000, y: 5000 }]);
  assert.equal(M.search(idx2, "main st")[0].name, "Main Street", "exact street beats a longer name");
});

test("pins: cleanPins keeps good pins and drops bad ones", () => {
  const out = M.cleanPins([{ id: "a", name: "Home", lat: 33.9, lon: -118.4 }, { name: "bad", lat: "x", lon: 1 }, null, { lat: 95, lon: 0 }, { lat: 33, lon: -118, name: "x".repeat(99) }]);
  assert.equal(out.length, 2);
  assert.equal(out[0].name, "Home");
  assert.equal(out[1].name.length, 60);
  assert.deepEqual(M.cleanPins("nope"), []);
});

// ---------------------------------------------------------------- data file
const raw = fs.existsSync(DATA) ? fs.readFileSync(DATA, "utf8") : null;
test("data file exists, parses, is under 5 MB and carries attribution", () => {
  assert.ok(raw, "data/southbay.json missing");
  assert.ok(Buffer.byteLength(raw) < 5 * 1024 * 1024, "size " + raw.length);
  const d = JSON.parse(raw);
  assert.equal(d.attribution, "Map data from OpenStreetMap contributors, ODbL");
  assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(d.origin, M.ORIGIN);
  assert.equal(d.scale, M.SCALE);
});

test("data file has every layer, with roads, water and coast filled in", () => {
  const d = JSON.parse(raw);
  for (const k of Object.keys(M.LAYERS)) assert.ok(Array.isArray(d.layers[k]), "layer " + k);
  for (const k of ["m", "t", "p", "s", "q", "r", "w", "l", "rl", "rv", "rw", "sea", "wa", "gr", "bc"]) assert.ok(d.layers[k].length > 0, "empty layer " + k);
  // every feature: name index then an even count of integers
  for (const k of Object.keys(d.layers)) for (const f of d.layers[k]) {
    assert.ok(Number.isInteger(f[0]) && f[0] >= -1 && f[0] < d.names.length);
    assert.equal((f.length - 1) % 2, 0);
  }
  // a named street in the residential area decodes to inside the box
  const i = d.names.indexOf("Main Street");
  assert.ok(i >= 0, "Main Street missing");
  const f = d.layers.q.concat(d.layers.r, d.layers.s).find((x) => x[0] === i);
  const pts = M.decodeLine(f, 1);
  assert.ok(pts.every((p) => p[0] > -118.6 && p[0] < -118.2 && p[1] > 33.7 && p[1] < 34.1));
});

test("data file has hospitals, fire stations, police and pharmacies", () => {
  const d = JSON.parse(raw);
  const count = {}; d.poi.forEach((p) => (count[p[0]] = (count[p[0]] || 0) + 1));
  for (const k of ["hospital", "fire", "police", "pharmacy"]) assert.ok(count[k] >= 1, k);
  assert.ok(d.poi.every((p) => M.KINDS[p[0]] && typeof p[1] === "string" && Number.isInteger(p[2]) && Number.isInteger(p[3])));
  // nearest hospital to El Segundo City Hall is within 6 miles
  const r = M.nearest(d.poi, ["hospital"], 33.9192, -118.4165, 1);
  assert.ok(r[0].m < 6 * 1609.344, r[0].text);
});

// ---------------------------------------------------------------- page contract
test("map page contract: head, base, noindex, title, relative assets", () => {
  const html = fs.readFileSync(path.join(DIR, "map.html"), "utf8");
  assert.match(html, /<head>\s*<meta charset="utf-8" \/>\s*<base href="\/play\/ready\/" \/>/);
  assert.match(html, /<meta name="robots" content="noindex" \/>/);
  assert.match(html, /<meta name="theme-color" content="#F3EDE3" \/>/);
  assert.match(html, /<title>Map<\/title>/);
  assert.match(html, /href="index\.html"/);
  assert.match(html, /href="\/play\/"/);
  assert.match(html, /kz\.ready\.prefs\.v1/);
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (m[1] === "/play/" || m[1] === "/play/ready/") continue;
    assert.ok(!m[1].startsWith("/") && !/^[a-z]+:/.test(m[1]), "absolute asset " + m[1]);
  }
  const css = fs.readFileSync(path.join(DIR, "map.css"), "utf8");
  for (const m of css.matchAll(/url\("?([^")]+)"?\)/g)) assert.match(m[1], /^\/fonts\/[a-z0-9-]+\.woff2$/);
  const js = fs.readFileSync(path.join(DIR, "map.js"), "utf8");
  assert.match(js, /fetch\("data\/southbay\.json"/);
  assert.match(js, /kz\.ready\.pins\.v1/);
  assert.match(js, /watchPosition/);
  assert.match(js, /OpenStreetMap contributors, ODbL/);
});

test("no em dash, no web addresses, no external requests in map files", () => {
  const files = OWN.map((f) => path.join(DIR, f)).concat([BUILD, path.join(__dirname, "..", "scripts", "build-west-data.js"), __filename]);
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    assert.ok(!s.includes(DASH), "em dash in " + f);
    const SVGNS = "http" + "://www.w3.org/2000/svg";
    const urls = (s.match(/https?:\/\/[^\s"')]+/g) || []).filter((u) => !u.startsWith(SVGNS));
    assert.deepEqual(urls, [], "web address in " + path.basename(f));
  }
});

test("search: a place named only by its kind does not outrank a nearer named one", () => {
  const near = [M.encLon(-118.4165), M.encLat(33.9192)];
  const data = { poi: [
    ["hospital", "Hospital", M.encLon(-115.1), M.encLat(36.2)],
    ["hospital", "Near Hospital", M.encLon(-118.41), M.encLat(33.92)],
    ["hospital", "Hospital", M.encLon(-118.405), M.encLat(33.921)],
  ], places: [] };
  const idx = M.buildSearchIndex(data, []);
  const r = M.search(idx, "hospital", 3, near);
  assert.notDeepEqual([r[0].x, r[0].y], [data.poi[0][2], data.poi[0][3]], "the far unnamed one is not first");
  assert.deepEqual(r.slice(-1).map((e) => e.x), [data.poi[0][2]], "the far one is last");
  assert.equal(M.search(idx, "near hospital", 1, near)[0].name, "Near Hospital");
});
