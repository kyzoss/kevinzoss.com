#!/usr/bin/env node
// Builds games/private/ready/data/west.json: the western US around a 15 hour
// drive from El Segundo, for the Ready map's zoomed-out view. No dependencies.
//   node games/scripts/build-west-data.js <src dir> [out file]
// <src dir> holds (see the notes at the end of this file for where they come from):
//   census/tl_2024_<fips>_prisecroads.{shp,dbf}   Census TIGER/Line primary and secondary roads
//   census/cb_2024_us_state_500k.{shp,dbf}        Census cartographic boundary states
//   2024_Gaz_place_national.txt                   Census Gazetteer places (positions)
//   sub-est2024.csv                               Census population estimates (incorporated places)
//   countries-10m.json                            Natural Earth countries (world-atlas topojson): Mexico, Canada
//   osm/{hospital,rest,fuel,places,lakes,rivers}.json   OpenStreetMap Overpass extracts
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const M = require("../private/ready/maplogic.js");

const SRC = process.argv[2];
if (!SRC) { console.error("usage: build-west-data.js <src dir> [out]"); process.exit(2); }
const OUT = process.argv[3] || path.join(__dirname, "..", "private", "ready", "data", "west.json");
const C = M.codec(M.WEST_ORIGIN, M.WEST_SCALE);
const BOX = M.WEST_BOX; // [lon0, lat0, lon1, lat1]: roads, places and POIs
const DRAW = [-128.5, 29.5, -101.0, 50.0]; // land and sea drawn a little past the box
const TX_CLIP = [-107.0, 31.0, -104.0, 32.2]; // Texas: only the El Paso corner
let SB = [-118.53, 33.76, -118.25, 34.06]; // the South Bay street box (read from southbay.json below)
try { const sb = JSON.parse(fs.readFileSync(path.join(path.dirname(OUT), "southbay.json"), "utf8")); if (Array.isArray(sb.bbox)) SB = sb.bbox; } catch (e) { /* defaults */ }

const STATES = { "06": "CA", "32": "NV", "04": "AZ", "49": "UT", "41": "OR", "35": "NM", "16": "ID", "08": "CO", "53": "WA", "56": "WY", "48": "TX" };
const STATE_NAMES = { CA: "California", NV: "Nevada", AZ: "Arizona", UT: "Utah", OR: "Oregon", NM: "New Mexico", ID: "Idaho", CO: "Colorado", WA: "Washington", WY: "Wyoming", TX: "Texas", MT: "Montana" };
const STATE_LABEL = { WA: [-120.4, 47.35], OR: [-120.55, 43.85], CA: [-119.3, 37.15], NV: [-116.85, 39.25], ID: [-114.55, 44.1], UT: [-111.65, 39.35], AZ: [-111.7, 34.25], NM: [-106.1, 34.35], CO: [-105.5, 39.0], WY: [-107.5, 42.95], MT: [-110.5, 47.6], TX: [-104.7, 31.55] };
const CAPITALS = { CA: "Sacramento", NV: "Carson City", AZ: "Phoenix", UT: "Salt Lake City", OR: "Salem", NM: "Santa Fe", ID: "Boise", CO: "Denver", WA: "Olympia", WY: "Cheyenne" };
// Label order at the widest view: the best-known cities first, then the
// highway hubs a driver steers by.
const TOP = ["Los Angeles|CA", "San Diego|CA", "San Francisco|CA", "Las Vegas|NV", "Phoenix|AZ", "Seattle|WA", "Portland|OR", "Salt Lake City|UT", "Denver|CO", "Sacramento|CA",
  "Albuquerque|NM", "El Paso|TX", "Boise|ID", "Reno|NV", "Tucson|AZ", "Fresno|CA", "San Jose|CA", "Spokane|WA", "Cheyenne|WY", "Santa Fe|NM"];
const HUBS = ["Bakersfield|CA", "Eugene|OR", "Redding|CA", "Flagstaff|AZ", "Barstow|CA", "Bishop|CA", "Grand Junction|CO", "Twin Falls|ID", "Bend|OR", "Medford|OR",
  "St. George|UT", "Yuma|AZ", "Elko|NV", "Kingman|AZ", "Needles|CA", "Tonopah|NV", "Ely|NV", "Winnemucca|NV", "Moab|UT", "Gallup|NM", "Las Cruces|NM", "Durango|CO", "Rock Springs|WY", "Pocatello|ID", "Klamath Falls|OR", "Pendleton|OR", "Yakima|WA", "Ukiah|CA", "Eureka|CA", "Carson City|NV", "Salem|OR", "Olympia|WA"];

const DASH = String.fromCharCode(0x2014);
// Mexico is not covered: anything south of the border line (approximate) is dropped.
const BORDER = [[-117.12, 32.53], [-114.72, 32.72], [-114.81, 32.49], [-111.07, 31.33], [-108.21, 31.33], [-108.21, 31.78], [-106.53, 31.784],
  [-106.487, 31.744], [-106.452, 31.763], [-106.40, 31.752], [-106.35, 31.705], [-106.30, 31.645], [-106.20, 31.55], [-106.00, 31.39], [-105.80, 31.22], [-105.50, 31.0], [-104.0, 29.6]]; // the Rio Grande below El Paso
