// Ready Ask: the page. Quick answers search the guide on any phone. AI answers
// run a small language model on this phone's graphics chip with WebLLM
// (vendored in llm/), grounded in the guide's own cards. Nothing leaves the phone.
(function () {
  "use strict";
  var C = window.ReadyContent, L = window.ReadyLogic, A = window.ReadyAsk;
  var KEY = "kz.ready.ask.v1", PREFS = "kz.ready.prefs.v1", CHAT = "kz.ready.ask.chat.v1";
  var params = new URLSearchParams(location.search);
  var FAKE = params.get("fake") === "1"; // test hook: a stand-in engine that streams a canned reply
  var index = L.buildIndex(C);
  var $ = function (s) { return document.querySelector(s); };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function md(s) { return esc(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"); }
  function readJson(store, k, d) { try { var v = JSON.parse(store.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
  function writeJson(store, k, v) { try { if (v == null) store.removeItem(k); else store.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // ------------------------------------------------------------ night mode
  var nightBtn = $("#nightBtn");
  function isNight() { return document.documentElement.getAttribute("data-theme") === "night"; }
  function showNight() {
    nightBtn.setAttribute("aria-pressed", isNight() ? "true" : "false");
    nightBtn.textContent = isNight() ? "Day mode" : "Night mode";
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", isNight() ? "#000000" : "#F3EDE3");
  }
  nightBtn.addEventListener("click", function () {
    var p = readJson(localStorage, PREFS, {}); if (!p || typeof p !== "object") p = {};
    p.night = !isNight(); writeJson(localStorage, PREFS, p);
    if (p.night) document.documentElement.setAttribute("data-theme", "night"); else document.documentElement.removeAttribute("data-theme");
    showNight();
  });
  showNight();

  // ------------------------------------------------------------ state
  var st = {
    gpu: null,        // { ok, f16, why }
    phase: "check",   // check | nogpu | idle | downloading | ready | error
    saved: readJson(localStorage, KEY, null), // { model, name, tier, sizeMB, at } or { partial }
    lib: null, engine: null, worker: null, loadedId: null, gen: 0,
    progress: 0, progressText: "", error: "", tier: "small",
    mode: "guide", busy: false, stopReq: false, quotaMB: 0,
    chat: readJson(sessionStorage, CHAT, []),
  };
  if (!Array.isArray(st.chat)) st.chat = [];
  function saveState() { writeJson(localStorage, KEY, st.saved); }
  function saveChat() { writeJson(sessionStorage, CHAT, st.chat.slice(-30)); }
  function downloaded() { return !!(st.saved && st.saved.model && st.saved.at); }

  // ------------------------------------------------------------ library and engine
  function getLib() {
    if (st.lib) return Promise.resolve(st.lib);
    var p = FAKE ? Promise.resolve(fakeLib()) : import("./llm/web-llm.js");
    return p.then(function (m) { st.lib = m; return m; });
  }
  function appConfig(lib) {
    var c = {}; for (var k in lib.prebuiltAppConfig) c[k] = lib.prebuiltAppConfig[k];
    // IndexedDB, not Cache Storage: the site's service worker clears unknown caches when it updates.
    c.cacheBackend = "indexeddb";
    return c;
  }
  function modelFor(lib, tier) { return A.chooseModel(lib.prebuiltAppConfig.model_list, { tier: tier, f16: !!(st.gpu && st.gpu.f16) }); }

  function unloadEngine() {
    var e = st.engine, w = st.worker;
    st.engine = null; st.worker = null; st.loadedId = null;
    var p = e && e.unload ? Promise.resolve(e.unload()).catch(function () {}) : Promise.resolve();
    return p.then(function () { if (w) try { w.terminate(); } catch (x) {} });
  }

  function loadEngine(modelId, onProgress) {
    if (st.engine && st.loadedId === modelId) return Promise.resolve(st.engine);
    var gen = ++st.gen;
    return unloadEngine().then(getLib).then(function (lib) {
      var cfg = { appConfig: appConfig(lib), initProgressCallback: function (r) { if (gen === st.gen) onProgress(r); } };
      var worker = null;
      if (!FAKE && typeof Worker === "function") {
        try { worker = new Worker(new URL("llm/worker.js", document.baseURI), { type: "module" }); } catch (e) { worker = null; }
      }
      st.worker = worker;
      var p = worker ? lib.CreateWebWorkerMLCEngine(worker, modelId, cfg) : lib.CreateMLCEngine(modelId, cfg);
      return p.then(function (engine) {
        if (gen !== st.gen) { try { engine.unload(); } catch (e) {} throw new Error("cancelled"); }
        st.engine = engine; st.loadedId = modelId;
        return engine;
      });
    });
  }

  // ------------------------------------------------------------ WebGPU check
  function detectGpu() {
    if (FAKE) return Promise.resolve({ ok: true, f16: true });
    if (!window.isSecureContext) return Promise.resolve({ ok: false, why: "insecure" });
    if (!navigator.gpu) return Promise.resolve({ ok: false, why: "nogpu" });
    return navigator.gpu.requestAdapter().then(function (ad) {
      if (!ad) return { ok: false, why: "noadapter" };
      return { ok: true, f16: !!(ad.features && ad.features.has("shader-f16")) };
    }).catch(function () { return { ok: false, why: "error" }; });
  }

  // ------------------------------------------------------------ setup panel
  var setup = $("#setup"), setupBox = $("#setupBox"), setupSum = $("#setupSum");
  function fmtDate(iso) { try { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); } catch (e) { return ""; } }

  function renderSetup() {
    var h = "";
    if (st.phase === "check") h = '<p class="muted">Checking this phone\'s graphics chip...</p>';
    else if (st.phase === "nogpu") {
      setupSum.textContent = "AI on this phone: not available";
      h = '<p class="nogpu"><b>This browser cannot run the AI.</b> It needs WebGPU, which uses the phone\'s graphics chip. ' +
        "On iPhone: update to iOS 26 or newer and use Safari. On Android or a computer: use a recent Chrome.</p>" +
        "<p><b>Quick answers from the guide work right now</b>, with no internet, on every phone.</p>";
    } else if (st.phase === "idle" || st.phase === "error") {
      setupSum.textContent = "AI on this phone: set up";
      var lib = st.lib, small = lib ? modelFor(lib, "small") : null, big = lib ? modelFor(lib, "big") : null;
      var sSize = small ? small.sizeMB : A.MODELS.small.sizes["Qwen2.5-0.5B-Instruct"], bSize = big ? big.sizeMB : A.MODELS.big.sizes["Qwen2.5-1.5B-Instruct"];
      var size = st.tier === "big" ? bSize : sSize;
      h = '<p class="lead">Download once on Wi-Fi (about <b>' + esc(A.formatSize(size)) + "</b>). After that it works with no internet, on this phone only.</p>" +
        "<p class=\"muted\">Uses the phone's graphics chip; needs iOS 26 or newer, or a recent Chrome. Your questions never leave the phone.</p>" +
        '<div class="pick" role="radiogroup" aria-label="Which AI">' +
        '<label><input type="radio" name="tier" value="small"' + (st.tier !== "big" ? " checked" : "") + " /><span><b>Smaller and quicker (about " + esc(A.formatSize(sSize)) + ")</b><small>" + esc(small ? small.name : "Qwen2.5 0.5B") + ". Recommended. Fits most phones.</small></span></label>" +
        '<label><input type="radio" name="tier" value="big"' + (st.tier === "big" ? " checked" : "") + " /><span><b>Better answers, bigger download (about " + esc(A.formatSize(bSize)) + ")</b><small>" + esc(big ? big.name : "Qwen2.5 1.5B") + ". Slower. Needs a newer phone (iPhone 15 Pro or later works best).</small></span></label>" +
        "</div>" +
        (st.quotaMB && st.quotaMB < size * 1.2 ? '<p class="nogpu">This browser may not have room: about ' + esc(A.formatSize(st.quotaMB)) + " free for websites.</p>" : "") +
        (st.phase === "error" ? '<p class="err" role="alert">' + esc(st.error) + "</p>" : "") +
        (st.saved && st.saved.partial ? '<p class="muted">A download was stopped part way. Download again to continue where it left off.</p>' : "") +
        '<div class="row"><button class="btn primary grow" type="button" id="dlBtn">Download (' + esc(A.formatSize(size)) + ")</button>" +
        (st.saved && st.saved.partial ? '<button class="btn small" type="button" id="rmPartial">Remove part download</button>' : "") + "</div>";
    } else if (st.phase === "downloading") {
      setupSum.textContent = "AI on this phone: downloading";
      var pct = Math.max(0, Math.min(100, Math.round(st.progress * 100)));
      h = "<p class=\"lead\">Downloading. Keep this page open and the phone on Wi-Fi and charging.</p>" +
        '<div class="prog" role="progressbar" aria-label="Download" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
        '<p class="progtxt" id="progTxt">' + pct + "%" + (st.progressText ? ". " + esc(st.progressText) : "") + "</p>" +
        '<button class="btn" type="button" id="cancelBtn">Cancel</button>';
    } else if (st.phase === "ready") {
      setupSum.textContent = "AI on this phone: ready";
      h = '<p class="okline">Downloaded on ' + esc(fmtDate(st.saved.at)) + ", " + esc(A.formatSize(st.saved.sizeMB)) + " (" + esc(st.saved.name || st.saved.model) + ").</p>" +
        "<p class=\"muted\">Works with no internet, on this phone only. The first answer after opening the page takes a little longer while the AI starts.</p>" +
        '<button class="btn small" type="button" id="delBtn">Delete model</button>';
    }
    setup.innerHTML = h;
    var dl = $("#dlBtn"); if (dl) dl.addEventListener("click", startDownload);
    var cb = $("#cancelBtn"); if (cb) cb.addEventListener("click", cancelDownload);
    var db = $("#delBtn"); if (db) db.addEventListener("click", deleteModel);
    var rp = $("#rmPartial"); if (rp) rp.addEventListener("click", deleteModel);
    Array.prototype.forEach.call(setup.querySelectorAll('input[name="tier"]'), function (r) {
      r.addEventListener("change", function () { st.tier = r.value; renderSetup(); var x = setup.querySelector('input[value="' + st.tier + '"]'); if (x) x.focus(); });
    });
    renderMode();
  }

  function onProgress(r) {
    st.progress = typeof r.progress === "number" ? r.progress : st.progress;
    st.progressText = String(r.text || "").replace(/https?:\/\/\S+/g, "").slice(0, 160);
    if (st.phase !== "downloading") return;
    var bar = setup.querySelector(".prog"), txt = $("#progTxt");
    if (!bar || !txt) return renderSetup();
    var pct = Math.max(0, Math.min(100, Math.round(st.progress * 100)));
    bar.setAttribute("aria-valuenow", pct); bar.firstChild.style.width = pct + "%";
    txt.textContent = pct + "%" + (st.progressText ? ". " + st.progressText : "");
  }

  function startDownload() {
    st.phase = "downloading"; st.progress = 0; st.progressText = "Getting ready"; st.error = "";
    renderSetup();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
    getLib().then(function (lib) {
      var m = modelFor(lib, st.tier);
      if (!m) throw new Error("No model in this version of the AI library fits a phone.");
      st.saved = { partial: m.id }; saveState();
      return loadEngine(m.id, onProgress).then(function () {
        st.saved = { model: m.id, name: m.name, tier: m.tier, sizeMB: m.sizeMB, at: new Date().toISOString() }; saveState();
        st.phase = "ready"; renderSetup(); setMode("ai"); setupBox.open = false;
        qEl.placeholder = "Saved on this phone. Ask anything...";
      });
    }).catch(function (e) {
      if (String(e && e.message) === "cancelled" || st.phase !== "downloading") return;
      st.phase = "error"; st.error = friendlyError(e); renderSetup();
    });
  }
  function cancelDownload() {
    st.gen++; // ignore the pending load
    var w = st.worker; st.worker = null;
    if (w) try { w.terminate(); } catch (e) {}
    if (st.engine) unloadEngine();
    st.phase = "idle"; renderSetup();
  }
  function deleteModel() {
    if (!window.confirm("Delete the AI from this phone? Quick answers from the guide keep working.")) return;
    var id = st.saved && (st.saved.model || st.saved.partial);
    st.gen++;
    unloadEngine().then(getLib).then(function (lib) {
      if (id && lib.deleteModelAllInfoInCache) return lib.deleteModelAllInfoInCache(id, appConfig(lib)).catch(function () {});
    }).catch(function () {}).then(function () {
      // Older builds used Cache Storage: clear those too.
      if (window.caches) ["webllm/model", "webllm/wasm", "webllm/config"].forEach(function (n) { caches.delete(n).catch(function () {}); });
      st.saved = null; saveState(); st.phase = st.gpu && st.gpu.ok ? "idle" : "nogpu";
      setMode("guide"); renderSetup();
    });
  }
  function friendlyError(e) {
    var m = String((e && (e.message || e)) || "");
    if (/fetch|network|load failed|failed to fetch|offline/i.test(m)) return "The download needs internet. Connect to Wi-Fi and try again. It continues where it stopped.";
    if (/quota|storage|space/i.test(m)) return "Not enough space on this phone for the AI. Free some space or pick the smaller one.";
    if (/device|gpu|webgpu|adapter|shader|memory/i.test(m)) return "This phone's graphics chip could not start the AI (" + m.slice(0, 120) + "). Try the smaller one, or close other apps.";
    return "Something went wrong: " + m.slice(0, 160);
  }

  // ------------------------------------------------------------ mode
  var modeGuide = $("#modeGuide"), modeAI = $("#modeAI"), battery = $("#battery");
  function setMode(m) { st.mode = m === "ai" && downloaded() ? "ai" : "guide"; renderMode(); }
  function renderMode() {
    var ok = downloaded() && st.gpu && st.gpu.ok;
    if (!ok && st.mode === "ai") st.mode = "guide";
    modeGuide.setAttribute("aria-pressed", st.mode === "guide" ? "true" : "false");
    modeAI.setAttribute("aria-pressed", st.mode === "ai" ? "true" : "false");
    modeAI.disabled = !ok;
    modeAI.title = ok ? "" : "Set up the AI below first";
    battery.hidden = st.mode !== "ai";
    $("#q").placeholder = st.mode === "ai" ? "Ask the AI on this phone..." : "Ask about water, bleeding, gas, food, kids...";
  }
  modeGuide.addEventListener("click", function () { setMode("guide"); });
  modeAI.addEventListener("click", function () { setMode("ai"); });

  // ------------------------------------------------------------ rendering answers
  var log = $("#log");
  function cardHtml(card, maxLines) {
    maxLines = maxLines || 8;
    var h = '<div class="gcard"><small>' + esc(card.section) + "</small><h3>" + esc(card.title) + "</h3>";
    var steps = [], shown = 0, more = false;
    function flush() { if (steps.length) { h += '<ol class="steps">' + steps.join("") + "</ol>"; steps = []; } }
    card.lines.forEach(function (l) {
      if (shown >= maxLines) { more = true; return; }
      shown++;
      if (l.k === "step") { steps.push("<li>" + md(l.t) + "</li>"); return; }
      flush();
      if (l.k === "h") h += '<p class="gh">' + md(l.t) + "</p>";
      else if (l.k === "warn") h += '<p class="warn">' + md(l.t) + "</p>";
      else if (l.k === "tip") h += '<p class="tip">' + md(l.t) + "</p>";
      else if (l.k === "dont") h += '<ul class="dont"><li>' + md(l.t) + "</li></ul>";
      else if (l.k === "li") h += '<ul class="list"><li>' + md(l.t) + "</li></ul>";
      else h += "<p>" + md(l.t) + "</p>";
    });
    flush();
    if (card.call) h += '<p class="callhelp"><b>Call 911</b>' + md(card.call) + "</p>";
    h += '<a class="more" href="index.html#' + esc(card.route) + '">' + (more ? "Read the full card" : "Open in the guide") + " &rarr;</a></div>";
    return h;
  }
  function aiTextHtml(t) {
    return String(t || "").trim().split(/\n+/).map(function (line) { return "<p>" + md(line) + "</p>"; }).join("");
  }
  function chipsHtml(sources) {
    if (!sources || !sources.length) return "";
    return '<div class="srcs"><span>From the Ready guide:</span><div class="chips">' +
      sources.map(function (s) { return '<a class="chip" href="' + esc(s.href) + '">' + esc(s.title) + "</a>"; }).join("") + "</div></div>";
  }
  function entryHtml(e, i) {
    var h = '<p class="qmsg">' + esc(e.q) + "</p>";
    if (e.mode === "guide") {
      var cards = (e.routes || []).map(function (r) { return A.cardFor(C, r); }).filter(Boolean);
      h += '<article class="amsg" data-i="' + i + '"><span class="kind">Quick answers from the guide</span>' +
        (cards.length ? cards.map(function (c, k) { return cardHtml(c, k === 0 ? 10 : 5); }).join("") :
          '<p>Nothing in the guide matched. Try other words, like bleeding, water, gas or shelter. Or open the <a href="index.html">Ready guide</a>.</p>') +
        actsHtml(e, i) + "</article>";
    } else {
      h += '<article class="amsg" data-i="' + i + '"><span class="kind">AI answer (on this phone)</span>' +
        '<div class="atext' + (e.streaming ? " typing" : "") + '">' + (e.a ? aiTextHtml(e.a) : e.streaming ? "<p class=\"muted\">" + esc(e.status || "Thinking...") + "</p>" : "") + "</div>" +
        (e.stopped ? '<p class="stopped">Stopped.</p>' : "") +
        (e.error ? '<p class="err">' + esc(e.error) + "</p>" : "") +
        (e.streaming ? "" : chipsHtml(e.sources) + guideFold(e) + actsHtml(e, i)) + "</article>";
    }
    return h;
  }
  function guideFold(e) {
    var r = (e.sources && e.sources[0]) ? e.sources[0].route : null;
    var card = r ? A.cardFor(C, r) : null;
    if (!card) return "";
    return '<details class="guide"' + (e.error ? " open" : "") + "><summary>Read the guide steps: " + esc(card.title) + "</summary><div>" + cardHtml(card, 12) + "</div></details>";
  }
  function actsHtml(e, i) {
    return '<div class="aacts">' + ("speechSynthesis" in window ? '<button class="btn small" type="button" data-say="' + i + '">Read aloud</button>' : "") + "</div>";
  }
  function renderLog() {
    log.innerHTML = st.chat.map(entryHtml).join("");
    $("#starters").hidden = st.chat.length > 0;
  }
  function updateEntry(i) {
    var el = log.querySelector('.amsg[data-i="' + i + '"]');
    if (!el) return renderLog();
    var tmp = document.createElement("div"); tmp.innerHTML = entryHtml(st.chat[i], i);
    el.replaceWith(tmp.querySelector(".amsg"));
  }
  log.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-say]"); if (!b) return;
    var e = st.chat[Number(b.getAttribute("data-say"))]; if (!e) return;
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); b.textContent = "Read aloud"; return; }
    var text = e.mode === "ai" ? A.plain(e.a) : (e.routes || []).slice(0, 1).map(function (r) { var c = A.cardFor(C, r); return c ? c.title + ". " + A.cardText(c, 1500).replace(/\n/g, ". ") : ""; }).join(" ");
    if (!text) return;
    var u = new SpeechSynthesisUtterance(text.replace(/\(more in the guide\)/, ""));
    u.rate = 0.95; u.onend = function () { b.textContent = "Read aloud"; };
    b.textContent = "Stop reading";
    speechSynthesis.speak(u);
  });

  // ------------------------------------------------------------ asking
  var form = $("#askForm"), qEl = $("#q"), sendBtn = $("#sendBtn"), stopBtn = $("#stopBtn");
  function setBusy(b) { st.busy = b; sendBtn.hidden = b; stopBtn.hidden = !b; qEl.disabled = false; }
  // Bring the new question to the top so its answer fills the space above the composer.
  function scrollToEnd() {
    var qs = log.querySelectorAll(".qmsg"), last = qs[qs.length - 1];
    if (last && last.scrollIntoView) try { last.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); } catch (e) {}
  }

  function ask(q) {
    q = String(q || "").trim();
    if (!q || st.busy) return;
    qEl.value = "";
    $("#starters").hidden = true;
    if (st.mode === "ai" && downloaded()) return askAI(q);
    st.chat.push({ q: q, mode: "guide", routes: A.guideRoutes(L, index, q, 3) });
    saveChat(); renderLog(); scrollToEnd();
  }

  function askAI(q) {
    var hits = A.askSearch(L, index, q, 6);
    var passages = A.buildPassages(C, hits, { tokens: 1500, max: 6 });
    var history = st.chat.filter(function (e) { return e.mode === "ai" && e.a && !e.error; }).map(function (e) { return { q: e.q, a: e.a }; });
    var msgs = A.buildMessages(A.buildSystemPrompt(passages), history, q);
    var e = { q: q, mode: "ai", a: "", sources: A.sourceChips(passages), streaming: true, status: st.loadedId ? "Thinking..." : "Starting the AI on this phone..." };
    st.chat.push(e); var i = st.chat.length - 1;
    renderLog(); scrollToEnd(); setBusy(true); st.stopReq = false;
    var lastPaint = 0;
    loadEngine(st.saved.model, function (r) { e.status = "Starting the AI on this phone... " + Math.round((r.progress || 0) * 100) + "%"; updateEntry(i); })
      .then(function (engine) {
        if (st.stopReq) throw new Error("stopped");
        e.status = "Thinking..."; updateEntry(i);
        return engine.chat.completions.create({ messages: msgs, stream: true, max_tokens: 350, temperature: 0.3, top_p: 0.9 }).then(function (stream) {
          var it = stream[Symbol.asyncIterator]();
          function next() {
            return it.next().then(function (r) {
              if (r.done) return;
              var d = r.value && r.value.choices && r.value.choices[0] && r.value.choices[0].delta;
              if (d && d.content) e.a += d.content;
              var now = Date.now();
              if (now - lastPaint > 60) { lastPaint = now; updateEntry(i); }
              return next();
            });
          }
          return next();
        });
      })
      .catch(function (err) {
        if (String(err && err.message) === "stopped") { e.stopped = true; return; }
        e.error = (st.loadedId ? "The AI stopped with an error. " : "The AI could not start. ") + "Here are the guide steps instead." +
          (/fetch|network/i.test(String(err && err.message)) ? " The model may no longer be saved on this phone: delete it and download again on Wi-Fi." : "");
        try { console.warn("Ask:", err); } catch (x) {}
        unloadEngine();
      })
      .then(function () {
        e.streaming = false; delete e.status;
        if (st.stopReq && !e.error) e.stopped = true;
        e.a = e.a.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
        saveChat(); updateEntry(i); setBusy(false);
      });
  }

  stopBtn.addEventListener("click", function () {
    st.stopReq = true;
    if (st.engine && st.engine.interruptGenerate) try { st.engine.interruptGenerate(); } catch (e) {}
  });
  form.addEventListener("submit", function (ev) { ev.preventDefault(); ask(qEl.value); });
  qEl.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); ask(qEl.value); } });
  $("#newBtn").addEventListener("click", function () {
    if (st.busy) return;
    st.chat = []; saveChat(); renderLog(); $("#starters").hidden = false;
    if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) {}
    qEl.focus();
  });

  // starters
  $("#starters").innerHTML = A.STARTERS.map(function (s) { return '<button type="button">' + esc(s) + "</button>"; }).join("");
  $("#starters").addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b) ask(b.textContent); });

  // voice input (optional; some phones need internet for it)
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    var mic = $("#micBtn"); mic.hidden = false;
    mic.addEventListener("click", function () {
      try {
        var r = new SR(); r.lang = "en-US"; r.interimResults = false; r.maxAlternatives = 1;
        mic.textContent = "Listening..."; mic.disabled = true;
        r.onresult = function (ev) { var t = ev.results[0][0].transcript; qEl.value = t; ask(t); };
        r.onerror = function () { toastLine("Voice did not work here (it may need internet). Type instead."); };
        r.onend = function () { mic.textContent = "Speak"; mic.disabled = false; };
        r.start();
      } catch (e) { mic.textContent = "Speak"; mic.disabled = false; }
    });
  }

  function toastLine(t) {
    var el = document.createElement("p"); el.className = "muted"; el.setAttribute("role", "status"); el.textContent = t;
    setup.appendChild(el); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 6000);
  }

  // ------------------------------------------------------------ fake engine (?fake=1, for tests and screenshots)
  function fakeLib() {
    function m(id, v) { return { model_id: id, model: "", model_lib: "", vram_required_MB: v, low_resource_required: true }; }
    var list = [m("Qwen2.5-0.5B-Instruct-q4f16_1-MLC", 944.62), m("Qwen2.5-0.5B-Instruct-q4f32_1-MLC", 1060.2), m("Qwen2.5-1.5B-Instruct-q4f16_1-MLC", 1629.75), m("Qwen2.5-1.5B-Instruct-q4f32_1-MLC", 1888.97)];
    function create(id, cfg) {
      return new Promise(function (res) {
        var p = 0, t = setInterval(function () {
          p = Math.min(1, p + 0.2);
          cfg.initProgressCallback({ progress: p, text: "Fetching param cache: " + Math.round(p * 300) + "MB fetched" });
          if (p >= 1) { clearInterval(t); res(fakeEngine()); }
        }, 250);
      });
    }
    return { prebuiltAppConfig: { model_list: list }, CreateWebWorkerMLCEngine: function (w, id, cfg) { return create(id, cfg); }, CreateMLCEngine: create, deleteModelAllInfoInCache: function () { return Promise.resolve(); } };
  }
  function fakeEngine() {
    var stop = false;
    return {
      unload: function () { return Promise.resolve(); },
      interruptGenerate: function () { stop = true; },
      chat: { completions: { create: function (req) {
        stop = false;
        var sys = req.messages[0].content, title = (/\[1\] ([^\n(]+)/.exec(sys) || [])[1] || "the Ready guide";
        var steps = (sys.split("[1]")[1] || "").split("\n").filter(function (l) { return /^\d+\. /.test(l); }).slice(0, 3);
        var reply = "Here is what to do, from **" + title.trim() + "**:\n" + (steps.length ? steps.join("\n") : "1. I'm not sure, check the Ready guide.") + "\nIf anyone is badly hurt, call 911 if phones work.";
        var words = reply.split(/(\s+)/), k = 0;
        var iter = { next: function () {
          return new Promise(function (res) { setTimeout(function () {
            if (stop || k >= words.length) return res({ done: true });
            res({ done: false, value: { choices: [{ delta: { content: words[k++] } }] } });
          }, 25); });
        } };
        var s = {}; s[Symbol.asyncIterator] = function () { return iter; };
        return Promise.resolve(s);
      } } },
    };
  }

  // ------------------------------------------------------------ start
  renderLog();
  if (st.chat.length) $("#starters").hidden = true;
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { if (e && e.quota) { st.quotaMB = Math.max(0, (e.quota - (e.usage || 0)) / 1e6); if (st.phase === "idle") renderSetup(); } }).catch(function () {});
  detectGpu().then(function (g) {
    st.gpu = g;
    if (!g.ok) st.phase = "nogpu";
    else if (downloaded()) { st.phase = "ready"; st.mode = "ai"; setupBox.open = false; }
    else {
      st.phase = "idle";
      if (st.saved && st.saved.tier) st.tier = st.saved.tier;
    }
    renderSetup();
  });

  // Keep the site's offline copy fresh (same as the Ready page).
  if ("serviceWorker" in navigator) {
    try { navigator.serviceWorker.register("/sw.js").catch(function () {}); } catch (e) {}
  }
})();
