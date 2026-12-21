#!/usr/bin/env node
// Builds games/private/ready/data/southbay.json from raw OpenStreetMap
// Overpass JSON files (major, minor, paths, water, green, aero, rail, pois,
// places). No dependencies.
//   node games/scripts/build-map-data.js <dir with the .json files> [out file]
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const M = require("../private/ready/maplogic.js");

const SRC = process.argv[2];
if (!SRC) { console.error("usage: build-map-data.js <osm dir> [out]"); process.exit(2); }
const OUT = process.argv[3] || path.join(__dirname, "..", "private", "ready", "data", "southbay.json");
const TOL = 2.5; // metres, Douglas-Peucker
// Clip box for the ocean polygon (a little larger than the widest download).
const BOX = { w: -118.75, s: 33.60, e: -118.22, n: 34.09 };

const missing = [];
function load(name) {
  const f = path.join(SRC, name + ".json");
  try {
    const j = JSON.parse(fs.readFileSync(f, "utf8"));
    if (!Array.isArray(j.elements)) throw new Error("no elements");
    return j;
  } catch (e) { missing.push(name); return { elements: [] }; }
}
const raw = {};
for (const n of ["major", "minor", "paths", "water", "green", "aero", "rail", "pois", "places"]) raw[n] = load(n);
const osmBase = (Object.values(raw).map((j) => j.osm3s && j.osm3s.timestamp_osm_base).filter(Boolean).sort()[0]) || "";

// ------------------------------------------------------------ helpers
// Text from OSM: one line, no em dashes (house style), no web addresses.
function clean(s) {
  return String(s || "").replace(/\u2014/g, "-").replace(/https?:\/\/\S*/g, "").replace(/\s+/g, " ").trim();
}
const names = [], nameIx = new Map();
function nameId(s) {
  s = clean(s);
  if (!s) return -1;
  if (!nameIx.has(s)) { nameIx.set(s, names.length); names.push(s); }
  return nameIx.get(s);
}
function geomOf(el) { return (el.geometry || []).filter(Boolean).map((g) => [g.lon, g.lat]); }
function metric(pts) { return pts.map((p) => M.project(p[0], p[1])); }
function simplifyLL(pts, tol) {
  if (pts.length < 3) return pts;
  const m = metric(pts).map((p, i) => [p[0], p[1], i]);
  return M.simplify(m, tol).map((p) => pts[p[2]]);
}
const key = (p) => p[0].toFixed(7) + "," + p[1].toFixed(7);

// Join lines that share endpoints (same name and class), so a street is one
// feature instead of dozens of OSM segments. Reverses pieces when needed.
function mergeLines(lines) {
  const out = [];
  const groups = new Map();
  for (const l of lines) { const g = l.name || ""; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(l.pts); }
  for (const [nm, list] of groups) {
    if (!nm) { list.forEach((p) => out.push({ name: "", pts: p })); continue; }
    const ends = new Map(); // endpoint key -> set of indexes
    const used = new Uint8Array(list.length);
    const add = (k, i) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); };
    list.forEach((p, i) => { add(key(p[0]), i); add(key(p[p.length - 1]), i); });
    const take = (k) => { const a = ends.get(k) || []; for (const i of a) if (!used[i]) return i; return -1; };
    for (let i = 0; i < list.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      let chain = list[i].slice();
      for (let guard = 0; guard < 2000; guard++) { // grow at the end
        const j = take(key(chain[chain.length - 1])); if (j < 0) break;
        used[j] = 1; let p = list[j];
        if (key(p[0]) !== key(chain[chain.length - 1])) p = p.slice().reverse();
        chain = chain.concat(p.slice(1));
      }
      for (let guard = 0; guard < 2000; guard++) { // grow at the start
        const j = take(key(chain[0])); if (j < 0) break;
        used[j] = 1; let p = list[j];
        if (key(p[p.length - 1]) !== key(chain[0])) p = p.slice().reverse();
        chain = p.slice(0, -1).concat(chain);
      }
      out.push({ name: nm, pts: chain });
    }
  }
  return out;
}