function southOfBorder(p) {
  for (let i = 0; i + 1 < BORDER.length; i++) {
    const a = BORDER[i], b = BORDER[i + 1];
    if (p.lon >= Math.min(a[0], b[0]) && p.lon <= Math.max(a[0], b[0]) && a[0] !== b[0]) { const y = a[1] + (b[1] - a[1]) * (p.lon - a[0]) / (b[0] - a[0]); return p.lat < y - 0.003; }
  }
  return false;
}
// Canada is not covered either: north of 49, and Vancouver Island across the
// Strait of Juan de Fuca and Haro Strait (approximate line).
function inCanada(p) {
  if (p.lat > 49.002) return true;
  if (p.lon >= -123.22) return false;
  const lat = p.lon <= -123.3 ? 48.50 - 0.26 * (p.lon + 124.75) / 1.45 : 48.24;
  return p.lat > lat;
}
function clean(s) { return String(s || "").split(DASH).join("-").replace(/https?:\/\/\S*/g, "").replace(/\s+/g, " ").trim(); }
const names = [], nameIx = new Map();
function nameId(s) { s = clean(s); if (!s) return -1; if (!nameIx.has(s)) { nameIx.set(s, names.length); names.push(s); } return nameIx.get(s); }

// ------------------------------------------------------------ shapefile and dbf readers (polyline and polygon only)
function readShp(file) {
  const b = fs.readFileSync(file), out = [];
  let o = 100;
  while (o + 8 <= b.length) {
    const len = b.readInt32BE(o + 4) * 2, c = o + 8, type = b.readInt32LE(c), parts = [];
    if (type === 3 || type === 5 || type === 13 || type === 15 || type === 23 || type === 25) {
      const np = b.readInt32LE(c + 36), nn = b.readInt32LE(c + 40), idx = [];
      for (let i = 0; i < np; i++) idx.push(b.readInt32LE(c + 44 + i * 4));
      idx.push(nn);
      const p0 = c + 44 + np * 4;
      for (let i = 0; i < np; i++) {
        const pts = [];
        for (let k = idx[i]; k < idx[i + 1]; k++) pts.push([b.readDoubleLE(p0 + k * 16), b.readDoubleLE(p0 + k * 16 + 8)]);
        parts.push(pts);
      }
    }
    out.push(parts);
    o = c + len;
  }
  return out;
}
function readDbf(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(4), hl = b.readUInt16LE(8), rl = b.readUInt16LE(10), fields = [];
  for (let o = 32; o < hl - 1 && b[o] !== 0x0d; o += 32) fields.push({ name: b.toString("latin1", o, o + 11).replace(/\0[\s\S]*$/, ""), len: b[o + 16] });
  const recs = [];
  for (let i = 0; i < n; i++) {
    let o = hl + i * rl + 1; const r = {};
    for (const f of fields) { r[f.name] = b.toString("utf8", o, o + f.len).replace(/\0/g, "").trim(); o += f.len; }
    recs.push(r);
  }
  return recs;
}

