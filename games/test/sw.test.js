// The service worker: offline sync must store every game file even though Vercel
// cleanUrls redirects x.html to x, offline pages must open under any of their URL
// forms, and online the network must win so a deploy is never hidden by the cache.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

process.env.GAMES_PASSCODE = "open sesame";
const { createServer } = require("../dev");
const { offlineManifest } = require("../lib/offline");

const SRC = fs.readFileSync(path.join(__dirname, "..", "public", "sw.js"), "utf8");

// Loads sw.js with a fake Cache Storage and a scripted fetch.
function loadSW(fetchImpl) {
  const stores = new Map();
  const keyOf = (k) => (typeof k === "string" ? k : new URL(k.url).pathname + new URL(k.url).search);
  const strip = (k) => k.split("?")[0];
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      put: async (k, v) => { m.set(keyOf(k), v); },
      match: async (k, o = {}) => { const want = keyOf(k); for (const [kk, v] of m) if (kk === want || (o.ignoreSearch && strip(kk) === strip(want))) return v; },
      addAll: async () => {},
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
    match: async (k, o) => { for (const n of stores.keys()) { const hit = await (await open(n)).match(k, o); if (hit) return hit; } },
  };
  const listeners = {};
  const self = { addEventListener: (t, f) => (listeners[t] = f), skipWaiting() {}, clients: { claim() {} } };
  const ctx = { self, caches, fetch: fetchImpl, location: { origin: "https://play.test" }, URL, Response: class { constructor(b, o) { this.body = b; Object.assign(this, o); } async text() { return String(this.body); } async json() { return JSON.parse(this.body); } }, AbortController, setTimeout, clearTimeout, Promise, console };
  vm.runInNewContext(SRC, ctx);
  const respond = (url, mode = "navigate") => new Promise((resolve, reject) => {
    const e = { request: { url: "https://play.test" + url, method: "GET", mode }, respondWith: (p) => Promise.resolve(p).then(resolve, reject), waitUntil() {} };
    listeners.fetch(e);
  });
  return { caches, open, respond, ctx };
}
const page = (body, extra = {}) => ({ ok: true, status: 200, redirected: false, type: "basic", body, clone() { return this; }, ...extra });

test("sync fetches pages in the cleanUrls form and stores them under the file name", () => {
  const ctx = {};
  vm.runInNewContext(SRC, Object.assign(ctx, { self: { addEventListener() {} }, URL }));
  assert.equal(ctx.cleanUrl("/play/ready/map.html"), "/play/ready/map");
  assert.equal(ctx.cleanUrl("/play/ready/index.html"), "/play/ready/");
  assert.equal(ctx.cleanUrl("/play/ready/app.js"), "/play/ready/app.js");
  assert.equal(ctx.cleanUrl("/play/"), "/play/");
});

test("every offline file is served by the dev server (which redirects like cleanUrls) without a redirect", async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  try {
    const login = await fetch(base + "/api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: "open sesame" }) });
    const cookie = login.headers.get("set-cookie").split(";")[0];
    // The redirect the old worker tripped on is real here too.
    const red = await fetch(base + "/play/ready/map.html", { headers: { cookie }, redirect: "manual" });
    assert.equal(red.status, 308);
    assert.equal(red.headers.get("location"), "/play/ready/map");
    const ctx = {};
    vm.runInNewContext(SRC, Object.assign(ctx, { self: { addEventListener() {} }, URL }));
    const { urls } = offlineManifest();
    assert.ok(urls.includes("/play/ready/map.html") && urls.includes("/play/ready/ask.html"));
    for (const u of urls) {
      const r = await fetch(base + ctx.cleanUrl(u), { headers: { cookie }, redirect: "manual" });
      assert.equal(r.status, 200, u + " -> " + r.status);
      await r.arrayBuffer();
    }
  } finally { server.close(); }
});

