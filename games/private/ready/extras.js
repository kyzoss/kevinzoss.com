// Ready extras: ten more sections (other disasters, I'm OK messages, roll call,
// water and food tracker, power planner, damage log, event log, neighbors,
// drills and quiz, calm kit). Loaded before app.js, which calls
// window.ReadyExtras(api) with its helpers. Everything stays on this device:
// localStorage for small records, IndexedDB (kz-ready / damage) for photos.
(function () {
  "use strict";
  window.ReadyExtras = function (api) {
    var C = api.C, L = api.L, esc = api.esc, md = api.md, $ = api.$, $$ = api.$$, toast = api.toast;
    var KEYS = {
      rollcall: "kz.ready.rollcall.v1", supplies: "kz.ready.supplies.v1", log: "kz.ready.log.v1", neighbors: "kz.ready.neighbors.v1",
      calm: "kz.ready.calm.v1", drills: "kz.ready.drills.v1", ok: "kz.ready.ok.v1", power: "kz.ready.power.v1",
    };
    var SEC = {};
    (C.EXTRAS || []).forEach(function (s) { SEC[s.id] = s; });

    // ------------------------------------------------------------ helpers
    function obj(k) { var v = api.load(k, null); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
    function arr(v) { return Array.isArray(v) ? v.filter(function (x) { return x && typeof x === "object"; }) : []; }
    function save(k, v) { if (!api.store(k, v)) toast("Could not save on this phone (storage is full or blocked)."); }
    function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function hhmm(ms) { var d = new Date(ms); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
    function when(ms) { return L.dayKey(ms) === L.dayKey(Date.now()) ? L.fmtTime(ms) : L.dayKey(ms) + " " + L.fmtTime(ms); }
    function isIOS() {
      var ua = navigator.userAgent || "";
      return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    }
    function seg(name, options, current, cls) {
      return '<div class="seg' + (cls ? " " + cls : "") + '" data-seg="' + esc(name) + '">' + options.map(function (o) {
        return '<button type="button" data-v="' + esc(o[0]) + '" aria-pressed="' + (String(current) === String(o[0])) + '">' + esc(o[1]) + "</button>";
      }).join("") + "</div>";
    }
    function onSeg(root, name, fn) {
      $$('[data-seg="' + name + '"] button', root).forEach(function (b) { b.addEventListener("click", function () { fn(b.dataset.v, b); }); });
    }
    function fld(label, attrs, val, type) {
      return '<label class="fld"><span>' + esc(label) + '</span><input type="' + (type || "text") + '" ' + attrs + ' value="' + esc(val == null ? "" : val) + '" autocomplete="off" /></label>';
    }
    function printSheet(cls, html) { var pp = api.printEl; pp.className = "printplan" + (cls ? " " + cls : ""); pp.innerHTML = html; }
    function planPeople() {
      var p = api.getPlan(), out = [];
      p.members.forEach(function (m, i) { out.push({ key: "m:" + (m.name || "#" + i), name: m.name || "Person " + (i + 1), pet: false, kid: m.kid }); });
      p.pets.forEach(function (m, i) { out.push({ key: "p:" + (m.name || "#" + i), name: (m.name || "Pet " + (i + 1)) + (m.kind ? " (" + m.kind + ")" : ""), pet: true }); });
      return out;
    }

    // ------------------------------------------------------------ page frame
    function articlesHtml(s, sub, heading) {
      var arts = s.articles || [];
      if (!arts.length) return "";
      return (heading ? '<h2 class="xh">' + esc(heading) + "</h2>" : "") + arts.map(function (a) {
        return '<details class="art" id="a-' + esc(a.id) + '"' + (a.id === sub ? " open" : "") + "><summary>" + esc(a.title) + '</summary><div class="body">' + api.renderBlocks(a.blocks) + "</div></details>";
      }).join("");
    }
    function render(id, sub) {
      var s = SEC[id], page = PAGES[id];
      api.view.innerHTML = "<h1>" + esc(s.title) + '</h1><p class="intro">' + esc(s.intro) + '</p><div id="xTop"></div><div id="xArts"></div><div id="xBottom"></div>';
      var arts = $("#xArts");
      if (!page.ownArticles) { arts.innerHTML = articlesHtml(s, sub, page.heading === undefined ? "Good to know" : page.heading); api.mountEmbeds(arts); }
      page($("#xTop"), $("#xBottom"), sub, arts);
      if (sub) {
        var t = document.getElementById("a-" + sub);
        if (t) { t.classList.add("hit"); if (t.tagName === "DETAILS") t.open = true; setTimeout(function () { t.scrollIntoView({ block: "start" }); window.scrollBy(0, -64); }, 0); }
      }
    }

    var PAGES = {};

    // ============================================================ 5. other disasters
    PAGES.hazards = function (top) {
      top.innerHTML = '<div class="callhelp"><b>Told to shelter in place?</b>Go inside, close windows and doors, turn off the air and all fans, seal gaps, listen to KNX 1070 AM or KFI 640 AM. Do not go out to look.</div>' +
        '<div class="go jump">' + SEC.hazards.articles.map(function (a) {
          return '<a class="btn small" href="#hazards/' + esc(a.id) + '">' + esc(a.title.split(/[:(]/)[0].trim()) + "</a>";
        }).join("") + "</div>";
    };
    PAGES.hazards.heading = "";

    // ============================================================ 1. I'm OK messages
    PAGES.ok = function (top, bottom) {
      var plan = api.getPlan();
      var st = obj(KEYS.ok);
      st.kind = st.kind || "home"; st.needs = Array.isArray(st.needs) ? st.needs : [];
      var sign = st.sign && typeof st.sign === "object" ? st.sign : {};
      var gps = null, recips = L.planRecipients(plan), names = plan.members.map(function (m) { return m.name; }).filter(Boolean);
      var who = names.slice(), sendTo = recips.map(function (r, i) { return i; });
      var NEED_LABEL = { injured: "Injured", trapped: "Trapped", water: "No water", medicine: "Need medicine", fire: "Fire", gas: "Gas smell" };
      var KINDS = [["home", "OK at home"], ["meet1", "Meeting place 1"], ["meet2", "Meeting place 2"], ["meet3", "Meeting place 3"], ["leaving", "Leaving"], ["help", "Need help"]];
      top.innerHTML = '<section class="card"><h2>Message</h2>' + seg("kind", KINDS, st.kind, "kinds status") +
        '<div id="okHelp" class="okmore"' + (st.kind === "help" ? "" : " hidden") + '><p class="muted">What is wrong? (tick all that apply)</p>' +
        '<div class="row">' + Object.keys(L.OK_NEEDS).map(function (k) { return '<label class="chk"><input type="checkbox" data-need="' + k + '"' + (st.needs.indexOf(k) >= 0 ? " checked" : "") + " /> " + esc(NEED_LABEL[k] || k) + "</label>"; }).join("") + "</div></div>" +
        '<div id="okLeave" class="grid2"' + (st.kind === "leaving" ? "" : " hidden") + ">" + fld("Going to", 'id="okPlace" placeholder="' + esc(plan.meetOut || "Grandma's house") + '"', st.place || "") + fld("At (time)", 'id="okTime"', hhmm(Date.now()), "time") + "</div>" +
        (names.length ? '<p class="muted" style="margin-bottom:0">Who is with me</p><div class="row">' + names.map(function (n, i) { return '<label class="chk"><input type="checkbox" data-who="' + i + '" checked /> ' + esc(n) + "</label>"; }).join("") + "</div>" : "") +
        '<div class="row" style="margin-top:8px"><button class="btn grow" type="button" id="okGps">Add my GPS position</button></div><p class="status" id="okGpsSt"></p>' +
        '<label class="fld"><span>Message (you can edit it)</span><textarea id="okMsg" rows="4"></textarea></label>' +
        "<h3>Send to</h3>" + (recips.length ? '<div id="okTo">' + recips.map(function (r, i) {
          return '<label class="chk to"><input type="checkbox" data-to="' + i + '" checked /><span><b>' + esc(r.name) + '</b><small class="muted">' + esc(r.phone) + (r.out ? ", out of area" : "") + "</small></span></label>";
        }).join("") + "</div>" : '<p class="muted">No phone numbers yet. Add them in <a href="#plan">Our plan</a> (family phones and the out-of-area contact). You can still open Messages and pick people there.</p>') +
        '<a class="btn primary big wide" id="okSend" href="sms:" style="margin-top:10px">Open Messages</a><button class="btn wide" type="button" id="okCopy" style="margin-top:10px">Copy message</button>' +
        '<p class="muted">Your phone shows the text first. Nothing is sent until you press send in Messages.</p></section>' +
        '<section class="card" id="a-sign"><h2>Door sign</h2><p class="muted">Print it, or write it on paper. Put it inside a window or on the inside of the door.</p>' +
        seg("signType", [["ok", "We are OK"], ["help", "We need help"]], sign.type || "ok", "status") +
        fld("Names", 'id="sgNames"', sign.names != null ? sign.names : L.joinNames(names)) +
        '<div class="grid2">' + fld("We went to", 'id="sgWhere" placeholder="' + esc(plan.meetHood || "the meeting place") + '"', sign.where || "") + fld("Time", 'id="sgTime"', L.fmtTime(Date.now()) + " " + new Date().toLocaleDateString()) + "</div>" +
        fld("Contact (optional)", 'id="sgContact"', sign.contact != null ? sign.contact : [plan.outName, plan.outPhone].filter(Boolean).join(" ")) +
        '<div class="doorsign" id="sgPrev" aria-label="Door sign preview"></div><button class="btn primary wide" type="button" id="sgPrint">Print door sign</button></section>';

      var msgEl = $("#okMsg"), sendEl = $("#okSend");
      function persist() { save(KEYS.ok, { kind: st.kind, needs: st.needs, place: $("#okPlace").value, sign: sign }); }
      function link() {
        var nums = sendTo.map(function (i) { return recips[i].phone; });
        sendEl.href = L.smsLink(nums, msgEl.value, isIOS());
      }
      function build() {
        msgEl.value = L.okMessage(st.kind, plan, { who: names.length ? who : null, needs: st.needs, place: $("#okPlace").value, time: L.fmtTime(timeMs()), gps: gps });
        link();
      }
      function timeMs() {
        var v = $("#okTime").value, m = /^(\d{1,2}):(\d{2})$/.exec(v), d = new Date();
        if (m) d.setHours(+m[1], +m[2], 0, 0);
        return d.getTime();
      }
      onSeg(top, "kind", function (v, b) {
        st.kind = v; $$('[data-seg="kind"] button', top).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        $("#okHelp").hidden = v !== "help"; $("#okLeave").hidden = v !== "leaving"; persist(); build();
      });
      $$("[data-need]", top).forEach(function (c) { c.addEventListener("change", function () { st.needs = $$("[data-need]", top).filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.need; }); persist(); build(); }); });
      $$("[data-who]", top).forEach(function (c) { c.addEventListener("change", function () { who = $$("[data-who]", top).filter(function (x) { return x.checked; }).map(function (x) { return names[+x.dataset.who]; }); build(); }); });
      $$("[data-to]", top).forEach(function (c) { c.addEventListener("change", function () { sendTo = $$("[data-to]", top).filter(function (x) { return x.checked; }).map(function (x) { return +x.dataset.to; }); link(); }); });
      $("#okPlace").addEventListener("input", function () { persist(); build(); });
      $("#okTime").addEventListener("input", build);
      msgEl.addEventListener("input", link);
      $("#okCopy").addEventListener("click", function () { api.copyText(msgEl.value); });
      $("#okGps").addEventListener("click", function () {
        var s = $("#okGpsSt");
        if (!navigator.geolocation) { s.textContent = "This browser cannot use location."; return; }
        s.textContent = "Finding your position (works with no signal; outdoors is faster)...";
        navigator.geolocation.getCurrentPosition(function (pos) {
          gps = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          if ($("#okGpsSt")) { $("#okGpsSt").textContent = "Added: " + L.formatCoords(gps.lat, gps.lon).decimal + " (about " + Math.round(pos.coords.accuracy) + " m)."; build(); }
        }, function (err) {
          if ($("#okGpsSt")) $("#okGpsSt").textContent = err && err.code === 1 ? "Location permission is off. Allow location for this site, then tap again." : "No GPS fix yet. Go outside and try again.";
        }, { enableHighAccuracy: true, timeout: 60000, maximumAge: 60000 });
      });

      // door sign
      function signHtml() {
        var help = sign.type === "help";
        return '<div class="ds-t' + (help ? " help" : "") + '">' + (help ? "WE NEED HELP" : "WE ARE OK") + "</div>" +
          (sign.names ? '<div class="ds-row">' + esc(sign.names) + "</div>" : "") +
          '<div class="ds-row">' + (help ? "Please check inside or call 911." : "We went to: <b>" + esc(sign.where || plan.meetHood || "________________") + "</b>") + "</div>" +
          '<div class="ds-row">Time: ' + esc(sign.time || "") + "</div>" +
          (sign.contact ? '<div class="ds-row">Contact: ' + esc(sign.contact) + "</div>" : "");
      }
      function drawSign() {
        sign.names = $("#sgNames").value; sign.where = $("#sgWhere").value; sign.time = $("#sgTime").value; sign.contact = $("#sgContact").value;
        $("#sgPrev").innerHTML = signHtml();
        printSheet("sign", '<div class="doorsign print">' + signHtml() + "</div>");
      }
      onSeg(top, "signType", function (v, b) { sign.type = v; $$('[data-seg="signType"] button', top).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); drawSign(); persist(); });
      ["#sgNames", "#sgWhere", "#sgTime", "#sgContact"].forEach(function (s) { $(s).addEventListener("input", function () { drawSign(); persist(); }); });
      $("#sgPrint").addEventListener("click", function () { drawSign(); window.print(); });
      api.setPrint(drawSign);
      drawSign(); build();
    };

    // ============================================================ 2. roll call
    PAGES.rollcall = function (top) {
      var st = obj(KEYS.rollcall);
      st.s = st.s && typeof st.s === "object" ? st.s : {};
      st.extra = arr(st.extra);
      var LABEL = { safe: "Safe", injured: "Injured", missing: "Missing", unknown: "Unknown" };
      function people() {
        return planPeople().concat(st.extra.map(function (x) { return { key: "x:" + x.id, name: x.name || "Someone", pet: !!x.pet, extra: x.id }; }));
      }
      function rec(k) { var r = st.s[k]; if (!r || typeof r !== "object") r = st.s[k] = { status: "unknown", place: "", notes: "", t: 0, hist: [] }; if (!Array.isArray(r.hist)) r.hist = []; return r; }
      function summary() {
        return L.rollcallSummary(people().map(function (p) { var r = st.s[p.key] || {}; return { name: p.name, pet: p.pet, status: r.status || "unknown", t: r.t || 0 }; }));
      }
      function draw() {
        var list = people();
        var html = '<div class="rollsum" id="rcSum" aria-live="polite">' + esc(summary()) + "</div>";
        if (!list.length) html += '<p class="muted">Add your family and pets in <a href="#plan">Our plan</a>, or add people below.</p>';
        html += list.map(function (p) {
          var r = st.s[p.key] || { status: "unknown", hist: [] };
          return '<section class="card person st-' + esc(r.status || "unknown") + '" data-k="' + esc(p.key) + '"><div class="mhead"><b class="pname">' + esc(p.name) + (p.pet ? ' <span class="badge ok">Pet</span>' : "") + "</b>" +
            (p.extra ? '<button class="btn small" type="button" data-rmx="' + esc(p.extra) + '">Remove</button>' : "") + "</div>" +
            seg("st", L.ROLL.map(function (k) { return [k, LABEL[k]]; }), r.status || "unknown", "status") +
            '<div class="grid2">' + fld("Last seen where", 'data-f="place"', r.place || "") + fld("Notes", 'data-f="notes"', r.notes || "") + "</div>" +
            '<p class="muted small">' + (r.t ? "Updated " + esc(when(r.t)) : "No update yet") + "</p>" +
            (r.hist && r.hist.length ? '<details class="hist"><summary>History (' + r.hist.length + ")</summary><ul>" + r.hist.slice().reverse().map(function (h) {
              return "<li><b>" + esc(when(h.t)) + "</b> " + esc(LABEL[h.status] || h.status) + (h.place ? ", " + esc(h.place) : "") + "</li>";
            }).join("") + "</ul></details>" : "") + "</section>";
        }).join("");
        html += '<section class="card"><h2>Quick add</h2><p class="muted">Someone not in the plan: a guest, a neighbor child, a sitter.</p><div class="row">' +
          '<label class="fld grow" style="margin:0"><span>Name</span><input type="text" id="rcName" autocomplete="off" /></label>' +
          '<label class="chk"><input type="checkbox" id="rcPet" /> Pet</label><button class="btn primary" type="button" id="rcAdd">Add</button></div></section>' +
          '<button class="btn small" type="button" id="rcReset">Start a new roll call</button>';
        top.innerHTML = html;
        $$(".person", top).forEach(function (card) {
          var k = card.dataset.k;
          onSeg(card, "st", function (v) {
            var r = rec(k), now = Date.now();
            r.status = v; r.t = now; r.hist.push({ t: now, status: v, place: r.place || "" }); if (r.hist.length > 200) r.hist.shift();
            save(KEYS.rollcall, st); var y = window.scrollY; draw(); window.scrollTo(0, y);
          });
          $$("[data-f]", card).forEach(function (inp) {
            inp.addEventListener("input", function () { var r = rec(k); r[inp.dataset.f] = inp.value; save(KEYS.rollcall, st); });
            inp.addEventListener("change", function () { var r = rec(k); if (inp.dataset.f === "place" && inp.value) { r.t = Date.now(); r.hist.push({ t: r.t, status: r.status, place: inp.value }); save(KEYS.rollcall, st); $("#rcSum").textContent = summary(); } });
          });
        });
        $$("[data-rmx]", top).forEach(function (b) { b.addEventListener("click", function () { if (!confirm("Remove this person from the roll call?")) return; st.extra = st.extra.filter(function (x) { return x.id !== b.dataset.rmx; }); delete st.s["x:" + b.dataset.rmx]; save(KEYS.rollcall, st); draw(); }); });
        $("#rcAdd").addEventListener("click", function () {
          var n = $("#rcName").value.trim(); if (!n) { toast("Type a name first."); return; }
          st.extra.push({ id: uid(), name: n.slice(0, 80), pet: $("#rcPet").checked }); save(KEYS.rollcall, st); draw();
        });
        $("#rcReset").addEventListener("click", function () {
          if (!confirm("Set everyone back to Unknown? History is kept.")) return;
          Object.keys(st.s).forEach(function (k) { var r = rec(k); r.status = "unknown"; r.t = Date.now(); r.hist.push({ t: r.t, status: "unknown", place: "" }); });
          save(KEYS.rollcall, st); draw();
        });
      }
      draw();
    };

    // ============================================================ 3. water and food
    PAGES.supplies = function (top, bottom) {
      var st = obj(KEYS.supplies);
      st.water = arr(st.water); st.food = arr(st.food); st.usage = arr(st.usage);
      if (!st.house || typeof st.house !== "object") st.house = null;
      function house() { return st.house || api.household(); }
      function persist() { save(KEYS.supplies, st); }
      function bars(f) {
        var wd = f.waterDays || 0, fd = f.foodDays || 0, max = Math.max(14, Math.ceil(Math.max(wd, fd)));
        function bar(y, label, d, fill) {
          var w = Math.max(0, Math.min(1, d / max)) * 236;
          return '<text x="0" y="' + (y + 19) + '" font-size="15" font-weight="600" fill="var(--ink)">' + label + "</text>" +
            '<rect x="58" y="' + y + '" width="236" height="26" rx="6" fill="var(--bg)" stroke="var(--line2)"/>' +
            '<rect class="' + fill + '" x="58" y="' + y + '" width="' + w.toFixed(1) + '" height="26" rx="6"/>';
        }
        var x3 = 58 + 3 / max * 236, x14 = 58 + Math.min(1, 14 / max) * 236;
        return '<svg class="bars" viewBox="0 0 300 96" role="img" aria-label="Water ' + wd + " days, food " + fd + ' days">' +
          bar(4, "Water", wd, "bw") + bar(38, "Food", fd, "bf") +
          '<line x1="' + x3.toFixed(1) + '" y1="0" x2="' + x3.toFixed(1) + '" y2="70" stroke="var(--red)" stroke-width="2" stroke-dasharray="3 3"/>' +
          '<text x="' + x3.toFixed(1) + '" y="88" font-size="13" text-anchor="middle" fill="var(--muted)">3 days</text>' +
          '<line x1="' + x14.toFixed(1) + '" y1="0" x2="' + x14.toFixed(1) + '" y2="70" stroke="var(--green)" stroke-width="2" stroke-dasharray="3 3"/>' +
          '<text x="' + Math.min(x14, 280).toFixed(1) + '" y="88" font-size="13" text-anchor="middle" fill="var(--muted)">2 weeks</text></svg>';
      }
      function forecastHtml() {
        var h = house(), f = L.supplyForecast({ water: st.water, food: st.food }, h, st.usage), n = f.need;
        var pets = (h.smallPets || 0) + (h.largePets || 0);
        return '<p class="forecast">' + esc(L.forecastText(f)) + "</p>" + bars(f) +
          '<p class="muted small">Daily need: about <b>' + L.fmtNum(n.water) + " gallons</b> of water and <b>" + n.kcal.toLocaleString() + " calories</b> for " + n.people + " " + (n.people === 1 ? "person" : "people") + (pets ? " and " + pets + " pet" + (pets === 1 ? "" : "s") : "") +
          ". Left: " + L.fmtNum(f.leftWater) + " gallons, " + f.leftKcal.toLocaleString() + " calories." +
          (f.loggedDays ? " Logged use: about " + L.fmtNum(f.observedWater) + " gallons and " + f.observedKcal.toLocaleString() + " calories a day over " + f.loggedDays + " day" + (f.loggedDays === 1 ? "" : "s") + "." : "") +
          " Planning estimates only.</p>";
      }
      function expiryHtml() {
        var now = Date.now(), items = [];
        st.water.concat(st.food).forEach(function (it) { var s = L.expiryStatus(it.expires, now, 60); if (s === "expired" || s === "soon") items.push([it, s]); });
        if (!items.length) return "";
        return '<div class="warn"><b>Rotate soon:</b><ul class="list">' + items.map(function (x) { return "<li>" + esc(x[0].name || "Item") + ": " + (x[1] === "expired" ? "<b>expired</b>" : "expires") + " " + esc(x[0].expires) + "</li>"; }).join("") + "</ul></div>";
      }
      function badge(iso) {
        var s = L.expiryStatus(iso, Date.now(), 60);
        return s === "expired" ? '<span class="badge due">Expired</span>' : s === "soon" ? '<span class="badge due">Soon</span>' : s === "ok" ? '<span class="badge ok">OK</span>' : "";
      }
      function update() { $("#spF").innerHTML = forecastHtml(); $("#spX").innerHTML = expiryHtml(); }
      function draw() {
        var h = house();
        var steps = [["adults", "Adults"], ["kids", "Children"], ["smallPets", "Cats, small dogs"], ["largePets", "Large dogs"]];
        top.innerHTML = '<section class="card"><h2>How long it lasts</h2><div id="spF" aria-live="polite"></div><div id="spX"></div></section>' +
          '<section class="card"><h2>Household</h2><div class="household">' + steps.map(function (s) {
            return '<div class="stepper"><span>' + s[1] + '</span><div><button type="button" data-st="' + s[0] + '" data-d="-1" aria-label="Fewer ' + s[1] + '">\u2212</button><output>' + (h[s[0]] || 0) + '</output><button type="button" data-st="' + s[0] + '" data-d="1" aria-label="More ' + s[1] + '">+</button></div></div>';
          }).join("") + '</div><p class="muted small">Starts from Our plan and the Kits page. Change it here if people are away or staying with you.</p></section>' +
          '<section class="card"><h2>Stored water</h2><div class="items">' + st.water.map(function (w, i) {
            return '<div class="item" data-list="water" data-i="' + i + '"><div class="grid3">' + fld("Container", 'data-f="name"', w.name) + fld("Gallons", 'data-f="gal" inputmode="decimal" min="0" step="any"', w.gal, "number") + fld("Rotate by", 'data-f="expires"', w.expires, "date") + '</div><div class="row">' + badge(w.expires) + '<span class="grow"></span><button class="btn small" type="button" data-rm>Remove</button></div></div>';
          }).join("") + '</div><p class="muted" style="margin-bottom:4px">Add</p><div class="row">' +
          [["Case of 24 half-litre bottles", 3.2], ["1 gallon jug", 1], ["5 gallon jug", 5], ["Other container", 0]].map(function (p) {
            return '<button class="btn small grow" type="button" data-addw="' + p[1] + '" data-n="' + esc(p[0]) + '">' + esc(p[0]) + "</button>";
          }).join("") + "</div></section>" +
          '<section class="card"><h2>Stored food</h2><div class="items">' + st.food.map(function (f, i) {
            return '<div class="item" data-list="food" data-i="' + i + '">' + fld("Food", 'data-f="name"', f.name) + '<div class="grid3">' + fld("Servings", 'data-f="servings" inputmode="decimal" min="0" step="any"', f.servings, "number") + fld("Calories each", 'data-f="kcal" inputmode="decimal" min="0" step="any"', f.kcal, "number") + fld("Expires", 'data-f="expires"', f.expires, "date") + '</div><div class="row"><label class="chk"><input type="checkbox" data-f="pet"' + (f.pet ? " checked" : "") + " /> Pet food (not counted for people)</label>" + badge(f.expires) + '<span class="grow"></span><button class="btn small" type="button" data-rm>Remove</button></div></div>';
          }).join("") + '</div><button class="btn wide" type="button" id="spAddF">Add food</button><p class="muted small">Calories per serving are on the label. A meal bar is often 200 to 400, a can of soup about 200 to 300.</p></section>' +
          '<section class="card"><h2>Daily use log</h2><p class="muted">Each day, note what the household used. The forecast takes away what you used.</p><div class="grid3">' +
          fld("Day", 'id="uDate"', api.today(), "date") + fld("Water used (gallons)", 'id="uGal" inputmode="decimal" min="0" step="any"', "", "number") + fld("Food used (calories)", 'id="uKcal" inputmode="decimal" min="0" step="any"', "", "number") +
          '</div><button class="btn primary wide" type="button" id="uAdd">Log this day</button>' +
          (st.usage.length ? '<div class="timers">' + st.usage.slice().reverse().map(function (u) {
            return '<div class="trow"><span class="tname">' + esc(u.date) + '</span><span class="grow">' + L.fmtNum(u.gal || 0) + " gal, " + Math.round(u.kcal || 0).toLocaleString() + ' kcal</span><button class="btn small" type="button" data-rmu="' + esc(u.id) + '">Remove</button></div>';
          }).join("") + "</div>" : "") + "</section>";
        update();
        $$("[data-st]", top).forEach(function (b) { b.addEventListener("click", function () { var hh = JSON.parse(JSON.stringify(house())); hh[b.dataset.st] = Math.max(0, Math.min(30, (hh[b.dataset.st] || 0) + (+b.dataset.d))); st.house = hh; persist(); redraw(); }); });
        $$(".item", top).forEach(function (row) {
          var list = st[row.dataset.list], it = list[+row.dataset.i];
          $$("[data-f]", row).forEach(function (inp) {
            inp.addEventListener(inp.type === "checkbox" ? "change" : "input", function () {
              var f = inp.dataset.f; it[f] = inp.type === "checkbox" ? inp.checked : inp.type === "number" ? (inp.value === "" ? "" : parseFloat(inp.value)) : inp.value;
              persist(); update();
            });
          });
          $("[data-rm]", row).addEventListener("click", function () { list.splice(+row.dataset.i, 1); persist(); redraw(); });
        });
        $$("[data-addw]", top).forEach(function (b) { b.addEventListener("click", function () { var d = new Date(); d.setMonth(d.getMonth() + 6); st.water.push({ id: uid(), name: b.dataset.n === "Other container" ? "" : b.dataset.n, gal: +b.dataset.addw || "", expires: L.dayKey(d.getTime()) }); persist(); redraw(); }); });
        $("#spAddF").addEventListener("click", function () { st.food.push({ id: uid(), name: "", servings: "", kcal: "", expires: "", pet: false }); persist(); redraw(); });
        $("#uAdd").addEventListener("click", function () {
          var g = parseFloat($("#uGal").value) || 0, k = parseFloat($("#uKcal").value) || 0, d = $("#uDate").value || api.today();
          if (!g && !k) { toast("Enter water or food used."); return; }
          st.usage.push({ id: uid(), date: d, gal: g, kcal: k }); persist(); redraw(); toast("Logged.");
        });
        $$("[data-rmu]", top).forEach(function (b) { b.addEventListener("click", function () { st.usage = st.usage.filter(function (u) { return u.id !== b.dataset.rmu; }); persist(); redraw(); }); });
      }
      function redraw() { var y = window.scrollY; draw(); window.scrollTo(0, y); }
      draw();
    };

    // ============================================================ 4. power
    PAGES.power = function (top) {
      var P = C.POWER, st = obj(KEYS.power);
      st.bank = st.bank || 10000; st.phone = st.phone || "iphone"; st.tank = st.tank || 1; st.rated = st.rated || 2000;
      st.qty = st.qty && typeof st.qty === "object" ? st.qty : { fridge: 1, phone: 2, lights: 2, router: 1 };
      top.innerHTML = '<section class="card"><h2>Power bank</h2><p class="muted">How many phone charges is that?</p>' +
        '<div class="seg" data-seg="bank">' + P.banks.map(function (b) { return '<button type="button" data-v="' + b + '">' + b.toLocaleString() + " mAh</button>"; }).join("") + "</div>" +
        '<div class="grid2">' + fld("Power bank size (mAh, on the label)", 'id="pbMah" inputmode="numeric" min="0" step="any"', st.bank, "number") +
        '<label class="fld"><span>Phone</span><select id="pbPhone">' + P.phones.map(function (p) { return '<option value="' + p.id + '"' + (p.id === st.phone ? " selected" : "") + ">" + esc(p.label) + "</option>"; }).join("") + "</select></label></div>" +
        '<div id="pbOut" aria-live="polite"></div></section>' +
        '<section class="card"><h2>Generator run time</h2><p class="muted">Tick what you would run. Rough guide for a gasoline generator.</p><div class="grid2">' +
        fld("Fuel tank (gallons)", 'id="gTank" inputmode="decimal" min="0" step="any"', st.tank, "number") + fld("Generator running watts (label)", 'id="gRated" inputmode="numeric" min="0" step="any"', st.rated, "number") + "</div>" +
        '<div class="apps">' + P.appliances.map(function (a) {
          return '<label class="app"><span><b>' + esc(a.label) + '</b><small class="muted">about ' + a.watts.toLocaleString() + " W" + (a.start ? ", up to " + a.start.toLocaleString() + " W to start" : "") + '</small></span><input type="number" inputmode="numeric" min="0" max="50" step="1" data-app="' + a.id + '" value="' + (st.qty[a.id] || 0) + '" aria-label="How many: ' + esc(a.label) + '" /></label>';
        }).join("") + '</div><div id="gOut" aria-live="polite"></div>' +
        '<div class="warn"><b>Carbon monoxide kills.</b> Generators outdoors only, at least 20 feet from doors, windows and vents. Never in a garage, even with the door open. Use a battery CO alarm inside.</div></section>' +
        '<div class="go"><a class="btn" href="#tools/battery">Battery level tool</a><a class="btn" href="#hazards/outage">Power outages</a></div>';
      function persist() { save(KEYS.power, st); }
      function calc() {
        var ph = P.phones.filter(function (p) { return p.id === st.phone; })[0] || P.phones[0];
        var r = L.powerBankCharges(st.bank, ph.mah);
        $$('[data-seg="bank"] button', top).forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.v === +st.bank)); });
        $("#pbOut").innerHTML = r.ok ? '<p class="result-dose num">' + L.fmtNum(r.charges) + ' charges</p><p style="margin-top:0">of a ' + esc((function (t) { return t.charAt(0).toLowerCase() + t.slice(1); })(ph.label.replace(/\s*\(.*\)$/, ""))) + ". About " + r.usableMah.toLocaleString() + " mAh reaches the phone: power banks lose about a third to voltage conversion and heat.</p>" : '<p class="status">' + esc(r.error) + "</p>";
        var items = P.appliances.map(function (a) { return { watts: a.watts, start: a.start, qty: st.qty[a.id] || 0 }; });
        var load = L.applianceLoad(items), g = L.generatorRuntime({ tankGal: st.tank, ratedW: st.rated, loadW: load.running });
        $("#gOut").innerHTML = '<p class="bigread">Load ' + load.running.toLocaleString() + " W</p>" + (load.peak > load.running ? '<p class="muted" style="margin-top:0">Start-up peak about ' + load.peak.toLocaleString() + " W (start the fridge alone first).</p>" : "") +
          (g.ok ? '<p class="result-dose num">' + L.fmtNum(g.hours) + ' hours</p><p style="margin-top:0">per tank at about ' + g.loadPct + "% load (about " + L.fmtNum(g.galPerHour) + " gallons an hour). The run time on the generator's label or manual is better than this rough guide.</p>" +
            (g.overload || load.peak > st.rated ? '<div class="warn">That is more than this generator can run' + (g.overload ? "" : " when motors start") + ". Run fewer things at once.</div>" : "") : '<p class="status">' + esc(g.error) + "</p>");
        persist();
      }
      onSeg(top, "bank", function (v) { st.bank = +v; $("#pbMah").value = v; calc(); });
      $("#pbMah").addEventListener("input", function () { st.bank = parseFloat($("#pbMah").value) || 0; calc(); });
      $("#pbPhone").addEventListener("change", function () { st.phone = $("#pbPhone").value; calc(); });
      $("#gTank").addEventListener("input", function () { st.tank = parseFloat($("#gTank").value) || 0; calc(); });
      $("#gRated").addEventListener("input", function () { st.rated = parseFloat($("#gRated").value) || 0; calc(); });
      $$("[data-app]", top).forEach(function (inp) { inp.addEventListener("input", function () { st.qty[inp.dataset.app] = Math.max(0, Math.min(50, parseInt(inp.value, 10) || 0)); calc(); }); });
      calc();
    };

    // ============================================================ 6. damage and claims log
    var dbP = null;
    function db() {
      if (dbP) return dbP;
      dbP = new Promise(function (res, rej) {
        try {
          if (!window.indexedDB) return rej(new Error("no IndexedDB"));
          var r = indexedDB.open("kz-ready", 1);
          r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains("damage")) d.createObjectStore("damage", { keyPath: "id" }); };
          r.onsuccess = function () { res(r.result); };
          r.onerror = function () { rej(r.error); };
        } catch (e) { rej(e); }
      });
      dbP.catch(function () { dbP = null; });
      return dbP;
    }
    function tx(mode, fn) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction("damage", mode), s = t.objectStore("damage"), out = fn(s);
          t.oncomplete = function () { res(out && "result" in out ? out.result : undefined); };
          t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error("aborted")); };
        });
      });
    }
    function dmAll() { return tx("readonly", function (s) { return s.getAll(); }).then(function (r) { return (r || []).sort(function (a, b) { return b.ts - a.ts; }); }); }
    function resizeImage(file, max, q) {
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () {
          var s = L.fitSize(img.naturalWidth, img.naturalHeight, max), c = document.createElement("canvas");
          c.width = s.w; c.height = s.h;
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, s.w, s.h); g.drawImage(img, 0, 0, s.w, s.h);
          URL.revokeObjectURL(url);
          try { res(c.toDataURL("image/jpeg", q || 0.82)); } catch (e) { rej(e); }
        };
        img.onerror = function () { URL.revokeObjectURL(url); rej(new Error("Could not read that photo.")); };
        img.src = url;
      });
    }
    PAGES.damage = function (top, bottom) {
      var pending = null, entries = [];
      var ROOMS = ["Living room", "Kitchen", "Bedroom", "Bathroom", "Garage", "Hallway", "Dining room", "Roof", "Outside walls", "Foundation", "Chimney", "Yard and fence", "Car"];
      top.innerHTML = '<section class="card"><h2>Add damage</h2>' +
        '<label class="btn primary big wide" for="dmFile">Take or choose a photo</label><input type="file" id="dmFile" accept="image/*" capture="environment" hidden />' +
        '<div id="dmPrev" class="dmprev"></div>' +
        '<label class="fld"><span>Room or area</span><input type="text" id="dmRoom" list="dmRooms" autocomplete="off" /></label><datalist id="dmRooms">' + ROOMS.map(function (r) { return '<option value="' + esc(r) + '"></option>'; }).join("") + "</datalist>" +
        '<label class="fld"><span>What is damaged</span><textarea id="dmDesc" rows="3" placeholder="e.g. TV fell and cracked, wall crack above the door"></textarea></label>' +
        fld("Estimated value or repair cost ($)", 'id="dmVal" inputmode="decimal" min="0" step="any"', "", "number") +
        '<button class="btn primary wide" type="button" id="dmSave">Save entry</button><p class="muted small">Date and time are added for you. Photos are shrunk to save space and stay on this phone.</p></section>' +
        '<section class="card"><h2>Log</h2><div id="dmSum" class="rollsum"></div><div id="dmList"></div>' +
        '<button class="btn primary wide" type="button" id="dmPrint" style="margin-top:10px">Print report</button><div class="row" style="margin-top:10px"><button class="btn grow" type="button" id="dmExport">Export backup</button>' +
        '<label class="btn grow" for="dmImport">Import backup</label><input type="file" id="dmImport" accept="application/json,.json" hidden /></div>' +
        '<button class="btn small" type="button" id="dmClear" style="margin-top:10px">Erase damage log</button></section>';
      function report() {
        var plan = api.getPlan(), total = L.damageTotal(entries);
        var html = "<h1>DAMAGE REPORT</h1><p class=\"pp-note\">Printed " + esc(new Date().toLocaleString()) + ". " + entries.length + " entries. Estimated total " + esc(L.fmtMoney(total)) + ".</p>" +
          (plan.address ? "<p><b>Address:</b> " + esc(plan.address) + "</p>" : "") +
          (plan.insurance.length ? "<p><b>Insurance:</b> " + plan.insurance.map(function (p) { return esc([p.kind, p.company, p.policy ? "policy " + p.policy : "", p.phone].filter(Boolean).join(", ")); }).join("; ") + "</p>" : "") +
          entries.slice().reverse().map(function (e, i) {
            return '<section class="pp-entry"><h2>' + (i + 1) + ". " + esc(e.room || "Area") + " &middot; " + esc(L.dayKey(e.ts) + " " + L.fmtTime(e.ts)) + (e.value ? " &middot; " + esc(L.fmtMoney(e.value)) : "") + "</h2>" +
              (e.desc ? "<p>" + esc(e.desc).replace(/\n/g, "<br>") + "</p>" : "") + (e.photo ? '<img class="pp-photo" src="' + e.photo + '" alt="Photo: ' + esc(e.room || "damage") + '" />' : "") + "</section>";
          }).join("") + '<p class="pp-note">FEMA disaster assistance: disasterassistance.gov or 1-800-621-3362. Keep receipts. Photograph before cleanup.</p>';
        printSheet("report", html);
      }
      function list() {
        return dmAll().then(function (r) { entries = r; draw(); }).catch(function () {
          $("#dmList").innerHTML = '<p class="status">This browser cannot store photos here (private browsing may block it). Use the phone\'s camera app and keep the photos in an album named Damage.</p>';
        });
      }
      function draw() {
        if (!$("#dmList")) return;
        $("#dmSum").textContent = entries.length ? entries.length + " entr" + (entries.length === 1 ? "y" : "ies") + ", estimated total " + L.fmtMoney(L.damageTotal(entries)) + "." : "No entries yet. Start with a wide photo of each room.";
        $("#dmList").innerHTML = entries.map(function (e) {
          return '<div class="dment">' + (e.thumb || e.photo ? '<button type="button" class="dmthumb" data-big="' + esc(e.id) + '" aria-label="Show photo larger"><img src="' + (e.thumb || e.photo) + '" alt="Photo: ' + esc(e.room || "damage") + '" /></button>' : '<div class="dmthumb none">No photo</div>') +
            '<div class="dmtext"><b>' + esc(e.room || "Area") + '</b><small class="muted">' + esc(L.dayKey(e.ts) + " " + L.fmtTime(e.ts)) + (e.value ? " &middot; " + esc(L.fmtMoney(e.value)) : "") + "</small>" + (e.desc ? "<span>" + esc(e.desc) + "</span>" : "") +
            '<button class="btn small" type="button" data-del="' + esc(e.id) + '">Delete</button></div></div>';
        }).join("");
        $$("[data-del]", top).forEach(function (b) { b.addEventListener("click", function () { if (!confirm("Delete this entry and its photo?")) return; tx("readwrite", function (s) { s.delete(b.dataset.del); }).then(list); }); });
        $$("[data-big]", top).forEach(function (b) {
          b.addEventListener("click", function () {
            var e = entries.filter(function (x) { return x.id === b.dataset.big; })[0]; if (!e) return;
            var open = b.parentNode.classList.toggle("big");
            $("img", b).src = open ? e.photo || e.thumb : e.thumb || e.photo;
          });
        });
        report();
      }
      $("#dmFile").addEventListener("change", function (ev) {
        var f = ev.target.files && ev.target.files[0]; if (!f) return;
        $("#dmPrev").innerHTML = '<p class="status">Shrinking photo...</p>';
        Promise.all([resizeImage(f, 1600, 0.82), resizeImage(f, 320, 0.7)]).then(function (r) {
          pending = { photo: r[0], thumb: r[1] };
          $("#dmPrev").innerHTML = '<img src="' + r[1] + '" alt="New photo" /><span class="muted">Photo ready (' + Math.round(r[0].length * 0.75 / 1024) + " KB).</span>";
        }).catch(function (e) { pending = null; $("#dmPrev").innerHTML = '<p class="status">' + esc(e.message || "Could not read that photo.") + "</p>"; });
        ev.target.value = "";
      });
      $("#dmSave").addEventListener("click", function () {
        var room = $("#dmRoom").value.trim(), desc = $("#dmDesc").value.trim(), val = parseFloat($("#dmVal").value) || 0;
        if (!pending && !desc && !room) { toast("Add a photo or a description first."); return; }
        var now = Date.now();
        var e = { id: String(now) + Math.floor(Math.random() * 1000), ts: now, room: room, desc: desc, value: val, photo: pending ? pending.photo : "", thumb: pending ? pending.thumb : "" };
        tx("readwrite", function (s) { s.put(e); }).then(function () {
          pending = null; $("#dmPrev").innerHTML = ""; $("#dmDesc").value = ""; $("#dmVal").value = "";
          toast("Saved " + L.fmtTime(now) + "."); list();
        }).catch(function () { toast("Could not save (storage full or blocked). Export a backup and try a smaller photo."); });
      });
      $("#dmPrint").addEventListener("click", function () { report(); window.print(); });
      $("#dmExport").addEventListener("click", function () { api.download("ready-damage-" + api.today() + ".json", L.exportDamage(entries, Date.now()), "application/json"); });
      $("#dmImport").addEventListener("change", function (ev) {
        var f = ev.target.files && ev.target.files[0]; if (!f) return;
        var r = new FileReader();
        r.onload = function () {
          var res = L.importDamage(r.result);
          if (!res.ok) { toast(res.error); return; }
          if (!confirm("Add " + res.entries.length + " entries from this file? Entries with the same id are replaced.")) return;
          tx("readwrite", function (s) { res.entries.forEach(function (e) { s.put(e); }); }).then(function () { toast("Imported."); list(); }).catch(function () { toast("Could not import (storage full or blocked)."); });
        };
        r.onerror = function () { toast("Could not read that file."); };
        r.readAsText(f); ev.target.value = "";
      });
      $("#dmClear").addEventListener("click", function () {
        if (!confirm("Erase every damage entry and photo from this phone? Export a backup first if you need one.")) return;
        tx("readwrite", function (s) { s.clear(); }).then(list);
      });
      api.setPrint(report);
      list();
    };

    // ============================================================ 7. event and aftershock log
    PAGES.log = function (top) {
      var st = obj(KEYS.log); st.entries = arr(st.entries).filter(function (e) { return isFinite(e.t); });
      var STRENGTH = [["weak", "Weak"], ["moderate", "Moderate"], ["strong", "Strong"], ["very strong", "Very strong"]];
      var last = null;
      function persist() { save(KEYS.log, st); }
      function add(kind, note) {
        var e = { id: uid(), t: Date.now(), kind: kind, strength: "", note: note || "" };
        st.entries.push(e); if (st.entries.length > 3000) st.entries.shift();
        persist(); last = kind === "aftershock" ? e.id : null; api.vibrate(60); draw();
        toast((L.LOG_KINDS[kind] || "Note") + " logged at " + L.fmtTime(e.t) + ".");
      }
      function draw() {
        var counts = L.logCounts(st.entries), today = L.dayKey(Date.now());
        var html = '<button class="btn danger big wide" type="button" id="lgShock">Aftershock now</button><p class="muted small">Drop, Cover, Hold On first. Tap when the shaking stops.</p>';
        if (last) html += '<section class="card"><p style="margin-top:0"><b>How strong was it?</b></p>' + seg("strength", STRENGTH, "") + "</section>";
        html += '<section class="card"><h2>Something changed</h2><div class="logbtns">' + ["power", "powerback", "water", "gas", "help", "road"].map(function (k) {
          return '<button class="btn" type="button" data-kind="' + k + '">' + esc(L.LOG_KINDS[k]) + "</button>";
        }).join("") + '</div><div class="row" style="margin-top:10px"><label class="fld grow" style="margin:0"><span>Note</span><input type="text" id="lgNote" autocomplete="off" placeholder="e.g. Water truck at the park" /></label><button class="btn primary" type="button" id="lgAdd">Add note</button></div></section>';
        html += '<section class="card"><h2>Per day</h2>' + (counts.length ? '<div class="tablewrap"><table><thead><tr><th>Day</th><th>Aftershocks</th><th>All entries</th></tr></thead><tbody>' + counts.map(function (c) {
          return "<tr><td>" + esc(c.day === today ? "Today" : c.day) + '</td><td class="num">' + c.aftershocks + '</td><td class="num">' + c.total + "</td></tr>";
        }).join("") + "</tbody></table></div>" : '<p class="muted">Nothing logged yet.</p>') + "</section>";
        var sorted = st.entries.slice().sort(function (a, b) { return b.t - a.t; }), byDay = {};
        sorted.forEach(function (e) { var k = L.dayKey(e.t); (byDay[k] = byDay[k] || []).push(e); });
        html += '<section class="card"><h2>Timeline</h2>' + (sorted.length ? Object.keys(byDay).map(function (k) {
          return '<h3>' + esc(k === today ? "Today" : k) + '</h3><ul class="timeline">' + byDay[k].map(function (e) {
            return '<li class="k-' + esc(e.kind) + '"><span class="tl-t num">' + esc(L.fmtTime(e.t)) + '</span><span class="tl-x"><b>' + esc(L.LOG_KINDS[e.kind] || "Note") + "</b>" + (e.strength ? " (" + esc(e.strength) + ")" : "") + (e.note ? ": " + esc(e.note) : "") + '</span><button class="btn small" type="button" data-rmlog="' + esc(e.id) + '" aria-label="Delete">Delete</button></li>';
          }).join("") + "</ul>";
        }).join("") : '<p class="muted">Entries appear here with their times.</p>') +
          '<div class="row" style="margin-top:10px"><button class="btn primary grow" type="button" id="lgSave">Save as text file</button><button class="btn grow" type="button" id="lgCopy">Copy</button></div></section>';
        top.innerHTML = html;
        $("#lgShock").addEventListener("click", function () { add("aftershock"); });
        onSeg(top, "strength", function (v) { var e = st.entries.filter(function (x) { return x.id === last; })[0]; if (e) e.strength = v; last = null; persist(); draw(); });
        $$("[data-kind]", top).forEach(function (b) { b.addEventListener("click", function () { add(b.dataset.kind); }); });
        $("#lgAdd").addEventListener("click", function () { var n = $("#lgNote").value.trim(); if (!n) { toast("Type a note first."); return; } add("note", n.slice(0, 500)); });
        $$("[data-rmlog]", top).forEach(function (b) { b.addEventListener("click", function () { if (!confirm("Delete this entry?")) return; st.entries = st.entries.filter(function (x) { return x.id !== b.dataset.rmlog; }); persist(); draw(); }); });
        $("#lgSave").addEventListener("click", function () { api.download("ready-log-" + api.today() + ".txt", "Ready event log\n" + (L.logText(st.entries) || "(empty)") + "\n", "text/plain"); });
        $("#lgCopy").addEventListener("click", function () { api.copyText(L.logText(st.entries) || "(empty)"); });
      }
      draw();
    };

    // ============================================================ 8. neighbor network
    PAGES.neighbors = function (top) {
      var T = C.NEIGHBOR_TAGS, st = obj(KEYS.neighbors);
      st.list = arr(st.list).map(function (n) { ["skills", "tools", "needs"].forEach(function (g) { if (!Array.isArray(n[g])) n[g] = []; }); return n; });
      var view = "all", helpTag = "", editing = null;
      var LABEL = {}; ["skills", "tools", "needs", "status"].forEach(function (g) { LABEL[g] = {}; T[g].forEach(function (t) { LABEL[g][t[0]] = t[1]; }); });
      function persist() { save(KEYS.neighbors, st); }
      function chips(n) {
        return ["skills", "tools", "needs"].map(function (g) {
          return n[g].map(function (t) { return '<span class="chip c-' + g + '">' + esc(LABEL[g][t] || t) + "</span>"; }).join("");
        }).join("");
      }
      function form(n) {
        n = n || { name: "", addr: "", phone: "", skills: [], tools: [], needs: [], notes: "" };
        function group(g, title) { return '<p class="muted" style="margin:10px 0 0">' + title + '</p><div class="row">' + T[g].map(function (t) { return '<label class="chk"><input type="checkbox" data-g="' + g + '" value="' + t[0] + '"' + (n[g].indexOf(t[0]) >= 0 ? " checked" : "") + " /> " + esc(t[1]) + "</label>"; }).join("") + "</div>"; }
        return '<div class="grid2">' + fld("Name", 'id="nbName"', n.name) + fld("Address or unit", 'id="nbAddr"', n.addr) + "</div>" + fld("Phone", 'id="nbPhone"', n.phone, "tel") +
          group("skills", "Skills") + group("tools", "Tools and resources") + group("needs", "May need help (ask them first)") +
          fld("Notes", 'id="nbNotes"', n.notes) + '<div class="row"><button class="btn primary grow" type="button" id="nbSave">' + (editing ? "Save changes" : "Add neighbor") + "</button>" + (editing ? '<button class="btn grow" type="button" id="nbCancel">Cancel</button>' : "") + "</div>";
      }
      function printList() {
        printSheet("", "<h1>NEIGHBOR NETWORK</h1><p class=\"pp-note\">Printed " + esc(new Date().toLocaleDateString()) + ". Private: keep with the family plan.</p><table><tr><th>Name</th><th>Address</th><th>Phone</th><th>Skills and tools</th><th>Needs</th><th>Notes</th></tr>" +
          st.list.map(function (n) {
            return "<tr><td>" + esc(n.name) + "</td><td>" + esc(n.addr) + "</td><td>" + esc(n.phone) + "</td><td>" + esc(n.skills.concat(n.tools).map(function (t) { return LABEL.skills[t] || LABEL.tools[t] || t; }).join(", ")) + "</td><td>" + esc(n.needs.map(function (t) { return LABEL.needs[t] || t; }).join(", ")) + "</td><td>" + esc(n.notes) + "</td></tr>";
          }).join("") + "</table>");
      }
      function draw() {
        var shown = view === "first" ? L.checkFirst(st.list) : view === "help" && helpTag ? L.neighborFilter(st.list, helpTag.split(":")[0], helpTag.split(":")[1]) : st.list;
        var opts = T.skills.map(function (t) { return ["skills:" + t[0], t[1]]; }).concat(T.tools.map(function (t) { return ["tools:" + t[0], t[1]]; }));
        top.innerHTML = '<section class="card"><h2>Show</h2>' + seg("view", [["all", "Everyone"], ["first", "Check on first"], ["help", "Who can help with..."]], view) +
          (view === "help" ? '<label class="fld"><span>Help with</span><select id="nbTag"><option value="">Choose...</option>' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === helpTag ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></label>" : "") +
          (view === "first" ? '<p class="muted">People who may need help and are not yet OK: needs help first, then not yet checked.</p>' : "") + "</section>" +
          '<div id="nbList">' + (shown.length ? shown.map(function (n) {
            return '<section class="card nb" data-id="' + esc(n.id) + '"><div class="mhead"><b>' + esc(n.name || "Neighbor") + '</b><span class="muted small">' + (n.status ? esc(LABEL.status[n.status] || "") + (n.st ? " " + esc(when(n.st)) : "") : "Not checked yet") + "</span></div>" +
              (n.addr ? "<div>" + esc(n.addr) + "</div>" : "") + (n.phone ? '<div><a class="tel" href="' + api.telHref(n.phone) + '">' + esc(n.phone) + "</a></div>" : "") +
              '<div class="chips">' + chips(n) + "</div>" + (n.notes ? '<p class="muted small">' + esc(n.notes) + "</p>" : "") +
              seg("ns", T.status, n.status || "", "status nbst") +
              '<div class="row" style="margin-top:8px"><button class="btn small" type="button" data-edit>Edit</button><button class="btn small" type="button" data-rm>Remove</button></div></section>';
          }).join("") : '<p class="muted">' + (st.list.length ? "Nobody matches." : "No neighbors yet. Add the people around you below.") + "</p>") + "</div>" +
          '<section class="card" id="nbForm"><h2>' + (editing ? "Edit neighbor" : "Add a neighbor") + "</h2>" + form(editing ? st.list.filter(function (n) { return n.id === editing; })[0] : null) + "</section>" +
          '<div class="row"><button class="btn primary grow" type="button" id="nbPrint">Print list</button></div>';
        onSeg(top, "view", function (v) { view = v; draw(); });
        var tg = $("#nbTag"); if (tg) tg.addEventListener("change", function () { helpTag = tg.value; draw(); });
        $$(".nb", top).forEach(function (card) {
          var n = st.list.filter(function (x) { return x.id === card.dataset.id; })[0];
          onSeg(card, "ns", function (v) { n.status = n.status === v ? "" : v; n.st = Date.now(); persist(); var y = window.scrollY; draw(); window.scrollTo(0, y); });
          $("[data-edit]", card).addEventListener("click", function () { editing = n.id; draw(); $("#nbForm").scrollIntoView({ block: "start" }); });
          $("[data-rm]", card).addEventListener("click", function () { if (!confirm("Remove " + (n.name || "this neighbor") + "?")) return; st.list = st.list.filter(function (x) { return x !== n; }); persist(); draw(); });
        });
        $("#nbSave").addEventListener("click", function () {
          var name = $("#nbName").value.trim(); if (!name) { toast("Type a name first."); return; }
          var n = editing ? st.list.filter(function (x) { return x.id === editing; })[0] : { id: uid(), status: "", st: 0 };
          n.name = name.slice(0, 100); n.addr = $("#nbAddr").value.trim().slice(0, 200); n.phone = $("#nbPhone").value.trim().slice(0, 40); n.notes = $("#nbNotes").value.trim().slice(0, 1000);
          ["skills", "tools", "needs"].forEach(function (g) { n[g] = $$('[data-g="' + g + '"]', top).filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); });
          if (!editing) st.list.push(n);
          editing = null; persist(); draw(); toast("Saved.");
        });
        var cn = $("#nbCancel"); if (cn) cn.addEventListener("click", function () { editing = null; draw(); });
        $("#nbPrint").addEventListener("click", function () { printList(); window.print(); });
        printList();
      }
      api.setPrint(printList);
      draw();
    };

    // ============================================================ 9. drills and quiz
    PAGES.drills = function (top, bottom, sub, artsEl) {
      var s = SEC.drills, st = obj(KEYS.drills);
      st.done = st.done && typeof st.done === "object" ? st.done : {};
      st.best = st.best && typeof st.best === "object" ? st.best : {};
      var drills = s.articles.filter(function (a) { return a.minutes; });
      var run = null, tick = 0;
      function persist() { save(KEYS.drills, st); }
      function list() {
        stopRun();
        top.innerHTML = '<h2 class="xh">Drills</h2>' + drills.map(function (d) {
          var last = st.done[d.id], age = last ? L.daysBetween(last, Date.now()) : null;
          return '<details class="art drill" id="a-' + esc(d.id) + '"' + (sub === d.id ? " open" : "") + "><summary>" + esc(d.title.replace(/^Drill(?: for kids)?:\s*/, "")) +
            ' <small class="muted" style="font-weight:500">' + d.minutes + " min</small>" + (last ? (age > 120 ? '<span class="badge due">Due</span>' : '<span class="badge ok">Done</span>') : "") + '</summary><div class="body">' +
            '<p class="muted">' + (last ? "Last done " + esc(last) + "." : "Not done yet.") + "</p>" + api.renderBlocks(d.blocks) +
            '<button class="btn primary big wide" type="button" data-run="' + esc(d.id) + '">Run this drill</button></div></details>';
        }).join("") + '<div class="row" style="margin:4px 0 14px"><button class="btn grow" type="button" id="drIcs">Quarterly reminder (.ics)</button></div>';
        $$("[data-run]", top).forEach(function (b) { b.addEventListener("click", function () { startRun(b.dataset.run); }); });
        $("#drIcs").addEventListener("click", function () { api.download("ready-drills.ics", L.makeDrillIcs(new Date(), drills.map(function (d) { return d.title.replace(/^Drill(?: for kids)?:\s*/, ""); })), "text/calendar"); });
      }
      function stopRun() { clearInterval(tick); if (run) api.keepAwake(false); run = null; }
      function startRun(id) {
        var d = drills.filter(function (x) { return x.id === id; })[0]; if (!d) return;
        run = { d: d, i: 0, t0: Date.now(), stepT0: Date.now() };
        api.keepAwake(true);
        drawRun(); tick = setInterval(timers, 250);
        window.scrollTo(0, top.getBoundingClientRect().top + window.scrollY - 70);
      }
      function timers() {
        if (!run || !$("#rnClock")) return;
        $("#rnClock").textContent = L.fmtClock(Date.now() - run.t0);
        var need = (run.d.times || [])[run.i] || 0, c = $("#rnCount");
        if (need && c) {
          var left = need * 1000 - (Date.now() - run.stepT0);
          c.textContent = left > 0 ? Math.ceil(left / 1000) + " s" : "Done";
          if (left <= 0 && !run.beeped) { run.beeped = true; api.beep(2); api.vibrate([200, 100, 200]); }
        }
      }
      function drawRun() {
        var steps = run.d.blocks[0].steps, i = run.i, need = (run.d.times || [])[i] || 0;
        top.innerHTML = '<section class="card runner"><div class="row"><b class="grow">' + esc(run.d.title) + '</b><span class="bigread num" id="rnClock">0:00</span></div>' +
          '<p class="muted">Step ' + (i + 1) + " of " + steps.length + '</p><p class="rnstep">' + md(steps[i]) + "</p>" +
          (need ? '<p class="result-dose num" id="rnCount" aria-live="polite">' + need + " s</p>" : "") +
          '<div class="row"><button class="btn big grow" type="button" id="rnBack"' + (i ? "" : " disabled") + '>Back</button>' +
          (i < steps.length - 1 ? '<button class="btn primary big grow" type="button" id="rnNext">Next</button>' : '<button class="btn primary big grow" type="button" id="rnDone">Finish</button>') + "</div>" +
          '<button class="btn small" type="button" id="rnStop" style="margin-top:10px">Stop drill</button></section>';
        timers();
        $("#rnBack").addEventListener("click", function () { if (run.i) { run.i--; run.stepT0 = Date.now(); run.beeped = false; drawRun(); } });
        var nx = $("#rnNext"); if (nx) nx.addEventListener("click", function () { run.i++; run.stepT0 = Date.now(); run.beeped = false; drawRun(); });
        var dn = $("#rnDone"); if (dn) dn.addEventListener("click", function () {
          var took = L.fmtClock(Date.now() - run.t0);
          st.done[run.d.id] = api.today(); persist(); sub = run.d.id; list(); toast("Drill done in " + took + ". Marked for today.");
        });
        $("#rnStop").addEventListener("click", function () { list(); });
      }
      api.onLeave(stopRun);

      // quiz
      var q = null;
      function quizStart(level) { q = { level: level, ids: L.pickQuiz(C.QUIZ, level, 10), i: 0, score: 0, answered: -1 }; quizDraw(); }
      function quizDraw() {
        var box = $("#quizBox"); if (!box) return;
        if (!q) {
          box.innerHTML = '<p>Ten questions from this guide. Read them out loud and answer together.</p><div class="row"><button class="btn primary big grow" type="button" data-lv="kids">Kids</button><button class="btn primary big grow" type="button" data-lv="adults">Adults</button></div>' +
            ["kids", "adults"].map(function (lv) { var b = st.best[lv]; return b ? '<p class="muted small">Best ' + lv + ": " + b.score + " of " + b.total + " " + stars(L.quizStars(b.score, b.total)) + "</p>" : ""; }).join("");
          $$("[data-lv]", box).forEach(function (b) { b.addEventListener("click", function () { quizStart(b.dataset.lv); }); });
          return;
        }
        if (q.i >= q.ids.length) {
          var n = q.ids.length, sc = L.quizStars(q.score, n), b = st.best[q.level];
          if (!b || q.score / n > b.score / b.total) { st.best[q.level] = { score: q.score, total: n }; persist(); }
          box.innerHTML = '<div class="qdone"><div class="stars" aria-label="' + sc + ' of 3 stars">' + stars(sc) + '</div><p class="bigread">' + q.score + " of " + n + "</p><p>" +
            (sc === 3 ? "Excellent. You are ready." : sc === 2 ? "Great work. Read the cards for the ones you missed." : sc === 1 ? "Good start. Try again after reading the guide together." : "Keep practicing. Read the cards together and try again.") + "</p>" +
            '<div class="row"><button class="btn primary big grow" type="button" id="qAgain">Play again</button><button class="btn big grow" type="button" id="qLevel">Change level</button></div></div>';
          $("#qAgain").addEventListener("click", function () { quizStart(q.level); });
          $("#qLevel").addEventListener("click", function () { q = null; quizDraw(); });
          return;
        }
        var item = C.QUIZ[q.ids[q.i]], ans = q.answered;
        box.innerHTML = '<p class="muted">' + (q.level === "kids" ? "Kids" : "Adults") + ": question " + (q.i + 1) + " of " + q.ids.length + " &middot; score " + q.score + '</p><p class="qq">' + esc(item.q) + "</p>" +
          '<div class="qopts">' + item.a.map(function (o, i) {
            var cls = ans < 0 ? "" : i === item.c ? " right" : i === ans ? " wrong" : "";
            return '<button class="btn qopt' + cls + '" type="button" data-a="' + i + '"' + (ans >= 0 ? " disabled" : "") + ">" + (ans >= 0 && i === item.c ? "\u2713 " : ans === i ? "\u2715 " : "") + esc(o) + "</button>";
          }).join("") + "</div>" +
          (ans >= 0 ? '<div class="' + (ans === item.c ? "tip" : "warn") + '" aria-live="polite"><b>' + (ans === item.c ? "Right!" : "Not quite.") + "</b> " + esc(item.why) + (item.route ? ' <a href="#' + esc(item.route) + '">Read more</a>' : "") + "</div>" +
            '<button class="btn primary big wide" type="button" id="qNext">' + (q.i < q.ids.length - 1 ? "Next question" : "See score") + "</button>" : "");
        $$("[data-a]", box).forEach(function (b) { b.addEventListener("click", function () { if (q.answered >= 0) return; q.answered = +b.dataset.a; if (q.answered === item.c) q.score++; quizDraw(); }); });
        var nx = $("#qNext"); if (nx) { nx.addEventListener("click", function () { q.i++; q.answered = -1; quizDraw(); }); nx.focus({ preventScroll: true }); }
      }
      function stars(n) { var out = ""; for (var i = 0; i < 3; i++) out += '<span class="star' + (i < n ? " on" : "") + '">\u2605</span>'; return out; }
      artsEl.innerHTML = '<section class="card" id="a-quiz"><h2>Family quiz</h2><div id="quizBox"></div></section>' +
        articlesHtml({ articles: s.articles.filter(function (a) { return !a.minutes; }) }, sub, "");
      list(); quizDraw();
    };
    PAGES.drills.ownArticles = true;

    // ============================================================ 10. calm kit
    PAGES.calm = function (top, bottom) {
      var st = obj(KEYS.calm); st.entries = arr(st.entries);
      var MOOD = [["1", "1 Very low"], ["2", "2 Low"], ["3", "3 OK"], ["4", "4 Good"], ["5", "5 Very good"]];
      var mood = "";
      top.innerHTML = '<div class="callhelp"><b>In crisis?</b>Call or text <a href="tel:988">988</a> (Suicide and Crisis Lifeline), any time. Danger right now: call <a href="tel:911">911</a>.</div>' +
        '<section class="card" id="a-box"><h2>Box breathing</h2><p>Follow the dot. In for 4, hold for 4, out for 4, hold for 4.</p><div id="cBreathe"></div></section>';
      api.mountBreathing($("#cBreathe"));
      function draw() {
        bottom.innerHTML = '<section class="card" id="a-journal"><h2>Private check-in</h2><p class="muted">How are you right now? Saved only on this phone.</p>' + seg("mood", MOOD, mood, "mood") +
          '<label class="fld"><span>Note (optional)</span><textarea id="cjNote" rows="3"></textarea></label><button class="btn primary wide" type="button" id="cjSave">Save check-in</button>' +
          (st.entries.length ? '<ul class="journal">' + st.entries.slice().reverse().slice(0, 60).map(function (e) {
            return '<li><span class="jm m' + esc(e.mood) + '">' + esc(e.mood) + '</span><span class="grow"><b>' + esc(when(e.t)) + "</b>" + (e.note ? "<br>" + esc(e.note) : "") + '</span><button class="btn small" type="button" data-rmj="' + esc(e.id) + '">Delete</button></li>';
          }).join("") + "</ul>" : "") +
          (st.entries.length >= 3 ? '<p class="muted small">' + esc(trend()) + "</p>" : "") +
          (st.entries.length ? '<button class="btn small" type="button" id="cjClear">Erase journal</button>' : "") + "</section>";
        onSeg(bottom, "mood", function (v, b) { mood = v; $$('[data-seg="mood"] button', bottom).forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); });
        $("#cjSave").addEventListener("click", function () {
          if (!mood) { toast("Pick a number from 1 to 5 first."); return; }
          st.entries.push({ id: uid(), t: Date.now(), mood: +mood, note: $("#cjNote").value.trim().slice(0, 2000) }); if (st.entries.length > 1000) st.entries.shift();
          save(KEYS.calm, st); mood = ""; draw(); toast("Saved. Be kind to yourself.");
        });
        $$("[data-rmj]", bottom).forEach(function (b) { b.addEventListener("click", function () { st.entries = st.entries.filter(function (e) { return e.id !== b.dataset.rmj; }); save(KEYS.calm, st); draw(); }); });
        var cl = $("#cjClear"); if (cl) cl.addEventListener("click", function () { if (!confirm("Erase every check-in from this phone?")) return; st.entries = []; save(KEYS.calm, st); draw(); });
      }
      function trend() {
        var last = st.entries.slice(-5), low = last.filter(function (e) { return e.mood <= 2; }).length;
        return low >= 3 ? "Several low check-ins in a row. Talk to someone you trust, and see Signs to get help above. Call or text 988 if you are in crisis." : "Recent check-ins average " + (last.reduce(function (a, e) { return a + e.mood; }, 0) / last.length).toFixed(1) + " out of 5.";
      }
      draw();
    };

    return {
      has: function (id) { return !!(SEC[id] && PAGES[id]); },
      title: function (id) { return SEC[id] ? SEC[id].title : "Ready"; },
      render: render,
    };
  };
})();