// ------------------------------------------------------------ geometry helpers (lon, lat)
const key = (p) => p[0].toFixed(6) + "," + p[1].toFixed(6);
function simplifyLL(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const lat0 = pts[pts.length >> 1][1], kx = 111320 * Math.cos(lat0 * Math.PI / 180), ky = 110950;
  return M.simplify(pts.map((p, i) => [p[0] * kx, p[1] * ky, i]), tol).map((p) => pts[p[2]]);
}
function lenM(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += M.haversine(pts[i - 1][1], pts[i - 1][0], pts[i][1], pts[i][0]); return s; }
function areaKm2(ring) {
  let a = 0; const lat0 = ring[0][1], kx = 111.32 * Math.cos(lat0 * Math.PI / 180), ky = 110.95;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] * kx) * (ring[i][1] * ky) - (ring[i][0] * kx) * (ring[j][1] * ky);
  return Math.abs(a / 2);
}
function inBox(p, b) { return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; }
function clipSeg(a, b, B) { // Liang-Barsky
  let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
  const ps = [-dx, dx, -dy, dy], qs = [a[0] - B[0], B[2] - a[0], a[1] - B[1], B[3] - a[1]];
  for (let i = 0; i < 4; i++) {
    if (ps[i] === 0) { if (qs[i] < 0) return null; continue; }
    const r = qs[i] / ps[i];
    if (ps[i] < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [t0, t1];
}
function clipLine(pts, B) {
  if (pts.every((p) => inBox(p, B))) return [pts];
  const pieces = []; let cur = null;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], c = clipSeg(a, b, B);
    if (!c) { if (cur) { pieces.push(cur); cur = null; } continue; }
    const pa = c[0] > 0 ? [a[0] + (b[0] - a[0]) * c[0], a[1] + (b[1] - a[1]) * c[0]] : a;
    const pb = c[1] < 1 ? [a[0] + (b[0] - a[0]) * c[1], a[1] + (b[1] - a[1]) * c[1]] : b;
    if (!cur) cur = [pa];
    cur.push(pb);
    if (c[1] < 1) { pieces.push(cur); cur = null; }
  }
  if (cur) pieces.push(cur);
  return pieces.filter((p) => p.length > 1);
}
function clipRing(ring, B) { // Sutherland-Hodgman against the box
  let out = ring;
  const edges = [[(p) => p[0] >= B[0], (a, b) => [B[0], a[1] + (b[1] - a[1]) * (B[0] - a[0]) / (b[0] - a[0])]],
    [(p) => p[0] <= B[2], (a, b) => [B[2], a[1] + (b[1] - a[1]) * (B[2] - a[0]) / (b[0] - a[0])]],
    [(p) => p[1] >= B[1], (a, b) => [a[0] + (b[0] - a[0]) * (B[1] - a[1]) / (b[1] - a[1]), B[1]]],
    [(p) => p[1] <= B[3], (a, b) => [a[0] + (b[0] - a[0]) * (B[3] - a[1]) / (b[1] - a[1]), B[3]]]];
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    if (!inp.length) break;
    for (let i = 0; i < inp.length; i++) {
      const a = inp[(i + inp.length - 1) % inp.length], b = inp[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); }
      else if (inside(a)) out.push(cut(a, b));
    }
  }
  return out;
}
// Join lines with shared endpoints (same group), reversing pieces as needed.
function mergeLines(list) {
  const out = [], ends = new Map(), used = new Uint8Array(list.length);
  const add = (k, i) => { if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); };
  list.forEach((p, i) => { add(key(p[0]), i); add(key(p[p.length - 1]), i); });
  const take = (k) => { for (const i of ends.get(k) || []) if (!used[i]) return i; return -1; };
  for (let i = 0; i < list.length; i++) {
    if (used[i]) continue;
    used[i] = 1; let chain = list[i].slice();
    for (let g = 0; g < 100000; g++) {
      const j = take(key(chain[chain.length - 1])); if (j < 0) break;
      used[j] = 1; let p = list[j]; if (key(p[0]) !== key(chain[chain.length - 1])) p = p.slice().reverse();
      chain = chain.concat(p.slice(1));
    }
    for (let g = 0; g < 100000; g++) {
      const j = take(key(chain[0])); if (j < 0) break;
      used[j] = 1; let p = list[j]; if (key(p[p.length - 1]) !== key(chain[0])) p = p.slice().reverse();
      chain = p.slice(0, -1).concat(chain);
    }
    out.push(chain);
  }
  return out;
}
// Points every `step` metres along a line (keeps the corners).
function densify(pts, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], d = M.haversine(a[1], a[0], b[1], b[0]), n = Math.floor(d / step);
    for (let k = 1; k <= n; k++) { const t = k / (n + 1); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    out.push(b);
  }
  return out;
}
// A coarse grid of sample points, for "is this near that" questions.
function PointGrid(cellDeg) {
  const g = new Map();
  return {
    add(p, tag) { const k = Math.floor(p[0] / cellDeg) + ":" + Math.floor(p[1] / cellDeg); if (!g.has(k)) g.set(k, []); g.get(k).push([p[0], p[1], tag]); },
    near(p, m, tag) {
      const i0 = Math.floor(p[0] / cellDeg), j0 = Math.floor(p[1] / cellDeg);
      for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
        const l = g.get(i + ":" + j); if (!l) continue;
        for (const q of l) if ((tag === undefined || q[2] === tag) && M.haversine(p[1], p[0], q[1], q[0]) <= m) return true;
      }
      return false;
    },
  };
}

const layers = { land: [], landc: [], mx: [], mxb: [], st: [], bx: [], wl: [], wr: [], wc: [], ws: [], wp: [], wi: [] };
// Long lines are cut into pieces so the viewer's grid culling stays useful.
function emit(layer, name, pts, maxPts) {
  maxPts = maxPts || 120;
  for (let s = 0; s < pts.length - 1; s += maxPts - 1) {
    const piece = pts.slice(s, s + maxPts);
    if (piece.length < 2) break;
    const enc = C.encodeLine(piece);
    if (enc.length < 4) continue;
    layers[layer].push([typeof name === "number" ? name : nameId(name)].concat(enc));
  }
}
function emitPoly(layer, name, ring) {
  const enc = C.encodeLine(ring);
  if (enc.length >= 6) layers[layer].push([nameId(name)].concat(enc));
}
const report = [];

// ------------------------------------------------------------ roads (Census TIGER/Line)
const segs = [];
for (const fp of Object.keys(STATES)) {
  const st = STATES[fp], base = path.join(SRC, "census", "tl_2024_" + fp + "_prisecroads");
  if (!fs.existsSync(base + ".shp")) { report.push("MISSING roads for " + st); continue; }
  const shapes = readShp(base + ".shp"), recs = readDbf(base + ".dbf");
  const clipBox = fp === "48" ? TX_CLIP : BOX;
  shapes.forEach((parts, i) => {
    const r = recs[i], mt = r.MTFCC;
    if (mt !== "S1100" && mt !== "S1200") return;
    const label = M.routeLabel(r.FULLNAME, r.RTTYP, st);
    const isRoute = /^(I-\d|US \d|[A-Z]{2}( Loop| Spur)? \d|Hwy \d)/.test(label);
    for (const part of parts) for (const pc of clipLine(part, clipBox)) segs.push({ mt, label, isRoute, pts: pc });
  });
}
report.push("road segments read: " + segs.length);

