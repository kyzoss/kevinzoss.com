"use strict";
// Ready Ask: the offline assistant. Pure logic only; the model is never loaded here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const C = require("../private/ready/content.js");
const L = require("../private/ready/logic.js");
const A = require("../private/ready/asklogic.js");

const DIR = path.join(__dirname, "..", "private", "ready");
const DASH = String.fromCharCode(0x2014);
const idx = L.buildIndex(C);
const OWN = ["ask.html", "ask.js", "ask.css", "asklogic.js", "llm/worker.js"];

// A slice of WebLLM 0.2.89's prebuiltAppConfig.model_list (ids, graphics memory, flags).
const LIST = [
  ["Llama-3.2-1B-Instruct-q4f32_1-MLC", 1128.82, true], ["Llama-3.2-1B-Instruct-q4f16_1-MLC", 879.04, true],
  ["Llama-3.2-3B-Instruct-q4f16_1-MLC", 2263.69, true], ["SmolLM2-360M-Instruct-q4f16_1-MLC", 376.06, true],
  ["Qwen2.5-0.5B-Instruct-q4f16_1-MLC", 944.62, true], ["Qwen2.5-0.5B-Instruct-q4f32_1-MLC", 1060.2, true],
  ["Qwen2.5-0.5B-Instruct-q0f16-MLC", 1624.12, true], ["Qwen2.5-1.5B-Instruct-q4f16_1-MLC", 1629.75, true],
  ["Qwen2.5-1.5B-Instruct-q4f32_1-MLC", 1888.97, true], ["Qwen2.5-Coder-0.5B-Instruct-q4f16_1-MLC", 944.62, true],
  ["Qwen2.5-7B-Instruct-q4f16_1-MLC", 5106.67, false], ["snowflake-arctic-embed-s-q0f32-MLC-b4", 238.71, true, 1],
].map(([id, v, lr, type]) => ({ model_id: id, vram_required_MB: v, low_resource_required: lr, model_type: type }));

test("model choice: small tier picks Qwen2.5 0.5B q4f16, and q4f32 without 16 bit shaders", () => {
  const a = A.chooseModel(LIST, { tier: "small", f16: true });
  assert.equal(a.id, "Qwen2.5-0.5B-Instruct-q4f16_1-MLC");
  assert.equal(a.sizeMB, 300);
  assert.equal(a.lowResource, true);
  assert.equal(A.chooseModel(LIST, { tier: "small", f16: false }).id, "Qwen2.5-0.5B-Instruct-q4f32_1-MLC");
  assert.equal(A.chooseModel(LIST, {}).id, "Qwen2.5-0.5B-Instruct-q4f16_1-MLC");
});

test("model choice: big tier is a 1.5B to 3B model with a bigger download", () => {
  const b = A.chooseModel(LIST, { tier: "big", f16: true });
  assert.equal(b.id, "Qwen2.5-1.5B-Instruct-q4f16_1-MLC");
  assert.ok(b.sizeMB > A.chooseModel(LIST, { tier: "small", f16: true }).sizeMB);
  assert.match(b.label, /Better answers, bigger download/);
});

test("model choice: falls back to the smallest low resource instruct model in range, skips coders and embeddings", () => {
  const list = LIST.filter((m) => !/Qwen2\.5-(0\.5|1\.5)B-Instruct|Llama-3\.2/.test(m.model_id))
    .concat([{ model_id: "Future-1B-Instruct-q4f16_1-MLC", vram_required_MB: 1100, low_resource_required: true },
      { model_id: "Future-0.9B-Instruct-q4f16_1-MLC", vram_required_MB: 800, low_resource_required: true },
      { model_id: "Big-1B-Instruct-q4f16_1-MLC", vram_required_MB: 900, low_resource_required: false }]);
  const a = A.chooseModel(list, { tier: "small", f16: true });
  assert.equal(a.id, "Future-0.9B-Instruct-q4f16_1-MLC");
  assert.ok(!/Coder|embed/.test(a.id));
  assert.equal(A.chooseModel([], { tier: "small" }), null);
  assert.equal(A.chooseModel(null), null);
});

test("download sizes format for people", () => {
  assert.equal(A.formatSize(300), "300 MB");
  assert.equal(A.formatSize(287), "290 MB");
  assert.equal(A.formatSize(42.4), "42 MB");
  assert.equal(A.formatSize(900), "900 MB");
  assert.equal(A.formatSize(1800), "1.8 GB");
  assert.equal(A.formatSize(2000), "2 GB");
  assert.equal(A.formatSize(0.4), "under 1 MB");
  assert.equal(A.formatSize(0), "unknown size");
  assert.equal(A.formatSize("x"), "unknown size");
});

