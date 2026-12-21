// Ready map: an offline canvas map of the South Bay in street detail and the
// western US (about a 15 hour drive) with highways, towns, hospitals and rest
// areas. No libraries, no network beyond loading data/southbay.json and
// data/west.json from this site (kept by the service worker).
(function () {
  "use strict";
  var M = window.ReadyMap;
  var KEYS = { prefs: "kz.ready.prefs.v1", pins: "kz.ready.pins.v1", map: "kz.ready.map.v1" };
  function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  var canvas = $("map"), wrap = $("wrap"), stateEl = $("state"), sheet = $("sheet"), sheetBody = $("sheetBody"), sheetTitle = $("sheetTitle");
  var ctx = canvas.getContext("2d");
  var toastEl = $("toast"), toastT = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 3000); }

  // ------------------------------------------------------------ prefs, theme
  var mprefs = load(KEYS.map, {}) || {};
  if (typeof mprefs !== "object") mprefs = {};
  mprefs.off = mprefs.off && typeof mprefs.off === "object" ? mprefs.off : {};
  function saveM() { store(KEYS.map, mprefs); }
  var night = document.documentElement.getAttribute("data-theme") === "night";
  var nightBtn = $("nightBtn");
  function applyTheme(n) {
    night = n;
    if (n) document.documentElement.setAttribute("data-theme", "night"); else document.documentElement.removeAttribute("data-theme");
    nightBtn.setAttribute("aria-pressed", n ? "true" : "false");
    nightBtn.textContent = n ? "Day" : "Night";
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", n ? "#000000" : "#F3EDE3");
    invalidate();
  }
  nightBtn.addEventListener("click", function () {
    var p = load(KEYS.prefs, {}) || {}; if (typeof p !== "object") p = {};
    p.night = !night; store(KEYS.prefs, p); applyTheme(p.night);
  });

  var PAL = {
    day: { land: "#F1EADD", sea: "#B9D5E8", water: "#B9D5E8", river: "#9CC3DF", beach: "#F2E2B6", green: "#CFE2C0", cem: "#D6E0CC", airport: "#E4DCCE", runway: "#BDB3A4", rail: "#8E8378",
      path: "#9A8A74", r: ["#FFFFFF", "#D2C5AF"], l: ["#F4C98A", "#C79A57"], q: ["#FFFFFF", "#C9B99F"], s: ["#FBE9A8", "#C9AE62"], p: ["#F6CB78", "#B98B38"], t: ["#EE9F6A", "#B8643A"], m: ["#DE6E42", "#9E4425"],
      ink: "#2B2622", muted: "#5C5248", halo: "rgba(251,248,242,0.92)", place: "#3E3630", park: "#2F5B33", water_t: "#2D5F8A", hy: "#C62828",
      me: "#2F6FB5", meHalo: "rgba(47,111,181,0.18)", line: "#D9663A", pin: "#7A3EA0", sel: "#D9663A",
      wi: ["#E2733F", "#A2481F"], wp: ["#F0B157", "#AE7A2E"], ws: ["#FBE6A6", "#BCA061"], wc: ["#FFFFFF", "#C7B8A0"],
      other: "#E3DDD2", border: "#9C8B76", nation: "#7E6C58", out: "rgba(87,78,69,0.12)", outEdge: "#B8A88F", state_t: "#8A7B69",
      shI: ["#1F4E9A", "#FFFFFF", "#FFFFFF"], shU: ["#FFFFFF", "#2B2622", "#2B2622"], shS: ["#F7F1E4", "#7A6A55", "#3A3028"] },
    night: { land: "#000000", sea: "#1E0704", water: "#1E0704", river: "#3A0E08", beach: "#120300", green: "#0D0200", cem: "#0D0200", airport: "#0E0300", runway: "#3A0E08", rail: "#5A170F",
      path: "#4A120B", r: ["#5A170F", "#000000"], l: ["#7A200F", "#000000"], q: ["#7A2512", "#000000"], s: ["#A0361A", "#000000"], p: ["#C64E24", "#000000"], t: ["#E06A2C", "#000000"], m: ["#FF8A3A", "#000000"],
      ink: "#FF6A55", muted: "#D9503D", halo: "rgba(0,0,0,0.9)", place: "#FF7A5F", park: "#C9442E", water_t: "#C9442E", hy: "#FF5A47",
      me: "#FFB03A", meHalo: "rgba(255,176,58,0.16)", line: "#FFB03A", pin: "#FF8A3A", sel: "#FFB03A",
      wi: ["#FF8A3A", "#000000"], wp: ["#D9602A", "#000000"], ws: ["#9A3418", "#000000"], wc: ["#5A170F", "#000000"],
      other: "#070100", border: "#7A2512", nation: "#A0361A", out: "rgba(255,90,71,0.06)", outEdge: "#5A170F", state_t: "#A0361A",
      shI: ["#1A0300", "#FF8A3A", "#FF8A3A"], shU: ["#1A0300", "#D9503D", "#FF6A55"], shS: ["#0D0200", "#A0361A", "#D9503D"] },
  };
  function pal() { return night ? PAL.night : PAL.day; }

  // POI icon styles: fill colour and glyph.
  var ICON = {
    hospital: ["#C62828", "cross"], urgent: ["#C62828", "cross"], clinic: ["#D35454", "cross"], ambulance: ["#C62828", "cross"],
    fire: ["#D9541E", "flame"], police: ["#2C4C8C", "shield"], pharmacy: ["#2E7D5B", "rx"], water: ["#2F6FB5", "drop"],
    assembly: ["#6B4FA0", "house"], shelter: ["#6B4FA0", "house"], community: ["#6B4FA0", "house"], townhall: ["#6B4FA0", "house"],
    supermarket: ["#8A6D1F", "cart"], convenience: ["#9C8A55", "cart"], hardware: ["#6D5D4B", "wrench"], outdoor: ["#6D5D4B", "wrench"],
    fuel: ["#4A4A4A", "pump"], rest: ["#3D7A57", "table"], aed: ["#C62828", "heart"], school: ["#8B6F47", "S"], library: ["#8B6F47", "L"],
    vet: ["#7B6A5A", "V"], dentist: ["#7B6A5A", "D"], toilets: ["#5E6E7E", "WC"], post: ["#7B6A5A", "P"], worship: ["#8E8378", "dot"],
  };
  // Legend groups (toggle together). Order = legend order.
  var GROUPS = [
    { id: "med", label: "Hospital, urgent care", kinds: ["hospital", "urgent", "clinic", "ambulance"], on: true },
    { id: "fire", label: "Fire station", kinds: ["fire"], on: true },
    { id: "police", label: "Police", kinds: ["police"], on: true },
    { id: "rx", label: "Pharmacy", kinds: ["pharmacy"], on: true },
    { id: "water", label: "Drinking water", kinds: ["water"], on: true },
    { id: "shelter", label: "Shelter, assembly, community", kinds: ["assembly", "shelter", "community", "townhall"], on: true },
    { id: "aed", label: "AED", kinds: ["aed"], on: true },
    { id: "food", label: "Supermarket", kinds: ["supermarket", "convenience"], on: true },
    { id: "hw", label: "Hardware", kinds: ["hardware", "outdoor"], on: true },
    { id: "fuel", label: "Gas station", kinds: ["fuel"], on: true },
    { id: "rest", label: "Rest area (highways)", kinds: ["rest"], on: true },
    { id: "school", label: "School, library", kinds: ["school", "library"], on: true },
    { id: "other", label: "Vet, dentist, toilets, post", kinds: ["vet", "dentist", "toilets", "post"], on: false },
    { id: "worship", label: "Places of worship", kinds: ["worship"], on: false },
  ];
  var KIND_GROUP = {}; GROUPS.forEach(function (g) { g.kinds.forEach(function (k) { KIND_GROUP[k] = g.id; }); });
  function groupOn(id) { var g = GROUPS.filter(function (x) { return x.id === id; })[0]; return mprefs.off[id] === undefined ? !!(g && g.on) : !mprefs.off[id]; }
  function layerOn(id) { return mprefs.off["L_" + id] === undefined ? id !== "hydrants_off" : !mprefs.off["L_" + id]; }
  // Zoom (pixels per metre) at which each kind starts to show.
  var KIND_MIN = { hospital: 0, urgent: 0.05, fire: 0.03, police: 0.04, ambulance: 0.05, pharmacy: 0.08, water: 0.35, assembly: 0.12, shelter: 0.12, community: 0.12, townhall: 0.06,
    aed: 0.6, clinic: 0.25, supermarket: 0.15, convenience: 0.6, hardware: 0.2, outdoor: 0.3, fuel: 0.3, school: 0.3, library: 0.25, vet: 0.6, dentist: 0.8, toilets: 0.6, post: 0.5, worship: 0.7, rest: 0.003 };
  // The same for the western layer's points (sparser, so they show further out).
  var KIND_MIN_W = { hospital: 0.0011, rest: 0.003, fuel: 0.012 };

  // ------------------------------------------------------------ data
  var D = null, names = [], feats = {}, grid = {}, GS = {}, pois = [], poiM = [], hyM = null, placesM = [], streetIdx = null, searchIdx = null;
  var G = 1000; // grid cell for the South Bay layers, metres
  var GW = 25000; // grid cell for the western layers
  var BOUNDS = null; // plane [minx, miny, maxx, maxy]: where the map centre may go
  var COVER = null; // the area the map draws (South Bay box, then the western box)
  var SBR = null; // the South Bay street box in plane units
  var WD = null, wnames = [], wplaces = [], wstates = [], wloading = false, wfailed = false, WBOX = null; // western US layer
  var WLAYERS = ["land", "landc", "mx", "mxb", "st", "bx", "wl", "wr", "wc", "ws", "wp", "wi"];
  function cellKey(i, j) { return i * 10007 + j; }
  // South Bay data units (1e-5 degrees from M.ORIGIN) to and from the plane.
  function u2m(x, y) { return [x * M.UX, M.planeY(M.ORIGIN[1] + y / M.SCALE)]; }
  function m2u(mx, my) { var ll = M.unplane(mx, my); return [Math.round(M.encLon(ll[0])), Math.round(M.encLat(ll[1]))]; }
  // Decode delta-encoded features into plane coordinates and bucket them in a grid.
  function prepLayer(L, list, cdc, cell) {
    var out = [], g = {}, kx = M.MX / cdc.scale, ox = (cdc.origin[0] - M.ORIGIN[0]) * M.MX, lat0 = cdc.origin[1], sc = cdc.scale;
    for (var f = 0; f < list.length; f++) {
      var a = list[f], n = (a.length - 1) >> 1, p = new Float32Array(n * 2), x = 0, y = 0;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
      for (var i = 0; i < n; i++) {
        x += a[1 + i * 2]; y += a[2 + i * 2];
        var mx = ox + x * kx, my = M.planeY(lat0 + y / sc); p[i * 2] = mx; p[i * 2 + 1] = my;
        if (mx < x0) x0 = mx; if (mx > x1) x1 = mx; if (my < y0) y0 = my; if (my > y1) y1 = my;
        if (i) { var dx = mx - p[i * 2 - 2], dy = my - p[i * 2 - 1]; len += Math.sqrt(dx * dx + dy * dy); }
      }
      var ft = { n: a[0], p: p, x0: x0, y0: y0, x1: x1, y1: y1, len: len, st: 0 };
      out.push(ft);
      for (var ci = Math.floor(x0 / cell); ci <= Math.floor(x1 / cell); ci++) for (var cj = Math.floor(y0 / cell); cj <= Math.floor(y1 / cell); cj++) {
        var k = cellKey(ci, cj); (g[k] || (g[k] = [])).push(ft);
      }
    }
    feats[L] = out; grid[L] = g; GS[L] = cell;
    return out;
  }
  function boxM(bb) { var a = llToM(bb[1], bb[0]), b = llToM(bb[3], bb[2]); return [a[0], a[1], b[0], b[1]]; }
  function prepare(data) {
    D = data; names = data.names || [];
    var bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, sbc = { origin: M.ORIGIN, scale: M.SCALE };
    Object.keys(M.LAYERS).forEach(function (L) {
      prepLayer(L, (data.layers && data.layers[L]) || [], sbc, G).forEach(function (ft) {
        if (L !== "sea") { if (ft.x0 < bx0) bx0 = ft.x0; if (ft.y0 < by0) by0 = ft.y0; if (ft.x1 > bx1) bx1 = ft.x1; if (ft.y1 > by1) by1 = ft.y1; }
      });
    });
    BOUNDS = isFinite(bx0) ? [bx0, by0, bx1, by1] : [0, 0, 26000, 33000];
    SBR = boxM(data.bbox || [-118.53, 33.76, -118.25, 34.06]);
    COVER = SBR.slice();
    pois = (data.poi || []).slice();
    poiM = pois.map(function (p) { var m = u2m(p[2], p[3]); return { p: p, x: m[0], y: m[1], pr: (M.KINDS[p[0]] || { pr: 30 }).pr }; });
    poiM.sort(function (a, b) { return a.pr - b.pr; });
    var hy = data.hy || [], hx = 0, hyy = 0; hyM = new Float32Array(hy.length);
    for (var h = 0; h + 1 < hy.length; h += 2) { hx += hy[h]; hyy += hy[h + 1]; var hm = u2m(hx, hyy); hyM[h] = hm[0]; hyM[h + 1] = hm[1]; }
    placesM = (data.places || []).map(function (p) { var m = u2m(p[2], p[3]); return { k: p[0], n: p[1], x: m[0], y: m[1] }; });
    var PR = { city: 0, town: 1, suburb: 2, village: 2, quarter: 3, neighbourhood: 4, hamlet: 4, locality: 5 };
    placesM.sort(function (a, b) { return (PR[a.k] || 5) - (PR[b.k] || 5); });
    // Streets for search: one entry per name per area (3 km apart), at the middle of the longest piece.
    var streets = [];
    M.ROAD_LAYERS.forEach(function (L) {
      if (L === "w" || L === "l") return;
      var by = {};
      feats[L].forEach(function (f) { if (f.n < 0) return; (by[f.n] || (by[f.n] = [])).push(f); });
      Object.keys(by).forEach(function (n) {
        var fs = by[n].sort(function (a, b) { return b.len - a.len; }), kept = [];
        fs.forEach(function (f) {
          var half = alongLine(f, f.len / 2), mx = half[0], my = half[1];
          if (kept.some(function (k) { return Math.abs(k[0] - mx) < 3000 && Math.abs(k[1] - my) < 3000; })) return;
          kept.push([mx, my]);
          var u = m2u(mx, my);
          streets.push({ name: names[n], cls: L, x: u[0], y: u[1] });
        });
      });
    });
    streetIdx = streets;
    buildSearch();
  }
  // Search covers South Bay streets, places and services, plus western towns and highways.
  var westSearch = [];
  function buildSearch() {
    var sbPlaces = (D.places || []).filter(function (p) {
      return !wplaces.some(function (w) { return M.norm(w.n) === M.norm(p[1]) && Math.abs(w.u[0] - p[2]) < 8000 && Math.abs(w.u[1] - p[3]) < 8000; });
    });
    searchIdx = M.buildSearchIndex({ places: sbPlaces, poi: pois }, streetIdx, westSearch);
  }

  // ------------------------------------------------------------ western US layer
  function prepareWest(data) {
    var cdc = M.codec(data.origin || M.WEST_ORIGIN, data.scale || M.WEST_SCALE);
    WD = data; wnames = data.names || [];
    WLAYERS.forEach(function (L) { prepLayer(L, (data.layers && data.layers[L]) || [], cdc, GW); });
    var bb = data.bbox || M.WEST_BOX;
    WBOX = boxM(bb);
    COVER = boxM(data.drawBox || bb);
    BOUNDS = WBOX.slice();
    // places: [class, name, x, y, population, state (+ "*" for a capital)]
    wplaces = (data.places || []).map(function (p) {
      var lon = cdc.decLon(p[2]), lat = cdc.decLat(p[3]), m = llToM(lat, lon), st = String(p[5] || "");
      return { c: p[0], n: p[1], x: m[0], y: m[1], pop: p[4] || 0, st: st.replace("*", ""), cap: st.indexOf("*") > 0, lat: lat, lon: lon, u: [M.encLon(lon), M.encLat(lat)] };
    });
    wstates = (data.states || []).map(function (s) { var m = llToM(cdc.decLat(s[3]), cdc.decLon(s[2])); return { n: s[0], a: s[1], x: m[0], y: m[1] }; });
    // points of help: re-encoded in South Bay units so every list works the same
    // way; hospitals already in the South Bay data are skipped.
    var base = pois.map(function (p) { return { kind: p[0], name: p[1], lat: M.decLat(p[3]), lon: M.decLon(p[2]) }; });
    var extra = (data.poi || []).map(function (p) { return { kind: p[0], name: p[1], lat: cdc.decLat(p[3]), lon: cdc.decLon(p[2]), p: p }; });
    var add = M.dedupeNear(base, extra, 600, 80);
    add.forEach(function (e) {
      var row = e.p.slice(); row[2] = M.encLon(e.lon); row[3] = M.encLat(e.lat);
      pois.push(row);
      var m = llToM(e.lat, e.lon);
      poiM.push({ p: row, x: m[0], y: m[1], pr: (M.KINDS[row[0]] || { pr: 30 }).pr, w: 1 });
    });
    poiM.sort(function (a, b) { return a.pr - b.pr || (a.w || 0) - (b.w || 0); });
    // search: towns, then one entry per highway (its longest piece's middle)
    westSearch = wplaces.map(function (w) { return { type: "city", name: w.n, kind: "wcity", x: w.u[0], y: w.u[1], alt: w.st, city: w }; });
    var routes = {};
    ["wi", "wp", "ws"].forEach(function (L) {
      feats[L].forEach(function (f) {
        var nm = wnames[f.n]; if (!nm || M.routeRank(nm) > 2) return;
        var r = routes[nm] || (routes[nm] = { n: f.n, len: 0, best: null, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
        r.len += f.len; if (!r.best || f.len > r.best.len) r.best = f;
        r.x0 = Math.min(r.x0, f.x0); r.y0 = Math.min(r.y0, f.y0); r.x1 = Math.max(r.x1, f.x1); r.y1 = Math.max(r.y1, f.y1);
      });
    });
    Object.keys(routes).forEach(function (nm) {
      var r = routes[nm]; if (r.len < 15000) return;
      var mid = alongLine(r.best, r.best.len / 2), u = m2u(mid[0], mid[1]);
      westSearch.push({ type: "route", name: nm, kind: "route", x: u[0], y: u[1], route: r });
    });
    buildSearch();
  }
  function loadWest() {
    if (WD || wloading) return;
    wloading = true; $("westNote").hidden = false; $("westNote").textContent = "Loading western US...";
    fetch("data/west.json", { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }).then(function (data) {
      prepareWest(data);
      wloading = false; $("westNote").hidden = true;
      $("attr").textContent = "OpenStreetMap contributors, ODbL \u00B7 U.S. Census Bureau TIGER/Line";
      fitRegionMin(); invalidate();
      // a GPS fix outside the South Bay that came before this layer: go there now
      if (me && !userMoved) { var mm = llToM(me.lat, me.lon); if (!inSB(mm[0], mm[1]) && inRegion(mm)) centreOn(mm[0], mm[1], 0.02); }
      if (panel === "near") showNear(mprefs.near || "hospital"); // refit: the nearest may now be western
      else if (panel === "layers") showLayers();
    }).catch(function () {
      wloading = false; wfailed = true;
      $("westNote").textContent = navigator.onLine === false ? "Western US map not saved on this phone yet" : "Could not load the western US map";
      setTimeout(function () { $("westNote").hidden = true; }, 6000);
    });
  }

  function alongLine(f, d) { // the point d metres along a feature
    var p = f.p, acc = 0;
    for (var i = 2; i < p.length; i += 2) {
      var dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], L = Math.sqrt(dx * dx + dy * dy);
      if (acc + L >= d && L > 0) { var u = (d - acc) / L; return [p[i - 2] + dx * u, p[i - 1] + dy * u]; }
      acc += L;
    }
    return [p[0], p[1]];
  }

  // ------------------------------------------------------------ view
  var W = 0, H = 0, DPR = 1;
  var view = { cx: 0, cy: 0, s: 0.02 };
  var S_MIN = 0.004, S_MAX = 6;
  function resize() {
    var r = wrap.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height));
    DPR = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    invalidate();
  }
  function toScreen(mx, my) { return [(mx - view.cx) * view.s + W / 2, H / 2 - (my - view.cy) * view.s]; }
  function toMetres(sx, sy) { return [view.cx + (sx - W / 2) / view.s, view.cy - (sy - H / 2) / view.s]; }
  function llToM(lat, lon) { return M.plane(lon, lat); }
  function mToLL(mx, my) { var ll = M.unplane(mx, my); return { lat: ll[1], lon: ll[0] }; }
  function inSB(mx, my, margin) { var m = margin || 0; return SBR && mx > SBR[0] - m && mx < SBR[2] + m && my > SBR[1] - m && my < SBR[3] + m; }
  // Street level only where there are streets (the South Bay).
  function maxScale(mx, my) { return !WD || inSB(mx, my, 3000) ? S_MAX : 0.25; }
  function clampView() {
    view.s = Math.max(S_MIN, Math.min(S_MAX, view.s));
    if (!BOUNDS) return;
    var m = WD ? 20000 : 2000;
    view.cx = Math.max(BOUNDS[0] - m, Math.min(BOUNDS[2] + m, view.cx));
    view.cy = Math.max(BOUNDS[1] - m, Math.min(BOUNDS[3] + m, view.cy));
  }
  function fitRegion() {
    var b = BOUNDS; view.cx = (b[0] + b[2]) / 2; view.cy = (b[1] + b[3]) / 2;
    view.s = Math.min(W / (b[2] - b[0]), H / (b[3] - b[1])) * 0.98;
    S_MIN = Math.min(0.004, view.s * 0.7);
  }
  // The part of the map not covered by the open sheet, so targets land in view.
  function visibleMidY() {
    if (sheet.hidden) return H / 2;
    var wr = wrap.getBoundingClientRect(), sr = sheet.getBoundingClientRect();
    if (sr.left > wr.left + W * 0.5) return H / 2;
    var bottom = Math.min(H, sr.top - wr.top);
    if (sr.width < W * 0.8 && sr.right < wr.left + W * 0.6) return H / 2;
    return Math.max(80, bottom / 2);
  }
  function centreOn(mx, my, s, animate) {
    var ts = Math.min(s || view.s, maxScale(mx, my));
    var dy = (visibleMidY() - H / 2) / ts;
    flyTo(mx, my + dy, ts, animate !== false);
  }

  // ------------------------------------------------------------ static layer cache
  var PAD = 160;
  var cache = document.createElement("canvas"), cctx = cache.getContext("2d");
  var cv = null; // view the cache was drawn for
  var shownIcons = [];
  var stamp = 0;
  var measured = {};
  function tw(c, font, text) { var k = font + "|" + text; var v = measured[k]; if (v === undefined) { c.font = font; v = measured[k] = c.measureText(text).width; } return v; }
  function invalidate() { cv = null; requestDraw(); }

  function cellsFor(L, x0, y0, x1, y1, out) {
    var g = grid[L]; if (!g) return out;
    var cell = GS[L] || G, i0 = Math.floor(x0 / cell), i1 = Math.floor(x1 / cell), j0 = Math.floor(y0 / cell), j1 = Math.floor(y1 / cell);
    stamp++;
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 20000) { // a view much bigger than the grid: test every feature
      var all = feats[L];
      for (var a = 0; a < all.length; a++) { var fa = all[a]; if (fa.x1 < x0 || fa.x0 > x1 || fa.y1 < y0 || fa.y0 > y1) continue; out.push(fa); }
      return out;
    }
    for (var i = i0; i <= i1; i++) for (var j = j0; j <= j1; j++) {
      var c = g[cellKey(i, j)]; if (!c) continue;
      for (var k = 0; k < c.length; k++) { var f = c[k]; if (f.st === stamp) continue; f.st = stamp; if (f.x1 < x0 || f.x0 > x1 || f.y1 < y0 || f.y0 > y1) continue; out.push(f); }
    }
    return out;
  }

  // Western road widths: [base px, max px, growth per unit of zoom].
  var WROAD = { wi: [2.3, 4.6, 190], wp: [1.7, 3.8, 150], ws: [1.05, 2.8, 110], wc: [0.7, 1.8, 70] };
  var shownCities = [];
  function renderStatic(v) {
    var c = cctx, w = v.w, h = v.h, s = v.s, P = pal();
    var x0 = v.cx - w / 2 / s, x1 = v.cx + w / 2 / s, y0 = v.cy - h / 2 / s, y1 = v.cy + h / 2 / s;
    var ox = w / 2 - v.cx * s, oy = h / 2 + v.cy * s; // screen = mx*s + ox, oy - my*s
    c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    c.lineJoin = "round"; c.lineCap = "round";
    var minPx = 0.7;
    var lod = M.lodFor(s), west = !!WD, sbOn = !west || lod.sb;
    var sbx0 = 0, sby0 = 0, sbx1 = 0, sby1 = 0, sbVis = false;
    if (SBR) { sbx0 = SBR[0] * s + ox; sbx1 = SBR[2] * s + ox; sby0 = oy - SBR[3] * s; sby1 = oy - SBR[1] * s; sbVis = sbOn && sbx1 > 0 && sbx0 < w && sby1 > 0 && sby0 < h; }
    function inSBs(px, py) { return sbOn && px > sbx0 && px < sbx1 && py > sby0 && py < sby1; }

    function pathFeat(f, close) {
      var p = f.p, n = p.length, lx = p[0] * s + ox, ly = oy - p[1] * s;
      c.moveTo(lx, ly);
      for (var i = 2; i < n; i += 2) {
        var sx = p[i] * s + ox, sy = oy - p[i + 1] * s;
        if (i < n - 2 && Math.abs(sx - lx) < minPx && Math.abs(sy - ly) < minPx) continue;
        c.lineTo(sx, sy); lx = sx; ly = sy;
      }
      if (close) c.closePath();
    }
    function polys(L, fill, minSize) {
      var list = cellsFor(L, x0, y0, x1, y1, []); if (!list.length) return;
      c.beginPath();
      for (var i = 0; i < list.length; i++) { var f = list[i]; if (minSize && ((f.x1 - f.x0) * s < minSize && (f.y1 - f.y0) * s < minSize)) continue; pathFeat(f, true); }
      c.fillStyle = fill; c.fill();
    }
    function lines(L, list, color, width, dash) {
      if (!list.length) return;
      c.beginPath();
      for (var i = 0; i < list.length; i++) pathFeat(list[i], false);
      c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]);
    }
    function vis(L) { return cellsFor(L, x0, y0, x1, y1, []); }

    // ---- western base: sea, Mexico and Canada, US land, lakes, rivers, borders
    if (west) {
      c.fillStyle = P.sea; c.fillRect(0, 0, w, h);
      polys("mx", P.other);
      lines("mxb", vis("mxb"), P.other, Math.max(2, Math.min(14, 2500 * s)));
      polys(lod.coarse ? "landc" : "land", P.land);
      polys("wl", P.water, 1);
      if (s > 0.0005) lines("wr", vis("wr"), P.river, Math.max(1, Math.min(3, 0.8 + 50 * s)));
      lines("st", vis("st"), P.border, s < 0.002 ? 1.1 : 1.5, [6, 4]);
      lines("bx", vis("bx"), P.nation, 2, [10, 4, 2, 4]);
    } else { c.fillStyle = P.land; c.fillRect(0, 0, w, h); }

    // ---- South Bay detail (inside its box when the western layer is loaded)
    var roadLists = {};
    if (sbVis) {
      c.save();
      if (west) { c.beginPath(); c.rect(sbx0, sby0, sbx1 - sbx0, sby1 - sby0); c.clip(); c.fillStyle = P.land; c.fillRect(sbx0, sby0, sbx1 - sbx0, sby1 - sby0); }
      polys("sea", P.sea); polys("ld", P.land);
      polys("ap", P.airport, 2); polys("gr", P.green, 1.5); polys("cm", P.cem, 1.5); polys("bc", P.beach, 1.5); polys("wa", P.water, 1.2);
      lines("rv", vis("rv"), P.river, Math.max(1, Math.min(10, 12 * s)));
      if (s > 0.015) lines("rw", vis("rw"), P.runway, Math.max(2, 45 * s));
      lines("rl", vis("rl"), P.rail, Math.max(1, Math.min(3, 3 * s)), s > 0.3 ? [6, 5] : null);

      // roads: casings, then fills, low to high so freeways sit on top
      var ROADS = [["w", 2.2, 0.6, 0.9], ["r", 9, 0.55, 0.07], ["l", 8, 0.9, 0.05], ["q", 11, 1.0, 0.02], ["s", 13, 1.3, 0], ["p", 16, 1.7, 0], ["t", 19, 2.1, 0], ["m", 22, 2.5, 0]];
      ROADS.forEach(function (R) {
        var L = R[0]; if (s < R[3]) return;
        if (L === "r" && !layerOn("streets")) return;
        if (L === "w" && !layerOn("paths")) return;
        roadLists[L] = vis(L);
      });
      var rw = function (R) { return Math.max(R[2], Math.min(R[1] * s, R[1] * 1.6)); };
      var cased = s > 0.05;
      ROADS.forEach(function (R) {
        var L = R[0], list = roadLists[L]; if (!list) return;
        if (L === "w") { lines(L, list, P.path, Math.max(0.8, Math.min(2.2, 1.6 * s)), [3, 3]); return; }
        if (L === "r" && s < 0.25) { lines(L, list, night ? P.r[0] : P.r[1], s < 0.12 ? 0.6 : 0.9); return; } // thin grey grid when far out
        if (cased && !night) lines(L, list, P[L][1], rw(R) + (s > 0.6 ? 2 : 1.4));
        else if (cased && night && L !== "r") lines(L, list, P[L][1], rw(R) + 2);
        lines(L, list, P[L][0], rw(R));
      });
      // hydrants (close in only)
      if (s > 1.2 && layerOn("hydrants") && hyM) {
        c.fillStyle = P.hy;
        for (var hI = 0; hI < hyM.length; hI += 2) {
          var hx = hyM[hI] * s + ox, hy = oy - hyM[hI + 1] * s;
          if (hx < -4 || hy < -4 || hx > w + 4 || hy > h + 4) continue;
          c.beginPath(); c.arc(hx, hy, 3, 0, 6.2832); c.fill();
        }
      }
      c.restore();
    }

    // ---- western highways (outside the South Bay box when its streets show)
    var wLists = {};
    if (west) {
      c.save();
      if (sbVis) { c.beginPath(); c.rect(0, 0, w, h); c.rect(sbx0, sby0, sbx1 - sbx0, sby1 - sby0); c.clip("evenodd"); }
      var ww = function (L) { var R = WROAD[L]; return Math.min(R[1], R[0] + R[2] * s); };
      ["wc", "ws", "wp", "wi"].forEach(function (L) {
        if (lod.roads.indexOf(L) < 0) return;
        var list = wLists[L] = vis(L); if (!list.length) return;
        var casing = L === "wi" || (L === "wp" && s > 0.0006) || (L === "ws" && s > 0.002);
        if (casing) lines(L, list, P[L][1], ww(L) + (night ? 1.6 : 1.5));
        lines(L, list, P[L][0], ww(L));
      });
      c.restore();
    }

    // outside the covered area: a soft wash and an edge line
    if (COVER) {
      var ex0 = COVER[0] * s + ox, ex1 = COVER[2] * s + ox, ey0 = oy - COVER[3] * s, ey1 = oy - COVER[1] * s;
      if (ex0 > 0 || ey0 > 0 || ex1 < w || ey1 < h) {
        c.beginPath(); c.rect(0, 0, w, h); c.rect(ex0, ey0, ex1 - ex0, ey1 - ey0);
        c.fillStyle = west ? (night ? "#050100" : "#E9E4DA") : P.out; c.fill("evenodd");
        c.strokeStyle = P.outEdge; c.lineWidth = 1.5; c.setLineDash([8, 6]); c.strokeRect(ex0, ey0, ex1 - ex0, ey1 - ey0); c.setLineDash([]);
      }
    }

    // ---- collision boxes: the most important things claim space first
    var boxes = [];
    function hit(b) { for (var i = 0; i < boxes.length; i++) { var o = boxes[i]; if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) return true; } return false; }
    var icons = [], R0 = s > 0.5 ? 13 : s > 0.08 ? 11 : s > 0.003 ? 9 : 8;
    var labels = [];
    shownCities = [];
    // keep labels clear of the on-map buttons (north arrow, zoom, attribution, scale) at this view
    boxes.push([PAD, PAD, PAD + 60, PAD + 60], [w - PAD - 72, PAD, w - PAD, PAD + 196], [PAD, h - PAD - 24, w - PAD, h - PAD], [w - PAD - 150, h - PAD - 56, w - PAD, h - PAD]);
    var CFONT = ["700 15px Jost, sans-serif", "600 14px Jost, sans-serif", "600 13px Jost, sans-serif", "500 12.5px Jost, sans-serif", "500 12px Jost, sans-serif"];
    var shieldAt = {};
    var firstRest = 0; while (firstRest < poiM.length && poiM[firstRest].p[0] === "hospital") firstRest++;
    if (sbOn || s >= 0.004) {
      // local scale: hospitals, then town names, then every other icon
      placeIcons(0, firstRest);
      if (sbVis) placePlaces(true);
      placeWest(0, 2);
      placeShields("wi"); placeShields("wp");
      placeIcons(firstRest, poiM.length);
      placeShields("ws");
      placeWest(3, 4);
    } else {
      // region scale: cities and interstates first, then hospitals and the rest
      placeWest(0, 1);
      placeShields("wi");
      placeWest(2, 2);
      placeIcons(0, firstRest);
      placeShields("wp");
      placeWest(3, 3);
      placeShields("ws");
      placeIcons(firstRest, poiM.length);
      placeWest(4, 4);
      if (west && s < 0.0028) placeAreas();
    }
    function placeIcons(from, to) { for (var pi = from; pi < to; pi++) {
      var q = poiM[pi], kind = q.p[0];
      var minS = q.w ? (KIND_MIN_W[kind] == null ? 0.02 : KIND_MIN_W[kind]) : (KIND_MIN[kind] == null ? 1 : KIND_MIN[kind]);
      if (s < minS) continue;
      if (!groupOn(KIND_GROUP[kind])) continue;
      var sx = q.x * s + ox, sy = oy - q.y * s;
      if (sx < -20 || sy < -20 || sx > w + 20 || sy > h + 20) continue;
      if (!sbOn && !q.w && kind !== "hospital") continue; // South Bay extras wait for street scale
      var r = (kind === "hospital" ? R0 + 2 : R0), bb = [sx - r - 1, sy - r - 1, sx + r + 1, sy + r + 1];
      // zoomed out, keep western icons apart so towns and roads stay readable
      var sp = q.w && s < 0.03 ? (s < 0.004 ? 12 : 8) : 0, bs = sp ? [bb[0] - sp, bb[1] - sp, bb[2] + sp, bb[3] + sp] : bb;
      if (hit(bs)) continue;
      boxes.push(bb); icons.push({ q: q, sx: sx, sy: sy, r: r });
    } }

    // western towns: a dot with the name above it (or beside it when that is crowded)
    function placeWest(cMin, cMax) {
      if (!west) return;
      for (var k = 0; k < wplaces.length; k++) {
        var pl = wplaces[k]; if (pl.c < cMin || pl.c > cMax || pl.c > lod.placeClass) continue;
        var px = pl.x * s + ox, py = oy - pl.y * s;
        if (px < 0 || py < 0 || px > w || py > h || inSBs(px, py)) continue;
        if (sbVis && inSB(pl.x, pl.y, 2000)) continue;
        var font = CFONT[pl.c] || CFONT[4], tW = tw(c, font, pl.n), r = pl.c === 0 ? 3.6 : pl.c <= 2 ? 3 : 2.4, fh = pl.c <= 1 ? 9 : 8;
        var dotB = [px - r - 1, py - r - 1, px + r + 1, py + r + 1], dotOk = !hit(dotB); // an icon on the spot: name only
        var cands = [[px - tW / 2 - 3, py - r - 2 * fh - 3, px + tW / 2 + 3, py - r - 1, "center", px, py - r - fh - 2],
          [px + r + 2, py - fh - 1, px + r + 6 + tW, py + fh + 1, "left", px + r + 4, py],
          [px - r - 6 - tW, py - fh - 1, px - r - 2, py + fh + 1, "right", px - r - 4, py],
          [px - tW / 2 - 3, py + r + 1, px + tW / 2 + 3, py + r + 2 * fh + 3, "center", px, py + r + fh + 2]];
        for (var ci = 0; ci < cands.length; ci++) {
          var cb = cands[ci], bb = [cb[0], cb[1], cb[2], cb[3]];
          if (bb[0] < 2 || bb[2] > w - 2 || bb[1] < 2 || bb[3] > h - 2 || hit(bb)) continue;
          boxes.push(bb); if (dotOk) boxes.push(dotB);
          labels.push({ t: pl.n, x: cb[5], y: cb[6], a: 0, font: font, kind: "town", align: cb[4], dot: dotOk ? [px, py, r, pl.cap] : null });
          shownCities.push({ w: pl, x: pl.x, y: pl.y, r: [Math.min(bb[0], dotB[0]) - px, Math.min(bb[1], dotB[1]) - py, Math.max(bb[2], dotB[2]) - px, Math.max(bb[3], dotB[3]) - py] });
          break;
        }
      }
    }
    // route badges along the highways: "I-5", "US 395", "CA 14"
    function placeShields(L) {
      if (!west || !lod.shields || !wLists[L] || !wLists[L].length) return;
      if (L === "ws" && s < 0.0016) return;
      if (L === "wp" && s < 0.0007) return;
      var font = "700 11.5px Jost, sans-serif", gap = L === "wi" ? 300 : 360;
      var list = wLists[L].slice().sort(function (a, b) { return b.len - a.len; });
      for (var i = 0; i < list.length; i++) {
        var f = list[i], nm = wnames[f.n]; if (!nm) continue;
        var rank = M.routeRank(nm); if (rank > 2) continue;
        var bw = tw(c, font, nm) + 10, p = f.p, acc = 0, next = 40, at = shieldAt[nm] || (shieldAt[nm] = []);
        var lx = p[0] * s + ox, ly = oy - p[1] * s;
        for (var k = 2; k < p.length; k += 2) {
          var sx = p[k] * s + ox, sy = oy - p[k + 1] * s, d = Math.sqrt((sx - lx) * (sx - lx) + (sy - ly) * (sy - ly));
          acc += d; lx = sx; ly = sy;
          if (acc < next) continue;
          next = acc + 60;
          if (sx < PAD + bw || sy < PAD + 12 || sx > w - PAD - bw || sy > h - PAD - 12 || inSBs(sx, sy)) continue;
          var far = true;
          for (var q = 0; q < at.length; q++) if (Math.abs(at[q][0] - sx) + Math.abs(at[q][1] - sy) < gap) { far = false; break; }
          if (!far) continue;
          var bb = [sx - bw / 2 - 1, sy - 10, sx + bw / 2 + 1, sy + 10];
          if (hit(bb)) continue;
          boxes.push(bb); at.push([sx, sy]); next = acc + gap;
          labels.push({ t: nm, x: sx, y: sy, a: 0, font: font, kind: "shield", sh: /^I-/.test(nm) ? P.shI : /^US /.test(nm) ? P.shU : P.shS, bw: bw });
        }
      }
    }
    // state names, the ocean, and the neighbours this map does not cover
    function placeAreas() {
      var list = wstates.map(function (st) { return { t: st.n.toUpperCase(), x: st.x, y: st.y, kind: "area" }; });
      var o = llToM(37.6, -126.3), mx = llToM(30.35, -111.4), ca = llToM(49.35, -119.0);
      list.push({ t: "PACIFIC OCEAN", x: o[0], y: o[1], kind: "water" }, { t: "MEXICO (not covered)", x: mx[0], y: mx[1], kind: "area" }, { t: "CANADA (not covered)", x: ca[0], y: ca[1], kind: "area" });
      var font = "600 12px Jost, sans-serif";
      list.forEach(function (a) {
        var px = a.x * s + ox, py = oy - a.y * s, tW = tw(c, font, a.t) * 1.12;
        var bb = [px - tW / 2 - 2, py - 8, px + tW / 2 + 2, py + 8];
        if (bb[0] < 0 || bb[2] > w || py < 0 || py > h || hit(bb)) return;
        boxes.push(bb); labels.push({ t: a.t, x: px, y: py, a: 0, font: a.kind === "water" ? "italic " + font : font, kind: a.kind, spaced: true });
      });
    }

    var FONT_ROAD = "500 13px Jost, sans-serif", FONT_MAJ = "600 13.5px Jost, sans-serif", FONT_FWY = "600 14px Jost, sans-serif";
    function placeLine(f, font, maxPer, nameArr) {
      var name = (nameArr || names)[f.n]; if (!name) return;
      var tW = tw(c, font, name) + 14, p = f.p, n = p.length >> 1, placed = 0, lastX = -1e9, lastY = -1e9;
      var i = 0;
      while (i < n - 1 && placed < maxPer) {
        var ax = p[i * 2] * s + ox, ay = oy - p[i * 2 + 1] * s, j = i + 1;
        var bx = p[j * 2] * s + ox, by = oy - p[j * 2 + 1] * s;
        var ang0 = Math.atan2(by - ay, bx - ax);
        // extend the run while the line stays nearly straight
        while (j + 1 < n) {
          var nx = p[(j + 1) * 2] * s + ox, ny = oy - p[(j + 1) * 2 + 1] * s;
          var a1 = Math.atan2(ny - by, nx - bx), d = Math.abs(((a1 - ang0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
          if (d > 0.3) break;
          j++; bx = nx; by = ny;
        }
        var len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
        if (len >= tW) {
          // try spots every 30 px along the run (middle first), keep labels `gap` apart
          var gap = Math.max(tW + 80, 340);
          var ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
          var ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang)), hw = (tW * ca + 16 * sa) / 2, hh = (tW * sa + 16 * ca) / 2;
          var spots = [], half = tW / 2;
          for (var d0 = half; d0 <= len - half; d0 += 30) spots.push(d0);
          // prefer spots inside the visible screen (the cache has a margin around it), then near the middle
          var midD = len / 2, key = function (d1) { var fx = ax + (bx - ax) * d1 / len, fy = ay + (by - ay) * d1 / len; var inside = fx > PAD + hw && fx < w - PAD - hw && fy > PAD + hh && fy < h - PAD - hh; return (inside ? 0 : 100000) + Math.abs(d1 - midD); };
          spots.sort(function (a, b) { return key(a) - key(b); });
          for (var li = 0; li < spots.length && placed < maxPer; li++) {
            var fr = spots[li] / len, mx = ax + (bx - ax) * fr, my = ay + (by - ay) * fr;
            if (mx < hw + 4 || my < hh + 4 || mx > w - hw - 4 || my > h - hh - 4) continue;
            if (nameArr && inSBs(mx, my)) continue;
            if (Math.abs(mx - lastX) + Math.abs(my - lastY) < gap) continue;
            var tooClose = false;
            for (var lj = labels.length - 1; lj >= 0 && lj >= labels.length - 12; lj--) { var o2 = labels[lj]; if (o2.t === name && Math.abs(o2.x - mx) + Math.abs(o2.y - my) < gap) { tooClose = true; break; } }
            if (tooClose) continue;
            var bb2 = [mx - hw, my - hh, mx + hw, my + hh];
            if (!hit(bb2)) { boxes.push(bb2); labels.push({ t: name, x: mx, y: my, a: ang, font: font, kind: "road" }); placed++; lastX = mx; lastY = my; }
          }
        }
        i = j;
      }
    }
    if (sbVis) {
      var LABEL_AT = { m: 0.03, t: 0.05, p: 0.07, s: 0.1, q: 0.18, r: 0.45 };
      ["m", "t", "p", "s", "q", "r"].forEach(function (L) {
        if (s < LABEL_AT[L] || !roadLists[L]) return;
        var font = L === "m" || L === "t" ? FONT_FWY : L === "r" ? FONT_ROAD : FONT_MAJ;
        var list = roadLists[L].slice().sort(function (a, b) { return b.len - a.len; });
        for (var i = 0; i < list.length; i++) placeLine(list[i], font, 8);
      });
      // place names: towns before icons (above), smaller places after the streets
      placePlaces(false);
    }
    // street names on the western roads that carry no route number, close in
    if (west && s > 0.01) ["ws", "wc"].forEach(function (L) {
      (wLists[L] || []).forEach(function (f) { var nm = wnames[f.n]; if (nm && M.routeRank(nm) === 3) placeLine(f, FONT_ROAD, 2, wnames); });
    });
    function placePlaces(towns) {
      var PLACE_AT = { city: 0, town: 0, suburb: 0.02, village: 0.03, quarter: 0.05, neighbourhood: 0.12, hamlet: 0.12, locality: 0.3 };
      for (var k = 0; k < placesM.length; k++) {
        var pl = placesM[k]; if (s < (PLACE_AT[pl.k] == null ? 0.3 : PLACE_AT[pl.k])) continue;
        var big = pl.k === "city" || pl.k === "town";
        if (big !== towns) continue;
        if (big && s > 1.5) continue;
        var pf = big ? "600 " + (s < 0.03 ? 15 : 18) + "px Jost, sans-serif" : "500 14px Jost, sans-serif";
        var tx = pl.n.toUpperCase(), px = pl.x * s + ox, py = oy - pl.y * s;
        if (west && !inSBs(px, py)) continue;
        var pw = tw(c, pf, tx) * 1.08;
        var pb = [px - pw / 2 - 4, py - 11, px + pw / 2 + 4, py + 11];
        if (px < 0 || py < 0 || px > w || py > h || hit(pb)) continue;
        boxes.push(pb); labels.push({ t: tx, x: px, y: py, a: 0, font: pf, kind: big ? "city" : "place" });
      }
    }
    // park and water names when the area is big enough on screen
    if (sbVis && s > 0.25) ["gr", "wa", "cm", "ap"].forEach(function (L) {
      cellsFor(L, x0, y0, x1, y1, []).forEach(function (f) {
        if (f.n < 0) return; var nm = names[f.n]; var fnt = "italic 500 13px Jost, sans-serif"; var tW2 = tw(c, fnt, nm);
        if ((f.x1 - f.x0) * s < tW2 + 10 || (f.y1 - f.y0) * s < 22) return;
        var cx2 = ((f.x0 + f.x1) / 2) * s + ox, cy2 = oy - ((f.y0 + f.y1) / 2) * s;
        var b3 = [cx2 - tW2 / 2 - 3, cy2 - 9, cx2 + tW2 / 2 + 3, cy2 + 9];
        if (hit(b3)) return; boxes.push(b3); labels.push({ t: nm, x: cx2, y: cy2, a: 0, font: fnt, kind: L === "wa" ? "water" : "park" });
      });
    });
    // lake names on the western layer
    if (west && s > 0.0012 && s < 0.05) cellsFor("wl", x0, y0, x1, y1, []).forEach(function (f) {
      if (f.n < 0) return; var nm = wnames[f.n]; var fnt = "italic 500 12px Jost, sans-serif"; var tW2 = tw(c, fnt, nm);
      if ((f.x1 - f.x0) * s < tW2 * 0.8 || (f.y1 - f.y0) * s < 16) return;
      var cx2 = ((f.x0 + f.x1) / 2) * s + ox, cy2 = oy - ((f.y0 + f.y1) / 2) * s;
      var b3 = [cx2 - tW2 / 2 - 3, cy2 - 8, cx2 + tW2 / 2 + 3, cy2 + 8];
      if (inSBs(cx2, cy2) || hit(b3)) return; boxes.push(b3); labels.push({ t: nm, x: cx2, y: cy2, a: 0, font: fnt, kind: "water" });
    });
    // POI names beside icons when zoomed in
    var iconNames = [];
    if (s > 0.9) icons.forEach(function (ic) {
      var nm = ic.q.p[1]; if (!nm) return; var fnt = "600 13px Jost, sans-serif"; var tW3 = tw(c, fnt, nm);
      var b4 = [ic.sx + ic.r + 3, ic.sy - 9, ic.sx + ic.r + 6 + tW3, ic.sy + 9];
      if (b4[2] > w || hit(b4)) return; boxes.push(b4); iconNames.push({ t: nm, x: ic.sx + ic.r + 4, y: ic.sy, font: fnt });
    });

    // draw labels
    c.textBaseline = "middle"; c.lineJoin = "round";
    labels.forEach(function (lb) {
      c.font = lb.font;
      if (lb.kind === "shield") {
        var st = lb.sh;
        c.fillStyle = st[0]; c.strokeStyle = st[1]; c.lineWidth = 1.5;
        roundRect(c, lb.x - lb.bw / 2, lb.y - 9, lb.bw, 18, lb.t.charAt(0) === "I" ? 6 : 3); c.fill(); c.stroke();
        c.textAlign = "center"; c.fillStyle = st[2]; c.fillText(lb.t, lb.x, lb.y + 0.5);
        return;
      }
      if (lb.dot) {
        c.beginPath(); c.arc(lb.dot[0], lb.dot[1], lb.dot[2] + 1.5, 0, 6.2832); c.fillStyle = P.halo; c.fill();
        c.beginPath(); c.arc(lb.dot[0], lb.dot[1], lb.dot[2], 0, 6.2832); c.fillStyle = P.place; c.fill();
        if (lb.dot[3]) { c.beginPath(); c.arc(lb.dot[0], lb.dot[1], lb.dot[2] * 0.45, 0, 6.2832); c.fillStyle = P.halo; c.fill(); }
      }
      c.textAlign = lb.align || "center";
      c.save(); c.translate(lb.x, lb.y); if (lb.a) c.rotate(lb.a);
      if (lb.spaced) { try { c.letterSpacing = "1.5px"; } catch (e) {} }
      c.lineWidth = lb.kind === "city" || lb.kind === "town" ? 4.5 : 3.5; c.strokeStyle = P.halo; c.strokeText(lb.t, 0, 0.5);
      c.fillStyle = lb.kind === "city" || lb.kind === "place" || lb.kind === "town" ? P.place : lb.kind === "park" ? P.park : lb.kind === "water" ? P.water_t : lb.kind === "area" ? P.state_t : P.ink;
      c.fillText(lb.t, 0, 0.5);
      if (lb.spaced) { try { c.letterSpacing = "0px"; } catch (e) {} }
      c.restore();
    });
    // icons on top
    shownIcons = [];
    icons.forEach(function (ic) {
      drawIcon(c, ic.q.p[0], ic.sx, ic.sy, ic.r);
      shownIcons.push({ p: ic.q.p, x: ic.q.x, y: ic.q.y, r: ic.r });
    });
    c.textAlign = "left";
    iconNames.forEach(function (lb) { c.font = lb.font; c.lineWidth = 3.5; c.strokeStyle = P.halo; c.strokeText(lb.t, lb.x, lb.y + 0.5); c.fillStyle = P.ink; c.fillText(lb.t, lb.x, lb.y + 0.5); });
  }

  // ------------------------------------------------------------ icons
  function drawIcon(c, kind, x, y, r) {
    var st = ICON[kind] || ["#777", "dot"], fill = st[0], glyph = st[1], fg = "#FFFFFF";
    if (night) { fill = "#2A0500"; fg = "#FF6A55"; }
    c.save(); c.translate(x, y);
    c.beginPath(); c.arc(0, 0, r, 0, 6.2832); c.fillStyle = fill; c.fill();
    c.lineWidth = 2; c.strokeStyle = night ? "#FF5A47" : "#FFFFFF"; c.stroke();
    glyphPath(c, glyph, r * 0.62, fg);
    c.restore();
  }
  function glyphPath(c, g, u, fg) {
    c.fillStyle = fg; c.strokeStyle = fg; c.lineCap = "round"; c.lineJoin = "round";
    var b = u * 0.36;
    c.beginPath();
    switch (g) {
      case "cross": c.rect(-b, -u, b * 2, u * 2); c.rect(-u, -b, u * 2, b * 2); c.fill(); break;
      case "flame":
        c.moveTo(0, -u); c.bezierCurveTo(u * 0.9, -u * 0.2, u * 0.9, u * 0.5, u * 0.55, u * 0.8); c.quadraticCurveTo(0, u * 1.15, -u * 0.55, u * 0.8);
        c.bezierCurveTo(-u * 0.95, u * 0.4, -u * 0.6, -u * 0.1, -u * 0.25, -u * 0.35); c.quadraticCurveTo(-u * 0.1, 0, 0, -u); c.fill(); break;
      case "shield":
        c.moveTo(0, -u); c.lineTo(u * 0.85, -u * 0.62); c.lineTo(u * 0.75, u * 0.25); c.quadraticCurveTo(u * 0.45, u * 0.8, 0, u * 1.02);
        c.quadraticCurveTo(-u * 0.45, u * 0.8, -u * 0.75, u * 0.25); c.lineTo(-u * 0.85, -u * 0.62); c.closePath(); c.fill(); break;
      case "rx": c.font = "700 " + Math.round(u * 1.5) + "px Jost, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("Rx", 0, u * 0.08); break;
      case "drop": c.moveTo(0, -u * 1.05); c.bezierCurveTo(u * 0.4, -u * 0.4, u * 0.8, 0, u * 0.8, u * 0.35); c.arc(0, u * 0.35, u * 0.8, 0, Math.PI); c.bezierCurveTo(-u * 0.8, 0, -u * 0.4, -u * 0.4, 0, -u * 1.05); c.fill(); break;
      case "house": c.moveTo(0, -u); c.lineTo(u, -u * 0.05); c.lineTo(u * 0.7, -u * 0.05); c.lineTo(u * 0.7, u * 0.9); c.lineTo(-u * 0.7, u * 0.9); c.lineTo(-u * 0.7, -u * 0.05); c.lineTo(-u, -u * 0.05); c.closePath(); c.fill(); break;
      case "cart":
        c.lineWidth = u * 0.28; c.moveTo(-u, -u * 0.75); c.lineTo(-u * 0.6, -u * 0.75); c.lineTo(-u * 0.35, u * 0.35); c.lineTo(u * 0.8, u * 0.35); c.lineTo(u, -u * 0.45); c.lineTo(-u * 0.5, -u * 0.45); c.stroke();
        c.beginPath(); c.arc(-u * 0.2, u * 0.8, u * 0.2, 0, 6.2832); c.arc(u * 0.65, u * 0.8, u * 0.2, 0, 6.2832); c.fill(); break;
      case "wrench":
        c.lineWidth = u * 0.42; c.moveTo(-u * 0.7, u * 0.7); c.lineTo(u * 0.25, -u * 0.25); c.stroke();
        c.beginPath(); c.lineWidth = u * 0.34; c.arc(u * 0.45, -u * 0.45, u * 0.45, Math.PI * 0.95, Math.PI * 0.55 + 2 * Math.PI * 0.75); c.stroke(); break;
      case "pump":
        c.rect(-u * 0.75, -u * 0.85, u * 0.95, u * 1.75); c.fill();
        c.beginPath(); c.lineWidth = u * 0.22; c.moveTo(u * 0.2, -u * 0.35); c.lineTo(u * 0.75, -u * 0.1); c.lineTo(u * 0.75, u * 0.55); c.stroke();
        c.beginPath(); c.fillStyle = night ? "#2A0500" : "#4A4A4A"; c.rect(-u * 0.55, -u * 0.6, u * 0.55, u * 0.45); c.fill(); break;
      case "heart":
        c.moveTo(0, u * 0.95); c.bezierCurveTo(-u * 1.3, 0, -u * 0.8, -u * 1.15, 0, -u * 0.45); c.bezierCurveTo(u * 0.8, -u * 1.15, u * 1.3, 0, 0, u * 0.95); c.fill(); break;
      case "dot": c.arc(0, 0, u * 0.45, 0, 6.2832); c.fill(); break;
      case "table": // a picnic table: top, bench, legs
        c.rect(-u, -u * 0.55, u * 2, u * 0.34); c.rect(-u * 0.8, u * 0.12, u * 1.6, u * 0.26); c.fill();
        c.beginPath(); c.lineWidth = u * 0.24; c.moveTo(-u * 0.45, -u * 0.3); c.lineTo(-u * 0.7, u * 0.95); c.moveTo(u * 0.45, -u * 0.3); c.lineTo(u * 0.7, u * 0.95); c.stroke(); break;
      default: c.font = "700 " + Math.round(u * (g.length > 1 ? 1.15 : 1.5)) + "px Jost, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(g, 0, u * 0.08);
    }
  }
  function iconCanvas(kind, size) {
    var cv2 = document.createElement("canvas"), d = Math.min(3, window.devicePixelRatio || 1);
    cv2.width = size * d; cv2.height = size * d; cv2.style.width = size + "px"; cv2.style.height = size + "px";
    var c = cv2.getContext("2d"); c.scale(d, d); drawIcon(c, kind, size / 2, size / 2, size / 2 - 2);
    cv2.className = "ic"; cv2.setAttribute("aria-hidden", "true");
    return cv2;
  }

  // ------------------------------------------------------------ frame
  var drawQueued = false, lastInteract = 0, settleT = 0;
  function requestDraw() { if (!drawQueued) { drawQueued = true; requestAnimationFrame(frame); } }
  var frameHook = null;
  function frame(t) {
    drawQueued = false;
    if (frameHook) frameHook(t);
    if (!D) return;
    var cw = W + PAD * 2, ch = H + PAD * 2;
    var CD = DPR; // static layer at full resolution (a 2x cap measured slower to blit on 3x screens)
    var need = !cv || cv.w !== cw || cv.h !== ch || cv.dpr !== CD;
    if (!need) {
      var offX = (cv.cx - view.cx) * view.s, offY = (cv.cy - view.cy) * view.s, k = view.s / cv.s;
      if (Math.abs(k - 1) < 1e-6 && (Math.abs(offX) > PAD - 2 || Math.abs(offY) > PAD - 2)) need = true;
      if (Math.abs(k - 1) > 1e-6 && !interacting()) need = true;
      if (k < 0.5 || k > 2.5) need = true;
    }
    if (need) {
      if (cache.width !== Math.round(cw * CD) || cache.height !== Math.round(ch * CD)) { cache.width = Math.round(cw * CD); cache.height = Math.round(ch * CD); }
      cv = { cx: view.cx, cy: view.cy, s: view.s, w: cw, h: ch, dpr: CD };
      renderStatic(cv);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = pal().land; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var kk = view.s / cv.s;
    var x0 = (cv.cx - view.cx) * view.s + W / 2 - cv.w / 2 * kk, y0 = H / 2 - (cv.cy - view.cy) * view.s - cv.h / 2 * kk;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(cache, x0, y0, cv.w * kk, cv.h * kk);
    drawOverlay();
  }
  function interacting() { return pointers.size > 0 || anim || performance.now() - lastInteract < 140; }
  function touched() {
    lastInteract = performance.now(); userMoved = true;
    clearTimeout(settleT); settleT = setTimeout(function () { requestDraw(); saveViewSoon(); }, 160);
    requestDraw();
  }
  var saveT = 0;
  function saveViewSoon() { clearTimeout(saveT); saveT = setTimeout(function () { mprefs.view = [Math.round(view.cx), Math.round(view.cy), +view.s.toFixed(4)]; saveM(); }, 400); }

  // ------------------------------------------------------------ overlay (moves every frame)
  var me = null, heading = null, line = null, sel = null, hlName = -1, hlRoute = -1, hlUntil = 0;
  var pins = M.cleanPins(load(KEYS.pins, []));
  function savePins() { if (!store(KEYS.pins, pins)) toast("Could not save pins on this phone."); }
  function drawOverlay() {
    var c = ctx, P = pal();
    // highlighted street from search
    if (hlName >= 0) {
      var a = toMetres(0, H), b = toMetres(W, 0), list = [];
      M.ROAD_LAYERS.forEach(function (L) { cellsFor(L, a[0], a[1], b[0], b[1], list); });
      c.beginPath();
      list.forEach(function (f) {
        if (f.n !== hlName) return;
        for (var i = 0; i < f.p.length; i += 2) { var q = toScreen(f.p[i], f.p[i + 1]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
      });
      c.strokeStyle = P.sel; c.globalAlpha = 0.55; c.lineWidth = Math.max(6, Math.min(16, 16 * view.s)); c.lineCap = "round"; c.lineJoin = "round"; c.stroke(); c.globalAlpha = 1;
    }
    // highlighted western highway from search
    if (hlRoute >= 0 && WD) {
      var ra = toMetres(0, H), rb = toMetres(W, 0), rl = [];
      ["wi", "wp", "ws", "wc"].forEach(function (L) { cellsFor(L, ra[0], ra[1], rb[0], rb[1], rl); });
      c.beginPath();
      rl.forEach(function (f) {
        if (f.n !== hlRoute) return;
        for (var i = 0; i < f.p.length; i += 2) { var q = toScreen(f.p[i], f.p[i + 1]); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }
      });
      c.strokeStyle = P.sel; c.globalAlpha = 0.6; c.lineWidth = 8; c.lineCap = "round"; c.lineJoin = "round"; c.stroke(); c.globalAlpha = 1;
    }
    // straight line
    if (line) {
      var from = lineFrom(), A = toScreen(from[0], from[1]), B = toScreen(line.x, line.y);
      c.save(); c.setLineDash([10, 8]); c.lineWidth = 4; c.strokeStyle = P.line; c.lineCap = "round";
      c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); c.restore();
      var llA = mToLL(from[0], from[1]), llB = mToLL(line.x, line.y), db = M.distBearing(llA.lat, llA.lon, llB.lat, llB.lon);
      var mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], txt = db.text;
      c.font = "600 16px Jost, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      var tWd = c.measureText(txt).width + 18;
      c.fillStyle = night ? "#000" : "#FBF8F2"; c.strokeStyle = P.line; c.lineWidth = 2;
      roundRect(c, mid[0] - tWd / 2, mid[1] - 15, tWd, 30, 10); c.fill(); c.stroke();
      c.fillStyle = P.ink; c.fillText(txt, mid[0], mid[1] + 1);
      var lt = db.text + " to " + (line.label || "the point") + " (straight line" + (me ? "" : " from map centre") + ", not a road route)";
      if (db.m > 16000) lt += ". By road roughly " + Math.round(M.driveEstimate(db.m).roadMi) + " mi";
      if ($("lineText").textContent !== lt) $("lineText").textContent = lt;
    }
    // selected POI ring
    if (sel) {
      var sp = toScreen(sel.x, sel.y);
      c.beginPath(); c.arc(sp[0], sp[1], 22, 0, 6.2832); c.lineWidth = 4; c.strokeStyle = P.sel; c.stroke();
    }
    // pins
    pins.forEach(function (p) {
      var m = llToM(p.lat, p.lon), q = toScreen(m[0], m[1]);
      if (q[0] < -60 || q[1] < -60 || q[0] > W + 200 || q[1] > H + 60) return;
      drawPin(c, q[0], q[1], P.pin);
      if (view.s > 0.05) {
        c.font = "600 14px Jost, sans-serif"; c.textAlign = "left"; c.textBaseline = "middle";
        c.lineWidth = 3.5; c.strokeStyle = P.halo; c.strokeText(p.name, q[0] + 13, q[1] - 22); c.fillStyle = P.ink; c.fillText(p.name, q[0] + 13, q[1] - 22);
      }
    });
    // me
    if (me) {
      var mm = llToM(me.lat, me.lon), ms = toScreen(mm[0], mm[1]), acc = me.acc * M.planeK(me.lat) * view.s;
      if (acc > 10) { c.beginPath(); c.arc(ms[0], ms[1], Math.min(acc, 4000), 0, 6.2832); c.fillStyle = P.meHalo; c.fill(); c.lineWidth = 1; c.strokeStyle = P.me; c.globalAlpha = 0.4; c.stroke(); c.globalAlpha = 1; }
      var hd = heading != null ? heading : (me.heading != null && me.speed > 0.8 ? me.heading : null);
      if (hd != null) {
        var a1 = (hd - 90 - 28) * Math.PI / 180, a2 = (hd - 90 + 28) * Math.PI / 180;
        var grd = c.createRadialGradient(ms[0], ms[1], 6, ms[0], ms[1], 60);
        grd.addColorStop(0, night ? "rgba(255,176,58,0.55)" : "rgba(47,111,181,0.5)"); grd.addColorStop(1, night ? "rgba(255,176,58,0)" : "rgba(47,111,181,0)");
        c.beginPath(); c.moveTo(ms[0], ms[1]); c.arc(ms[0], ms[1], 60, a1, a2); c.closePath(); c.fillStyle = grd; c.fill();
      }
      c.beginPath(); c.arc(ms[0], ms[1], 9, 0, 6.2832); c.fillStyle = P.me; c.fill(); c.lineWidth = 3; c.strokeStyle = night ? "#000" : "#FFFFFF"; c.stroke();
    }
    drawScale(c, P);
  }
  function drawPin(c, x, y, color) {
    c.save(); c.translate(x, y);
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-4, -8, -11, -14, -11, -22); c.arc(0, -22, 11, Math.PI, 0); c.bezierCurveTo(11, -14, 4, -8, 0, 0);
    c.fillStyle = color; c.fill(); c.lineWidth = 2; c.strokeStyle = night ? "#000" : "#FFFFFF"; c.stroke();
    c.beginPath(); c.arc(0, -22, 4, 0, 6.2832); c.fillStyle = night ? "#000" : "#FFFFFF"; c.fill();
    c.restore();
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  var SCALES = [[15.24, "50 ft"], [30.48, "100 ft"], [60.96, "200 ft"], [152.4, "500 ft"], [304.8, "1,000 ft"], [402.34, "1/4 mi"], [804.67, "1/2 mi"], [1609.34, "1 mi"], [3218.69, "2 mi"], [8046.72, "5 mi"], [16093.4, "10 mi"],
    [32186.9, "20 mi"], [80467.2, "50 mi"], [160934, "100 mi"], [321869, "200 mi"], [482803, "300 mi"]];
  function drawScale(c, P) {
    var best = SCALES[0], k = M.planeK(mToLL(view.cx, view.cy).lat) * view.s; // pixels per ground metre here
    for (var i = 0; i < SCALES.length; i++) if (SCALES[i][0] * k <= 130) best = SCALES[i];
    var len = best[0] * k, x = W - 14 - len, y = H - 32;
    c.lineCap = "butt";
    c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x, y); c.lineTo(x + len, y); c.lineTo(x + len, y - 6);
    c.lineWidth = 6; c.strokeStyle = P.halo; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = P.ink; c.stroke();
    c.font = "600 14px Jost, sans-serif"; c.textAlign = "center"; c.textBaseline = "bottom";
    c.lineWidth = 3.5; c.strokeStyle = P.halo; c.strokeText(best[1], x + len / 2, y - 4); c.fillStyle = P.ink; c.fillText(best[1], x + len / 2, y - 4);
  }

  // ------------------------------------------------------------ animation
  var anim = null;
  function flyTo(cx, cy, s, animate) {
    userMoved = true;
    if (!animate) { view.cx = cx; view.cy = cy; view.s = s; clampView(); touched(); return; }
    var from = { cx: view.cx, cy: view.cy, s: view.s }, t0 = performance.now(), dur = 380;
    anim = function (t) {
      var u = Math.min(1, (t - t0) / dur), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      var ls = Math.log(from.s) + (Math.log(s) - Math.log(from.s)) * e;
      view.s = Math.exp(ls); view.cx = from.cx + (cx - from.cx) * e; view.cy = from.cy + (cy - from.cy) * e;
      clampView(); touched();
      if (u >= 1) anim = null;
    };
    frameHook = function (t) { if (anim) { anim(t); requestDraw(); } else if (fling) { fling(t); } };
    requestDraw();
  }
  function zoomAt(sx, sy, factor, animate) {
    var tm = toMetres(sx, sy), cap = Math.max(view.s, maxScale(tm[0], tm[1]));
    var ns = Math.max(S_MIN, Math.min(cap, view.s * factor));
    var m = toMetres(sx, sy);
    // keep the metres under (sx, sy) fixed
    var cx = m[0] - (sx - W / 2) / ns, cy = m[1] + (sy - H / 2) / ns;
    flyTo(cx, cy, ns, animate);
  }

  // ------------------------------------------------------------ gestures
  var pointers = new Map(), gesture = null, fling = null, userMoved = false, lastTap = null, pressT = 0;
  function pos(e) { var r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  canvas.addEventListener("pointerdown", function (e) {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    var p = pos(e); pointers.set(e.pointerId, p);
    anim = null; fling = null;
    if (pointers.size === 1) {
      gesture = { type: "pan", start: p, last: p, t0: performance.now(), moved: false, vx: 0, vy: 0, lt: performance.now() };
      clearTimeout(pressT);
      pressT = setTimeout(function () { if (gesture && !gesture.moved && pointers.size === 1) { gesture.long = true; vibrate(30); var m = toMetres(p[0], p[1]); newPin(m[0], m[1]); } }, 600);
    } else if (pointers.size === 2) {
      clearTimeout(pressT);
      var ps = Array.from(pointers.values());
      gesture = { type: "pinch", d: dist(ps[0], ps[1]), mid: midp(ps[0], ps[1]), s: view.s, moved: true };
    }
    canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!pointers.has(e.pointerId)) return;
    var p = pos(e); pointers.set(e.pointerId, p);
    if (!gesture) return;
    if (gesture.type === "pan" && pointers.size === 1) {
      var dx = p[0] - gesture.last[0], dy = p[1] - gesture.last[1];
      if (!gesture.moved && Math.abs(p[0] - gesture.start[0]) + Math.abs(p[1] - gesture.start[1]) < 8) return;
      if (!gesture.moved) { gesture.moved = true; clearTimeout(pressT); }
      view.cx -= dx / view.s; view.cy += dy / view.s; clampView();
      var now = performance.now(), dt = Math.max(1, now - gesture.lt);
      gesture.vx = 0.8 * (dx / dt) + 0.2 * gesture.vx; gesture.vy = 0.8 * (dy / dt) + 0.2 * gesture.vy; gesture.lt = now;
      gesture.last = p; touched();
    } else if (gesture.type === "pinch" && pointers.size >= 2) {
      var ps = Array.from(pointers.values()), d = dist(ps[0], ps[1]), mid = midp(ps[0], ps[1]);
      var before = toMetres(gesture.mid[0], gesture.mid[1]);
      view.s = Math.max(S_MIN, Math.min(Math.max(gesture.s, maxScale(before[0], before[1])), gesture.s * d / gesture.d));
      // keep the pinch midpoint anchored and follow its movement
      view.cx = before[0] - (mid[0] - W / 2) / view.s; view.cy = before[1] + (mid[1] - H / 2) / view.s;
      clampView(); gesture.mid = mid; gesture.s = view.s; gesture.d = d; touched();
    }
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    clearTimeout(pressT);
    if (gesture && gesture.type === "pan" && pointers.size === 0) {
      if (!gesture.moved && !gesture.long && performance.now() - gesture.t0 < 500) tap(gesture.start);
      else if (gesture.moved && performance.now() - gesture.lt < 60 && Math.hypot(gesture.vx, gesture.vy) > 0.25) startFling(gesture.vx, gesture.vy);
      gesture = null;
    } else if (gesture && gesture.type === "pinch") {
      if (pointers.size === 1) { var p = Array.from(pointers.values())[0]; gesture = { type: "pan", start: p, last: p, t0: 0, moved: true, vx: 0, vy: 0, lt: performance.now() }; }
      else gesture = null;
    }
    if (!pointers.size) canvas.classList.remove("dragging");
    touched();
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    var p = pos(e), dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(p[0], p[1], Math.exp(-dy * 0.0022), false);
  }, { passive: false });
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function midp(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  function startFling(vx, vy) {
    var last = performance.now();
    fling = function (t) {
      var dt = Math.min(40, t - last); last = t;
      view.cx -= vx * dt / view.s; view.cy += vy * dt / view.s; clampView();
      var decay = Math.pow(0.994, dt); vx *= decay; vy *= decay;
      touched();
      if (Math.hypot(vx, vy) < 0.02) fling = null; else requestDraw();
    };
    frameHook = function (t) { if (anim) { anim(t); requestDraw(); } else if (fling) fling(t); };
    requestDraw();
  }
  function tap(p) {
    var now = performance.now();
    if (lastTap && now - lastTap.t < 320 && dist(lastTap.p, p) < 30) { lastTap = null; zoomAt(p[0], p[1], 2, true); return; }
    lastTap = { t: now, p: p };
    // pins first, then POI icons
    for (var i = pins.length - 1; i >= 0; i--) {
      var m = llToM(pins[i].lat, pins[i].lon), q = toScreen(m[0], m[1]);
      if (Math.abs(p[0] - q[0]) < 16 && p[1] - q[1] < 6 && q[1] - p[1] < 36) { showPin(pins[i]); return; }
    }
    var best = null, bd = 26 * 26;
    shownIcons.forEach(function (ic) {
      var q = toScreen(ic.x, ic.y), d = (q[0] - p[0]) * (q[0] - p[0]) + (q[1] - p[1]) * (q[1] - p[1]);
      if (d < bd) { bd = d; best = ic; }
    });
    if (best) { showPoi(best.p, false); return; }
    for (var ci = 0; ci < shownCities.length; ci++) {
      var sc = shownCities[ci], cq = toScreen(sc.x, sc.y), rb = sc.r;
      if (p[0] > cq[0] + rb[0] - 4 && p[0] < cq[0] + rb[2] + 4 && p[1] > cq[1] + rb[1] - 4 && p[1] < cq[1] + rb[3] + 4) { showCity(sc.w); return; }
    }
  }

  // Keyboard: arrows pan, +/- zoom.
  canvas.tabIndex = 0;
  canvas.addEventListener("keydown", function (e) {
    var k = e.key, step = 80 / view.s;
    if (k === "ArrowLeft") view.cx -= step; else if (k === "ArrowRight") view.cx += step; else if (k === "ArrowUp") view.cy += step; else if (k === "ArrowDown") view.cy -= step;
    else if (k === "+" || k === "=") { zoomAt(W / 2, H / 2, 2, true); return; } else if (k === "-") { zoomAt(W / 2, H / 2, 0.5, true); return; } else return;
    e.preventDefault(); clampView(); touched();
  });
  $("zIn").addEventListener("click", function () { zoomAt(W / 2, H / 2, 2, true); });
  $("zOut").addEventListener("click", function () { zoomAt(W / 2, H / 2, 0.5, true); });

  // ------------------------------------------------------------ GPS and compass
  var watchId = null, gpsState = "off", firstFix = true;
  function startGps() {
    if (watchId != null) return;
    if (!navigator.geolocation) { gpsState = "none"; refreshPanel(); return; }
    gpsState = "wait"; refreshPanel();
    watchId = navigator.geolocation.watchPosition(function (pos) {
      var c = pos.coords;
      me = { lat: c.latitude, lon: c.longitude, acc: c.accuracy || 0, heading: c.heading, speed: c.speed, t: pos.timestamp };
      gpsState = "ok";
      $("meBtn").classList.add("on");
      if (firstFix) {
        firstFix = false;
        var m = llToM(me.lat, me.lon);
        if (inRegion(m) && (!userMoved || followMe)) centreOn(m[0], m[1], Math.max(view.s, inSB(m[0], m[1]) ? 0.6 : 0.02));
      } else if (followMe) { var m2 = llToM(me.lat, me.lon); flyTo(m2[0], m2[1] + (visibleMidY() - H / 2) / view.s, view.s, false); }
      requestDraw(); refreshPanel(true);
    }, function (err) {
      gpsState = err.code === 1 ? "denied" : "error"; refreshPanel();
      if (err.code === 1) { navigator.geolocation.clearWatch(watchId); watchId = null; }
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 60000 });
  }
  function inRegion(m) { return BOUNDS && m[0] > BOUNDS[0] - 3000 && m[0] < BOUNDS[2] + 3000 && m[1] > BOUNDS[1] - 3000 && m[1] < BOUNDS[3] + 3000; }
  var followMe = false;
  $("meBtn").addEventListener("click", function () {
    startGps();
    if (me) { var m = llToM(me.lat, me.lon); if (!inRegion(m)) toast("You are outside the area this map covers."); centreOn(m[0], m[1], Math.max(view.s, inSB(m[0], m[1]) ? 0.6 : 0.02)); }
    else { followMe = true; toast(gpsState === "denied" ? "Location is blocked. Allow it for this site in Settings." : "Finding you. Outdoors works best; this can take a minute."); }
  });
  var compassOn = false;
  function onOrient(e) {
    var h = null;
    if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === "number") h = (360 - e.alpha) % 360;
    if (h == null) return;
    var so = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    heading = (h + so + 360) % 360; requestDraw();
  }
  function startCompass() {
    if (compassOn) return;
    var DOE = window.DeviceOrientationEvent;
    if (!DOE) { toast("This device has no compass the browser can read."); return; }
    function go() { compassOn = true; window.addEventListener("deviceorientationabsolute", onOrient); window.addEventListener("deviceorientation", onOrient); refreshPanel(); }
    if (typeof DOE.requestPermission === "function") DOE.requestPermission().then(function (r) { if (r === "granted") go(); else toast("Compass permission was not given."); }).catch(function () { toast("Could not turn on the compass."); });
    else go();
  }

  function originPoint() { // for distances: GPS if we have it, else the map centre
    if (me) return { lat: me.lat, lon: me.lon, gps: true };
    var ll = mToLL(view.cx, view.cy); return { lat: ll.lat, lon: ll.lon, gps: false };
  }
  function lineFrom() { if (me) return llToM(me.lat, me.lon); return [view.cx, view.cy]; }

  function nearbyStreets(mx, my) {
    var list = [], R = 600;
    ["m", "t", "p", "s", "q", "r"].forEach(function (L) { cellsFor(L, mx - R, my - R, mx + R, my + R, list); });
    var named = list.filter(function (f) { return f.n >= 0; }).map(function (f) { return { name: names[f.n], pts: f.p }; });
    var first = M.nearestLine(named, mx, my, R);
    if (!first) return null;
    var second = M.nearestLine(named.filter(function (l) { return l.name !== first.line.name; }), mx, my, R);
    return { a: first, b: second };
  }

  // Outside the South Bay: the nearest numbered highway and the nearest town.
  function westNear(mx, my) {
    if (!WD) return null;
    var out = {}, R = 8000, list = [];
    ["wi", "wp", "ws", "wc"].forEach(function (L) { cellsFor(L, mx - R, my - R, mx + R, my + R, list); });
    var named = list.filter(function (f) { return f.n >= 0; }).map(function (f) { return { name: wnames[f.n], pts: f.p }; });
    var r = M.nearestLine(named, mx, my, R);
    if (r) out.road = { name: r.line.name, m: r.d / M.planeK(mToLL(mx, my).lat) };
    var ll = mToLL(mx, my), best = null, bd = Infinity;
    wplaces.forEach(function (w) { if (w.c > 3 && !best) return; var d = M.haversine(ll.lat, ll.lon, w.lat, w.lon) * (w.c <= 3 ? 1 : 1.0); if (d < bd) { bd = d; best = w; } });
    if (best) { var db = M.distBearing(best.lat, best.lon, ll.lat, ll.lon); out.town = { w: best, m: bd, text: (bd < 800 ? "In " + best.n : M.formatDist(bd) + " " + M.compassWords(db.deg) + " of " + best.n) + (best.st ? ", " + best.st : "") }; }
    return out;
  }

  // ------------------------------------------------------------ sheet and panels
  var panel = null;
  function openSheet(id, title, html) {
    qRes.hidden = true;
    panel = id; sheetTitle.textContent = title; sheetBody.innerHTML = html; sheet.hidden = false; sheetBody.scrollTop = 0;
    document.querySelectorAll(".tbtn").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-panel") === id ? "true" : "false"); });
  }
  function closeSheet() {
    panel = null; sheet.hidden = true; sel = null; requestDraw();
    document.querySelectorAll(".tbtn").forEach(function (b) { b.setAttribute("aria-pressed", "false"); });
  }
  $("sheetX").addEventListener("click", closeSheet);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });
  document.querySelectorAll(".tbtn").forEach(function (b) {
    b.addEventListener("click", function () {
      var id = b.getAttribute("data-panel");
      if (panel === id) { closeSheet(); return; }
      show(id);
    });
  });
  function show(id, arg) {
    if (!D && id !== "layers") return;
    if (id === "near") showNear(arg || mprefs.near || "hospital");
    else if (id === "me") { startGps(); showMe(); if (me) { var mm = llToM(me.lat, me.lon); centreOn(mm[0], mm[1], view.s); } }
    else if (id === "pins") showPins();
    else if (id === "layers") showLayers();
  }
  function refreshPanel(fromGps) {
    if (panel === "me") showMe(true);
    else if (panel === "near" && fromGps && !nearHadGps) showNear(mprefs.near || "hospital", false); // refit around you on the first fix
    else if (panel === "pins" && fromGps && !pinsHadGps) showPins(true);
  }
  function kindLabel(p) {
    var k = M.KINDS[p[0]]; var l = k ? k.label : p[0];
    if (p[7] && /\ber\b/.test(p[7])) l += " (emergency room)";
    if (p[0] === "rest" && p[7] && /\bsvc\b/.test(p[7])) l = "Service area (food, fuel)";
    if (p[0] === "fuel" && p[7] && /\b24h\b/.test(p[7])) l += " (open 24 hours)";
    return l;
  }
  function driveLine(m) { var d = M.driveEstimate(m); return "Rough drive: " + d.text.replace(/^about /, "about ") + "."; }
  function iconHtml(kind) { return '<span class="ic" data-ic="' + esc(kind) + '"></span>'; }
  function fillIcons(root) {
    root.querySelectorAll("[data-ic]").forEach(function (el) { var cvs = iconCanvas(el.getAttribute("data-ic"), 34); el.replaceWith(cvs); });
  }
  function fromText(o) { return o.gps ? "from you" : "from the map centre (no GPS fix yet)"; }

  // Nearest
  var nearHadGps = false;
  function showNear(key, keepScroll) {
    if (!M.NEAR[key]) key = "hospital";
    mprefs.near = key; saveM();
    var o = originPoint(); nearHadGps = o.gps;
    var res = M.nearest(pois, M.NEAR[key].kinds, o.lat, o.lon, 5);
    var chips = Object.keys(M.NEAR).map(function (k) { return '<button type="button" class="chip" data-near="' + k + '" aria-pressed="' + (k === key ? "true" : "false") + '">' + esc(M.NEAR[k].label) + "</button>"; }).join("");
    var html = '<div class="chips scroll" id="nearChips">' + chips + "</div>";
    html += '<p class="small muted">5 nearest ' + fromText(o) + ". Straight-line distance. Roads may be blocked after an earthquake.</p>";
    if (!WD && !wfailed) html += '<p class="small muted">Loading the western US list...</p>';
    if (res.length && res[0].m > 16000) html += '<p class="note">The nearest is far. ' + esc(driveLine(res[0].m)) + " Rough guess only: straight line times 1.25 at 55 mph.</p>";
    if (key === "shelter") html += '<p class="note">Official shelters are announced after a disaster (radio, city alerts). Schools, parks and community centres are the usual sites.</p>';
    if (key === "drinking_water") html += '<p class="note">Fountains may be dry or unsafe after a quake. Treat water when in doubt (the Water guide in Ready).</p>';
    if (!res.length) html += '<p>None in the map data.</p>';
    else html += '<ul class="list">' + res.map(function (r, i) {
      var p = r.poi;
      return '<li><button type="button" class="item" data-poi="' + pois.indexOf(p) + '">' + iconHtml(p[0]) +
        '<span class="tx"><b>' + esc(p[1] || kindLabel(p)) + "</b><span>" + esc(p[1] ? kindLabel(p) : "") + (p[4] ? (p[1] ? " \u00B7 " : "") + esc(p[4]) : "") + "</span></span>" +
        '<span class="db">' + esc(M.formatDist(r.m)) + "<small>" + esc(M.compass(r.deg)) + "</small></span></button></li>";
    }).join("") + "</ul>";
    openSheet("near", "Nearest " + M.NEAR[key].label.toLowerCase(), html);
    fillIcons(sheetBody);
    sheetBody.querySelectorAll("[data-near]").forEach(function (b) { b.addEventListener("click", function () { showNear(b.getAttribute("data-near")); }); });
    var on = sheetBody.querySelector('[data-near][aria-pressed="true"]'), row = $("nearChips");
    if (on && row) row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - 40);
    sheetBody.querySelectorAll("[data-poi]").forEach(function (b) { b.addEventListener("click", function () { showPoi(pois[+b.getAttribute("data-poi")], true, "near"); }); });
    if (res.length && !keepScroll) {
      // fit the origin and the nearest few in view
      var a = llToM(o.lat, o.lon), xs = [a[0]], ys = [a[1]];
      res.slice(0, 3).forEach(function (r) { var m = llToM(r.lat, r.lon); xs.push(m[0]); ys.push(m[1]); });
      fitTo(xs, ys);
    }
  }
  function fitTo(xs, ys) {
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var visH = Math.max(120, visibleMidY() * 2 - 110), visW = W - 150;
    var s = Math.min(1.2, visW / Math.max(200, x1 - x0), visH / Math.max(200, y1 - y0));
    s = Math.max(S_MIN, Math.min(s, maxScale((x0 + x1) / 2, (y0 + y1) / 2)));
    centreOn((x0 + x1) / 2, (y0 + y1) / 2, s);
  }

  // POI sheet
  function showPoi(p, fly, back) {
    var m = u2m(p[2], p[3]), ll = mToLL(m[0], m[1]);
    sel = { x: m[0], y: m[1] };
    var o = originPoint(), db = M.distBearing(o.lat, o.lon, ll.lat, ll.lon);
    var html = '<div class="item" style="min-height:0">' + iconHtml(p[0]) + '<span class="tx"><b>' + esc(kindLabel(p)) + "</b></span></div>";
    html += '<p class="big">' + esc(M.formatDist(db.m)) + " " + esc(M.compass(db.deg)) + '</p><p class="small muted">' + esc(M.compassWords(db.deg)) + " " + fromText(o) + ", straight line. " +
      (db.m > 16000 ? esc(driveLine(db.m)) + " Rough guess; roads may be closed after a disaster." : "About " + M.walkMinutes(db.m) + " min on foot.") + "</p>";
    html += '<dl class="facts">';
    if (p[4]) html += "<dt>Address</dt><dd>" + esc(p[4]) + "</dd>";
    if (p[5]) html += '<dt>Phone</dt><dd><a href="tel:' + esc(String(p[5]).replace(/[^0-9+]/g, "")) + '">' + esc(p[5]) + "</a></dd>";
    if (p[6]) html += "<dt>Hours</dt><dd>" + esc(p[6]) + "</dd>";
    html += '<dt>Position</dt><dd class="num">' + esc(M.toDecimal(ll.lat, ll.lon)) + "</dd>";
    var near = nearbyStreets(m[0], m[1]);
    if (near) html += "<dt>Near</dt><dd>" + esc(near.a.line.name) + (near.b ? " and " + esc(near.b.line.name) : "") + "</dd>";
    else { var wn = westNear(m[0], m[1]); if (wn && (wn.town || wn.road)) html += "<dt>Near</dt><dd>" + esc([wn.town ? wn.town.text : "", wn.road && wn.road.m < 3000 ? wn.road.name : ""].filter(Boolean).join(", by ")) + "</dd>"; }
    if (p[0] === "rest" && p[7]) { var am = []; if (/\btoilets\b/.test(p[7])) am.push("toilets"); if (/\bwater\b/.test(p[7])) am.push("drinking water"); if (am.length) html += "<dt>Has</dt><dd>" + esc(am.join(", ")) + "</dd>"; }
    html += "</dl>";
    if (p[0] === "hospital" && !(p[7] && /\ber\b/.test(p[7]))) html += '<p class="small muted">The map data does not say this hospital has an emergency room. Call 911 if unsure.</p>';
    html += '<div class="btns"><button type="button" class="btn primary" id="pShow">Show on map</button><button type="button" class="btn" id="pLine">Directions as a straight line</button><button type="button" class="btn" id="pPin">Save as pin</button>' +
      (back ? '<button type="button" class="btn" id="pBack">Back to list</button>' : "") + "</div>";
    html += '<p class="small muted">There is no turn-by-turn routing offline. The line shows direction and distance only; follow open streets.</p>';
    openSheet("poi", p[1] || kindLabel(p), html);
    fillIcons(sheetBody);
    $("pShow").addEventListener("click", function () { centreOn(m[0], m[1], Math.max(view.s, inSB(m[0], m[1]) ? 1 : 0.03)); });
    $("pLine").addEventListener("click", function () { setLine(m[0], m[1], p[1] || kindLabel(p)); });
    $("pPin").addEventListener("click", function () { newPin(m[0], m[1], p[1] || kindLabel(p)); });
    if (back) $("pBack").addEventListener("click", function () { show(back); });
    if (fly) centreOn(m[0], m[1], Math.max(view.s, inSB(m[0], m[1]) ? 0.6 : 0.02));
    requestDraw();
  }

  // Town sheet: where it is, how far, and a rough drive estimate.
  function showCity(w, fly) {
    var m = llToM(w.lat, w.lon); sel = { x: m[0], y: m[1] };
    var o = originPoint(), db = M.distBearing(o.lat, o.lon, w.lat, w.lon), d = M.driveEstimate(db.m);
    var html = '<p class="big">' + esc(M.formatDist(db.m)) + " " + esc(M.compass(db.deg)) + '</p><p class="small muted">' + esc(M.compassWords(db.deg)) + " " + fromText(o) + ", straight line.</p>";
    if (db.m > 3000) {
      html += '<h3 class="sub">Drive distance (rough)</h3><dl class="facts"><dt>Straight line</dt><dd>' + esc(M.formatDist(db.m)) + "</dd>" +
        "<dt>By road</dt><dd>about " + Math.round(d.roadMi) + " mi</dd><dt>Drive time</dt><dd>" + esc(d.text.split(", ")[1]) + "</dd></dl>" +
        '<p class="note">Rough guess only: the straight line times 1.25, at an average 55 mph, with no stops. Real routes differ, and roads may be closed after a disaster. Carry a paper map.</p>';
    }
    var hs = M.nearest(pois, ["hospital"], w.lat, w.lon, 1)[0];
    html += '<dl class="facts">' + (w.pop ? "<dt>Population</dt><dd>about " + esc(w.pop.toLocaleString("en-US")) + "</dd>" : "") +
      (hs ? "<dt>Hospital</dt><dd>" + esc(hs.poi[1] || "Hospital") + ", " + esc(M.formatDist(hs.m)) + " " + esc(M.compass(hs.deg)) + " of town</dd>" : "") +
      '<dt>Position</dt><dd class="num">' + esc(M.toDecimal(w.lat, w.lon)) + "</dd></dl>";
    html += '<div class="btns"><button type="button" class="btn primary" id="cShow">Show on map</button><button type="button" class="btn" id="cLine">Straight line</button>' +
      (hs ? '<button type="button" class="btn" id="cHosp">Hospital near here</button>' : "") + '<button type="button" class="btn" id="cPin">Save as pin</button></div>';
    openSheet("city", w.n + (w.st ? ", " + w.st : ""), html);
    var cityS = w.c <= 1 ? 0.0025 : 0.006;
    $("cShow").addEventListener("click", function () { centreOn(m[0], m[1], cityS); });
    $("cLine").addEventListener("click", function () { setLine(m[0], m[1], w.n); });
    $("cPin").addEventListener("click", function () { newPin(m[0], m[1], w.n); });
    if (hs) $("cHosp").addEventListener("click", function () { showPoi(hs.poi, true); });
    if (fly) centreOn(m[0], m[1], cityS);
    requestDraw();
  }
  function setLine(x, y, label) {
    line = { x: x, y: y, label: label }; $("lineBar").hidden = false;
    var a = lineFrom(); fitTo([a[0], x], [a[1], y]);
    if (!me) toast("No GPS fix yet, so the line starts at the map centre.");
    requestDraw();
  }
  $("lineClear").addEventListener("click", function () { line = null; $("lineBar").hidden = true; requestDraw(); });

  // Where am I
  function showMe(soft) {
    var html = "";
    if (gpsState === "none") html += "<p>This browser cannot read GPS.</p>";
    else if (gpsState === "denied") html += '<p class="note">Location is blocked for this site. On iPhone: Settings, Privacy and Security, Location Services, Safari Websites, While Using. Then reload this page.</p>';
    else if (!me) html += '<p>Waiting for GPS. It works with no signal or internet; outdoors with open sky is fastest (up to a minute).</p>';
    if (me) {
      var m = llToM(me.lat, me.lon), near = nearbyStreets(m[0], m[1]);
      html += '<h3 class="sub">Latitude, longitude</h3><p class="coord" id="meDec">' + esc(M.toDecimal(me.lat, me.lon)) + "</p>";
      html += '<p class="coord" style="font-size:18px">' + esc(M.toDMS(me.lat, me.lon)) + "</p>";
      html += '<p class="small muted">Accurate to about ' + esc(M.formatDist(me.acc)) + ". Updated " + new Date(me.t || Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) + ".</p>";
      if (near) {
        html += '<h3 class="sub">Nearest street</h3><p class="big">' + esc(near.a.line.name) + '</p><p class="small muted">' + esc(M.formatDist(near.a.d)) + " away" +
          (near.b ? ". Next street: <b>" + esc(near.b.line.name) + "</b>, " + esc(M.formatDist(near.b.d)) : "") + ".</p>";
      } else if (!inRegion(m)) html += '<p class="note">You are outside the area this map covers.</p>';
      else {
        var wn = westNear(m[0], m[1]);
        if (wn && wn.town) html += '<h3 class="sub">Nearest town</h3><p class="big">' + esc(wn.town.text) + "</p>";
        if (wn && wn.road) html += '<p class="small muted">Nearest mapped road: <b>' + esc(wn.road.name) + "</b>, " + esc(M.formatDist(wn.road.m)) + " away. No street detail outside the South Bay.</p>";
      }
      html += '<p class="note">To a dispatcher: say the street, the nearest cross street, and read the numbers above slowly.</p>';
    }
    html += '<div class="btns"><button type="button" class="btn primary" id="mCenter">Center on me</button>' + (me ? '<button type="button" class="btn" id="mCopy">Copy position</button><button type="button" class="btn" id="mPin">Pin where I am</button>' : "") +
      '<button type="button" class="btn" id="mCompass"' + (compassOn ? " disabled" : "") + ">" + (compassOn ? "Compass on" : "Turn on compass") + "</button></div>";
    var top = sheetBody.scrollTop;
    openSheet("me", "Where am I", html);
    if (soft) sheetBody.scrollTop = top;
    $("mCenter").addEventListener("click", function () { $("meBtn").click(); });
    $("mCompass").addEventListener("click", startCompass);
    if (me) {
      $("mCopy").addEventListener("click", function () {
        var txt = M.toDecimal(me.lat, me.lon) + " (" + M.toDMS(me.lat, me.lon) + ")";
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast("Copied."); }, function () { toast(txt); });
        else toast(txt);
      });
      $("mPin").addEventListener("click", function () { var m = llToM(me.lat, me.lon); newPin(m[0], m[1]); });
    }
  }

  // Pins
  var pinsHadGps = false, delArm = null;
  var PIN_NAMES = ["Home", "Meeting place 1", "Meeting place 2", "Out-of-area route", "Water cache", "Car", "School pickup", "Work"];
  function showPins(soft) {
    var o = originPoint(); pinsHadGps = o.gps;
    var html = '<p class="small muted">Press and hold on the map to drop a pin, or use the button. Pins stay on this phone only.</p>';
    html += '<div class="btns"><button type="button" class="btn primary" id="pDrop">Drop pin at centre of map</button></div>';
    if (!pins.length) html += "<p>No pins yet. Save home, your family meeting places and where you keep water.</p>";
    else {
      html += '<ul class="list">' + pins.map(function (p, i) {
        var db = M.distBearing(o.lat, o.lon, p.lat, p.lon);
        return '<li class="pinrow"><div class="item" style="min-height:0"><span class="tx"><b>' + esc(p.name) + '</b><span class="num">' + esc(M.toDecimal(p.lat, p.lon)) + "</span></span>" +
          '<span class="db">' + esc(M.formatDist(db.m)) + "<small>" + esc(M.compass(db.deg)) + "</small></span></div>" +
          '<div class="btns"><button type="button" class="btn" data-pa="show" data-i="' + i + '">Show</button><button type="button" class="btn" data-pa="line" data-i="' + i + '">Straight line</button>' +
          '<button type="button" class="btn" data-pa="ren" data-i="' + i + '">Rename</button><button type="button" class="btn danger" data-pa="del" data-i="' + i + '">' + (delArm === p.id ? "Tap again to delete" : "Delete") + "</button></div></li>";
      }).join("") + "</ul>";
      html += '<p class="small muted">Distances are ' + fromText(o) + ".</p>";
    }
    var top = sheetBody.scrollTop;
    openSheet("pins", "Pins", html);
    if (soft) sheetBody.scrollTop = top;
    $("pDrop").addEventListener("click", function () { var m = toMetres(W / 2, visibleMidY()); newPin(m[0], m[1]); });
    sheetBody.querySelectorAll("[data-pa]").forEach(function (b) {
      b.addEventListener("click", function () {
        var p = pins[+b.getAttribute("data-i")], a = b.getAttribute("data-pa"); if (!p) return;
        var m = llToM(p.lat, p.lon);
        if (a === "show") { centreOn(m[0], m[1], Math.max(view.s, 0.8)); }
        else if (a === "line") setLine(m[0], m[1], p.name);
        else if (a === "ren") editPin(p);
        else if (a === "del") {
          if (delArm !== p.id) { delArm = p.id; showPins(true); return; }
          pins = pins.filter(function (x) { return x.id !== p.id; }); delArm = null; savePins(); showPins(true); requestDraw();
        }
      });
    });
  }
  function showPin(p) {
    var m = llToM(p.lat, p.lon), o = originPoint(), db = M.distBearing(o.lat, o.lon, p.lat, p.lon);
    var html = '<p class="big">' + esc(M.formatDist(db.m)) + " " + esc(M.compass(db.deg)) + '</p><p class="small muted">' + esc(M.compassWords(db.deg)) + " " + fromText(o) + ". About " + M.walkMinutes(db.m) + " min on foot.</p>" +
      '<p class="coord" style="font-size:18px">' + esc(M.toDecimal(p.lat, p.lon)) + "</p>";
    var near = nearbyStreets(m[0], m[1]);
    if (near) html += "<p>Near " + esc(near.a.line.name) + (near.b ? " and " + esc(near.b.line.name) : "") + ".</p>";
    html += '<div class="btns"><button type="button" class="btn primary" id="ppLine">Straight line</button><button type="button" class="btn" id="ppRen">Rename</button><button type="button" class="btn" id="ppAll">All pins</button></div>';
    openSheet("pin", p.name, html);
    $("ppLine").addEventListener("click", function () { setLine(m[0], m[1], p.name); });
    $("ppRen").addEventListener("click", function () { editPin(p); });
    $("ppAll").addEventListener("click", function () { showPins(); });
  }
  function newPin(mx, my, suggested) { editPin(null, mx, my, suggested); }
  function editPin(p, mx, my, suggested) {
    var isNew = !p, used = {}; pins.forEach(function (x) { used[x.name] = 1; });
    var sug = PIN_NAMES.filter(function (n) { return !used[n]; }).slice(0, 6);
    var html = '<label for="pinName" class="small muted">Name</label><input class="field" id="pinName" maxlength="60" value="' + esc(p ? p.name : suggested || "") + '" placeholder="Home, meeting place..." />' +
      '<div class="chips" style="margin-top:8px">' + sug.map(function (n) { return '<button type="button" class="chip" data-nm="' + esc(n) + '">' + esc(n) + "</button>"; }).join("") + "</div>" +
      '<div class="btns"><button type="button" class="btn primary" id="pinSave">Save pin</button><button type="button" class="btn" id="pinCancel">Cancel</button></div>';
    openSheet("pinedit", isNew ? "New pin" : "Rename pin", html);
    var inp = $("pinName");
    sheetBody.querySelectorAll("[data-nm]").forEach(function (b) { b.addEventListener("click", function () { inp.value = b.getAttribute("data-nm"); inp.focus(); }); });
    var ll = isNew ? mToLL(mx, my) : null;
    if (isNew) { sel = { x: mx, y: my }; requestDraw(); }
    function save() {
      var name = inp.value.trim() || (isNew ? "Pin " + (pins.length + 1) : p.name);
      if (isNew) pins.push({ id: "p" + Date.now().toString(36), name: name.slice(0, 60), lat: +ll.lat.toFixed(6), lon: +ll.lon.toFixed(6), t: Date.now() });
      else p.name = name.slice(0, 60);
      savePins(); sel = null; toast("Pin saved."); showPins(); requestDraw();
    }
    $("pinSave").addEventListener("click", save);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") save(); });
    $("pinCancel").addEventListener("click", function () { sel = null; showPins(); });
  }

  // Layers, legend and info
  function showLayers() {
    var html = '<h3 class="sub" style="margin-top:2px">Show on map</h3><div class="legend">' + GROUPS.map(function (g) {
      return '<label><input type="checkbox" data-g="' + g.id + '"' + (groupOn(g.id) ? " checked" : "") + " />" + iconHtml(g.kinds[0]) + "<span>" + esc(g.label) + "</span></label>";
    }).join("") + "</div>";
    html += '<div class="legend">' + [["streets", "Neighbourhood streets"], ["paths", "Footpaths (zoomed in)"], ["hydrants", "Fire hydrants (zoomed in)"]].map(function (x) {
      return '<label><input type="checkbox" data-l="' + x[0] + '"' + (layerOn(x[0]) ? " checked" : "") + " /><span>" + esc(x[1]) + "</span></label>";
    }).join("") + "</div>";
    html += '<h3 class="sub">About this map</h3><p class="note">' + esc(COVERAGE) + " Roads may be blocked after an earthquake. For turn-by-turn, also download offline maps in Apple Maps.</p>";
    if (D) {
      html += '<p class="small">Map data from OpenStreetMap contributors, ODbL. South Bay data from ' + esc(D.osmDate || D.date) + ", built " + esc(D.date) + ". " + pois.length + " places of help and service.</p>";
      if (WD) html += '<p class="small">Western US: highways, state lines and towns from the U.S. Census Bureau TIGER/Line and cartographic boundary files ' + esc(String(WD.tigerYear || "")) + " (public domain); hospitals, rest areas, gas stations, lakes and rivers from OpenStreetMap contributors, ODbL (" + esc(WD.osmDate || WD.date) + "); Mexico and Canada outlines from Natural Earth. Built " + esc(WD.date) + ".</p>";
      else html += '<p class="small muted">' + (wfailed ? "The western US layer is not saved on this phone yet." : "Loading the western US layer...") + "</p>";
      html += '<p class="small muted">Shelters and open hospitals change in a disaster. Listen to local radio (KNX 1070 AM, KFI 640 AM) for official locations.</p>';
    }
    html += '<p class="small muted">Gestures: drag to move, pinch or double tap to zoom, press and hold to drop a pin.</p>';
    openSheet("layers", "Layers and legend", html);
    fillIcons(sheetBody);
    sheetBody.querySelectorAll("[data-g]").forEach(function (b) { b.addEventListener("change", function () { mprefs.off[b.getAttribute("data-g")] = !b.checked; saveM(); invalidate(); }); });
    sheetBody.querySelectorAll("[data-l]").forEach(function (b) { b.addEventListener("change", function () { mprefs.off["L_" + b.getAttribute("data-l")] = !b.checked; saveM(); invalidate(); }); });
  }

  var COVERAGE = "South Bay in full street detail; the western US (about a 15 hour drive: California to Washington, Colorado, New Mexico and El Paso) with highways, towns, hospitals and rest areas. No street detail outside the South Bay. Mexico not included.";

  // ------------------------------------------------------------ search
  var q = $("q"), qRes = $("qRes"), qClear = $("qClear"), qT = 0;
  function runSearch() {
    var v = q.value; qClear.hidden = !v;
    if (!searchIdx || !v.trim()) { qRes.hidden = true; return; }
    var c = m2u(view.cx, view.cy);
    var res = M.search(searchIdx, v, 12, c);
    if (!res.length) { qRes.innerHTML = '<li class="none">Nothing found. Try part of a street name.</li>'; qRes.hidden = false; return; }
    var o = originPoint();
    qRes.innerHTML = res.map(function (e, i) {
      var sub = e.type === "street" ? "Street" + townNear(e) : e.type === "place" ? "Place" : e.type === "city" ? "Town" + (e.city.st ? ", " + e.city.st : "") + (e.city.pop >= 1000 ? ", pop " + Math.round(e.city.pop / 1000).toLocaleString("en-US") + "k" : "") : e.type === "route" ? "Highway" : kindLabel(e.poi);
      var db = e.type === "route" ? routeNearest(e.route.n, o) : M.distBearing(o.lat, o.lon, M.decLat(e.y), M.decLon(e.x));
      if (e.type === "route") sub = "Highway, nearest point";
      return '<li><button type="button" data-r="' + i + '"><b>' + esc(e.name) + "</b><span>" + esc(sub) + " \u00B7 " + esc(db.text) + "</span></button></li>";
    }).join("");
    qRes.hidden = false;
    qRes.querySelectorAll("[data-r]").forEach(function (b) { b.addEventListener("click", function () { pick(res[+b.getAttribute("data-r")]); }); });
  }
  // Distance and bearing to the closest mapped point of a western highway.
  function routeNearest(n, o) {
    var a = llToM(o.lat, o.lon), best = null, bd = Infinity;
    ["wi", "wp", "ws"].forEach(function (L) {
      feats[L].forEach(function (f) {
        if (f.n !== n) return;
        for (var i = 0; i < f.p.length; i += 2) { var dx = f.p[i] - a[0], dy = f.p[i + 1] - a[1], d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [f.p[i], f.p[i + 1]]; } }
      });
    });
    if (!best) return { m: 0, deg: 0, text: "" };
    var ll = mToLL(best[0], best[1]);
    return M.distBearing(o.lat, o.lon, ll.lat, ll.lon);
  }
  function townNear(e) {
    var em = u2m(e.x, e.y), mx = em[0], my = em[1], best = null, bd = 6000 * 6000;
    placesM.forEach(function (p) {
      if (p.k !== "town" && p.k !== "city" && p.k !== "suburb") return;
      var d = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my); if (d < bd) { bd = d; best = p; }
    });
    return best ? ", " + best.n : "";
  }
  function pick(e) {
    qRes.hidden = true; q.blur();
    var em = u2m(e.x, e.y), mx = em[0], my = em[1];
    if (e.type === "poi") { showPoi(e.poi, true); return; }
    if (e.type === "city") { showCity(e.city, true); return; }
    if (e.type === "route") {
      closeSheet(); hlRoute = e.route.n; clearTimeout(hlT); hlT = setTimeout(function () { hlRoute = -1; requestDraw(); }, 9000);
      var r = e.route, b = BOUNDS || [r.x0, r.y0, r.x1, r.y1];
      fitTo([Math.max(r.x0, b[0]), Math.min(r.x1, b[2])], [Math.max(r.y0, b[1]), Math.min(r.y1, b[3])]);
      toast(e.name + " highlighted. Straight lines show direction only; follow the road signs.");
      return;
    }
    if (e.type === "street") { hlName = names.indexOf(e.name); setTimeout(function () { hlName = -1; requestDraw(); }, 6000); closeSheet(); centreOn(mx, my, Math.max(view.s, 0.8)); return; }
    closeSheet(); centreOn(mx, my, e.kind === "city" || e.kind === "town" ? 0.12 : 0.3);
  }
  q.addEventListener("input", function () { clearTimeout(qT); qT = setTimeout(runSearch, 120); });
  q.addEventListener("focus", function () { if (q.value) runSearch(); });
  q.addEventListener("keydown", function (e) {
    if (e.key === "Enter") { var b = qRes.querySelector("[data-r]"); if (b) b.click(); }
    if (e.key === "Escape") { qRes.hidden = true; }
  });
  var hlT = 0;
  qClear.addEventListener("click", function () { q.value = ""; qClear.hidden = true; qRes.hidden = true; hlName = -1; hlRoute = -1; requestDraw(); q.focus(); });
  canvas.addEventListener("pointerdown", function () { if (!qRes.hidden) { qRes.hidden = true; q.blur(); } });

  // ------------------------------------------------------------ start
  window.addEventListener("resize", function () { resize(); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", function () { resize(); });
  applyTheme(night);
  resize();

  function fail(msg) {
    stateEl.hidden = false;
    stateEl.innerHTML = '<div><p class="mstate-t">' + msg + '</p><p class="small muted">' + esc(COVERAGE) + "</p>" + '<button type="button" class="btn primary" id="retry">Try again</button> <a class="btn" href="index.html">Back to Ready</a></div>';
    $("retry").addEventListener("click", function () { location.reload(); });
  }
  fetch("data/southbay.json", { credentials: "same-origin" }).then(function (r) {
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  }).then(function (data) {
    prepare(data);
    stateEl.hidden = true;
    $("attr").textContent = (data.attribution || "Map data from OpenStreetMap contributors, ODbL") + " \u00B7 " + (data.osmDate || data.date || "");
    resize();
    var saved = mprefs.view;
    if (Array.isArray(saved) && saved.length === 3 && saved.every(isFinite)) { view.cx = saved[0]; view.cy = saved[1]; view.s = saved[2]; fitRegionMin(); clampView(); }
    else fitRegion();
    userMoved = false;
    var params = new URLSearchParams(location.search);
    var nearKey = params.get("near");
    if (nearKey && M.NEAR[nearKey]) { show("near", nearKey); }
    else if (params.get("pins")) show("pins");
    // Start GPS straight away when the browser already allows it (no prompt).
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: "geolocation" }).then(function (st) { if (st.state === "granted" || nearKey) startGps(); }).catch(function () {});
    } else if (nearKey) startGps();
    if (document.fonts && document.fonts.load) Promise.all([document.fonts.load("500 13px Jost"), document.fonts.load("600 13px Jost"), document.fonts.load("700 13px Jost")]).then(function () { measured = {}; invalidate(); }).catch(function () {});
    requestDraw();
    // the western US layer loads after the first paint
    setTimeout(loadWest, 250);
  }).catch(function () {
    fail(navigator.onLine === false ? "The map data is not saved on this phone yet. Open this page once with signal so it can be saved for offline use." : "Could not load the map data. Check your connection and try again.");
  });
  function fitRegionMin() { var b = BOUNDS; S_MIN = Math.min(0.004, Math.min(W / (b[2] - b[0]), H / (b[3] - b[1])) * (WD ? 0.9 : 0.7)); }

  // Ask the site worker to keep everything (including the map data) for offline use.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration("/").then(function (reg) {
      var sw = reg && (reg.active || reg.waiting || reg.installing);
      if (sw) sw.postMessage({ type: "sync" });
    }).catch(function () {});
  }
  // Test hook: exposes read-only state for automated checks.
  window.__readyMap = { view: view, get me() { return me; }, get pins() { return pins; }, data: function () { return D; }, west: function () { return WD; }, lod: function () { return M.lodFor(view.s); }, redraw: invalidate,
    go: function (lat, lon, s) { var m = llToM(lat, lon); view.cx = m[0]; view.cy = m[1]; view.s = s; clampView(); invalidate(); } };
})();