// Through towns a highway often carries a street name ("N Main St"). Find
// runs of unnumbered roads (up to 3 pieces, 30 km) that connect two ends of the
// same numbered route and give them that route's label.
const routeEnds = new Map();
for (const s of segs) if (s.isRoute) for (const p of [s.pts[0], s.pts[s.pts.length - 1]]) { const k = key(p); if (!routeEnds.has(k)) routeEnds.set(k, new Set()); routeEnds.get(k).add(s.label); }
const plainGroups = new Map();
for (const s of segs) if (!s.isRoute) { const g = s.mt + "|" + s.label; if (!plainGroups.has(g)) plainGroups.set(g, []); plainGroups.get(g).push(s.pts); }
const plain = [];
for (const [g, list] of plainGroups) { const [mt, label] = g.split("|"); for (const ch of mergeLines(list)) plain.push({ mt, label, pts: ch, len: lenM(ch), assigned: null }); }
const plainAt = new Map();
plain.forEach((c, i) => { for (const p of [c.pts[0], c.pts[c.pts.length - 1]]) { const k = key(p); if (!plainAt.has(k)) plainAt.set(k, []); plainAt.get(k).push(i); } });
function otherEnd(c, k) { const a = key(c.pts[0]), b = key(c.pts[c.pts.length - 1]); return a === k ? b : a; }
let joined = 0;
for (const [k, labels] of routeEnds) {
  for (const ci of plainAt.get(k) || []) {
    const stack = [[ci, k, [ci], plain[ci].len]];
    while (stack.length) {
      const [c, from, pathIx, len] = stack.pop();
      const far = otherEnd(plain[c], from), there = routeEnds.get(far);
      if (there && far !== k) {
        const common = [...labels].filter((l) => there.has(l)).sort((a, b) => M.routeRank(a) - M.routeRank(b));
        if (common.length) { for (const pi of pathIx) if (!plain[pi].assigned || M.routeRank(common[0]) < M.routeRank(plain[pi].assigned)) plain[pi].assigned = common[0]; joined++; }
        continue;
      }
      if (pathIx.length >= 3 || len > 30000) continue;
      for (const c2 of plainAt.get(far) || []) if (!pathIx.includes(c2)) stack.push([c2, far, pathIx.concat(c2), len + plain[c2].len]);
    }
  }
}
report.push("street-named pieces joined to routes: " + plain.filter((c) => c.assigned).length + " (" + joined + " links)");

function roadClass(mt, label) {
  if (/^I-\d+$/.test(label) && mt === "S1100") return "wi";
  if (/^US \d+[A-Z]?$/.test(label) || mt === "S1100") return "wp";
  return "ws";
}
const groups = new Map();
function addTo(cls, label, pts) { const g = cls + "|" + label; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(pts); }
for (const s of segs) if (s.isRoute) addTo(roadClass(s.mt, s.label), s.label, s.pts);
for (const c of plain) {
  if (c.assigned) addTo(roadClass(c.mt, c.assigned), c.assigned, c.pts);
  else if (c.mt === "S1100") addTo("wp", c.label, c.pts);
  else if (c.len >= 3000) addTo("wc", c.label, c.pts);
}
const TOL = { wi: 150, wp: 150, ws: 250, wc: 300 };
const MINLEN = { wi: 400, wp: 600, ws: 1500, wc: 3000 };
const roadStats = {};
// Divided highways come as two lines; keep one where they run within 250 m.
for (const [g, list] of groups) {
  const [cls, label] = g.split("|");
  const chains = mergeLines(list).map((p) => simplifyLL(p, TOL[cls] / 2)).sort((a, b) => lenM(b) - lenM(a));
  const grid = PointGrid(0.005);
  const nid = nameId(label);
  for (const ch of chains) {
    const d = densify(ch, 120), cov = d.map((p) => grid.near(p, 250));
    let run = [];
    const flush = () => {
      if (run.length > 1 && lenM(run) >= MINLEN[cls]) {
        const s = simplifyLL(run, TOL[cls]);
        emit(cls, nid, s);
        for (const p of densify(s, 120)) grid.add(p);
        roadStats[cls] = (roadStats[cls] || 0) + lenM(s);
      }
      run = [];
    };
    for (let i = 0; i < d.length; i++) { if (!cov[i]) run.push(d[i]); else { if (run.length) { run.push(d[i]); flush(); } } }
    flush();
  }
}
report.push("road km: " + Object.keys(roadStats).map((k) => k + " " + Math.round(roadStats[k] / 1000)).join(", "));