const layers = {};
for (const k of Object.keys(M.LAYERS)) layers[k] = [];
function emit(layer, name, pts, tol) {
  const s = simplifyLL(pts, tol == null ? TOL : tol);
  if (s.length < 2) return;
  const enc = M.encodeLine(s);
  if (enc.length < 4) return;
  layers[layer].push([nameId(name)].concat(enc));
}

// ------------------------------------------------------------ roads
const ROADCLASS = { motorway: "m", trunk: "t", primary: "p", secondary: "s", tertiary: "q", motorway_link: "l", trunk_link: "l", primary_link: "l", secondary_link: "l", tertiary_link: "l",
  residential: "r", unclassified: "r", living_street: "r", footway: "w", cycleway: "w", path: "w", pedestrian: "w", steps: "w" };
const roadBuckets = {};
const seenWay = new Set();
for (const src of ["major", "minor", "paths"]) {
  for (const el of raw[src].elements) {
    if (el.type !== "way" || !el.tags || seenWay.has(el.id)) continue;
    const c = ROADCLASS[el.tags.highway]; if (!c) continue;
    if (el.tags.area === "yes") continue;
    seenWay.add(el.id);
    const pts = geomOf(el); if (pts.length < 2) continue;
    let nm = el.tags.name || "";
    if (!nm && (c === "m" || c === "t")) nm = el.tags.ref || "";
    if (c === "w" && /sidewalk|crossing/.test(el.tags.footway || "")) continue; // sidewalks double the streets
    (roadBuckets[c] = roadBuckets[c] || []).push({ name: nm, pts });
  }
}
for (const c of Object.keys(roadBuckets)) for (const l of mergeLines(roadBuckets[c])) emit(c, l.name, l.pts);

// ------------------------------------------------------------ water, beach, green, airport, rail
const coast = [];
for (const el of raw.water.elements) {
  if (el.type !== "way" || !el.tags) continue;
  const t = el.tags, pts = geomOf(el); if (pts.length < 2) continue;
  if (t.natural === "coastline") coast.push(pts);
  else if (t.natural === "water") { if (pts.length > 3) emit("wa", t.name || "", pts); }
  else if (t.natural === "beach") { if (pts.length > 3) emit("bc", t.name || "", pts); }
  else if (t.waterway) emit("rv", t.waterway === "river" || t.waterway === "canal" ? (t.name || "") : "", pts);
}
for (const el of raw.green.elements) {
  if (el.type !== "way" || !el.tags) continue;
  const t = el.tags, pts = geomOf(el); if (pts.length < 4) continue;
  if (t.landuse === "cemetery") emit("cm", t.name || "", pts);
  else emit("gr", (t.leisure === "park" || t.leisure === "golf_course" || t.leisure === "recreation_ground") ? (t.name || "") : "", pts);
}
for (const el of raw.aero.elements) {
  if (el.type !== "way" || !el.tags) continue;
  const pts = geomOf(el); if (pts.length < 2) continue;
  if (el.tags.aeroway === "runway") emit("rw", el.tags.ref ? "Runway " + el.tags.ref : "", pts);
  else if (el.tags.aeroway === "aerodrome" && pts.length > 3) emit("ap", el.tags.name || "", pts, 6);
}
const railLines = [];
for (const el of raw.rail.elements) {
  if (el.type !== "way" || !el.tags) continue;
  if (el.tags.service) continue; // yards and sidings
  const pts = geomOf(el); if (pts.length > 1) railLines.push({ name: "", pts });
}
for (const l of mergeLines(railLines)) emit("rl", "", l.pts, 4);

