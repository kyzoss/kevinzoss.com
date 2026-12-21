// Ready map: pure helpers (no DOM). Shared by map.js in the browser, the data
// build script and the tests. Coordinates in the data file are integers at
// 1e-5 degrees from ORIGIN, delta-encoded along each line.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReadyMap = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var ORIGIN = [-118.53, 33.76]; // lon, lat
  var SCALE = 1e5;
  var LAT0 = 33.91; // projection centre latitude
  var R = 6371008.8;
  var MY = 110574 + (111694 - 110574) * (LAT0 / 90); // metres per degree of latitude (close enough here)
  var MX = 111320 * Math.cos(LAT0 * Math.PI / 180);

  // Layer codes. Lines unless poly is true.
  var LAYERS = {
    sea: { label: "Ocean", poly: true },
    ld: { label: "Islands", poly: true },
    wa: { label: "Lakes and basins", poly: true },
    bc: { label: "Beach", poly: true },
    gr: { label: "Parks and fields", poly: true },
    cm: { label: "Cemetery", poly: true },
    ap: { label: "Airport", poly: true },
    rv: { label: "Rivers and channels" },
    rw: { label: "Runways" },
    rl: { label: "Railway" },
    w: { label: "Paths" },
    r: { label: "Streets" },
    l: { label: "Ramps" },
    q: { label: "Tertiary roads" },
    s: { label: "Secondary roads" },
    p: { label: "Primary roads" },
    t: { label: "Trunk roads" },
    m: { label: "Freeways" },
  };
  var ROAD_LAYERS = ["m", "t", "p", "s", "q", "l", "r", "w"];

  // POI kinds: label, find-nearest group, priority (lower draws first and wins).
  var KINDS = {
    hospital: { label: "Hospital", pr: 0 },
    urgent: { label: "Urgent care", pr: 1 },
    fire: { label: "Fire station", pr: 2 },
    police: { label: "Police", pr: 3 },
    pharmacy: { label: "Pharmacy", pr: 4 },
    water: { label: "Drinking water", pr: 5 },
    assembly: { label: "Assembly point", pr: 6 },
    shelter: { label: "Shelter", pr: 6 },
    community: { label: "Community centre", pr: 7 },
    aed: { label: "AED (defibrillator)", pr: 8 },
    clinic: { label: "Clinic", pr: 9 },
    supermarket: { label: "Supermarket", pr: 10 },
    hardware: { label: "Hardware store", pr: 11 },
    fuel: { label: "Gas station", pr: 12 },
    ambulance: { label: "Ambulance station", pr: 3 },
    school: { label: "School", pr: 13 },
    library: { label: "Library", pr: 14 },
    townhall: { label: "City hall", pr: 7 },
    convenience: { label: "Convenience store", pr: 15 },
    outdoor: { label: "Outdoor store", pr: 15 },
    vet: { label: "Veterinarian", pr: 16 },
    dentist: { label: "Dentist", pr: 17 },
    toilets: { label: "Toilets", pr: 16 },
    post: { label: "Post office", pr: 17 },
    worship: { label: "Place of worship", pr: 18 },
  };

  // Find-nearest groups (the ?near= deep links use these keys).
  var NEAR = {
    hospital: { label: "Hospital", kinds: ["hospital"] },
    urgent_care: { label: "Urgent care", kinds: ["urgent", "clinic"] },
    fire_station: { label: "Fire station", kinds: ["fire"] },
    police: { label: "Police", kinds: ["police"] },
    pharmacy: { label: "Pharmacy", kinds: ["pharmacy"] },
    drinking_water: { label: "Drinking water", kinds: ["water"] },
    shelter: { label: "Shelter or assembly point", kinds: ["assembly", "shelter", "community", "townhall"] },
    supermarket: { label: "Supermarket", kinds: ["supermarket"] },
    hardware: { label: "Hardware store", kinds: ["hardware"] },
    aed: { label: "AED", kinds: ["aed"] },
    fuel: { label: "Gas station", kinds: ["fuel"] },
  };

  // ------------------------------------------------------------ coordinates
  function encLon(lon) { return Math.round((lon - ORIGIN[0]) * SCALE); }
  function encLat(lat) { return Math.round((lat - ORIGIN[1]) * SCALE); }
  function decLon(x) { return ORIGIN[0] + x / SCALE; }
  function decLat(y) { return ORIGIN[1] + y / SCALE; }

  // pts: [[lon, lat], ...] -> [x0, y0, dx1, dy1, ...]
  function encodeLine(pts) {
    var out = [], px = 0, py = 0;
    for (var i = 0; i < pts.length; i++) {
      var x = encLon(pts[i][0]), y = encLat(pts[i][1]);
      if (i > 0 && x === px && y === py) continue;
      out.push(x - px, y - py);
      px = x; py = y;
    }
    return out;
  }
  // [x0, y0, dx, dy, ...] starting at index `from` -> [[lon, lat], ...]
  function decodeLine(arr, from) {
    var out = [], x = 0, y = 0;
    for (var i = from || 0; i + 1 < arr.length; i += 2) {
      x += arr[i]; y += arr[i + 1];
      out.push([decLon(x), decLat(y)]);
    }
    return out;
  }

  // Local metric plane (metres east and north of the projection origin).
  function project(lon, lat) { return [(lon - ORIGIN[0]) * MX, (lat - LAT0) * MY]; }
  function unproject(x, y) { return [x / MX + ORIGIN[0], y / MY + LAT0]; }
  // Integer data units straight to metres.
  var UX = MX / SCALE, UY = MY / SCALE, OY = (ORIGIN[1] - LAT0) * MY;

  // ------------------------------------------------------------ geometry
  function haversine(lat1, lon1, lat2, lon2) {
    var t = Math.PI / 180;
    var dLat = (lat2 - lat1) * t, dLon = (lon2 - lon1) * t;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1 * t) * Math.cos(lat2 * t) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  function bearing(lat1, lon1, lat2, lon2) {
    var t = Math.PI / 180;
    var y = Math.sin((lon2 - lon1) * t) * Math.cos(lat2 * t);
    var x = Math.cos(lat1 * t) * Math.sin(lat2 * t) - Math.sin(lat1 * t) * Math.cos(lat2 * t) * Math.cos((lon2 - lon1) * t);
    return (Math.atan2(y, x) / t + 360) % 360;
  }
  var C16 = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  var C16W = ["north", "north-northeast", "northeast", "east-northeast", "east", "east-southeast", "southeast", "south-southeast", "south", "south-southwest", "southwest", "west-southwest", "west", "west-northwest", "northwest", "north-northwest"];
  function compass(deg) { return C16[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16]; }
  function compassWords(deg) { return C16W[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16]; }

  function formatDist(m) {
    var mi = m / 1609.344;
    if (mi < 0.1) return Math.max(10, Math.round(m * 3.28084 / 10) * 10) + " ft";
    if (mi < 10) return mi.toFixed(1) + " mi";
    return Math.round(mi) + " mi";
  }
  function distBearing(fromLat, fromLon, toLat, toLon) {
    var d = haversine(fromLat, fromLon, toLat, toLon);
    var b = bearing(fromLat, fromLon, toLat, toLon);
    return { m: d, deg: b, text: formatDist(d) + (d < 15 ? "" : " " + compass(b)) };
  }
  function walkMinutes(m) { return Math.max(1, Math.round(m / 1609.344 / 2.5 * 60)); } // 2.5 mph over rubble

  function dms(v, pos, neg) {
    var s = v < 0 ? neg : pos; v = Math.abs(v);
    var d = Math.floor(v), mf = (v - d) * 60, m = Math.floor(mf), sec = (mf - m) * 60;
    sec = Math.round(sec * 10) / 10;
    if (sec >= 60) { sec = 0; m++; }
    if (m >= 60) { m = 0; d++; }
    return d + "\u00B0 " + (m < 10 ? "0" : "") + m + "' " + (sec < 10 ? "0" : "") + sec.toFixed(1) + '" ' + s;
  }
  function toDMS(lat, lon) { return dms(lat, "N", "S") + ", " + dms(lon, "E", "W"); }
  function toDecimal(lat, lon) { return lat.toFixed(5) + ", " + lon.toFixed(5); }

  // Douglas-Peucker on [[x, y], ...] in a metric plane. Keeps both endpoints.
  function simplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    var keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    var stack = [[0, pts.length - 1]], t2 = tol * tol;
    while (stack.length) {
      var s = stack.pop(), a = s[0], b = s[1];
      var ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, best = -1, bi = -1;
      for (var i = a + 1; i < b; i++) {
        var px = pts[i][0] - ax, py = pts[i][1] - ay, d2;
        if (L2 === 0) d2 = px * px + py * py;
        else {
          var u = Math.max(0, Math.min(1, (px * dx + py * dy) / L2));
          var ex = px - u * dx, ey = py - u * dy; d2 = ex * ex + ey * ey;
        }
        if (d2 > best) { best = d2; bi = i; }
      }
      if (best > t2) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
    }
    var out = [];
    for (var j = 0; j < pts.length; j++) if (keep[j]) out.push(pts[j]);
    return out;
  }

  // Squared distance from point to segment, and the closest point.
  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, u = 0;
    if (L2 > 0) u = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    var cx = ax + u * dx, cy = ay + u * dy;
    return { d2: (px - cx) * (px - cx) + (py - cy) * (py - cy), x: cx, y: cy };
  }
  // lines: [{name, pts: Float64Array|Array [x0,y0,x1,y1...]}] in metres.
  function nearestLine(lines, x, y, maxM) {
    var best = null, bd = (maxM || Infinity) * (maxM || Infinity);
    for (var i = 0; i < lines.length; i++) {
      var p = lines[i].pts;
      for (var k = 0; k + 3 < p.length; k += 2) {
        var r = segDist(x, y, p[k], p[k + 1], p[k + 2], p[k + 3]);
        if (r.d2 < bd) { bd = r.d2; best = { line: lines[i], d: Math.sqrt(r.d2), x: r.x, y: r.y }; }
      }
    }
    return best;
  }

  // ------------------------------------------------------------ POIs
  // pois: [[kind, name, x, y, ...]] (data units). Returns the n nearest of the
  // given kinds as {poi, lat, lon, m, deg, text}.
  function nearest(pois, kinds, lat, lon, n) {
    var want = {}; (kinds || []).forEach(function (k) { want[k] = 1; });
    var out = [];
    for (var i = 0; i < pois.length; i++) {
      var p = pois[i]; if (!want[p[0]]) continue;
      var plat = decLat(p[3]), plon = decLon(p[2]);
      var db = distBearing(lat, lon, plat, plon);
      out.push({ poi: p, lat: plat, lon: plon, m: db.m, deg: db.deg, text: db.text });
    }
    out.sort(function (a, b) { return a.m - b.m; });
    return out.slice(0, n || 5);
  }

  // ------------------------------------------------------------ search
  var ABBR = { st: "street", ave: "avenue", av: "avenue", blvd: "boulevard", bl: "boulevard", dr: "drive", rd: "road", ln: "lane", pl: "place", ct: "court",
    hwy: "highway", fwy: "freeway", pkwy: "parkway", cir: "circle", ter: "terrace", n: "north", s: "south", e: "east", w: "west", mt: "mount", sta: "station", pch: "pacific coast highway" };
  function norm(s) {
    return String(s || "").toLowerCase().replace(/[\u2019']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  }
  function tokens(s) {
    var out = [];
    norm(s).split(" ").forEach(function (t) { if (!t) return; var e = ABBR[t]; if (e) e.split(" ").forEach(function (x) { out.push(x); }); else out.push(t); });
    return out;
  }
  var TYPE_RANK = { poi: 0, place: 1, street: 2 };
  // entries: [{type: "street"|"place"|"poi", name, kind, x, y}] (x, y in data units)
  function buildSearchIndex(data, streets) {
    var idx = [];
    (data.places || []).forEach(function (p) { idx.push({ type: "place", name: p[1], kind: p[0], x: p[2], y: p[3] }); });
    (data.poi || []).forEach(function (p) {
      if (!p[1]) return;
      idx.push({ type: "poi", name: p[1], kind: p[0], x: p[2], y: p[3], poi: p });
    });
    (streets || []).forEach(function (s) { idx.push({ type: "street", name: s.name, kind: s.cls, x: s.x, y: s.y }); });
    idx.forEach(function (e) {
      e.toks = tokens(e.name);
      var k = KINDS[e.kind]; if (e.type === "poi" && k) e.toks = e.toks.concat(tokens(k.label));
      e.n = norm(e.name);
      e.tn = tokens(e.name).join(" ");
    });
    return idx;
  }
  function search(idx, q, limit, near) {
    var qt = tokens(q); if (!qt.length) return [];
    var qn = norm(q), qtn = qt.join(" "), out = [];
    for (var i = 0; i < idx.length; i++) {
      var e = idx[i], score = 0, ok = true;
      for (var j = 0; j < qt.length && ok; j++) {
        var hit = 0;
        for (var k = 0; k < e.toks.length; k++) {
          var t = e.toks[k];
          if (t === qt[j]) { hit = Math.max(hit, 3); break; }
          if (t.indexOf(qt[j]) === 0) hit = Math.max(hit, 2);
          else if (qt[j].length >= 3 && t.indexOf(qt[j]) > 0) hit = Math.max(hit, 1);
        }
        if (!hit) ok = false; else score += hit;
      }
      if (!ok) continue;
      if (e.n === qn || e.tn === qtn) score += 20; else if (e.n.indexOf(qn) === 0 || e.tn.indexOf(qtn) === 0) score += 8;
      score -= TYPE_RANK[e.type] * 0.5 + e.name.length * 0.01;
      if (near) { var dx = e.x - near[0], dy = e.y - near[1]; score -= Math.min(4, Math.sqrt(dx * dx + dy * dy) / 5000); }
      out.push({ e: e, score: score });
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out.slice(0, limit || 12).map(function (r) { return r.e; });
  }

  // ------------------------------------------------------------ pins
  function cleanPins(v) {
    if (!Array.isArray(v)) return [];
    return v.filter(function (p) { return p && typeof p.lat === "number" && typeof p.lon === "number" && isFinite(p.lat) && isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180; })
      .slice(0, 200).map(function (p, i) {
        return { id: String(p.id || ("p" + i)).slice(0, 40), name: String(p.name || "Pin").slice(0, 60), lat: p.lat, lon: p.lon, t: Number(p.t) || 0 };
      });
  }

  return {
    ORIGIN: ORIGIN, SCALE: SCALE, LAT0: LAT0, MX: MX, MY: MY, UX: UX, UY: UY, OY: OY, LAYERS: LAYERS, ROAD_LAYERS: ROAD_LAYERS, KINDS: KINDS, NEAR: NEAR,
    encLon: encLon, encLat: encLat, decLon: decLon, decLat: decLat, encodeLine: encodeLine, decodeLine: decodeLine,
    project: project, unproject: unproject, haversine: haversine, bearing: bearing, compass: compass, compassWords: compassWords,
    formatDist: formatDist, distBearing: distBearing, walkMinutes: walkMinutes, toDMS: toDMS, toDecimal: toDecimal,
    simplify: simplify, segDist: segDist, nearestLine: nearestLine, nearest: nearest,
    norm: norm, tokens: tokens, buildSearchIndex: buildSearchIndex, search: search, cleanPins: cleanPins,
  };
});