// ------------------------------------------------------------ land, state lines (Census cartographic boundary 1:500k)
{
  const base = path.join(SRC, "census", "cb_2024_us_state_500k");
  const shapes = readShp(base + ".shp"), recs = readDbf(base + ".dbf");
  const count = new Map(), dir = [];
  shapes.forEach((parts, i) => {
    const r = recs[i];
    const touches = parts.some((ring) => ring.some((p) => inBox(p, DRAW)));
    if (!touches || r.STUSPS === "AK" || r.STUSPS === "HI") return;
    for (const ring of parts) for (let k = 0; k + 1 < ring.length; k++) {
      const a = key(ring[k]), b = key(ring[k + 1]); if (a === b) continue;
      const e = a < b ? a + "|" + b : b + "|" + a;
      count.set(e, (count.get(e) || 0) + 1);
      dir.push([ring[k], ring[k + 1], e]);
    }
  });
  // Edges used once are the outline of the union (the coast and the outer
  // borders); edges used twice are the lines between states.
  const outer = [], inner = [], seenInner = new Set();
  for (const [a, b, e] of dir) {
    if (count.get(e) === 1) outer.push([a, b]);
    else if (!seenInner.has(e)) { seenInner.add(e); inner.push([a, b]); }
  }
  // Chain the outline edges into rings.
  const from = new Map();
  outer.forEach((ed, i) => { const k = key(ed[0]); if (!from.has(k)) from.set(k, []); from.get(k).push(i); });
  const used = new Uint8Array(outer.length), rings = [];
  for (let i = 0; i < outer.length; i++) {
    if (used[i]) continue;
    const ring = [outer[i][0]]; let cur = i;
    while (cur >= 0 && !used[cur]) {
      used[cur] = 1; ring.push(outer[cur][1]);
      const nx = (from.get(key(outer[cur][1])) || []).find((j) => !used[j]);
      cur = nx === undefined ? -1 : nx;
    }
    if (ring.length > 3) rings.push(ring);
  }
  let nFine = 0, nCoarse = 0;
  for (const r0 of rings) {
    const r = clipRing(r0, DRAW); if (r.length < 4) continue;
    const a = areaKm2(r);
    if (a >= 0.3) { const s = simplifyLL(r, 60); if (s.length >= 4) { emitPoly("land", "", s); nFine += s.length; } }
    if (a >= 25) { const s = simplifyLL(r, 900); if (s.length >= 4) { emitPoly("landc", "", s); nCoarse += s.length; } }
  }
  // State lines, and the national borders with Mexico and Canada.
  const lines = mergeLines(inner.map((e) => e.slice()));
  for (const l of lines) for (const pc of clipLine(l, DRAW)) { const s = simplifyLL(pc, 150); if (s.length > 1) emit("st", "", s); }
  const intl = [];
  for (const ed of outer) {
    const mid = [(ed[0][0] + ed[1][0]) / 2, (ed[0][1] + ed[1][1]) / 2];
    if ((mid[1] < 32.75 && mid[0] > -117.115) || (mid[1] > 48.99 && mid[0] > -123.3 && Math.abs(ed[0][1] - ed[1][1]) < 0.01)) intl.push(ed.slice());
  }
  for (const l of mergeLines(intl)) for (const pc of clipLine(l, DRAW)) { const s = simplifyLL(pc, 150); if (s.length > 1) emit("bx", "", s); }
  report.push("land rings " + layers.land.length + " (" + nFine + " pts), coarse " + layers.landc.length + " (" + nCoarse + " pts), state lines " + layers.st.length + ", border lines " + layers.bx.length);

  // ---------------------------------------------------------- Mexico and Canada (Natural Earth, world-atlas)
  const topo = JSON.parse(fs.readFileSync(path.join(SRC, "countries-10m.json"), "utf8"));
  const tf = topo.transform, arcs = topo.arcs.map((a) => {
    let x = 0, y = 0;
    return a.map((p) => { x += p[0]; y += p[1]; return [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]]; });
  });
  const arcPts = (i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i]);
  const usOutline = PointGrid(0.05);
  for (const ed of outer) for (const p of densify([ed[0], ed[1]], 500)) usOutline.add(p);
  for (const g of topo.objects.countries.geometries) {
    const nm = g.properties && g.properties.name;
    if (nm !== "Mexico" && nm !== "Canada") continue;
    const polys = g.type === "Polygon" ? [g.arcs] : g.arcs;
    for (const poly of polys) for (const ringArcs of poly) {
      let ring = [];
      for (const ai of ringArcs) { const pts = arcPts(ai); ring = ring.concat(ring.length ? pts.slice(1) : pts); }
      const r = clipRing(ring, nm === "Canada" ? [DRAW[0], DRAW[1], DRAW[2], 49.6] : DRAW);
      if (r.length < 4 || areaKm2(r) < 2) continue;
      const s = simplifyLL(r, 250); if (s.length < 4) continue;
      emitPoly("mx", nm, s);
      // The two sources draw the border a little differently: these edges get
      // a wide stroke in the neighbour's land colour so no sea shows between.
      let run = [];
      for (const p of densify(s, 400)) {
        if (usOutline.near(p, 2500)) run.push(p);
        else { if (run.length > 1) emit("mxb", "", simplifyLL(run, 200)); run = []; }
      }
      if (run.length > 1) emit("mxb", "", simplifyLL(run, 200));
    }
  }
  report.push("Mexico and Canada rings " + layers.mx.length + ", border fill lines " + layers.mxb.length);
}

