// Ready Ask: pure logic for the offline assistant. No DOM, no storage, no clock.
// Query cleanup and search over the guide, turning guide cards into plain text,
// the grounded system prompt, picking a model from WebLLM's list, and sizes.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReadyAsk = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ------------------------------------------------------------ models
  // Download sizes are estimates for the q4 builds (weights, model library and
  // tokenizer). WebLLM's list only gives graphics memory (vram_required_MB).
  var MODELS = {
    small: {
      label: "Smaller and quicker",
      prefer: ["Qwen2.5-0.5B-Instruct", "Llama-3.2-1B-Instruct", "Qwen3-0.6B"],
      sizes: { "Qwen2.5-0.5B-Instruct": 300, "Llama-3.2-1B-Instruct": 720, "Qwen3-0.6B": 350 },
      range: [600, 1300],
    },
    big: {
      label: "Better answers, bigger download",
      prefer: ["Qwen2.5-1.5B-Instruct", "Llama-3.2-3B-Instruct", "Qwen2.5-3B-Instruct"],
      sizes: { "Qwen2.5-1.5B-Instruct": 900, "Llama-3.2-3B-Instruct": 1800, "Qwen2.5-3B-Instruct": 1750 },
      range: [1300, 3000],
    },
  };
  var SKIP = /coder|math|jpn|deepseek|r1-|hermes|vision|embed|-1k$/i;

  function baseName(id) { return String(id).replace(/-q\d+f\d+(_\d+)?-MLC.*$/, ""); }
  function quantOf(id) { var m = /-(q\d+f\d+)/.exec(String(id)); return m ? m[1] : ""; }

  // Pick a model for a tier. opts.f16: the graphics chip supports 16-bit
  // shaders (q4f16 builds); otherwise use the q4f32 builds.
  function chooseModel(list, opts) {
    opts = opts || {};
    var tier = MODELS[opts.tier] ? opts.tier : "small";
    var want = opts.f16 === false ? "q4f32" : "q4f16";
    var usable = (list || []).filter(function (m) {
      return m && m.model_id && !m.model_type && quantOf(m.model_id) === want && !SKIP.test(m.model_id);
    });
    var t = MODELS[tier], pick = null;
    for (var i = 0; i < t.prefer.length && !pick; i++) {
      for (var j = 0; j < usable.length; j++) if (baseName(usable[j].model_id) === t.prefer[i]) { pick = usable[j]; break; }
    }
    if (!pick) {
      // Fallback for a future list: the smallest low resource model in range.
      var cand = usable.filter(function (m) {
        var v = Number(m.vram_required_MB) || 0;
        return m.low_resource_required && v >= t.range[0] && v <= t.range[1] && /instruct|chat|-it/i.test(m.model_id);
      }).sort(function (a, b) { return a.vram_required_MB - b.vram_required_MB; });
      pick = cand[0] || null;
    }
    if (!pick) return null;
    var base = baseName(pick.model_id);
    var size = t.sizes[base] || Math.round((Number(pick.vram_required_MB) || 1000) * 0.6);
    return { id: pick.model_id, name: prettyName(base), tier: tier, label: t.label, sizeMB: size, vramMB: Math.round(Number(pick.vram_required_MB) || 0), lowResource: !!pick.low_resource_required };
  }
  function prettyName(base) { return String(base).replace(/-Instruct$/, "").replace(/-/g, " "); }

  function formatSize(mb) {
    mb = Number(mb);
    if (!(mb > 0) || !isFinite(mb)) return "unknown size";
    if (mb < 1) return "under 1 MB";
    if (mb < 1000) return (mb < 100 ? Math.round(mb) : Math.round(mb / 10) * 10) + " MB";
    var gb = mb / 1000;
    return (Math.round(gb * 10) / 10).toFixed(1).replace(/\.0$/, "") + " GB";
  }

  // ------------------------------------------------------------ query
  var STOP = ("a an the and or but if is are was were be been am i im me my we our us you your he she they them it its " +
    "this that these those there here what whats how do does did can could should would will shall may might must " +
    "to of in on at for with from by about into after before during without when where which who whom why " +
    "someone somebody anyone person people help please tell need want get got have has had just really very " +
    "keep make go going know any some lot lots so too much many badly bad").split(" ");
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });
  // A few everyday words that the guide spells another way.
  var ALIAS = { kid: "kids", children: "kids", child: "kids", calm: "calm kids", scared: "panic", anxious: "panic",
    bleed: "bleeding", blood: "bleeding", purify: "purify", clean: "purify", drinking: "water", fridge: "food",
    refrigerator: "food", freezer: "food", smell: "gas", leak: "gas", quake: "earthquake", shaking: "earthquake",
    burn: "burns", burned: "burns", broken: "fracture", bone: "fracture", heart: "cpr", breathing: "cpr" };

  function norm(s) {
    return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  // The whole guide is about these, so they only steer a search when nothing else is asked.
  var DOMAIN = { earthquake: 1, earthquakes: 1, quake: 1, emergency: 1, disaster: 1 };
  function keyTerms(q) {
    var out = [], n = norm(q);
    n.split(" ").forEach(function (w) {
      if (!w || STOPSET[w] || (w.length < 2 && !/\d/.test(w))) return;
      if (out.indexOf(w) < 0) out.push(w);
    });
    var specific = out.filter(function (w) { return !DOMAIN[w]; });
    return specific.length ? specific : out;
  }

  // Search with the hub's own search: all key words first, then each word on
  // its own (and its alias) merged by score, so plain questions still match.
  function askSearch(L, index, q, n) {
    n = n || 6;
    var terms = keyTerms(q);
    if (!terms.length) return [];
    var byRoute = {}, order = [];
    function add(list, boost) {
      list.forEach(function (r) {
        if (!byRoute[r.route]) { byRoute[r.route] = { route: r.route, title: r.title, section: r.section, snippet: r.snippet, score: 0 }; order.push(r.route); }
        byRoute[r.route].score += r.score * boost;
      });
    }
    add(L.search(index, terms.join(" "), n * 2), 3);
    // "How much water" is asking for an amount.
    if (/\bhow (much|many)\b/.test(norm(q))) add(L.search(index, terms.concat("amount").join(" "), n * 2), 4);
    terms.forEach(function (t) {
      add(L.search(index, t, n * 2), 1);
      if (ALIAS[t] && ALIAS[t] !== t) add(L.search(index, ALIAS[t], n * 2), 1);
    });
    order.forEach(function (r) { if (r.indexOf("/") < 0) byRoute[r].score *= 0.6; }); // prefer specific cards over whole sections
    return order.map(function (r) { return byRoute[r]; })
      .sort(function (a, b) { return b.score - a.score || a.title.localeCompare(b.title); })
      .slice(0, n);
  }

  // ------------------------------------------------------------ cards
  function plain(s) { return String(s == null ? "" : s).replace(/\*\*/g, "").replace(/\s+/g, " ").trim(); }

  function blockLines(blocks, out) {
    (blocks || []).forEach(function (b) {
      if (b.steps) b.steps.forEach(function (s) { out.push({ k: "step", t: s }); });
      else if (b.p) out.push({ k: "p", t: b.p });
      else if (b.h) out.push({ k: "h", t: b.h });
      else if (b.list) b.list.forEach(function (s) { out.push({ k: "li", t: s }); });
      else if (b.dont) b.dont.forEach(function (s) { out.push({ k: "dont", t: s }); });
      else if (b.warn) out.push({ k: "warn", t: b.warn });
      else if (b.tip) out.push({ k: "tip", t: b.tip });
      else if (b.check && b.items) b.items.forEach(function (it) { out.push({ k: "step", t: it[1] }); });
      else if (b.table && b.table.rows) {
        var head = b.table.head || [];
        b.table.rows.forEach(function (row) {
          var parts = row.slice(1).map(function (c, i) { return (head[i + 1] ? head[i + 1] + ": " : "") + c; });
          out.push({ k: "li", t: (head[0] ? head[0] + " " : "") + row[0] + ". " + parts.join("; ") });
        });
      }
    });
    return out;
  }

  // The guide card for a route, as lines the page and the prompt can use.
  function cardFor(C, route) {
    var parts = String(route).split("/"), sec = parts[0], id = parts[1];
    var secs = (C.SECTIONS || []).concat(C.EXTRAS || []), s = null, i;
    for (i = 0; i < secs.length; i++) if (secs[i].id === sec) s = secs[i];
    var secTitle = s ? s.title : sec;
    function find(list) { for (var j = 0; j < (list || []).length; j++) if (list[j].id === id) return list[j]; return null; }
    var lines = [], title = secTitle, call = "";
    if (sec === "firstaid" && id) {
      var f = find(C.FIRST_AID); if (!f) return null;
      title = f.title; call = f.call || "";
      f.steps.forEach(function (t) { lines.push({ k: "step", t: t }); });
      (f.dont || []).forEach(function (t) { lines.push({ k: "dont", t: t }); });
      if (f.note) lines.push({ k: "tip", t: f.note });
    } else if (sec === "tools" && id) {
      var tool = find(C.TOOLS); if (!tool) return null;
      title = tool.title; lines.push({ k: "p", t: tool.short });
    } else if (sec === "kits" && id) {
      var kit = find(C.KITS); if (!kit) return null;
      title = kit.title; lines.push({ k: "p", t: kit.intro });
      kit.items.forEach(function (it) { lines.push({ k: "li", t: String(it.t).replace(/\{[a-z0-9]+\}/gi, "enough") }); });
    } else if (sec === "library" && id === "spanish") {
      title = "Spanish emergency phrases";
      (C.PHRASES || []).slice(0, 12).forEach(function (p) { lines.push({ k: "li", t: p.en + " = " + p.es }); });
    } else if (sec === "library" && id && find(C.KNOTS)) {
      var knot = find(C.KNOTS); title = "Knot: " + knot.title;
      lines.push({ k: "p", t: knot.use }); knot.steps.forEach(function (t) { lines.push({ k: "step", t: t }); });
    } else if (s && id) {
      var a = find(s.articles); if (!a) return null;
      title = a.title; blockLines(a.blocks, lines);
    } else if (sec === "kids" && C.KIDS && C.KIDS.story) {
      lines.push({ k: "p", t: s ? s.intro : "" });
      C.KIDS.story.forEach(function (x) { lines.push({ k: "h", t: x.h }); lines.push({ k: "p", t: x.p }); });
    } else if (s) {
      lines.push({ k: "p", t: s.intro || s.short || "" });
      (s.articles || []).forEach(function (x) { lines.push({ k: "li", t: x.title }); });
    } else return null;
    return { route: route, title: title, section: secTitle, call: call, lines: lines.filter(function (l) { return l.t; }) };
  }

  function cardText(card, maxChars) {
    var out = [], n = 0;
    card.lines.forEach(function (l) {
      var pre = l.k === "step" ? (++n) + ". " : l.k === "dont" ? "Do not: " : l.k === "warn" ? "Warning: " : l.k === "h" ? "" : "- ";
      if (l.k === "dont") pre = /^do not/i.test(plain(l.t)) ? "" : "Avoid: ";
      out.push(pre + plain(l.t) + (l.k === "h" ? ":" : ""));
    });
    if (card.call) out.push("When to call 911: " + plain(card.call));
    var txt = out.join("\n");
    if (maxChars && txt.length > maxChars) {
      txt = txt.slice(0, maxChars);
      var cut = txt.lastIndexOf("\n");
      if (cut > maxChars * 0.5) txt = txt.slice(0, cut);
      txt += "\n(more in the guide)";
    }
    return txt;
  }

  // ------------------------------------------------------------ prompt
  var CHARS_PER_TOKEN = 4;
  var RULES = [
    "You are an emergency assistant for a family in El Segundo, California, after a disaster (such as a big earthquake). There is no internet. You run on their phone.",
    "Answer briefly, in plain words, with short numbered steps. Put the most urgent step first.",
    "For safety critical facts (medicine doses, CPR depth and rate, bleach amounts, gas shutoff, food and water safety, when to call 911) use ONLY the reference passages below. If they do not cover it, say: I'm not sure, check the Ready guide.",
    "If someone may be in danger of dying (not breathing, heavy bleeding, chest pain, stroke signs, unconscious), tell them to call 911 first if phones work, or send someone to the nearest fire station.",
    "Never invent phone numbers, addresses, places or medicine doses. The only numbers you may give are 911 and numbers that appear in the passages.",
    "You are not a doctor. Do not diagnose. Keep answers under 150 words.",
  ];

  // hits: search results ({route,...}); C: content. Returns the passages kept.
  function buildPassages(C, hits, opts) {
    opts = opts || {};
    var budget = (opts.tokens || 1500) * CHARS_PER_TOKEN;
    var max = opts.max || 6, perCard = opts.perCard || 1800;
    var out = [], used = 0;
    for (var i = 0; i < (hits || []).length && out.length < max; i++) {
      var card = cardFor(C, hits[i].route);
      if (!card) continue;
      var head = "[" + (out.length + 1) + "] " + card.title + " (guide: " + card.route + ")\n";
      var room = budget - used - head.length;
      if (room < 200) break;
      var body = cardText(card, Math.min(perCard, room));
      out.push({ n: out.length + 1, route: card.route, title: card.title, score: hits[i].score || 0, text: head + body });
      used += head.length + body.length + 2;
    }
    return out;
  }

  function buildSystemPrompt(passages) {
    var p = RULES.join("\n");
    if (passages && passages.length) {
      p += "\n\nREFERENCE PASSAGES from the family's Ready guide (vetted; Red Cross, CDC, FEMA, AHA):\n\n" + passages.map(function (x) { return x.text; }).join("\n\n");
      p += "\n\nWhen you use a passage, mention its title so the family can open it.";
    } else {
      p += "\n\nNo reference passages matched this question. Give only general, cautious advice, and say: I'm not sure, check the Ready guide.";
    }
    return p;
  }

  // history: [{q, a}] older turns (AI answers only). Keeps the last two.
  function buildMessages(system, history, question) {
    var msgs = [{ role: "system", content: system }];
    (history || []).slice(-2).forEach(function (h) {
      if (!h || !h.q || !h.a) return;
      msgs.push({ role: "user", content: String(h.q).slice(0, 400) });
      msgs.push({ role: "assistant", content: String(h.a).slice(0, 700) });
    });
    msgs.push({ role: "user", content: String(question).slice(0, 600) });
    return msgs;
  }
  function estTokens(s) { return Math.ceil(String(s || "").length / CHARS_PER_TOKEN); }

  // Search mode: the best cards with their lines, ready to show.
  // Whole-section overviews only fill in when there are too few specific cards.
  function guideRoutes(L, index, q, n) {
    n = n || 3;
    var hits = askSearch(L, index, q, n + 3), spec = hits.filter(function (h) { return h.route.indexOf("/") > 0; });
    var pick = spec.length >= n ? spec : hits;
    return pick.slice(0, n).map(function (h) { return h.route; });
  }
  function fallbackAnswer(C, L, index, q, n) {
    return guideRoutes(L, index, q, n || 3).map(function (r) { return cardFor(C, r); }).filter(Boolean);
  }

  // Sources to show under an AI answer: the strongest passages that were in
  // the prompt (at most 4, and none far weaker than the best one).
  function sourceChips(passages, max) {
    var list = passages || [], top = 0;
    list.forEach(function (p) { if ((p.score || 0) > top) top = p.score || 0; });
    return list.filter(function (p, i) { return i === 0 || !top || (p.score || 0) >= top * 0.3; }).slice(0, max || 4)
      .map(function (p) { return { route: p.route, title: p.title, href: "index.html#" + p.route }; });
  }

  var STARTERS = ["How do I purify water?", "Someone is bleeding badly", "I smell gas", "How do I keep food safe without power?", "How do I calm my kids?"];

  return {
    MODELS: MODELS, chooseModel: chooseModel, baseName: baseName, quantOf: quantOf, formatSize: formatSize,
    keyTerms: keyTerms, askSearch: askSearch, plain: plain, cardFor: cardFor, cardText: cardText,
    RULES: RULES, buildPassages: buildPassages, buildSystemPrompt: buildSystemPrompt, buildMessages: buildMessages,
    estTokens: estTokens, guideRoutes: guideRoutes, fallbackAnswer: fallbackAnswer, sourceChips: sourceChips, STARTERS: STARTERS,
  };
});
