// Ready: the app. Hash routes, section pages, tools, plan and checklists.
// Everything stays on this device (localStorage) and works with no network.
(function () {
  "use strict";
  var C = window.ReadyContent, L = window.ReadyLogic;
  var KEYS = { plan: "kz.ready.plan.v1", checks: "kz.ready.checks.v1", prefs: "kz.ready.prefs.v1" };

  function load(k, def) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  var prefs = load(KEYS.prefs, {}) || {};
  if (typeof prefs !== "object") prefs = {};
  var plan = L.validatePlan(load(KEYS.plan, null));
  var checks = L.cleanChecks(load(KEYS.checks, null));
  function savePrefs() { store(KEYS.prefs, prefs); }
  function saveChecks() { store(KEYS.checks, checks); }
  var planTimer = 0;
  function savePlanSoon() { clearTimeout(planTimer); planTimer = setTimeout(function () { if (!store(KEYS.plan, plan)) toast("Could not save on this phone (storage is full or blocked)."); }, 250); }

  var view = document.getElementById("view");
  var overlay = document.getElementById("overlay");
  var toastEl = document.getElementById("toast");
  var backLink = document.getElementById("backLink");
  var nightBtn = document.getElementById("nightBtn");
  // Header link to Ask, the offline assistant (ask.html). Added here so index.html keeps only js/css assets.
  (function () { var ak = document.createElement("a"); ak.className = "nightbtn"; ak.href = "ask.html"; ak.textContent = "Ask"; ak.setAttribute("style", "display:inline-flex;align-items:center;justify-content:center;min-width:48px;padding:0 8px;text-decoration:none"); nightBtn.parentNode.insertBefore(ak, nightBtn); })();
  var SEC = {};
  C.SECTIONS.forEach(function (s) { SEC[s.id] = s; });

  // ------------------------------------------------------------ helpers
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function md(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var toastT = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 3200); }
  function telHref(n) { return "tel:" + String(n).replace(/[^0-9+]/g, ""); }
  function today() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  // Every route registers its own teardown (sensors, audio, timers, overlay).
  var cleanups = [];
  function onLeave(fn) { cleanups.push(fn); }
  // A page can supply its own print sheet (door sign, damage report); the plan prints otherwise.
  var printHook = null;
  function leave() { var c = cleanups; cleanups = []; printHook = null; c.forEach(function (fn) { try { fn(); } catch (e) {} }); closeOverlay(); }

  // ------------------------------------------------------------ theme
  function isNight() { return document.documentElement.getAttribute("data-theme") === "night"; }
  function applyTheme(night) {
    if (night) document.documentElement.setAttribute("data-theme", "night"); else document.documentElement.removeAttribute("data-theme");
    nightBtn.setAttribute("aria-pressed", night ? "true" : "false");
    nightBtn.textContent = night ? "Day mode" : "Night mode";
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", night ? "#000000" : "#F3EDE3");
  }
  applyTheme(typeof prefs.night === "boolean" ? prefs.night : L.isNightHour(new Date().getHours()));
  nightBtn.addEventListener("click", function () { prefs.night = !isNight(); savePrefs(); applyTheme(prefs.night); });

  // ------------------------------------------------------------ audio
  var actx = null;
  function audio() {
    try {
      if (!actx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; actx = new A(); }
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function makeTone(freq, type, vol) {
    var c = audio(); if (!c) return null;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || "square"; o.frequency.value = freq; g.gain.value = 0;
    o.connect(g); g.connect(c.destination); o.start();
    return {
      on: function () { g.gain.setTargetAtTime(vol || 0.9, c.currentTime, 0.004); },
      off: function () { g.gain.setTargetAtTime(0, c.currentTime, 0.004); },
      stop: function () { try { g.gain.value = 0; o.stop(); o.disconnect(); g.disconnect(); } catch (e) {} },
    };
  }
  function click(c, when, freq, len, vol) {
    var o = c.createOscillator(), g = c.createGain();
    o.type = "square"; o.frequency.value = freq || 1000;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol || 0.6, when + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, when + (len || 0.05));
    o.connect(g); g.connect(c.destination); o.start(when); o.stop(when + (len || 0.05) + 0.02);
  }
  function beep(times) {
    var c = audio(); if (!c) return;
    for (var i = 0; i < (times || 3); i++) click(c, c.currentTime + 0.05 + i * 0.35, 880, 0.22, 0.5);
  }
  // Run a [[on, ms], ...] timeline, calling step(on). Returns stop().
  function runPattern(timeline, step, loop, pauseMs) {
    var i = 0, t = 0, stopped = false;
    function next() {
      if (stopped) return;
      if (i >= timeline.length) {
        step(false);
        if (!loop) return;
        i = 0; t = setTimeout(next, pauseMs || 0); return;
      }
      var s = timeline[i++]; step(s[0]); t = setTimeout(next, s[1]);
    }
    next();
    return function () { stopped = true; clearTimeout(t); step(false); };
  }

  // ------------------------------------------------------------ wake lock
  var wake = null, wakeWanted = false;
  function keepAwake(on) {
    wakeWanted = on;
    if (!on) { if (wake) { try { wake.release(); } catch (e) {} } wake = null; return Promise.resolve(false); }
    if (!("wakeLock" in navigator)) return Promise.resolve(false);
    return navigator.wakeLock.request("screen").then(function (w) { wake = w; return true; }).catch(function () { return false; });
  }
  document.addEventListener("visibilitychange", function () { if (wakeWanted && document.visibilityState === "visible") keepAwake(true); });

  // ------------------------------------------------------------ overlay
  var overlayClose = null;
  function openOverlay(cls, html, onClose) {
    closeOverlay();
    overlay.className = "overlay " + (cls || "");
    overlay.innerHTML = html;
    overlay.hidden = false;
    overlayClose = onClose || null;
    var b = $(".ovbtn", overlay); if (b) { b.addEventListener("click", closeOverlay); b.focus(); }
  }
  function closeOverlay() {
    if (overlay.hidden) return;
    overlay.hidden = true; overlay.innerHTML = "";
    var f = overlayClose; overlayClose = null; if (f) f();
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeOverlay(); });

  // ------------------------------------------------------------ blocks
  function goBtn(href, label) {
    return '<a class="btn small" href="' + esc(href) + '">' + esc(label) + "</a>";
  }
  function renderBlocks(blocks) {
    return (blocks || []).map(function (b) {
      if (b.p) return "<p>" + md(b.p) + "</p>";
      if (b.h) return "<h3>" + esc(b.h) + "</h3>";
      if (b.steps) return '<ol class="steps">' + b.steps.map(function (s) { return "<li>" + md(s) + "</li>"; }).join("") + "</ol>";
      if (b.list) return '<ul class="list">' + b.list.map(function (s) { return "<li>" + md(s) + "</li>"; }).join("") + "</ul>";
      if (b.dont) return '<ul class="dont" aria-label="Do not">' + b.dont.map(function (s) { return "<li>" + md(s) + "</li>"; }).join("") + "</ul>";
      if (b.warn) return '<div class="warn">' + md(b.warn) + "</div>";
      if (b.tip) return '<div class="tip">' + md(b.tip) + "</div>";
      if (b.check) return checklist(b.check, b.items.map(function (it) { return { id: b.check + "-" + it[0], t: it[1] }; }));
      if (b.table) return '<div class="tablewrap"><table><thead><tr>' + b.table.head.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        b.table.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + md(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
      if (b.go) return '<div class="go">' + b.go.map(function (g) { return goBtn(g[0], g[1]); }).join("") + "</div>";
      if (b.tool) return '<div class="embed" data-embed="' + esc(b.tool) + '"></div>';
      return "";
    }).join("");
  }
  function checklist(listId, items, fill) {
    var done = items.filter(function (it) { return checks.items[it.id]; }).length;
    return '<ul class="check" data-list="' + esc(listId) + '">' + items.map(function (it) {
      var t = fill ? fill(it.t) : it.t;
      return '<li><label><input type="checkbox" data-check="' + esc(it.id) + '"' + (checks.items[it.id] ? " checked" : "") + " /><span>" + md(t) + "</span></label></li>";
    }).join("") + '</ul><div class="row"><span class="progress grow" data-progress="' + esc(listId) + '">' + done + " of " + items.length + ' done</span><button class="btn small" type="button" data-clear="' + esc(listId) + '">Clear ticks</button></div>';
  }
  function wireChecks(root) {
    $$("input[data-check]", root).forEach(function (inp) {
      inp.addEventListener("change", function () {
        if (inp.checked) checks.items[inp.dataset.check] = true; else delete checks.items[inp.dataset.check];
        saveChecks(); updateProgress(inp.closest("ul.check"));
      });
    });
    $$("button[data-clear]", root).forEach(function (b) {
      b.addEventListener("click", function () {
        var ul = $('ul.check[data-list="' + b.dataset.clear + '"]', root);
        if (!ul) return;
        $$("input[data-check]", ul).forEach(function (i) { i.checked = false; delete checks.items[i.dataset.check]; });
        saveChecks(); updateProgress(ul);
      });
    });
  }
  function updateProgress(ul) {
    if (!ul) return;
    var all = $$("input[data-check]", ul), n = all.filter(function (i) { return i.checked; }).length;
    var p = $('[data-progress="' + ul.dataset.list + '"]'); if (p) p.textContent = n + " of " + all.length + " done";
  }
  function mountEmbeds(root) {
    $$(".embed[data-embed]", root).forEach(function (el) {
      var k = el.dataset.embed;
      if (k === "bleach") toolBleach(el);
      else if (k === "metronome") toolMetronome(el);
      else if (k === "phrases") toolPhrases(el);
      else if (k === "metronome-link") el.innerHTML = '<div class="go"><a class="btn primary" href="#tools/metronome">CPR metronome</a><a class="btn" href="#firstaid/cpr">CPR steps</a></div>';
    });
    wireChecks(root);
  }

  // ------------------------------------------------------------ router
  function route() {
    leave();
    var h = decodeURIComponent((location.hash || "").replace(/^#\/?/, ""));
    var parts = h.split("/");
    var id = parts[0] || "", sub = parts.slice(1).join("/");
    backLink.href = id ? "#" : "/play/";
    backLink.innerHTML = id ? "&larr; home" : "&larr; games";
    var title = "Ready";
    try {
      if (!id) home();
      else if (id === "search") searchPage(sub);
      else if (id === "firstaid") { if (sub) faTopic(sub); else faList(); }
      else if (id === "tools") { if (sub) toolPage(sub); else toolsList(); }
      else if (id === "plan") planPage();
      else if (id === "kits") kitsPage(sub);
      else if (id === "kids") kidsPage(sub);
      else if (SEC[id]) sectionPage(id, sub);
      else if (X && X.has(id)) X.render(id, sub);
      else home();
      if (id && SEC[id]) title = SEC[id].title + " | Ready";
      else if (id && X && X.has(id)) title = X.title(id) + " | Ready";
    } catch (e) {
      view.innerHTML = '<div class="card"><p>Something went wrong showing this page.</p><a class="btn" href="#">Home</a></div>';
      if (window.console) console.warn(e);
    }
    document.title = title === "Ready" ? "Ready" : title;
    if (!sub || id === "firstaid" || id === "tools" || id === "search") window.scrollTo(0, 0);
    try { view.focus({ preventScroll: true }); } catch (e) {}
  }
  window.addEventListener("hashchange", route);

  // ------------------------------------------------------------ home
  var QUICK = [["#ok", "I'm OK text"], ["#tools/flashlight", "Flashlight"], ["#tools/whistle", "Whistle"], ["#tools/location", "My location"], ["#tools/metronome", "CPR metronome"], ["#log", "Log aftershock"]];
  // Home tiles in groups. Anything not listed lands in the last group.
  var GROUPS = [
    ["In an emergency", ["now", "firstaid", "hazards", "water", "home", "comms"]],
    ["Track and coordinate", ["ok", "rollcall", "supplies", "damage", "log", "neighbors"]],
    ["Tools and plan", ["tools", "power", "map", "plan", "kits", "phone", "ask"]],
    ["Family and recovery", ["after", "kids", "calm", "drills", "library"]],
  ];
  var SPECIAL_TILES = {
    map: '<a class="tile map" href="map.html"><b>Map</b><span>Offline map: hospitals, fire stations, water, shelters.</span></a>',
    ask: '<a class="tile gold" href="ask.html"><b>Ask</b><span>Ask a question. Answers from this guide, offline. Optional AI on this phone.</span></a>',
  };
  function home() {
    var all = C.SECTIONS.concat(C.EXTRAS || []), byId = {}, used = {};
    all.forEach(function (s) { byId[s.id] = s; });
    function tile(id) {
      used[id] = 1;
      if (SPECIAL_TILES[id]) return SPECIAL_TILES[id];
      var s = byId[id]; if (!s) return "";
      return '<a class="tile ' + esc(s.tone || "") + '" href="#' + s.id + '"><b>' + esc(s.title) + "</b><span>" + esc(s.short) + "</span></a>";
    }
    var groups = GROUPS.map(function (g) { return [g[0], g[1].map(tile).join("")]; });
    groups[groups.length - 1][1] += all.filter(function (s) { return !used[s.id]; }).map(function (s) { return tile(s.id); }).join("");
    var tiles = groups.map(function (g) { return '<h2 class="tgroup">' + esc(g[0]) + '</h2><div class="tiles">' + g[1] + "</div>"; }).join("");
    view.innerHTML =
      '<a class="quake" href="#now"><span class="quake-t">EARTHQUAKE NOW</span><span class="quake-s">Drop, Cover, Hold On. Then the first 10 minutes.</span></a>' +
      '<form class="search" role="search" id="homeSearch"><input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="Search: bleeding, gas, tsunami, water..." aria-label="Search everything" /></form>' +
      '<div class="results" id="homeResults"></div>' +
      '<nav aria-label="Sections">' + tiles + "</nav>" +
      '<h2 style="margin-top:18px">Quick tools</h2><div class="quick">' + QUICK.map(function (q) { return '<a class="qbtn" href="' + q[0] + '">' + q[1] + "</a>"; }).join("") + "</div>" +
      '<p class="offline" id="offline">Checking whether Ready is saved on this phone...</p>' +
      '<p class="foot">Emergency: call or text <a href="tel:911"><b>911</b></a>. This guide is a quick reference, not professional advice. ' +
      (typeof prefs.night === "boolean" ? '<button class="btn small" type="button" id="autoNight">Night mode: follow the clock</button>' : "Night mode turns on by itself from 8 pm to 6 am.") + "</p>";
    var q = $("#q"), res = $("#homeResults");
    q.addEventListener("input", function () { res.innerHTML = resultsHtml(q.value, 8); });
    $("#homeSearch").addEventListener("submit", function (e) { e.preventDefault(); if (q.value.trim()) location.hash = "#search/" + encodeURIComponent(q.value.trim()); });
    var an = $("#autoNight"); if (an) an.addEventListener("click", function () { delete prefs.night; savePrefs(); applyTheme(L.isNightHour(new Date().getHours())); route(); });
    offlineStatus($("#offline"));
  }

  var index = null;
  function resultsHtml(q, limit) {
    if (!q || !q.trim()) return "";
    index = index || L.buildIndex(C);
    var r = L.search(index, q, limit || 25);
    if (!r.length) return '<p class="muted">Nothing found for "' + esc(q) + '". Try another word, like bleeding, water or gas.</p>';
    return r.map(function (x) {
      return '<a class="result" href="#' + esc(x.route) + '"><small>' + esc(x.section) + "</small><b>" + esc(x.title) + "</b><span>" + md(x.snippet) + "</span></a>";
    }).join("");
  }
  function searchPage(q) {
    view.innerHTML = '<h1>Search</h1><form class="search" id="sForm"><input id="sq" type="search" autocomplete="off" aria-label="Search everything" value="' + esc(q) + '" /></form><div class="results" id="sRes">' + resultsHtml(q) + "</div>";
    var inp = $("#sq");
    inp.addEventListener("input", function () { $("#sRes").innerHTML = resultsHtml(inp.value); });
    $("#sForm").addEventListener("submit", function (e) { e.preventDefault(); history.replaceState(null, "", "#search/" + encodeURIComponent(inp.value.trim())); });
  }

  // ------------------------------------------------------------ offline check
  var MY_FILES = ["/play/ready/", "/play/ready/style.css", "/play/ready/content.js", "/play/ready/logic.js", "/play/ready/extras.js", "/play/ready/app.js", "/play/ready/map.html"];
  function offlineStatus(el) {
    if (!el) return;
    if (!("caches" in window)) { el.textContent = "This browser cannot save Ready for offline use. Open once on Wi-Fi to save, or use another browser."; return; }
    Promise.all(MY_FILES.map(function (u) { return caches.match(u, { ignoreSearch: true }).then(function (r) { return !!r; }).catch(function () { return false; }); }))
      .then(function (have) {
        var missing = MY_FILES.filter(function (u, i) { return !have[i]; });
        return caches.keys().then(function (names) {
          return Promise.all(names.map(function (n) { return caches.open(n).then(function (c) { return c.keys(); }); }));
        }).then(function (lists) {
          var data = 0;
          lists.forEach(function (reqs) { reqs.forEach(function (r) { try { if (new URL(r.url).pathname.indexOf("/play/ready/data/") === 0) data++; } catch (e) {} }); });
          return { missing: missing, data: data };
        });
      })
      .then(function (s) {
        if (!document.body.contains(el)) return;
        if (!s.missing.length) {
          el.className = "offline ok";
          el.textContent = "Saved on this phone. Ready and the map work with no signal" + (s.data ? " (map data: " + s.data + " files)." : ".");
        } else {
          el.className = "offline";
          el.textContent = "Open once on Wi-Fi to save. Not yet saved on this phone: " + s.missing.map(function (u) { return u.replace("/play/ready/", "") || "page"; }).join(", ") + ".";
        }
      }).catch(function () { el.textContent = "Open once on Wi-Fi to save."; });
  }
  // Make sure the site's service worker is installed and has the latest files.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", function (e) {
      if (e.data && e.data.type === "synced") offlineStatus($("#offline"));
    });
    try {
      navigator.serviceWorker.register("/sw.js").then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
        if (navigator.onLine && reg.active) reg.active.postMessage({ type: "sync" });
      }).catch(function () {});
    } catch (e) {}
  }

  // ------------------------------------------------------------ sections with articles
  function knotArticles() {
    return C.KNOTS.map(function (k) { return { id: k.id, title: "Knot: " + k.title, blocks: [{ p: k.use }, { steps: k.steps }] }; });
  }
  function sectionPage(id, sub) {
    var s = SEC[id];
    var arts = (s.articles || []).slice();
    if (id === "library") arts = arts.slice(0, 0).concat(knotArticles(), arts);
    var flat = id === "now" || arts.length === 1;
    var html = "<h1>" + esc(s.title) + '</h1><p class="intro">' + esc(s.intro) + "</p>";
    if (id === "now") html += '<div class="go" style="margin-top:0;margin-bottom:12px"><a class="btn small" href="#now/first10">First 10 minutes</a><a class="btn small" href="#now/tsunami">Tsunami</a><a class="btn small" href="#firstaid">First aid</a></div>';
    html += arts.map(function (a) {
      if (flat) return '<article class="card art flat" id="a-' + esc(a.id) + '"><h2>' + esc(a.title) + "</h2>" + renderBlocks(a.blocks) + "</article>";
      return '<details class="art" id="a-' + esc(a.id) + '"' + (a.id === sub ? " open" : "") + "><summary>" + esc(a.title) + '</summary><div class="body">' + renderBlocks(a.blocks) + "</div></details>";
    }).join("");
    if (!flat) html += '<div class="row" style="margin-top:6px"><button class="btn small" type="button" id="openAll">Open all</button></div>';
    view.innerHTML = html;
    mountEmbeds(view);
    var oa = $("#openAll"); if (oa) oa.addEventListener("click", function () { $$("details.art", view).forEach(function (d) { d.open = true; }); });
    if (sub) {
      var t = document.getElementById("a-" + sub);
      if (t) { t.classList.add("hit"); if (t.tagName === "DETAILS") t.open = true; setTimeout(function () { t.scrollIntoView({ block: "start" }); window.scrollBy(0, -64); }, 0); }
    }
  }

  // ------------------------------------------------------------ first aid
  function faList() {
    view.innerHTML = '<h1>First aid</h1><div class="note-top">This is a quick reference, not training. Take a Red Cross first aid and CPR class.</div>' +
      '<div class="callhelp"><b>Life threatening?</b>Call 911. If phones are down, send someone to the nearest fire station.</div>' +
      '<div class="go" style="margin-bottom:12px"><a class="btn primary" href="#tools/metronome">CPR metronome</a><a class="btn" href="map.html?near=hospital">Map: hospitals</a><a class="btn" href="map.html?near=pharmacy">Map: pharmacies</a></div>' +
      '<input id="faq" type="search" aria-label="Search first aid" placeholder="Search first aid: burn, choking, tourniquet..." autocomplete="off" style="margin-bottom:12px" />' +
      '<nav class="fa-list" id="faList"></nav>';
    var list = $("#faList"), q = $("#faq");
    var faIndex = L.buildIndex({ SECTIONS: [], FIRST_AID: C.FIRST_AID });
    function draw() {
      var items = C.FIRST_AID;
      if (q.value.trim()) {
        var hits = L.search(faIndex, q.value, 40).map(function (r) { return r.route.split("/")[1]; });
        items = hits.map(function (h) { return C.FIRST_AID.filter(function (t) { return t.id === h; })[0]; }).filter(Boolean);
      }
      list.innerHTML = items.length ? items.map(function (t) { return '<a class="fa-item" href="#firstaid/' + t.id + '">' + esc(t.title) + "</a>"; }).join("") : '<p class="muted">No topic found. Try another word.</p>';
    }
    q.addEventListener("input", draw); draw();
  }
  function faTopic(id) {
    var t = C.FIRST_AID.filter(function (x) { return x.id === id; })[0];
    if (!t) return faList();
    var html = '<div class="crumbs"><a href="#firstaid">&larr; All first aid</a></div><h1>' + esc(t.title) + "</h1>";
    if (t.tool === "metronome") html += '<div class="embed" data-embed="metronome"></div>';
    html += '<ol class="steps">' + t.steps.map(function (s) { return "<li>" + md(s) + "</li>"; }).join("") + "</ol>";
    if (t.dont) html += '<ul class="dont" aria-label="Do not">' + t.dont.map(function (s) { return "<li>" + md(s) + "</li>"; }).join("") + "</ul>";
    if (t.note) html += '<div class="tip">' + md(t.note) + "</div>";
    html += '<div class="callhelp"><b>Call for help when</b>' + md(t.call) + "</div>";
    if (t.tool === "metronome-link") html += '<div class="embed" data-embed="metronome-link"></div>';
    if (t.go) html += '<div class="go">' + t.go.map(function (g) { return goBtn(g[0], g[1]); }).join("") + "</div>";
    html += '<p class="muted" style="margin-top:14px">Quick reference, not training. Take a Red Cross first aid and CPR class.</p>';
    view.innerHTML = html;
    mountEmbeds(view);
  }

  // ------------------------------------------------------------ tools
  function toolsList() {
    view.innerHTML = '<h1>Tools</h1><p class="intro">' + esc(SEC.tools.intro) + '</p><nav class="tools">' +
      C.TOOLS.map(function (t) { return '<a class="tile" href="#tools/' + t.id + '"><b>' + esc(t.title) + "</b><span>" + esc(t.short) + "</span></a>"; }).join("") +
      '<a class="tile map" href="map.html"><b>Map</b><span>Offline map of the area.</span></a></nav>';
  }
  var TOOL_FN = {};
  function toolPage(id) {
    var t = C.TOOLS.filter(function (x) { return x.id === id; })[0];
    if (!t || !TOOL_FN[id]) return toolsList();
    view.innerHTML = '<div class="crumbs"><a href="#tools">&larr; All tools</a></div><h1>' + esc(t.title) + '</h1><div class="card tool-card" id="toolBox"></div>';
    TOOL_FN[id]($("#toolBox"));
  }

  // Flashlight ---------------------------------------------------------
  TOOL_FN.flashlight = function (el) {
    el.innerHTML = '<p>Turns the whole screen bright and keeps it awake. Turn your screen brightness all the way up.</p>' +
      '<div class="row"><button class="btn primary big grow" type="button" id="flOn">White light</button><button class="btn big grow" type="button" id="flRed">Red light</button></div>' +
      '<p class="status" id="flStatus"></p><p class="muted">Red light keeps your night vision. Your phone\'s own flashlight (the camera LED) is brighter: use it from Control Center or Quick Settings.</p>';
    function on(red) {
      keepAwake(true).then(function (ok) { $("#flStatus") && ($("#flStatus").textContent = ok ? "Screen will stay awake while the light is on." : "This phone does not let pages keep the screen awake. Tap the screen now and then."); });
      openOverlay(red ? "red" : "", '<p class="ovnote">Tap Turn off to return.</p><button class="ovbtn" type="button">Turn off</button>', function () { keepAwake(false); });
    }
    $("#flOn").addEventListener("click", function () { on(false); });
    $("#flRed").addEventListener("click", function () { on(true); });
    onLeave(function () { keepAwake(false); });
    on(false);
  };

  // SOS strobe ---------------------------------------------------------
  TOOL_FN.sos = function (el) {
    el.innerHTML = '<p>Flashes SOS in Morse (... --- ...) over and over. Point the screen toward rescuers, helicopters or neighbors.</p>' +
      '<label class="chk"><input type="checkbox" id="sosRed" /> Red flashes</label><label class="chk"><input type="checkbox" id="sosSnd" /> Beep too</label>' +
      '<button class="btn danger big wide" type="button" id="sosGo">Start SOS strobe</button><p class="muted">A flashlight or the camera LED carries farther at night. Three flashes of anything also means help.</p>';
    $("#sosGo").addEventListener("click", function () {
      var red = $("#sosRed").checked, snd = $("#sosSnd").checked;
      var tone = snd ? makeTone(1000, "sine", 0.6) : null;
      keepAwake(true);
      openOverlay("dark", '<p class="ovnote" style="color:#aaa">SOS flashing. Tap Stop to return.</p><button class="ovbtn" type="button">Stop</button>', function () { stop(); if (tone) tone.stop(); keepAwake(false); });
      var tl = L.morseTimeline(L.toMorse("SOS")).map(function (s) { return [s[0], s[1] * 260]; });
      var stop = runPattern(tl, function (on) {
        overlay.className = "overlay " + (on ? (red ? "red" : "") : "dark");
        if (tone) { if (on) tone.on(); else tone.off(); }
      }, true, 260 * 7);
    });
  };

  // Whistle ------------------------------------------------------------
  TOOL_FN.whistle = function (el) {
    el.innerHTML = '<p>Loud 3,000 Hz tone. Three blasts, pause, repeat is the signal for help. Turn the volume all the way up.</p>' +
      '<button class="btn danger big wide" type="button" id="w3">3 blasts (help signal)</button>' +
      '<div class="row" style="margin-top:10px"><button class="btn big grow" type="button" id="wC">Continuous</button><button class="btn big grow" type="button" id="wS">Stop</button></div>' +
      '<p class="status" id="wSt"></p><p class="muted">A real whistle is louder, lasts forever and needs no battery. Keep one in every go bag.</p>';
    var tone = null, stopP = null;
    function stop() { if (stopP) stopP(); stopP = null; if (tone) tone.stop(); tone = null; $("#wSt") && ($("#wSt").textContent = ""); }
    function start(pattern) {
      stop();
      tone = makeTone(3000, "square", 0.95);
      if (!tone) { $("#wSt").textContent = "Sound is not available in this browser. Use a real whistle or bang on a pipe."; return; }
      $("#wSt").textContent = "Sounding. Tap Stop to end.";
      if (pattern) stopP = runPattern([[true, 1000], [false, 500], [true, 1000], [false, 500], [true, 1000]], function (on) { if (!tone) return; if (on) tone.on(); else tone.off(); }, true, 2500);
      else tone.on();
    }
    $("#w3").addEventListener("click", function () { start(true); });
    $("#wC").addEventListener("click", function () { start(false); });
    $("#wS").addEventListener("click", stop);
    onLeave(stop);
  };

  // Orientation permission (iOS needs a tap) ------------------------------
  function orientationPermission() {
    var D = window.DeviceOrientationEvent;
    if (!D) return Promise.resolve(false);
    if (typeof D.requestPermission === "function") return D.requestPermission().then(function (r) { return r === "granted"; }).catch(function () { return false; });
    return Promise.resolve(true);
  }

  // Compass ------------------------------------------------------------
  TOOL_FN.compass = function (el) {
    var ticks = "";
    for (var d = 0; d < 360; d += 30) ticks += '<line x1="100" y1="12" x2="100" y2="' + (d % 90 ? 22 : 28) + '" stroke="currentColor" stroke-width="' + (d % 90 ? 2 : 4) + '" transform="rotate(' + d + ' 100 100)"/>';
    el.innerHTML = '<button class="btn primary big wide" type="button" id="cStart">Start compass</button>' +
      '<div class="dial" aria-hidden="true"><svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><g id="cRose" style="color:var(--ink)"><circle cx="100" cy="100" r="92" fill="none" stroke="currentColor" stroke-width="3"/>' + ticks +
      '<text x="100" y="48" text-anchor="middle" font-size="22" font-weight="700" fill="#C0392B">N</text><text x="160" y="107" text-anchor="middle" font-size="18" fill="currentColor">E</text><text x="100" y="168" text-anchor="middle" font-size="18" fill="currentColor">S</text><text x="40" y="107" text-anchor="middle" font-size="18" fill="currentColor">W</text></g>' +
      '<polygon points="100,4 92,24 108,24" fill="#C0392B"/></svg></div>' +
      '<p class="bigread xl" style="text-align:center" id="cDeg">--</p><p class="status" id="cSt" style="text-align:center">Tap Start. Hold the phone flat, top pointing where you face.</p>' +
      '<h3>Tips</h3><ul class="list"><li>To calibrate, move the phone slowly in a figure 8 a few times.</li><li>Metal, magnets, cars, speakers and magnetic phone cases throw it off. Step away from them.</li><li>This shows magnetic north. In Los Angeles, true north is about 11 degrees to the left (west) of magnetic north.</li><li>No compass? See <a href="#library/north">finding north without a compass</a>.</li></ul>';
    var got = false, handler = null, evName = null, timer = 0;
    function show(h) {
      got = true;
      var a = (screen.orientation && typeof screen.orientation.angle === "number") ? screen.orientation.angle : (window.orientation || 0);
      h = ((h + a) % 360 + 360) % 360;
      $("#cDeg").textContent = Math.round(h) + "° " + L.cardinal(h);
      $("#cRose").setAttribute("transform", "rotate(" + (-h) + " 100 100)");
      $("#cSt").textContent = "Heading (magnetic). The red arrow is where the top of the phone points.";
    }
    $("#cStart").addEventListener("click", function () {
      orientationPermission().then(function (ok) {
        if (!ok) { $("#cSt").textContent = window.DeviceOrientationEvent ? "Motion access was not allowed. On iPhone, allow Motion and Orientation access for this site, then try again." : "This device has no compass sensor. Use the sun or the North Star instead."; return; }
        evName = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
        handler = function (e) {
          if (typeof e.webkitCompassHeading === "number") show(e.webkitCompassHeading);
          else if (e.alpha != null && (e.absolute || evName === "deviceorientationabsolute")) show(360 - e.alpha);
        };
        window.addEventListener(evName, handler);
        $("#cSt").textContent = "Waiting for the compass sensor...";
        timer = setTimeout(function () { if (!got && $("#cSt")) $("#cSt").textContent = "No compass reading. This device or browser may not have a compass sensor. Use the sun, a shadow stick or the North Star (see Library)."; }, 3500);
      });
    });
    onLeave(function () { if (handler) window.removeEventListener(evName, handler); clearTimeout(timer); });
  };

  // Location -----------------------------------------------------------
  TOOL_FN.location = function (el) {
    el.innerHTML = '<p>Uses the phone\'s GPS. It works with no internet or cell signal; outdoors with a view of the sky it may take a minute.</p>' +
      '<button class="btn primary big wide" type="button" id="locGo">Find my location</button><p class="status" id="locSt"></p><div id="locOut"></div>' +
      (plan.address ? '<h3>Home address (from Our plan)</h3><p class="bigread" style="font-size:24px">' + esc(plan.address) + "</p>" : "");
    var watch = null;
    function stop() { if (watch != null && navigator.geolocation) navigator.geolocation.clearWatch(watch); watch = null; }
    function render(pos) {
      var c = pos.coords, f = L.formatCoords(c.latitude, c.longitude);
      var acc = Math.round(c.accuracy), alt = c.altitude;
      var text = "My location: " + f.decimal + " (" + f.dms + "). Accuracy about " + acc + " m.";
      $("#locOut").innerHTML = '<div class="card" style="background:var(--bg)"><p class="muted" style="margin:0">Read this to the dispatcher</p><p class="bigread" id="locBig">' + esc(f.decimal) + "</p>" +
        '<dl class="kv"><dt>Lat / Long</dt><dd>' + esc(f.dms) + "</dd><dt>Deg, min</dt><dd>" + esc(f.ddm) + "</dd><dt>Say</dt><dd>" + esc(f.spoken) + "</dd><dt>Accuracy</dt><dd>about " + acc + " m (" + Math.round(acc * 3.281) + " ft)" + (acc > 100 ? ". Go outside for a better fix." : "") + "</dd>" +
        (alt != null ? "<dt>Altitude</dt><dd>" + Math.round(alt) + " m (" + Math.round(alt * 3.281) + " ft)" + (c.altitudeAccuracy ? ", plus or minus " + Math.round(c.altitudeAccuracy) + " m" : "") + "</dd>" : "") +
        "<dt>Time</dt><dd>" + esc(new Date(pos.timestamp || Date.now()).toLocaleTimeString()) + "</dd></dl>" +
        '<div class="row"><button class="btn primary grow" type="button" id="locCopy">Copy</button><a class="btn grow" href="map.html">Open map</a></div></div>';
      $("#locCopy").addEventListener("click", function () { copyText(text); });
      $("#locSt").textContent = "Updating while this page is open.";
    }
    function fail(err) {
      var m = !navigator.geolocation ? "This browser cannot use location." :
        err.code === 1 ? "Location permission is off. Allow location for this site in your browser settings (iPhone: Settings > Privacy > Location Services > Safari Websites), then tap again." :
        err.code === 2 ? "No GPS fix yet. Go outside or near a window, away from tall buildings, and try again." :
        "Finding your location is taking a long time. Stay still outdoors and tap again.";
      $("#locSt").textContent = m;
    }
    $("#locGo").addEventListener("click", function () {
      if (!navigator.geolocation) { fail({}); return; }
      stop();
      $("#locSt").textContent = "Finding your location...";
      try { watch = navigator.geolocation.watchPosition(render, fail, { enableHighAccuracy: true, maximumAge: 0, timeout: 60000 }); }
      catch (e) { fail({ code: 2 }); }
    });
    onLeave(stop);
  };
  function copyText(text) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(ta);
      toast(ok ? "Copied." : "Could not copy. Press and hold the numbers to copy them.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast("Copied."); }, fallback);
    else fallback();
  }

  // CPR metronome ------------------------------------------------------
  function toolMetronome(el) {
    var BPM = 110, beatMs = 60000 / BPM;
    el.innerHTML = '<div class="card" style="text-align:center"><div class="cpr-circle" id="mC"><span class="n" id="mN">0</span><span class="l" id="mL">compressions</span></div>' +
      '<div class="swap" id="mSwap" hidden>Switch rescuers now</div>' +
      '<p class="bigread num" id="mT" style="font-size:26px">0:00</p>' +
      '<button class="btn danger big wide" type="button" id="mGo">Start CPR beat (110 a minute)</button>' +
      '<div class="row" style="margin-top:10px;justify-content:center"><label class="chk"><input type="checkbox" id="mSnd" checked /> Sound</label><label class="chk"><input type="checkbox" id="m30" /> Count to 30 (trained, with breaths)</label></div>' +
      '<p class="muted" style="text-align:left">Push hard and fast, about 2 inches deep for adults, on each beat. Let the chest come all the way up. Switch with another rescuer every 2 minutes.</p></div>';
    var running = false, t0 = 0, raf = 0, sched = 0, nextBeat = 0, beatNo = 0, lastSwap = 0, c = null;
    var circle = $("#mC", el), nEl = $("#mN", el), lEl = $("#mL", el), tEl = $("#mT", el), sw = $("#mSwap", el), go = $("#mGo", el);
    function flash() { circle.classList.add("beat"); setTimeout(function () { circle.classList.remove("beat"); }, 120); }
    function tick() {
      if (!running) return;
      var now = performance.now();
      while (now >= nextBeat) {
        beatNo++;
        nextBeat = t0 + beatNo * beatMs;
        flash();
        var thirty = $("#m30", el).checked;
        nEl.textContent = thirty ? (((beatNo - 1) % 30) + 1) : beatNo;
        lEl.textContent = thirty ? "of 30, then 2 breaths" : "compressions";
      }
      var el2 = now - t0;
      tEl.textContent = L.fmtClock(el2);
      var swaps = Math.floor(el2 / 120000);
      if (swaps > lastSwap) { lastSwap = swaps; vibrate([300, 150, 300]); if (c && $("#mSnd", el).checked) { click(c, c.currentTime + 0.01, 600, 0.3, 0.7); click(c, c.currentTime + 0.4, 600, 0.3, 0.7); } }
      sw.hidden = !(el2 >= 120000 && el2 % 120000 < 10000);
      raf = requestAnimationFrame(tick);
    }
    function schedAudio() {
      // Lookahead scheduler: queue clicks on the audio clock so the beat stays steady.
      if (!running || !c) return;
      var sndOn = $("#mSnd", el).checked;
      var ahead = c.currentTime + 0.12;
      while (aNext < ahead) { if (sndOn) click(c, aNext, 1200, 0.04, 0.7); aNext += beatMs / 1000; }
    }
    var aNext = 0;
    function start() {
      c = audio();
      running = true; t0 = performance.now(); beatNo = 0; nextBeat = t0; lastSwap = 0;
      if (c) { aNext = c.currentTime + 0.02; sched = setInterval(schedAudio, 25); schedAudio(); }
      keepAwake(true);
      go.textContent = "Stop"; go.classList.remove("danger");
      tick();
    }
    function stop() {
      running = false; cancelAnimationFrame(raf); clearInterval(sched); keepAwake(false);
      if (go) { go.textContent = "Start CPR beat (110 a minute)"; go.classList.add("danger"); }
      if (sw) sw.hidden = true;
    }
    go.addEventListener("click", function () { if (running) stop(); else start(); });
    onLeave(stop);
  }
  TOOL_FN.metronome = function (el) {
    el.classList.remove("card"); el.innerHTML = '<div class="embed"></div><div class="go"><a class="btn" href="#firstaid/cpr">CPR steps</a><a class="btn" href="#firstaid/aed">AED steps</a></div>';
    toolMetronome($(".embed", el));
  };

  // Bleach calculator --------------------------------------------------
  function toolBleach(el) {
    var st = prefs.bleach || { strength: "6", amount: 1, unit: "gal", cloudy: false };
    el.innerHTML = '<div class="card" style="background:var(--bg)"><h3 style="margin-top:0">Bleach calculator</h3>' +
      '<p class="muted" style="margin-top:0">Strength on the bottle label</p><div class="seg" data-k="strength"><button type="button" data-v="6">6%</button><button type="button" data-v="8.25">8.25%</button></div>' +
      '<div class="row" style="margin-top:12px"><label class="fld grow" style="margin:0"><span>How much water</span><input type="number" inputmode="decimal" min="0" step="any" id="bAmt" /></label>' +
      '<div class="seg grow" data-k="unit" style="align-self:flex-end"><button type="button" data-v="gal">Gallons</button><button type="button" data-v="L">Litres</button></div></div>' +
      '<p class="muted">Is the water clear or cloudy?</p><div class="seg" data-k="cloudy"><button type="button" data-v="0">Clear</button><button type="button" data-v="1">Cloudy</button></div>' +
      '<div id="bOut" aria-live="polite"></div>' +
      '<button class="btn primary big wide" type="button" id="bTimer">Start 30 minute timer</button></div>';
    var amt = $("#bAmt", el); amt.value = st.amount;
    function sync() {
      $$(".seg", el).forEach(function (seg) {
        var k = seg.dataset.k, v = k === "cloudy" ? (st.cloudy ? "1" : "0") : String(st[k]);
        $$("button", seg).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.v === v ? "true" : "false"); });
      });
      var r = L.bleachDose({ strength: st.strength, amount: st.amount, unit: st.unit, cloudy: st.cloudy });
      $("#bOut", el).innerHTML = r.ok
        ? '<p class="result-dose num">' + r.drops + " drop" + (r.drops === 1 ? "" : "s") + '</p><p style="margin-top:0">of ' + r.strength + "% unscented bleach for " + L.fmtNum(r.amount) + " " + (r.unit === "L" ? "litre" : "gallon") + (r.amount === 1 ? "" : "s") + " of " + (r.cloudy ? "cloudy (filtered)" : "clear") + " water" +
          (r.drops >= 20 ? ". About " + r.ml + " ml" + (r.teaspoons ? " (" + r.teaspoons + ")" : "") : "") + '.</p><p class="muted">Stir, then wait 30 minutes. A slight chlorine smell means it is ready. No smell? Add the same dose again and wait 15 more minutes.</p>'
        : '<p class="status">' + esc(r.error) + "</p>";
      prefs.bleach = st; savePrefs();
    }
    $$(".seg button", el).forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.parentNode.dataset.k;
        if (k === "cloudy") st.cloudy = b.dataset.v === "1"; else st[k] = b.dataset.v;
        sync();
      });
    });
    amt.addEventListener("input", function () { st.amount = parseFloat(amt.value); sync(); });
    $("#bTimer", el).addEventListener("click", function () { addTimer("Water treatment: smell check", 30 * 60000, 0); toast("30 minute timer started. See Tools > Timers."); });
    sync();
  }
  TOOL_FN.bleach = function (el) {
    el.classList.remove("card");
    el.innerHTML = '<div class="embed"></div><div class="tip">Filter cloudy water through a clean cloth first. Use only regular unscented bleach. Boiling for 1 minute is even better if you can.</div><div class="go"><a class="btn" href="#water/purify">More on safe water</a><a class="btn" href="#tools/timer">Timers</a></div>';
    toolBleach($(".embed", el));
  };

  // Morse --------------------------------------------------------------
  TOOL_FN.morse = function (el) {
    el.innerHTML = '<label class="fld"><span>Text</span><input type="text" id="mIn" value="SOS" autocomplete="off" /></label><p class="morse-out" id="mOut"></p>' +
      '<div class="blink" id="mBl" aria-hidden="true"></div>' +
      '<div class="row"><button class="btn primary big grow" type="button" id="mPlay">Play light and sound</button><button class="btn big grow" type="button" id="mStop">Stop</button></div>' +
      '<label class="chk"><input type="checkbox" id="mLoop" /> Repeat</label><p class="muted">Dot = short, dash = 3 times as long. Letters are separated by spaces, words by /.</p>';
    var inp = $("#mIn"), out = $("#mOut"), bl = $("#mBl"), tone = null, stopP = null;
    function upd() { out.textContent = L.toMorse(inp.value) || "(type letters or numbers)"; }
    function stop() { if (stopP) stopP(); stopP = null; if (tone) tone.stop(); tone = null; }
    inp.addEventListener("input", upd); upd();
    $("#mPlay").addEventListener("click", function () {
      stop();
      var code = L.toMorse(inp.value); if (!code) return;
      tone = makeTone(700, "sine", 0.6);
      var tl = L.morseTimeline(code).map(function (s) { return [s[0], s[1] * 160]; });
      stopP = runPattern(tl, function (on) { bl.classList.toggle("on", on); if (tone) { if (on) tone.on(); else tone.off(); } }, $("#mLoop").checked, 160 * 7);
    });
    $("#mStop").addEventListener("click", stop);
    onLeave(stop);
  };

  // Timers -------------------------------------------------------------
  // Stored as end timestamps so they survive the page closing and reopening.
  prefs.timers = Array.isArray(prefs.timers) ? prefs.timers.filter(function (t) { return t && typeof t.end === "number"; }) : [];
  var alarmEl = null;
  function addTimer(label, ms, repeatMs) {
    prefs.timers.push({ id: String(Date.now()) + Math.floor(Math.random() * 1000), label: label, end: Date.now() + ms, len: ms, repeat: repeatMs || 0 });
    savePrefs(); renderTimers();
  }
  function timerTick() {
    var now = Date.now(), fired = null;
    prefs.timers.forEach(function (t) { if (!t.fired && t.end <= now) { fired = t; t.fired = true; } });
    if (fired) {
      savePrefs();
      beep(4); vibrate([400, 200, 400, 200, 400]);
      showAlarm(fired);
      if (fired.repeat) { fired.fired = false; fired.end = now + fired.repeat; savePrefs(); }
    }
    renderTimers(true);
  }
  function showAlarm(t) {
    if (alarmEl) alarmEl.remove();
    alarmEl = document.createElement("div");
    alarmEl.className = "alarm"; alarmEl.setAttribute("role", "alert");
    alarmEl.innerHTML = "<span>Time is up: " + esc(t.label) + '</span><button class="btn" type="button">OK</button>';
    $("button", alarmEl).addEventListener("click", function () { alarmEl.remove(); alarmEl = null; });
    document.body.appendChild(alarmEl);
  }
  setInterval(timerTick, 1000);
  function renderTimers(quiet) {
    var box = $("#timerList"); if (!box) return;
    if (quiet) {
      prefs.timers.forEach(function (t) { var e = $('[data-left="' + t.id + '"]'); if (e) e.textContent = t.end > Date.now() ? L.fmtClock(t.end - Date.now()) : "Done"; });
      if ($$("[data-left]").length === prefs.timers.length) return;
    }
    box.innerHTML = prefs.timers.length ? prefs.timers.map(function (t) {
      var left = t.end - Date.now();
      return '<div class="trow' + (left <= 0 ? " done" : "") + '"><span class="tname">' + esc(t.label) + (t.repeat ? ' <small class="muted">(every ' + Math.round(t.repeat / 3600000 * 10) / 10 + " h)</small>" : "") + '</span><span class="tleft" data-left="' + t.id + '">' + (left > 0 ? L.fmtClock(left) : "Done") + '</span><button class="btn small" type="button" data-del="' + t.id + '">Remove</button></div>';
    }).join("") : '<p class="muted">No timers running.</p>';
    $$("[data-del]", box).forEach(function (b) { b.addEventListener("click", function () { prefs.timers = prefs.timers.filter(function (t) { return t.id !== b.dataset.del; }); savePrefs(); renderTimers(); }); });
  }
  TOOL_FN.timer = function (el) {
    el.innerHTML = '<h3 style="margin-top:0">Start a timer</h3><div class="row">' +
      '<button class="btn primary grow" type="button" data-t="30" data-l="Water treatment: smell check">Water 30 min</button>' +
      '<button class="btn grow" type="button" data-t="15" data-l="Bleach recheck">Bleach recheck 15 min</button>' +
      '<button class="btn grow" type="button" data-t="2" data-l="CPR: switch rescuers">CPR swap 2 min</button></div>' +
      '<div class="row" style="margin-top:10px"><label class="fld grow"><span>Label</span><input type="text" id="tLab" placeholder="Timer" /></label><label class="fld" style="width:120px"><span>Minutes</span><input type="number" id="tMin" inputmode="decimal" min="0.1" step="any" value="10" /></label></div>' +
      '<button class="btn wide" type="button" id="tAdd">Start custom timer</button>' +
      '<h3>Medication reminder</h3><div class="row"><label class="fld grow"><span>Medicine and who</span><input type="text" id="rLab" placeholder="e.g. Amoxicillin, Sam" /></label><label class="fld" style="width:120px"><span>Every hours</span><input type="number" id="rHrs" inputmode="decimal" min="0.5" step="any" value="8" /></label></div>' +
      '<button class="btn wide" type="button" id="rAdd">Start repeating reminder</button>' +
      '<p class="muted">Keep this page open: phones may not ring for a web page when the screen is locked. For important medicines, also set an alarm in the phone\'s Clock app.</p>' +
      '<h3>Running</h3><div class="timers" id="timerList"></div>' +
      '<h3>Stopwatch</h3><p class="bigread xl num" id="swT">0:00</p><div class="row"><button class="btn primary grow" type="button" id="swGo">Start</button><button class="btn grow" type="button" id="swR">Reset</button></div>';
    $$("[data-t]", el).forEach(function (b) { b.addEventListener("click", function () { addTimer(b.dataset.l, parseFloat(b.dataset.t) * 60000, 0); }); });
    $("#tAdd").addEventListener("click", function () { var m = parseFloat($("#tMin").value); if (!(m > 0)) return toast("Enter minutes."); addTimer($("#tLab").value.trim() || "Timer", m * 60000, 0); });
    $("#rAdd").addEventListener("click", function () { var h = parseFloat($("#rHrs").value); if (!(h > 0)) return toast("Enter hours."); var l = $("#rLab").value.trim() || "Medication"; addTimer(l, h * 3600000, h * 3600000); });
    renderTimers();
    var sw = prefs.sw || { start: 0, acc: 0 }, swI = 0;
    function swShow() { var t = sw.acc + (sw.start ? Date.now() - sw.start : 0); var e = $("#swT"); if (e) e.textContent = L.fmtClock(t); $("#swGo").textContent = sw.start ? "Pause" : "Start"; }
    $("#swGo").addEventListener("click", function () { if (sw.start) { sw.acc += Date.now() - sw.start; sw.start = 0; } else sw.start = Date.now(); prefs.sw = sw; savePrefs(); swShow(); });
    $("#swR").addEventListener("click", function () { sw = { start: 0, acc: 0 }; prefs.sw = sw; savePrefs(); swShow(); });
    swI = setInterval(swShow, 250); swShow();
    onLeave(function () { clearInterval(swI); });
  };

  // Level --------------------------------------------------------------
  TOOL_FN.level = function (el) {
    el.innerHTML = '<button class="btn primary big wide" type="button" id="lvGo">Start level</button><div class="levelbox"><div class="bubble" id="lvB"></div></div><p class="bigread" style="text-align:center" id="lvT">--</p><p class="status" id="lvS" style="text-align:center">Lay the phone on the surface, screen up.</p>';
    var handler = null, got = false, timer = 0;
    $("#lvGo").addEventListener("click", function () {
      orientationPermission().then(function (ok) {
        if (!ok) { $("#lvS").textContent = "Motion sensors are not available or not allowed on this device."; return; }
        handler = function (e) {
          if (e.beta == null) return;
          got = true;
          var x = Math.max(-45, Math.min(45, e.gamma || 0)), y = Math.max(-45, Math.min(45, e.beta || 0));
          var b = $("#lvB"); if (!b) return;
          b.style.transform = "translate(" + (x / 45 * 110) + "px," + (y / 45 * 110) + "px)";
          var flat = Math.abs(x) < 1 && Math.abs(y) < 1;
          b.classList.toggle("flat", flat);
          $("#lvT").textContent = flat ? "Level" : "Tilt " + Math.abs(y).toFixed(1) + "° front/back, " + Math.abs(x).toFixed(1) + "° side";
        };
        window.addEventListener("deviceorientation", handler);
        timer = setTimeout(function () { if (!got && $("#lvS")) $("#lvS").textContent = "No tilt sensor reading on this device."; }, 3500);
      });
    });
    onLeave(function () { if (handler) window.removeEventListener("deviceorientation", handler); clearTimeout(timer); });
  };

  // Battery ------------------------------------------------------------
  TOOL_FN.battery = function (el) {
    el.innerHTML = '<div id="batOut"><p class="status">Checking battery...</p></div><h3>Make the battery last</h3><ul class="list">' +
      "<li>Turn on Low Power Mode (iPhone) or Battery Saver (Android).</li><li>Turn screen brightness down and use Night mode here (dark screens save power on most phones).</li>" +
      "<li>Turn on Airplane mode when you do not need the phone. Searching for a signal drains the battery fast.</li><li>Close apps and turn off Bluetooth, Wi-Fi and location when not needed.</li>" +
      "<li>Text instead of calling. Check messages at set times, for example on the hour.</li><li>Charge from a car (engine running, outdoors) or a power bank. Keep the phone warm in cold weather.</li></ul>";
    var bat = null, upd = null;
    if (navigator.getBattery) {
      navigator.getBattery().then(function (b) {
        bat = b;
        upd = function () {
          var o = $("#batOut"); if (!o) return;
          var mins = b.charging ? b.chargingTime : b.dischargingTime;
          o.innerHTML = '<p class="bigread xl num">' + Math.round(b.level * 100) + '%</p><p class="status">' + (b.charging ? "Charging" : "On battery") + (isFinite(mins) && mins > 0 ? ", about " + Math.round(mins / 60) + " minutes " + (b.charging ? "to full" : "left") : "") + ".</p>";
        };
        upd(); b.addEventListener("levelchange", upd); b.addEventListener("chargingchange", upd);
      }).catch(function () { $("#batOut").innerHTML = '<p class="status">This browser does not share the battery level. Check the status bar at the top of the screen.</p>'; });
    } else {
      $("#batOut").innerHTML = '<p class="status">This browser does not share the battery level (iPhone Safari does not). Check the status bar at the top of the screen.</p>';
    }
    onLeave(function () { if (bat && upd) { bat.removeEventListener("levelchange", upd); bat.removeEventListener("chargingchange", upd); } });
  };

  // Units --------------------------------------------------------------
  TOOL_FN.units = function (el) {
    var cats = Object.keys(L.UNITS);
    var st = prefs.units || { cat: "volume", from: "gal", to: "L", v: 1 };
    el.innerHTML = '<div class="seg" id="uCat">' + cats.map(function (c) { return '<button type="button" data-c="' + c + '">' + c.charAt(0).toUpperCase() + c.slice(1) + "</button>"; }).join("") + "</div>" +
      '<label class="fld"><span>Value</span><input type="number" inputmode="decimal" step="any" id="uV" /></label>' +
      '<div class="grid2"><label class="fld"><span>From</span><select id="uF"></select></label><label class="fld"><span>To</span><select id="uT"></select></label></div>' +
      '<button class="btn small" type="button" id="uSw">Swap</button><p class="bigread num" id="uOut" aria-live="polite"></p>' +
      '<div class="tip">Water treatment: 1 teaspoon is about 5 ml or about 100 drops. 20 drops is about 1 ml. 1 gallon is about 3.8 litres.</div>';
    function fill() {
      var u = L.UNITS[st.cat], keys = Object.keys(u);
      if (keys.indexOf(st.from) < 0) st.from = keys[0];
      if (keys.indexOf(st.to) < 0) st.to = keys[1];
      ["#uF", "#uT"].forEach(function (s, i) { $(s).innerHTML = keys.map(function (k) { return '<option value="' + k + '"' + ((i ? st.to : st.from) === k ? " selected" : "") + ">" + esc(u[k]) + "</option>"; }).join(""); });
      $$("#uCat button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.c === st.cat ? "true" : "false"); });
      calc();
    }
    function calc() {
      var r = L.convert(st.v, st.cat, st.from, st.to);
      $("#uOut").textContent = isFinite(r) ? L.fmtNum(st.v) + " " + L.UNITS[st.cat][st.from] + " = " + L.fmtNum(r) + " " + L.UNITS[st.cat][st.to] : "Enter a number.";
      prefs.units = st; savePrefs();
    }
    $("#uV").value = st.v;
    $$("#uCat button").forEach(function (b) { b.addEventListener("click", function () { st.cat = b.dataset.c; st.from = ""; st.to = ""; if (st.cat === "temperature") { st.from = "F"; st.to = "C"; } fill(); }); });
    $("#uV").addEventListener("input", function () { st.v = parseFloat($("#uV").value); calc(); });
    $("#uF").addEventListener("change", function () { st.from = $("#uF").value; calc(); });
    $("#uT").addEventListener("change", function () { st.to = $("#uT").value; calc(); });
    $("#uSw").addEventListener("click", function () { var t = st.from; st.from = st.to; st.to = t; fill(); });
    fill();
  };

  function toolPhrases(el) {
    el.innerHTML = '<div class="card" style="background:var(--bg)">' + C.PHRASES.map(function (p) {
      return '<div class="phr"><div class="en">' + esc(p.en) + '</div><div class="es" lang="es">' + esc(p.es) + '</div><div class="say">' + esc(p.say) + "</div></div>";
    }).join("") + "</div>";
  }

  // ------------------------------------------------------------ plan
  function fld(label, path, val, type, ph) {
    return '<label class="fld"><span>' + esc(label) + '</span><input type="' + (type || "text") + '" data-p="' + esc(path) + '" value="' + esc(val) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ' autocomplete="off" /></label>';
  }
  function area(label, path, val, ph) {
    return '<label class="fld"><span>' + esc(label) + '</span><textarea data-p="' + esc(path) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : "") + ">" + esc(val) + "</textarea></label>";
  }
  function planPage() {
    var p = plan;
    var html = '<h1>Our plan</h1><div class="privacy"><b>Private:</b> everything here is saved only on this phone. It is never sent anywhere. Use Export to copy it to another phone, and Print for a paper copy for the kit.</div>' +
      '<div class="row" style="margin-bottom:14px"><button class="btn primary grow" type="button" id="pPrint">Print</button><button class="btn grow" type="button" id="pExport">Export file</button><label class="btn grow" for="pImport">Import file</label><input type="file" id="pImport" accept="application/json,.json" hidden /></div>';
    html += '<section class="card"><h2>Home</h2>' + fld("Home address (to read to 911)", "address", p.address, "text", "Street, El Segundo, CA") + "</section>";
    html += '<section class="card"><h2>Household</h2><div id="members">' + p.members.map(function (m, i) {
      return '<div class="member"><div class="mhead"><b>' + esc(m.name || "Person " + (i + 1)) + '</b><button class="btn small" type="button" data-rm="members" data-i="' + i + '">Remove</button></div><div class="grid2">' +
        fld("Name", "members." + i + ".name", m.name) + fld("Mobile phone", "members." + i + ".phone", m.phone, "tel") + fld("Birthday", "members." + i + ".birthday", m.birthday, "text", "MM/DD/YYYY") + fld("Blood type", "members." + i + ".blood", m.blood) +
        "</div>" + fld("Medications and doses", "members." + i + ".meds", m.meds) + fld("Allergies", "members." + i + ".allergies", m.allergies) + fld("Medical conditions", "members." + i + ".conditions", m.conditions) + fld("Doctor and phone", "members." + i + ".doctor", m.doctor) +
        '<label class="chk"><input type="checkbox" data-p="members.' + i + '.kid"' + (m.kid ? " checked" : "") + " /> Child (show a Help me card)</label></div>";
    }).join("") + '</div><button class="btn wide" type="button" data-add="members">Add person</button></section>';
    html += '<section class="card"><h2>Pets</h2>' + p.pets.map(function (m, i) {
      return '<div class="member"><div class="mhead"><b>' + esc(m.name || "Pet " + (i + 1)) + '</b><button class="btn small" type="button" data-rm="pets" data-i="' + i + '">Remove</button></div><div class="grid2">' +
        fld("Name", "pets." + i + ".name", m.name) + fld("Kind", "pets." + i + ".kind", m.kind, "text", "Dog, cat...") + fld("Vet and phone", "pets." + i + ".vet", m.vet) + fld("Microchip number", "pets." + i + ".chip", m.chip) + "</div>" + fld("Medications", "pets." + i + ".meds", m.meds) + "</div>";
    }).join("") + '<button class="btn wide" type="button" data-add="pets">Add pet</button></section>';
    html += '<section class="card"><h2>Out-of-area contact</h2><p class="muted">Someone far away everyone texts after a disaster.</p><div class="grid2">' + fld("Name", "outName", p.outName) + fld("Phone", "outPhone", p.outPhone, "tel") + "</div>" + fld("Notes", "outNotes", p.outNotes) + "</section>";
    html += '<section class="card"><h2>Meeting places</h2>' + fld("Near the house (sudden emergency like fire)", "meetHome", p.meetHome, "text", "e.g. the big tree at the corner") + fld("In the neighborhood (if we cannot get home)", "meetHood", p.meetHood) + fld("Out of the neighborhood (if we must leave the area)", "meetOut", p.meetOut) + "</section>";
    html += '<section class="card"><h2>School and work</h2>' + area("School or daycare reunification (who picks up, where, release rules)", "school", p.school) + area("Work (how we get home, who goes where)", "work", p.work) + "</section>";
    html += '<section class="card"><h2>Where things are</h2>' + fld("Emergency kit", "kitWhere", p.kitWhere) + fld("Gas wrench", "wrenchWhere", p.wrenchWhere) + fld("Gas meter shutoff", "gasWhere", p.gasWhere) + fld("Water main shutoff", "waterWhere", p.waterWhere) + fld("Electric panel and main breaker", "electricWhere", p.electricWhere) + "</section>";
    html += '<section class="card"><h2>Insurance</h2>' + p.insurance.map(function (m, i) {
      return '<div class="member"><div class="mhead"><b>' + esc(m.kind || "Policy " + (i + 1)) + '</b><button class="btn small" type="button" data-rm="insurance" data-i="' + i + '">Remove</button></div><div class="grid2">' +
        fld("Type", "insurance." + i + ".kind", m.kind, "text", "Home, earthquake, car, health") + fld("Company", "insurance." + i + ".company", m.company) + fld("Policy number", "insurance." + i + ".policy", m.policy) + fld("Claims phone", "insurance." + i + ".phone", m.phone, "tel") + "</div></div>";
    }).join("") + '<button class="btn wide" type="button" data-add="insurance">Add policy</button></section>';
    html += '<section class="card"><h2>Important numbers</h2>' + p.numbers.map(function (n, i) {
      if (n.fixed) return '<div class="numrow"><span class="lbl">' + esc(n.label) + '</span><a class="tel" href="' + telHref(n.number) + '">' + esc(n.number) + "</a></div>";
      return '<div class="numrow"><input type="text" aria-label="Label" data-p="numbers.' + i + '.label" value="' + esc(n.label) + '" /><input type="tel" aria-label="Number" placeholder="Number" data-p="numbers.' + i + '.number" value="' + esc(n.number) + '" /></div>';
    }).join("") + '<button class="btn wide" type="button" data-add="numbers" style="margin-top:8px">Add number</button></section>';
    html += '<section class="card"><h2>Notes</h2>' + area("Anything else", "notes", p.notes) + "</section>";
    html += '<button class="btn small" type="button" id="pClear">Erase plan from this phone</button>';
    view.innerHTML = html;

    $$("[data-p]", view).forEach(function (inp) {
      inp.addEventListener(inp.type === "checkbox" ? "change" : "input", function () {
        var path = inp.dataset.p.split("."), v = inp.type === "checkbox" ? inp.checked : inp.value;
        if (path.length === 1) plan[path[0]] = v; else plan[path[0]][+path[1]][path[2]] = v;
        savePlanSoon();
      });
    });
    function rerender() { var y = window.scrollY; store(KEYS.plan, plan); planPage(); window.scrollTo(0, y); }
    var blank = { members: { name: "", phone: "", birthday: "", blood: "", meds: "", allergies: "", conditions: "", doctor: "", kid: false }, pets: { name: "", kind: "", vet: "", chip: "", meds: "" }, insurance: { kind: "", company: "", policy: "", phone: "" }, numbers: { label: "", number: "", fixed: false } };
    $$("[data-add]", view).forEach(function (b) { b.addEventListener("click", function () { var k = b.dataset.add; plan[k].push(JSON.parse(JSON.stringify(blank[k]))); rerender(); }); });
    $$("[data-rm]", view).forEach(function (b) { b.addEventListener("click", function () { if (!confirm("Remove this entry?")) return; plan[b.dataset.rm].splice(+b.dataset.i, 1); rerender(); }); });
    $("#pPrint").addEventListener("click", function () { store(KEYS.plan, plan); buildPrint(); window.print(); });
    $("#pExport").addEventListener("click", function () {
      store(KEYS.plan, plan);
      download("ready-plan-" + today() + ".json", L.exportPlan(plan, checks, Date.now()), "application/json");
    });
    $("#pImport").addEventListener("change", function (e) {
      var file = e.target.files && e.target.files[0]; if (!file) return;
      var r = new FileReader();
      r.onload = function () {
        var res = L.importPlan(r.result);
        if (!res.ok) { toast(res.error); return; }
        if (!confirm("Replace the plan on this phone with the one in this file?")) return;
        plan = res.plan; checks = res.checks; store(KEYS.plan, plan); saveChecks(); planPage(); toast("Plan imported.");
      };
      r.onerror = function () { toast("Could not read that file."); };
      r.readAsText(file);
    });
    $("#pClear").addEventListener("click", function () {
      if (!confirm("Erase the whole plan from this phone? Export it first if you want a copy.")) return;
      plan = L.defaultPlan(); store(KEYS.plan, plan); planPage(); toast("Plan erased.");
    });
  }
  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: type });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      toast("Saved " + name + " to your downloads.");
    } catch (e) { toast("This browser cannot save files."); }
  }
  function buildPrint() {
    var p = plan, pp = document.getElementById("printPlan");
    pp.className = "printplan";
    function row(k, v) { return v ? "<tr><th>" + esc(k) + "</th><td>" + esc(v) + "</td></tr>" : ""; }
    var html = "<h1>READY: OUR FAMILY PLAN</h1><p class=\"pp-note\">Printed " + esc(new Date().toLocaleDateString()) + ". Emergency: 911. Keep a copy in each go bag.</p>";
    if (p.address) html += "<p><b>Home:</b> " + esc(p.address) + "</p>";
    if (p.members.length) html += "<section><h2>Household</h2><table><tr><th>Name</th><th>Phone</th><th>Birthday</th><th>Blood</th><th>Medications</th><th>Allergies</th><th>Conditions</th><th>Doctor</th></tr>" +
      p.members.map(function (m) { return "<tr><td>" + [m.name, m.phone, m.birthday, m.blood, m.meds, m.allergies, m.conditions, m.doctor].map(esc).join("</td><td>") + "</td></tr>"; }).join("") + "</table></section>";
    if (p.pets.length) html += "<section><h2>Pets</h2><table><tr><th>Name</th><th>Kind</th><th>Vet</th><th>Microchip</th><th>Medications</th></tr>" +
      p.pets.map(function (m) { return "<tr><td>" + [m.name, m.kind, m.vet, m.chip, m.meds].map(esc).join("</td><td>") + "</td></tr>"; }).join("") + "</table></section>";
    html += "<section><h2>Contacts and meeting places</h2><table>" + row("Out-of-area contact", [p.outName, p.outPhone, p.outNotes].filter(Boolean).join(", ")) + row("Meet near the house", p.meetHome) + row("Meet in the neighborhood", p.meetHood) + row("Meet out of the neighborhood", p.meetOut) + row("School", p.school) + row("Work", p.work) + "</table></section>";
    html += "<section><h2>Where things are</h2><table>" + row("Emergency kit", p.kitWhere) + row("Gas wrench", p.wrenchWhere) + row("Gas meter", p.gasWhere) + row("Water main", p.waterWhere) + row("Electric panel", p.electricWhere) + "</table></section>";
    if (p.insurance.length) html += "<section><h2>Insurance</h2><table><tr><th>Type</th><th>Company</th><th>Policy</th><th>Phone</th></tr>" + p.insurance.map(function (m) { return "<tr><td>" + [m.kind, m.company, m.policy, m.phone].map(esc).join("</td><td>") + "</td></tr>"; }).join("") + "</table></section>";
    html += "<section><h2>Important numbers</h2><table>" + p.numbers.filter(function (n) { return n.number; }).map(function (n) { return row(n.label, n.number); }).join("") + "</table></section>";
    if (p.notes) html += "<section><h2>Notes</h2><p>" + esc(p.notes).replace(/\n/g, "<br>") + "</p></section>";
    html += '<p class="pp-note">Gas: shut off only if you smell gas or hear hissing (quarter turn, crosswise to the pipe). Radio: KFI 640 AM, KNX 1070 AM. Text, do not call.</p>';
    pp.innerHTML = html;
  }
  window.addEventListener("beforeprint", function () { if (printHook) printHook(); else if (!document.getElementById("printPlan").innerHTML || document.getElementById("printPlan").className !== "printplan") buildPrint(); });

  // ------------------------------------------------------------ kits
  function household() {
    var h = checks.house || {};
    if (h.adults == null) {
      var kids = plan.members.filter(function (m) { return m.kid; }).length;
      var adults = plan.members.length - kids;
      h = { adults: adults || 2, kids: kids || (plan.members.length ? 0 : 2), smallPets: 0, largePets: 0 };
      plan.pets.forEach(function (pt) { if (/dog/i.test(pt.kind)) h.largePets++; else h.smallPets++; });
    }
    return h;
  }
  function kitsPage(sub) {
    var h = household();
    var s3 = L.supplies(h, 3), s14 = L.supplies(h, 14);
    var vals = { water3: s3.waterGallons, water14: s14.waterGallons, meals3: s3.meals, meals14: s14.meals, lights: s3.flashlights, masks: s3.masks };
    function fill(t) { return t.replace(/\{(\w+)\}/g, function (_, k) { return vals[k] != null ? vals[k] : ""; }); }
    var steps = [["adults", "Adults"], ["kids", "Children"], ["smallPets", "Cats, small dogs"], ["largePets", "Large dogs"]];
    var now = Date.now();
    var html = "<h1>Kits and checklists</h1><p class=\"intro\">" + esc(SEC.kits.intro) + '</p><section class="card"><h2>Our household</h2><div class="household">' +
      steps.map(function (s) { return '<div class="stepper"><span>' + s[1] + '</span><div><button type="button" data-st="' + s[0] + '" data-d="-1" aria-label="Fewer ' + s[1] + '">−</button><output>' + (h[s[0]] || 0) + '</output><button type="button" data-st="' + s[0] + '" data-d="1" aria-label="More ' + s[1] + '">+</button></div></div>'; }).join("") +
      '</div><div class="totals"><b>3 days:</b> ' + s3.waterGallons + " gallons of water (about " + s3.cases24 + " cases of 24 half-litre bottles), " + s3.meals + " meals.<br><b>2 weeks:</b> " + s14.waterGallons + " gallons of water, " + s14.meals + " meals" + (s3.petFoodDays ? ", plus 2 weeks of pet food" : "") + ".</div></section>";
    html += C.KITS.map(function (k) {
      var done = k.items.filter(function (it) { return checks.items[it.id]; }).length;
      var last = checks.dates[k.id], age = last ? L.daysBetween(last, now) : null;
      var badge = !last ? "" : age > 182 ? '<span class="badge due">Rotate</span>' : '<span class="badge ok">OK</span>';
      return '<details class="art" id="a-' + k.id + '"' + (sub === k.id ? " open" : "") + "><summary>" + esc(k.title) + ' <small class="muted" style="font-weight:500">' + done + "/" + k.items.length + "</small>" + badge + '</summary><div class="body"><p class="muted">' + esc(k.intro) + "</p>" +
        checklist(k.id, k.items, fill) +
        '<div class="row" style="margin-top:10px"><span class="grow muted">' + (last ? "Last checked " + esc(last) + (age > 182 ? ". Time to rotate water, food and batteries." : ".") : "Not checked yet.") + '</span><button class="btn small primary" type="button" data-date="' + k.id + '">Checked today</button></div></div></details>';
    }).join("");
    html += '<section class="card"><h2>Reminders</h2><p>Add yearly and monthly reminders to your phone calendar: rotate water every 6 months, check batteries and flashlights when the clocks change, replace kit food yearly, test smoke and CO alarms monthly.</p><button class="btn primary wide" type="button" id="ics">Download calendar reminders (.ics)</button></section>';
    view.innerHTML = html;
    wireChecks(view);
    $$("[data-st]", view).forEach(function (b) { b.addEventListener("click", function () { var hh = household(); hh[b.dataset.st] = Math.max(0, Math.min(30, (hh[b.dataset.st] || 0) + (+b.dataset.d))); checks.house = hh; saveChecks(); var y = window.scrollY; var open = $$("details[open]", view).map(function (d) { return d.id.slice(2); }); kitsPage(open[0] || ""); window.scrollTo(0, y); }); });
    $$("[data-date]", view).forEach(function (b) { b.addEventListener("click", function () { checks.dates[b.dataset.date] = today(); saveChecks(); var y = window.scrollY; kitsPage(b.dataset.date); window.scrollTo(0, y); toast("Marked as checked today."); }); });
    $("#ics").addEventListener("click", function () { download("ready-reminders.ics", L.makeIcs(new Date()), "text/calendar"); });
    if (sub) { var t = document.getElementById("a-" + sub); if (t) setTimeout(function () { t.scrollIntoView({ block: "start" }); window.scrollBy(0, -64); }, 0); }
  }

  // ------------------------------------------------------------ kids
  var KIDS_SVG = '<svg class="kids-art" viewBox="0 0 400 240" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="A child safe under a strong table, holding on, while a lamp sways">' +
    '<rect x="0" y="0" width="400" height="240" rx="18" fill="var(--blue-soft)"/>' +
    '<rect x="0" y="196" width="400" height="44" fill="var(--gold-soft)"/>' +
    '<rect x="38" y="40" width="80" height="62" rx="6" fill="var(--card)" stroke="var(--ink)" stroke-width="3"/><line x1="78" y1="40" x2="78" y2="102" stroke="var(--ink)" stroke-width="3"/>' +
    '<path d="M300 20 L300 60" stroke="var(--ink)" stroke-width="3"/><path d="M282 60 L318 60 L308 80 L292 80 Z" fill="var(--gold)" stroke="var(--ink)" stroke-width="3"/>' +
    '<path d="M270 70 q-8 6 0 12 M330 70 q8 6 0 12" stroke="var(--ink)" stroke-width="2.5" fill="none"/>' +
    '<rect x="130" y="112" width="200" height="14" rx="4" fill="var(--green)"/><rect x="142" y="126" width="12" height="70" fill="var(--green)"/><rect x="306" y="126" width="12" height="70" fill="var(--green)"/>' +
    '<ellipse cx="228" cy="186" rx="44" ry="12" fill="var(--clay)" opacity="0.35"/>' +
    '<path d="M196 190 q8 -34 40 -34 q30 0 34 34 z" fill="var(--clay)"/>' +
    '<circle cx="210" cy="152" r="18" fill="#E8B48A" stroke="var(--ink)" stroke-width="2.5"/>' +
    '<path d="M193 146 q17 -22 36 -4" stroke="var(--ink)" stroke-width="5" fill="none" stroke-linecap="round"/>' +
    '<circle cx="204" cy="152" r="2.5" fill="var(--ink)"/><circle cx="216" cy="152" r="2.5" fill="var(--ink)"/><path d="M204 160 q6 4 12 0" stroke="var(--ink)" stroke-width="2" fill="none"/>' +
    '<path d="M222 140 q16 -6 24 -16" stroke="#E8B48A" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M246 124 L246 128" stroke="var(--green)" stroke-width="10"/>' +
    '<text x="200" y="226" text-anchor="middle" font-family="Jost, sans-serif" font-size="20" font-weight="600" fill="var(--ink)">Drop. Cover. Hold on.</text></svg>';
  function kidsPage(sub) {
    var kids = plan.members.filter(function (m) { return m.kid; });
    if (!kids.length) kids = plan.members.slice();
    var sel = Math.min(prefs.kid || 0, Math.max(0, kids.length - 1));
    var html = "<h1>Kids</h1><p class=\"intro\">" + esc(SEC.kids.intro) + "</p>" + KIDS_SVG +
      C.KIDS.story.map(function (s) { return '<section class="card kidstory"><h2>' + esc(s.h) + "</h2><p>" + md(s.p) + "</p></section>"; }).join("") +
      '<section class="card" id="a-breathe"><h2>Breathing square</h2><p>Follow the dot around the square. Breathe in for 4, hold for 4, breathe out for 4, hold for 4.</p><div id="kBreathe"></div></section>' +
      '<section class="card" id="a-help"><h2>Help me card</h2>';
    if (!plan.members.length) html += '<p>Add your family in <a href="#plan">Our plan</a> (mark children as Child) and a Help me card will appear here, with names and phone numbers a helper can call.</p>';
    else {
      if (kids.length > 1) html += '<div class="seg" id="kidSel" style="margin-bottom:12px">' + kids.map(function (k, i) { return '<button type="button" data-k="' + i + '" aria-pressed="' + (i === sel) + '">' + esc(k.name || "Child " + (i + 1)) + "</button>"; }).join("") + "</div>";
      var k = kids[sel], grown = plan.members.filter(function (m) { return m !== k && !m.kid; });
      html += '<div class="helpcard"><div class="hc-t">Help me</div><div class="hc-name">My name is ' + esc(k.name || "...") + "</div>" +
        grown.map(function (g) { return '<div class="hc-row">' + esc(g.name || "Grown-up") + (g.phone ? ': <a href="' + telHref(g.phone) + '">' + esc(g.phone) + "</a>" : "") + "</div>"; }).join("") +
        (plan.outPhone ? '<div class="hc-row">Family friend: ' + esc(plan.outName) + ' <a href="' + telHref(plan.outPhone) + '">' + esc(plan.outPhone) + "</a></div>" : "") +
        (plan.address ? '<div class="hc-row">I live at ' + esc(plan.address) + "</div>" : "") +
        (k.allergies ? '<div class="hc-row"><b>Allergies:</b> ' + esc(k.allergies) + "</div>" : "") +
        (k.conditions ? '<div class="hc-row"><b>Medical:</b> ' + esc(k.conditions) + "</div>" : "") +
        (k.meds ? '<div class="hc-row"><b>Medicine:</b> ' + esc(k.meds) + "</div>" : "") +
        (plan.meetHood ? '<div class="hc-row">Our meeting place: ' + esc(plan.meetHood) + "</div>" : "") + "</div>";
    }
    html += "</section>";
    view.innerHTML = html;
    $$("#kidSel button").forEach(function (b) { b.addEventListener("click", function () { prefs.kid = +b.dataset.k; savePrefs(); kidsPage("help"); }); });
    mountBreathing($("#kBreathe"));
    if (sub) { var t = document.getElementById("a-" + sub); if (t) setTimeout(function () { t.scrollIntoView({ block: "start" }); window.scrollBy(0, -64); }, 0); }
  }

  // Box breathing square (Kids and the adult Calm kit share it).
  function mountBreathing(el) {
    el.innerHTML = '<div class="breathe"><div class="bsq"><div class="bdot"></div></div><div class="bphase" aria-live="polite">Ready?</div><div class="bcount num">4</div><button class="btn primary big" type="button">Start</button></div>';
    var sq = $(".bsq", el), ph = $(".bphase", el), ct = $(".bcount", el), go = $("button", el);
    var bI = 0, run = false, sec = 0;
    var PH = ["Breathe in", "Hold", "Breathe out", "Hold"];
    function stopB() { clearInterval(bI); run = false; sq.classList.remove("run"); go.textContent = "Start"; }
    function showB() { ph.textContent = PH[Math.floor(sec / 4) % 4]; ct.textContent = (sec % 4) + 1; }
    go.addEventListener("click", function () {
      if (run) return stopB();
      run = true; sec = 0; sq.classList.remove("run"); void sq.offsetWidth; sq.classList.add("run");
      go.textContent = "Stop"; showB();
      bI = setInterval(function () { sec++; showB(); }, 1000);
    });
    onLeave(stopB);
  }

  // ------------------------------------------------------------ extras (extras.js)
  var X = window.ReadyExtras ? window.ReadyExtras({
    C: C, L: L, view: view, esc: esc, md: md, $: $, $$: $$, toast: toast, load: load, store: store,
    download: download, copyText: copyText, renderBlocks: renderBlocks, mountEmbeds: mountEmbeds, onLeave: onLeave,
    getPlan: function () { return plan; }, household: household, today: today, telHref: telHref, vibrate: vibrate, beep: beep,
    keepAwake: keepAwake, mountBreathing: mountBreathing, printEl: document.getElementById("printPlan"),
    setPrint: function (fn) { printHook = fn; },
  }) : null;

  route();
})();