// ------------------------------------------------------------ OSM extracts
const missing = [];
function loadOsm(n) {
  try { const j = JSON.parse(fs.readFileSync(path.join(SRC, "osm", n + ".json"), "utf8")); if (!Array.isArray(j.elements)) throw new Error("no elements"); return j; }
  catch (e) { missing.push(n); return { elements: [] }; }
}
const osm = {};
for (const n of ["hospital", "rest", "fuel", "places", "lakes", "rivers"]) osm[n] = loadOsm(n);
const osmBase = Object.values(osm).map((j) => j.osm3s && j.osm3s.timestamp_osm_base).filter(Boolean).sort()[0] || "";

// lakes: ways and multipolygon relations, joined into rings
{
  let n = 0;
  for (const el of osm.lakes.elements) {
    const t = el.tags || {}, nm = t.name || "";
    let rings = [];
    if (el.type === "way" && el.geometry) rings = [el.geometry.filter(Boolean).map((g) => [g.lon, g.lat])];
    else if (el.type === "relation" && el.members) {
      const outers = el.members.filter((m) => m.role !== "inner" && m.geometry).map((m) => m.geometry.filter(Boolean).map((g) => [g.lon, g.lat]));
      rings = mergeLines(outers);
    }
    for (const r0 of rings) {
      if (r0.length < 4) continue;
      const r = clipRing(r0, DRAW); if (r.length < 4 || areaKm2(r) < 4) continue;
      const s = simplifyLL(r, 120); if (s.length < 4) continue;
      emitPoly("wl", nm, s); n++;
    }
  }
  report.push("lakes " + n);
}
// rivers: named major rivers, merged by name
{
  const by = new Map();
  for (const el of osm.rivers.elements) {
    if (el.type !== "way" || !el.geometry) continue;
    const nm = (el.tags && el.tags.name) || "", pts = el.geometry.filter(Boolean).map((g) => [g.lon, g.lat]);
    if (pts.length < 2) continue;
    if (!by.has(nm)) by.set(nm, []); by.get(nm).push(pts);
  }
  let km = 0;
  for (const [nm, list] of by) for (const ch of mergeLines(list)) for (const pc of clipLine(ch, DRAW)) {
    const s = simplifyLL(pc, 300); if (lenM(s) < 8000) continue;
    emit("wr", nm, s); km += lenM(s) / 1000;
  }
  report.push("rivers " + layers.wr.length + " pieces, " + Math.round(km) + " km");
}

