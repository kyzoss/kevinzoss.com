// Offline play. Keeps every game and the site shell on the phone after one
// visit while signed in, then serves them when there is no connection.
// Online, pages come from the network first so updates show up right away.
const SHELL = "kz-shell-v4";
const GAMES = "kz-games";
const SHELL_FILES = [
  "/", "/home.css?v=5", "/hero.svg", "/icon.svg", "/manifest.webmanifest",
  "/apple-touch-icon.png", "/icon-192.png", "/icon-512.png",
  "/fonts/marcellus.woff2", "/fonts/jost-300.woff2", "/fonts/jost-400.woff2",
  "/fonts/jost-500.woff2", "/fonts/jost-600.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== GAMES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// A page asks for a sync after it loads: fetch the file list and fill the cache.
let syncing = null;
self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "sync") {
    syncing = syncing || sync().finally(() => { syncing = null; });
    e.waitUntil(syncing.then((r) => e.source && e.source.postMessage({ type: "synced", ...r })));
  }
});

async function sync() {
  const r = await fetch("/api/offline", { credentials: "same-origin", cache: "no-store" });
  if (!r.ok) return { ok: false, reason: r.status === 401 ? "signed_out" : "error" };
  const { version, urls, hashes } = await r.json();
  const cache = await caches.open(GAMES);
  const meta = await cache.match("/__offline_version");
  const have = meta ? await meta.text() : "";
  // Only the files whose content changed since the last sync (or that are not saved).
  const saved = await cache.match("/__offline_hashes");
  const known = saved ? await saved.json().catch(() => ({})) : {};
  const want = {};
  urls.forEach((u, i) => { want[u] = hashes ? hashes[i] : version; });
  const missing = [];
  for (const u of urls) if ((version !== have && known[u] !== want[u]) || !(await cache.match(u))) missing.push(u);
  const done = Object.assign({}, known);
  let failed = 0;
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.all(missing.slice(i, i + 6).map(async (u) => {
      try {
        // Vercel cleanUrls answers /play/ready/map.html with a redirect to /play/ready/map,
        // so pages are fetched in that form and stored under the file's own URL.
        const res = await fetch(cleanUrl(u), { credentials: "same-origin", cache: "no-store" });
        if (res.ok && !res.redirected) { await cache.put(u, res); done[u] = want[u]; } else failed++;
      } catch { failed++; }
    }));
  }
  await cache.put("/__offline_hashes", new Response(JSON.stringify(done), { headers: { "Content-Type": "application/json" } }));
  if (!failed) await cache.put("/__offline_version", new Response(version));
  return { ok: failed === 0, version, files: urls.length, fetched: missing.length - failed, failed };
}

// The page URL as Vercel serves it: x.html -> x, folder/index.html -> folder/.
function cleanUrl(u) {
  if (u.endsWith("/index.html")) return u.slice(0, -"index.html".length);
  if (u.startsWith("/play/") && u.endsWith(".html")) return u.slice(0, -".html".length);
  return u;
}

function keyOf(url) {
  return url.pathname === "/play" ? "/play/" : url.pathname;
}

// Every name a cached page may be stored under: /play/uno, /play/uno/ and
// /play/uno/index.html are one game; /play/ready/map and map.html are one page.
function keysFor(path) {
  if (path === "/play") return ["/play/"];
  if (path.endsWith("/index.html")) return [path, path.slice(0, -"index.html".length)];
  if (path.endsWith("/")) return [path, path + "index.html"];
  if (path.endsWith(".html")) return [path, path.slice(0, -".html".length)];
  if (!/\.[a-z0-9]+$/i.test(path)) return [path, path + ".html", path + "/"];
  return [path];
}

async function fromCache(key) {
  return (await caches.match(key, { ignoreSearch: true })) || null;
}

async function fromCacheAny(path) {
  for (const k of keysFor(path)) {
    const hit = await fromCache(k);
    if (hit) return hit;
  }
  return null;
}

// Online, the network wins so a deploy shows up on the next load (page and scripts
// together, never a new page with old scripts). The phone's copy answers when the
// network fails, errors, or is slower than waitMs; a slow answer still refreshes the copy.
function networkFirst(e, req, key, waitMs) {
  const live = fetch(req).then((res) => {
    if (res.ok && !res.redirected && res.type === "basic") {
      const copy = res.clone();
      caches.open(GAMES).then((c) => c.put(key, copy)).catch(() => {});
    }
    return res;
  });
  e.waitUntil(live.catch(() => {}));
  const slow = new Promise((r) => setTimeout(r, waitMs, "slow"));
  return Promise.race([live.catch(() => "failed"), slow]).then(async (first) => {
    if (first !== "slow" && first !== "failed" && first.status < 500) return first;
    const hit = await fromCacheAny(new URL(req.url).pathname);
    if (hit) return hit;
    return first === "slow" ? live : first === "failed" ? live : first;
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // live data: never cached
  if (url.pathname === "/admin" || url.pathname === "/admin.html" || url.pathname === "/sw.js") return;

  if (url.pathname === "/play" || url.pathname.startsWith("/play/")) {
    const key = keyOf(url);
    if (req.mode === "navigate") e.respondWith(networkFirst(e, req, key, 4000).catch(offlinePage));
    else e.respondWith(networkFirst(e, req, key, 3000));
    return;
  }

  if (req.mode === "navigate" && (url.pathname === "/" || url.pathname.startsWith("/join/"))) {
    // Offline at the front door: go straight to the games if they are on the phone.
    e.respondWith(fetch(req).catch(async () => (await fromCache("/play/")) || (await fromCache("/")) || offlinePage()));
    return;
  }

  // Site files (styles, fonts, icons): the exact URL from the phone, so a new ?v= is
  // fetched fresh; any version of the file when there is no connection.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).catch(async () => {
    const any = await fromCache(url.pathname);
    if (any) return any;
    throw new Error("offline");
  })));
});

function offlinePage() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Offline</title><body style="font-family:system-ui;background:#F3EDE3;color:#2B2622;padding:40px 20px;text-align:center">' +
    "<h1 style=\"font-weight:400;letter-spacing:.14em\">OFFLINE</h1><p>This game is not on the phone yet. Open the games once while connected and they will all be saved.</p>" +
    '<p><a href="/play/" style="color:#2F4B35">Back to games</a></p></body>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}