// ------------------------------------------------------------ ocean polygon from the coastline
// OSM coastline has land on the left. Join the ways, clip to BOX, then walk the
// box edge clockwise from each piece's end to the next piece's start.
function joinCoast(ways) {
  const byStart = new Map();
  ways.forEach((w, i) => byStart.set(key(w[0]), i));
  const used = new Uint8Array(ways.length), chains = [];
  for (let i = 0; i < ways.length; i++) {
    if (used[i]) continue;
    // walk back to a chain start
    let s = i, guard = 0;
    const endIx = new Map(); ways.forEach((w, k) => endIx.set(key(w[w.length - 1]), k));
    while (guard++ < ways.length) { const p = endIx.get(key(ways[s][0])); if (p === undefined || used[p] || p === i) break; s = p; }
    let chain = [], cur = s;
    while (cur !== undefined && !used[cur]) {
      used[cur] = 1; chain = chain.length ? chain.concat(ways[cur].slice(1)) : ways[cur].slice();
      cur = byStart.get(key(chain[chain.length - 1]));
    }
    chains.push(chain);
  }
  return chains;
}
function inside(p) { return p[0] >= BOX.w && p[0] <= BOX.e && p[1] >= BOX.s && p[1] <= BOX.n; }
function clipSeg(a, b) { // Liang-Barsky; returns [t0, t1] or null
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  const ps = [-dx, dx, -dy, dy], qs = [a[0] - BOX.w, BOX.e - a[0], a[1] - BOX.s, BOX.n - a[1]];
  for (let i = 0; i < 4; i++) {
    if (ps[i] === 0) { if (qs[i] < 0) return null; continue; }
    const r = qs[i] / ps[i];
    if (ps[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [t0, t1];
}
function clipChain(ch) {
  const pieces = []; let cur = null;
  for (let i = 0; i + 1 < ch.length; i++) {
    const a = ch[i], b = ch[i + 1], c = clipSeg(a, b);
    if (!c) { if (cur) { pieces.push(cur); cur = null; } continue; }
    const pa = [a[0] + (b[0] - a[0]) * c[0], a[1] + (b[1] - a[1]) * c[0]];
    const pb = [a[0] + (b[0] - a[0]) * c[1], a[1] + (b[1] - a[1]) * c[1]];
    if (!cur) cur = [pa];
    cur.push(pb);
    if (c[1] < 1) { pieces.push(cur); cur = null; }
  }
  if (cur) pieces.push(cur);
  return pieces;
}
function perim(p) { // clockwise from NW corner, 0..4
  const W = BOX.e - BOX.w, H = BOX.n - BOX.s;
  const d = [Math.abs(p[1] - BOX.n), Math.abs(p[0] - BOX.e), Math.abs(p[1] - BOX.s), Math.abs(p[0] - BOX.w)];
  const side = d.indexOf(Math.min.apply(null, d));
  if (side === 0) return (p[0] - BOX.w) / W;
  if (side === 1) return 1 + (BOX.n - p[1]) / H;
  if (side === 2) return 2 + (BOX.e - p[0]) / W;
  return 3 + (p[1] - BOX.s) / H;
}
const CORNERS = [[BOX.w, BOX.n], [BOX.e, BOX.n], [BOX.e, BOX.s], [BOX.w, BOX.s]]; // at t = 0, 1, 2, 3
function seaPolys(chains, clockwise) {
  const pieces = [];
  for (const ch of chains) {
    if (ch.length > 3 && key(ch[0]) === key(ch[ch.length - 1])) continue; // islands handled apart
    for (const pc of clipChain(ch)) if (pc.length > 1) pieces.push(clockwise ? pc : pc.slice().reverse());
  }
  const polys = [], used = new Uint8Array(pieces.length);
  for (let i = 0; i < pieces.length; i++) {
    if (used[i]) continue;
    let poly = [], cur = i, guard = 0;
    while (guard++ < pieces.length + 1) {
      used[cur] = 1; poly = poly.concat(pieces[cur]);
      const te = perim(pieces[cur][pieces[cur].length - 1]);
      let best = -1, bd = 9;
      for (let j = 0; j < pieces.length; j++) {
        if (used[j] && j !== i) continue;
        let d = perim(pieces[j][0]) - te; if (d < 0) d += 4;
        if (d < bd) { bd = d; best = j; }
      }
      if (best < 0) break;
      // corners passed between te and the next start, walking clockwise
      for (let k = 1; k <= 4; k++) {
        const c = Math.ceil(te + 1e-12) - 1 + k; // next corner index
        if (c - te > bd) break;
        poly.push(CORNERS[c % 4]);
      }
      if (best === i) break;
      cur = best;
    }
    if (!clockwise) poly.reverse();
    polys.push(poly);
  }
  return polys;
}
function pip(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
let seaNote = "none";
if (coast.length) {
  const chains = joinCoast(coast);
  const OCEAN = [-118.50, 33.85], LAND = [-118.40, 33.92];
  const test = (polys) => polys.some((p) => pip(OCEAN, p)) && !polys.some((p) => pip(LAND, p));
  let polys = seaPolys(chains, true);
  if (!test(polys)) { const alt = seaPolys(chains, false); if (test(alt)) polys = alt; else seaNote = "check failed"; }
  if (seaNote === "none") seaNote = "ok";
  for (const p of polys) emit("sea", "", p, 4);
  for (const ch of chains) if (ch.length > 3 && key(ch[0]) === key(ch[ch.length - 1])) emit("ld", "", ch, 4);
  seaNote += " (" + polys.length + " polygon" + (polys.length === 1 ? "" : "s") + ", " + chains.length + " coastline chains)";
}

// ------------------------------------------------------------ POIs
function kindOf(t) {
  const a = t.amenity, h = t.healthcare, e = t.emergency, s = t.shop, n = (t.name || "").toLowerCase();
  if (a === "hospital" || h === "hospital") return "hospital";
  if (h === "urgent_care" || t.urgent_care === "yes" || ((a === "clinic" || a === "doctors" || h === "clinic") && /urgent/.test(n))) return "urgent";
  if (a === "clinic" || a === "doctors" || h === "clinic") return "clinic";
  if (a === "fire_station") return "fire";
  if (a === "police") return "police";
  if (e === "ambulance_station") return "ambulance";
  if (a === "pharmacy" || s === "chemist") return "pharmacy";
  if (a === "drinking_water" || e === "water_tank" || t.man_made === "water_well") return "water";
  if (e === "assembly_point") return "assembly";
  if ((a === "social_facility" && t.social_facility === "shelter") || (a === "shelter" && (t.emergency === "yes" || t.shelter_type === "emergency"))) return "shelter";
  if (a === "community_centre") return "community";
  if (a === "townhall") return "townhall";
  if (e === "defibrillator") return "aed";
  if (s === "supermarket" || s === "department_store") return "supermarket";
  if (s === "convenience" || s === "general") return "convenience";
  if (s === "hardware" || s === "doityourself") return "hardware";
  if (s === "outdoor") return "outdoor";
  if (a === "fuel") return "fuel";
  if (a === "school" || a === "kindergarten" || a === "college" || a === "university") return "school";
  if (a === "library") return "library";
  if (a === "veterinary") return "vet";
  if (a === "dentist") return "dentist";
  if (a === "toilets") return "toilets";
  if (a === "post_office") return "post";
  if (a === "place_of_worship") return "worship";
  return null;
}
function addrOf(t) {
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  const parts = [street, t["addr:city"]].filter(Boolean);
  return parts.join(", ");
}
function phoneOf(t) { return String(t.phone || t["contact:phone"] || t["emergency:phone"] || "").split(";")[0].trim(); }
const pois = [], hydrants = [];
const poiSeen = new Set();
for (const el of raw.pois.elements) {
  const t = el.tags || {};
  const lat = el.lat != null ? el.lat : el.center && el.center.lat, lon = el.lon != null ? el.lon : el.center && el.center.lon;
  if (lat == null || lon == null) continue;
  if (t.emergency === "fire_hydrant") { hydrants.push([M.encLon(lon), M.encLat(lat)]); continue; }
  const k = kindOf(t); if (!k) continue;
  const uid = el.type + el.id; if (poiSeen.has(uid)) continue; poiSeen.add(uid);
  const flags = [];
  if (k === "hospital" && t.emergency === "yes") flags.push("er");
  if (k === "hospital" && t.emergency === "no") flags.push("noer");
  if (t.wheelchair === "yes") flags.push("wc");
  if (t.access === "private") flags.push("private");
  let nm = t.name || "";
  if (!nm && k === "aed" && t["defibrillator:location"]) nm = "AED: " + t["defibrillator:location"];
  const row = [k, clean(nm), M.encLon(lon), M.encLat(lat), clean(addrOf(t)), clean(phoneOf(t)), clean(t.opening_hours), flags.join(" ")];
  pois.push(row);
}
// Dedupe: the same named place mapped as a point and as a building.
pois.sort((a, b) => (b[4] + b[5] + b[6]).length - (a[4] + a[5] + a[6]).length);
const keptPois = [];
for (const p of pois) {
  if (p[1] && keptPois.some((q) => q[0] === p[0] && q[1] === p[1] && Math.abs(q[2] - p[2]) < 200 && Math.abs(q[3] - p[3]) < 200)) continue;
  keptPois.push(p);
}
keptPois.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] - b[2]));
for (const p of keptPois) while (p.length > 4 && p[p.length - 1] === "") p.pop();
hydrants.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
const hy = []; let hx = 0, hyy = 0;
for (const h of hydrants) { hy.push(h[0] - hx, h[1] - hyy); hx = h[0]; hyy = h[1]; }

// ------------------------------------------------------------ places
const places = [];
for (const el of raw.places.elements) {
  const t = el.tags || {}; if (!t.name || el.lat == null) continue;
  places.push([t.place, clean(t.name), M.encLon(el.lon), M.encLat(el.lat)]);
}

// Fallback when the place list has no coordinates: put each city's name at the
// median of the POIs whose address names that city.
let placeNote = places.length + " from OSM place nodes";
if (!places.length) {
  const byCity = new Map();
  for (const el of raw.pois.elements) {
    const t = el.tags || {}, city = clean(t["addr:city"]);
    const lat = el.lat != null ? el.lat : el.center && el.center.lat, lon = el.lon != null ? el.lon : el.center && el.center.lon;
    if (!city || lat == null) continue;
    if (!byCity.has(city)) byCity.set(city, []);
    byCity.get(city).push([lon, lat]);
  }
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };
  for (const [city, pts] of byCity) {
    if (pts.length < 5) continue;
    const xs = pts.map((p) => p[0]).sort((a, b) => a - b), ys = pts.map((p) => p[1]).sort((a, b) => a - b);
    const q = (a, f) => a[Math.floor((a.length - 1) * f)];
    if ((q(xs, 0.75) - q(xs, 0.25)) * 92 > 6 || (q(ys, 0.75) - q(ys, 0.25)) * 111 > 6) continue; // too spread out (Los Angeles)
    places.push(["town", city, M.encLon(med(pts.map((p) => p[0]))), M.encLat(med(pts.map((p) => p[1])))]);
  }
  placeNote = places.length + " city names placed from addresses (place nodes had no coordinates)";
}