// ------------------------------------------------------------ places (Census Gazetteer and population estimates, OSM for the rest)
const places = [];
{
  const pop = new Map();
  const csv = fs.readFileSync(path.join(SRC, "sub-est2024.csv"), "latin1").split(/\r?\n/);
  const hdr = csv[0].split(",");
  const iS = hdr.indexOf("SUMLEV"), iSt = hdr.indexOf("STATE"), iP = hdr.indexOf("PLACE"), iPop = hdr.indexOf("POPESTIMATE2024");
  for (let i = 1; i < csv.length; i++) {
    const c = csv[i].split(","); if (c[iS] !== "162") continue;
    pop.set(c[iSt] + c[iP], +c[iPop]);
  }
  const want = new Set(Object.values(STATES));
  const gaz = fs.readFileSync(path.join(SRC, "2024_Gaz_place_national.txt"), "utf8").split(/\r?\n/);
  const gh = gaz[0].split("\t").map((s) => s.trim());
  const col = (n) => gh.indexOf(n);
  const raw = [];
  for (let i = 1; i < gaz.length; i++) {
    const c = gaz[i].split("\t").map((s) => s.trim()); if (c.length < 5) continue;
    const st = c[col("USPS")]; if (!want.has(st)) continue;
    const lat = +c[col("INTPTLAT")], lon = +c[col("INTPTLONG")];
    if (!inBox([lon, lat], st === "TX" ? TX_CLIP : BOX)) continue;
    let nm = c[col("NAME")].replace(/ (city and borough|consolidated municipality|metropolitan government \(balance\)|unified government \(balance\)|city|town|village|CDP|municipality|borough)$/, "");
    if (nm === "Boise City") nm = "Boise";
    const paren = nm.match(/\(([^)]+)\)$/); if (paren) nm = paren[1]; // "El Paso de Robles (Paso Robles)"
    raw.push({ name: clean(nm), st, lat, lon, pop: pop.get(c[col("GEOID")]) || 0, cdp: c[col("LSAD")] === "57", src: "census" });
  }
  // OSM place nodes: population for CDPs, and small towns the Census does not list
  const DEF = { city: 20000, town: 2500, village: 400 };
  const osmPl = osm.places.elements.filter((e) => e.type === "node" && e.tags && e.tags.name).map((e) => ({ name: clean(e.tags.name), lat: e.lat, lon: e.lon, place: e.tags.place, pop: parseInt(String(e.tags.population || "").replace(/[^0-9]/g, ""), 10) || 0 }));
  const og = new Map(); const cell = (lat, lon) => Math.floor(lat / 0.1) + ":" + Math.floor(lon / 0.1);
  osmPl.forEach((o) => { const k = cell(o.lat, o.lon); if (!og.has(k)) og.set(k, []); og.get(k).push(o); });
  function osmMatch(p) {
    const i0 = Math.floor(p.lat / 0.1), j0 = Math.floor(p.lon / 0.1), rr = p.pop >= 50000 ? 6 : 1;
    for (let i = i0 - rr; i <= i0 + rr; i++) for (let j = j0 - rr; j <= j0 + rr; j++) for (const o of og.get(i + ":" + j) || []) {
      if (M.norm(o.name) === M.norm(p.name) && M.haversine(p.lat, p.lon, o.lat, o.lon) < (p.pop >= 50000 ? 60000 : 10000)) return o;
    }
    return null;
  }
  // The Census internal point can sit far from the town centre (San Francisco's
  // is out at the Farallon Islands): use the OSM town node's position when there is one.
  for (const p of raw) {
    const o = osmMatch(p);
    if (o) { o.used = true; if (!p.pop) p.pop = o.pop || DEF[o.place] || 0; p.lat = o.lat; p.lon = o.lon; }
    else if (!p.pop) p.pop = p.cdp ? 150 : 100;
    if (p.name === "San Francisco" && p.lon < -122.55) { p.lat = 37.7793; p.lon = -122.4193; }
  }
  for (const o of osmPl) {
    if (o.used || !inBox([o.lon, o.lat], BOX)) continue;
    if (o.lon > -104.05 && o.lat < 32.2) continue; // Texas past the El Paso corner
    raw.push({ name: o.name, st: "", lat: o.lat, lon: o.lon, pop: o.pop || DEF[o.place] || 100, cdp: true, src: "osm" });
  }
  const all = raw.filter((p) => !southOfBorder(p) && !inCanada(p)).sort((a, b) => b.pop - a.pop);
  // Keep every place over 10,000 people, and smaller ones when nothing bigger
  // is close (so the remote highways still have their towns).
  const kept = [], kg = PointGrid(0.4);
  for (const p of all) {
    const r = p.pop >= 10000 ? 0 : p.pop >= 2500 ? 9000 : p.pop >= 800 ? 16000 : 26000;
    if (r && kg.near([p.lon, p.lat], r)) continue;
    if (kept.some((q) => q.name === p.name && Math.abs(q.lat - p.lat) < 0.15 && Math.abs(q.lon - p.lon) < 0.15)) continue;
    kept.push(p); kg.add([p.lon, p.lat]);
    if (kept.length >= 2600) break;
  }
  for (const p of kept) {
    const cap = CAPITALS[p.st] === p.name;
    const id = p.name + "|" + p.st, top = TOP.indexOf(id);
    const cls = top >= 0 || p.pop >= 500000 || cap || HUBS.includes(id) ? 0 : p.pop >= 100000 ? 1 : p.pop >= 20000 ? 2 : p.pop >= 3000 ? 3 : 4;
    places.push([cls, p.name, C.encLon(p.lon), C.encLat(p.lat), Math.round(p.pop), p.st + (cap ? "*" : ""), top >= 0 ? top : 99]);
  }
  places.sort((a, b) => a[0] - b[0] || a[6] - b[6] || b[4] - a[4]);
  places.forEach((p) => p.pop());
  const cc = [0, 0, 0, 0, 0]; places.forEach((p) => cc[p[0]]++);
  report.push("places " + places.length + " by class " + cc.join("/") + " (from " + raw.length + " candidates)");
}
const states = Object.keys(STATE_LABEL).map((s) => [STATE_NAMES[s], s, C.encLon(STATE_LABEL[s][0]), C.encLat(STATE_LABEL[s][1])]);