test("offline, a page opens under any of its URL forms", async () => {
  const sw = loadSW(() => Promise.reject(new TypeError("offline")));
  const games = await sw.open("kz-games");
  await games.put("/play/ready/", page("ready"));
  await games.put("/play/ready/map.html", page("map"));
  await games.put("/play/uno/", page("uno"));
  for (const [u, want] of [["/play/ready/map", "map"], ["/play/ready/map.html", "map"], ["/play/ready/map?near=hospital", "map"],
    ["/play/ready/index.html", "ready"], ["/play/ready", "ready"], ["/play/uno", "uno"], ["/play/uno/", "uno"]]) {
    const r = await sw.respond(u);
    assert.equal(r.body, want, u);
  }
  const miss = await sw.respond("/play/nothing-here");
  assert.equal(miss.status, 503, "a page never saved gets the offline note");
});

test("online, the network wins over the saved copy (a deploy shows up at once) and refreshes it", async () => {
  const sw = loadSW(async () => page("new"));
  const games = await sw.open("kz-games");
  await games.put("/play/uno/app.js", page("old"));
  await games.put("/play/uno/", page("old"));
  assert.equal((await sw.respond("/play/uno/app.js", "no-cors")).body, "new");
  assert.equal((await sw.respond("/play/uno/", "navigate")).body, "new");
  await new Promise((r) => setTimeout(r, 5));
  assert.equal((await games.match("/play/uno/app.js")).body, "new");
});

test("a server error falls back to the saved copy", async () => {
  const sw = loadSW(async () => page("err", { ok: false, status: 502 }));
  const games = await sw.open("kz-games");
  await games.put("/play/uno/app.js", page("saved"));
  assert.equal((await sw.respond("/play/uno/app.js", "no-cors")).body, "saved");
});

test("site files are matched by exact URL, so a new ?v= is not answered by the old file", async () => {
  let fetched = 0;
  const sw = loadSW(async () => { fetched++; return page("v5"); });
  const shell = await sw.open("kz-shell-v4");
  await shell.put("/home.css?v=4", page("v4"));
  assert.equal((await sw.respond("/home.css?v=4", "no-cors")).body, "v4");
  assert.equal((await sw.respond("/home.css?v=5", "no-cors")).body, "v5");
  assert.equal(fetched, 1);
});

test("Lock the room also removes the games saved for offline play", () => {
  const hub = fs.readFileSync(path.join(__dirname, "..", "private", "index.html"), "utf8");
  assert.match(hub, /caches\.delete\("kz-games"\)/);
  assert.match(SRC, /const GAMES = "kz-games"/);
});

test("a deploy only re-downloads the files that changed", async () => {
  let manifest = { version: "v1", urls: ["/play/uno/", "/play/uno/app.js", "/play/ready/map.html"], hashes: ["a", "b", "c"] };
  const got = [];
  const sw = loadSW(async (u) => {
    if (u === "/api/offline") return { ok: true, status: 200, json: async () => manifest };
    got.push(u);
    return page("file " + u);
  });
  const r1 = await sw.ctx.sync();
  assert.equal(r1.ok, true);
  assert.deepEqual(got.sort(), ["/play/ready/map", "/play/uno/", "/play/uno/app.js"], "pages fetched in their clean form");
  const games = await sw.open("kz-games");
  assert.ok(await games.match("/play/ready/map.html"), "stored under the file name the hub checks");
  got.length = 0;
  assert.equal((await sw.ctx.sync()).fetched, 0, "nothing changed, nothing fetched");
  manifest = { version: "v2", urls: manifest.urls, hashes: ["a", "B", "c"] };
  await sw.ctx.sync();
  assert.deepEqual(got, ["/play/uno/app.js"]);
});

test("a redirect during sync (signed out, or an unexpected cleanUrls hop) is not saved and the sync reports it", async () => {
  const sw = loadSW(async (u) => (u === "/api/offline"
    ? { ok: true, status: 200, json: async () => ({ version: "v1", urls: ["/play/uno/"], hashes: ["a"] }) }
    : page("gate", { redirected: true })));
  const r = await sw.ctx.sync();
  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
});