// ------------------------------------------------------------ write
const today = new Date().toISOString().slice(0, 10);
const data = {
  v: 1, origin: M.ORIGIN, scale: M.SCALE, date: today, osmDate: osmBase.slice(0, 10),
  attribution: "Map data from OpenStreetMap contributors, ODbL",
  bbox: [-118.53, 33.76, -118.25, 34.06], streetsBox: [-118.46, 33.83, -118.33, 33.99],
  missing, names, layers, poi: keptPois, hy, places,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const json = JSON.stringify(data);
fs.writeFileSync(OUT, json);

const zlib = require("node:zlib");
const kb = (n) => (n / 1024).toFixed(0) + " KB";
console.log("wrote " + OUT + "  " + kb(json.length) + " raw, " + kb(zlib.gzipSync(json).length) + " gzip");
console.log("names " + names.length + " (" + kb(JSON.stringify(names).length) + ")");
for (const k of Object.keys(layers)) console.log("  " + k.padEnd(4) + String(layers[k].length).padStart(6) + " features  " + kb(JSON.stringify(layers[k]).length));
const count = {}; keptPois.forEach((p) => (count[p[0]] = (count[p[0]] || 0) + 1));
console.log("pois " + keptPois.length + " " + JSON.stringify(count));
console.log("hydrants " + hydrants.length + ", places: " + placeNote + ", ocean " + seaNote);
if (missing.length) console.log("MISSING layers: " + missing.join(", "));