// ------------------------------------------------------------ points of help (OSM)
function center(el) {
  const lat = el.lat != null ? el.lat : el.center && el.center.lat, lon = el.lon != null ? el.lon : el.center && el.center.lon;
  if (lat == null || lon == null || southOfBorder({ lat, lon }) || inCanada({ lat, lon })) return null;
  return [lon, lat];
}
function addrOf(t) {
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  return [street, t["addr:city"], t["addr:state"]].filter(Boolean).join(", ");
}
function phoneOf(t) { return String(t.phone || t["contact:phone"] || t["emergency:phone"] || "").split(";")[0].trim(); }
function inSB(p) { return p[0] >= SB[0] && p[0] <= SB[2] && p[1] >= SB[1] && p[1] <= SB[3]; }
const pois = [];
const poiSeen = [];
function addPoi(kind, name, ll, t, flags) {
  const row = [kind, clean(name), C.encLon(ll[0]), C.encLat(ll[1]), clean(addrOf(t)), clean(phoneOf(t)), clean(t.opening_hours), flags.join(" ")];
  while (row.length > 4 && row[row.length - 1] === "") row.pop();
  pois.push(row);
}
function dupe(kind, name, ll) {
  for (const q of poiSeen) if (q[0] === kind && Math.abs(q[1][0] - ll[0]) < 0.004 && Math.abs(q[1][1] - ll[1]) < 0.004 && (q[2] === name || !name || !q[2])) return true;
  return false;
}
{
  let drop = 0;
  const NOT_ER = /behavioral|psychiatr|rehabilitat|mental health|state hospital|surgery cent|surgical cent|treatment cent|recovery|hospice|skilled nursing|long term|long-term|specialty hospital|kindred/i;
  const list = osm.hospital.elements.map((el) => ({ el, ll: center(el) })).filter((x) => x.ll && inBox(x.ll, BOX) && !(x.ll[0] > -104.05 && x.ll[1] < 32.2));
  list.sort((a, b) => Object.keys(b.el.tags || {}).length - Object.keys(a.el.tags || {}).length);
  for (const { el, ll } of list) {
    const t = el.tags || {}, nm = t.name || "";
    if (t.emergency !== "yes" && (NOT_ER.test(nm) || t.emergency === "no" || t["healthcare:speciality"] === "psychiatry")) { drop++; continue; }
    if (dupe("hospital", nm, ll)) continue;
    poiSeen.push(["hospital", ll, nm]);
    addPoi("hospital", nm || "Hospital", ll, t, t.emergency === "yes" ? ["er"] : []);
  }
  report.push("hospitals " + pois.filter((p) => p[0] === "hospital").length + " (dropped " + drop + " without an emergency room by name or tag)");
}
{
  for (const el of osm.rest.elements) {
    const ll = center(el); if (!ll || !inBox(ll, BOX)) continue;
    const t = el.tags || {}, svc = t.highway === "services";
    let nm = t.name || "";
    if (dupe("rest", nm, ll)) continue;
    poiSeen.push(["rest", ll, nm]);
    const flags = []; if (svc) flags.push("svc"); if (t.toilets === "yes") flags.push("toilets"); if (t.drinking_water === "yes") flags.push("water");
    addPoi("rest", nm || (svc ? "Service area" : "Rest area"), ll, t, flags);
  }
  report.push("rest areas " + pois.filter((p) => p[0] === "rest").length);
}
{
  // Gas stations only within 1.2 km of an interstate or main highway.
  const near = PointGrid(0.02);
  for (const L of ["wi", "wp"]) for (const f of layers[L]) for (const p of densify(C.decodeLine(f, 1), 400)) near.add(p);
  let n = 0, all = 0;
  for (const el of osm.fuel.elements) {
    const ll = center(el); if (!ll || !inBox(ll, BOX) || inSB(ll)) continue;
    all++;
    if (!near.near(ll, 1200)) continue;
    const t = el.tags || {}, nm = t.name || t.brand || "";
    if (dupe("fuel", nm, ll)) continue;
    poiSeen.push(["fuel", ll, nm]);
    addPoi("fuel", nm || "Gas station", ll, t, /24\/7/.test(t.opening_hours || "") ? ["24h"] : []);
    n++;
  }
  report.push("gas stations near main highways " + n + " of " + all);
}
pois.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] - b[2]));

// ------------------------------------------------------------ write
const today = new Date().toISOString().slice(0, 10);
const data = {
  v: 1, kind: "west", origin: M.WEST_ORIGIN, scale: M.WEST_SCALE, date: today, osmDate: osmBase.slice(0, 10), tigerYear: 2024,
  attribution: "Roads, boundaries and towns: U.S. Census Bureau TIGER/Line and cartographic boundary files 2024 (public domain). Hospitals, rest areas, gas stations, lakes and rivers: OpenStreetMap contributors, ODbL. Mexico and Canada outlines: Natural Earth (public domain).",
  bbox: BOX, drawBox: DRAW, sbBox: SB,
  note: "Western US within about a 15 hour drive of El Segundo. Highways, towns, hospitals and rest areas; no street detail outside the South Bay. Mexico not included (no Census data).",
  missing, names, layers, states, places, poi: pois,
};
const json = JSON.stringify(data);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, json);
const kb = (n) => (n / 1024).toFixed(0) + " KB";
console.log("wrote " + OUT + "  " + kb(json.length) + " raw, " + kb(zlib.gzipSync(json).length) + " gzip");
for (const r of report) console.log("  " + r);
console.log("names " + names.length + " (" + kb(JSON.stringify(names).length) + ")");
for (const k of Object.keys(layers)) console.log("  " + k.padEnd(6) + String(layers[k].length).padStart(6) + " features  " + kb(JSON.stringify(layers[k]).length));
const pc = {}; pois.forEach((p) => (pc[p[0]] = (pc[p[0]] || 0) + 1));
console.log("pois " + pois.length + " " + JSON.stringify(pc) + "  " + kb(JSON.stringify(pois).length) + "; places " + kb(JSON.stringify(places).length));
if (missing.length) console.log("MISSING OSM extracts: " + missing.join(", "));

// Sources (fetched once by hand into <src dir>; nothing here downloads):
//   www2.census.gov/geo/tiger/TIGER2024/PRISECROADS/tl_2024_<fips>_prisecroads.zip
//   www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_state_500k.zip
//   www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip
//   www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/sub-est2024.csv
//   npm world-atlas@2.0.2 countries-10m.json (Natural Earth)
//   Overpass (overpass.kumi.systems or overpass.private.coffee), box 31.0,-124.9,49.05,-102.0:
//     nwr[amenity=hospital]; nwr[highway~rest_area|services]; nwr[amenity=fuel]; node[place~city|town|village];
//     nwr[natural=water][name~(large lakes)] out geom; way[waterway=river][name~(major rivers)] out geom