test("plain questions find the right guide cards (starter questions)", () => {
  const top = (q) => A.askSearch(L, idx, q, 6).map((r) => r.route);
  assert.ok(top("How do I purify water?").includes("water/purify"));
  assert.equal(top("Someone is bleeding badly")[0], "firstaid/bleeding");
  assert.equal(top("I smell gas")[0], "home/gas");
  assert.equal(top("How do I keep food safe without power?")[0], "water/foodsafety");
  assert.ok(top("How do I calm my kids?").some((r) => r === "kids" || r === "firstaid/panic"));
  assert.ok(top("my dad has chest pain").includes("firstaid/heart"));
  assert.deepEqual(top("how do I"), []);
  assert.deepEqual(top("xyzzy"), []);
  assert.deepEqual(A.keyTerms("How do I purify the water?"), ["purify", "water"]);
});

test("grounded prompt: safety rules, cited guide routes, and vetted numbers", () => {
  const hits = A.askSearch(L, idx, "How do I purify water?", 6);
  const passages = A.buildPassages(C, hits, { tokens: 1500, max: 6 });
  const sys = A.buildSystemPrompt(passages);
  assert.match(sys, /El Segundo/);
  assert.match(sys, /numbered steps/);
  assert.match(sys, /use ONLY the reference passages/);
  assert.match(sys, /I'm not sure, check the Ready guide/);
  assert.match(sys, /call 911/);
  assert.match(sys, /Never invent phone numbers/);
  assert.match(sys, /not a doctor/);
  assert.match(sys, /\(guide: water\/purify\)/);
  assert.match(sys, /8 drops per gallon/); // the bleach table survives as text
  assert.ok(!sys.includes("**"), "markdown stripped");
  const chips = A.sourceChips(passages);
  assert.ok(chips.some((c) => c.href === "index.html#water/purify"));
  for (const c of chips) assert.match(c.href, /^index\.html#[a-z0-9]+(\/[a-z0-9-]+)?$/);
});

test("grounded prompt respects the token budget and passage count", () => {
  const hits = A.askSearch(L, idx, "water", 10);
  for (const tokens of [300, 800, 1500]) {
    const p = A.buildPassages(C, hits, { tokens, max: 6 });
    const chars = p.reduce((n, x) => n + x.text.length, 0);
    assert.ok(chars <= tokens * 4, tokens + " tokens: " + chars + " chars");
    assert.ok(p.length >= 1 && p.length <= 6);
  }
  const full = A.buildSystemPrompt(A.buildPassages(C, A.askSearch(L, idx, "bleeding cuts burns", 6)));
  assert.ok(A.estTokens(full) < 2200, "system prompt fits a 4k context with room to answer: " + A.estTokens(full));
  assert.match(A.buildSystemPrompt([]), /No reference passages matched/);
});

test("messages keep only the last two turns and trim long text", () => {
  const hist = [1, 2, 3, 4].map((n) => ({ q: "q" + n, a: "a".repeat(2000) }));
  const m = A.buildMessages("SYS", hist, "now?");
  assert.equal(m[0].role, "system");
  assert.equal(m.length, 1 + 4 + 1);
  assert.equal(m[1].content, "q3");
  assert.ok(m[2].content.length <= 700);
  assert.deepEqual(m[m.length - 1], { role: "user", content: "now?" });
  assert.equal(A.buildMessages("S", null, "x").length, 2);
});

test("search mode answer: cards with their vetted steps and 911 line", () => {
  const cards = A.fallbackAnswer(C, L, idx, "Someone is bleeding badly", 3);
  assert.equal(cards[0].route, "firstaid/bleeding");
  assert.ok(cards[0].lines.filter((l) => l.k === "step").length >= 3);
  assert.ok(cards[0].call.length > 10);
  const gas = A.fallbackAnswer(C, L, idx, "I smell gas")[0];
  assert.equal(gas.route, "home/gas");
  assert.ok(gas.lines.length > 2);
  assert.ok(A.cardFor(C, "kids").lines.some((l) => /turtle/i.test(l.t)));
  assert.equal(A.cardFor(C, "firstaid/nope"), null);
  assert.equal(A.cardFor(C, "nope"), null);
  assert.match(A.cardText(A.cardFor(C, "firstaid/cpr")), /100 to 120 per minute/);
  assert.match(A.cardText(A.cardFor(C, "firstaid/cpr"), 300), /more in the guide/);
});

test("every route the search can return makes a card", () => {
  for (const e of idx) assert.ok(A.cardFor(C, e.route), "card for " + e.route);
});

test("page contract: ask.html head, links, scripts, no em dash or external URLs", () => {
  const html = fs.readFileSync(path.join(DIR, "ask.html"), "utf8");
  const head = html.slice(html.indexOf("<head>") + 6);
  assert.match(head.replace(/\s+/g, " ").trim(), /^<meta charset="utf-8" \/> <base href="\/play\/ready\/" \/>/);
  assert.ok(html.includes('<meta name="robots" content="noindex" />'));
  assert.ok(html.includes('<meta name="theme-color" content="#F3EDE3" />'));
  assert.ok(html.includes("<title>Ask</title>"));
  assert.ok(html.includes('href="index.html"') && html.includes('href="/play/"'));
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const u = m[1];
    assert.ok(u === "/play/" || u === "/play/ready/" || u.startsWith("tel:") || /^[a-z0-9-]+\.(js|css|html)$/.test(u), "asset path " + u);
  }
  for (const f of OWN) {
    const txt = fs.readFileSync(path.join(DIR, f), "utf8");
    assert.ok(!txt.includes(DASH), "em dash in " + f);
    assert.ok(!/https?:\/\//.test(txt), "external URL in " + f);
  }
  assert.ok(!fs.readFileSync(__filename, "utf8").includes(DASH));
  const logic = fs.readFileSync(path.join(DIR, "asklogic.js"), "utf8");
  assert.ok(!/document\.|window\.|localStorage|sessionStorage/.test(logic), "asklogic has no DOM access");
});

test("page wiring: vendored WebLLM, worker, storage keys, offline-safe cache, 350 token answers", () => {
  const js = fs.readFileSync(path.join(DIR, "ask.js"), "utf8");
  assert.ok(js.includes('import("./llm/web-llm.js")'));
  assert.ok(js.includes('"llm/worker.js"') && js.includes("CreateWebWorkerMLCEngine") && js.includes("CreateMLCEngine"));
  assert.ok(js.includes('"kz.ready.ask.v1"') && js.includes('"kz.ready.prefs.v1"') && js.includes("sessionStorage"));
  assert.ok(js.includes('cacheBackend = "indexeddb"'), "model cache survives the service worker's cache cleanup");
  assert.match(js, /max_tokens: 350/);
  assert.ok(js.includes("navigator.gpu") && js.includes("requestAdapter"));
  assert.ok(js.includes("deleteModelAllInfoInCache") && js.includes("interruptGenerate"));
  const worker = fs.readFileSync(path.join(DIR, "llm", "worker.js"), "utf8");
  assert.ok(worker.includes('from "./web-llm.js"') && worker.includes("WebWorkerMLCEngineHandler"));
  const lib = path.join(DIR, "llm", "web-llm.js");
  assert.ok(fs.existsSync(lib) && fs.statSync(lib).size > 1e6, "vendored library present");
  assert.ok(fs.existsSync(path.join(DIR, "llm", "LICENSE.txt")));
  // the hub links here from its home tiles and header
  const app = fs.readFileSync(path.join(DIR, "app.js"), "utf8");
  assert.ok((app.match(/ask\.html/g) || []).length >= 2);
  // the library sits one folder deep: the site's /play rewrites go three segments deep
  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));
  assert.ok((vercel.rewrites || []).some((r) => r.source === "/play/:a/:b/:c"));
});

test("ask: plain questions land on the card that answers them", () => {
  const C = require("../private/ready/content.js"), L = require("../private/ready/logic.js"), A = require("../private/ready/asklogic.js");
  const idx = L.buildIndex(C);
  const top = (q) => A.askSearch(L, idx, q, 6)[0].route;
  assert.equal(top("what do I do during an earthquake in bed"), "now/where", "earthquake is the topic of the whole guide, bed is the question");
  assert.equal(top("how much water do we need"), "water/amounts");
  assert.equal(top("smell gas after earthquake"), "home/gas");
  assert.ok(A.askSearch(L, idx, "earthquake", 3).length, "earthquake alone still finds cards");
});
