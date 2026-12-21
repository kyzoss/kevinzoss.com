// Offline play. Keeps every game and the site shell on the phone after one
// visit while signed in, then serves them when there is no connection.
// Online, pages come from the network first so updates show up right away.
const SHELL = "kz-shell-v3";
const GAMES = "kz-games";
const SHELL_FILES = [
  "/", "/home.css?v=4", "/hero.svg", "/icon.svg", "/manifest.webmanifest",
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
  const { version, urls } = await r.json();
  const cache = await caches.open(GAMES);
  const meta = await cache.match("/__offline_version");
  const have = meta ? await meta.text() : "";
  const missing = [];
  for (const u of urls) if (version !== have || !(await cache.match(u))) missing.push(u);
  let failed = 0;
  for (let i = 0; i < missing.length; i += 6) {
    await Promise.all(missing.slice(i, i + 6).map(async (u) => {
      try {
        const res = await fetch(u, { credentials: "same-origin", cache: "no-store" });
        if (res.ok && !res.redirected) await cache.put(u, res); else failed++;
      } catch { failed++; }
    }));
  }
  if (!failed) await cache.put("/__offline_version", new Response(version));
  return { ok: failed === 0, version, files: urls.length, fetched: missing.length - failed, failed };
}

function keyOf(url) {
  // Folder pages are stored with a trailing slash; /play/uno and /play/uno/ are one game.
  if (url.pathname.startsWith("/play") && !/\.[a-z0-9]+$/i.test(url.pathname) && !url.pathname.endsWith("/")) return url.pathname + "/";
  return url.pathname === "/play" ? "/play/" : url.pathname;
}

async function fromCache(key) {
  return (await caches.match(key, { ignoreSearch: true })) || null;
}

async function networkFirst(req, key, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(req, { signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok && !res.redirected && res.type === "basic") {
      const copy = res.clone();
      caches.open(GAMES).then((c) => c.put(key, copy)).catch(() => {});
    }
    return res;
  } catch (err) {
    clearTimeout(t);
    // /play/ready/map (cleanUrls) is stored as /play/ready/map.html.
    const bare = new URL(req.url).pathname.replace(/\/$/, "");
    const hit = (await fromCache(key)) || (await fromCache(bare + ".html"));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // live data: never cached
  if (url.pathname === "/admin" || url.pathname === "/sw.js") return;

  if (url.pathname === "/play" || url.pathname.startsWith("/play/")) {
    const key = keyOf(url);
    if (req.mode === "navigate") {
      e.respondWith(networkFirst(req, key, 4000).catch(offlinePage));
    } else {
      // Game scripts, styles and images: answer from the phone, refresh behind.
      e.respondWith(fromCache(key).then((hit) => {
        const live = fetch(req).then((res) => {
          if (res.ok && !res.redirected && res.type === "basic") {
            const copy = res.clone();
            caches.open(GAMES).then((c) => c.put(key, copy)).catch(() => {});
          }
          return res;
        });
        if (hit) { e.waitUntil(live.catch(() => {})); return hit; }
        return live;
      }));
    }
    return;
  }

  if (req.mode === "navigate" && (url.pathname === "/" || url.pathname.startsWith("/join/"))) {
    // Offline at the front door: go straight to the games if they are on the phone.
    e.respondWith(fetch(req).catch(async () => (await fromCache("/play/")) || (await fromCache("/")) || offlinePage()));
    return;
  }

  e.respondWith(fromCache(url.pathname + url.search).then((hit) => hit || fromCache(url.pathname)).then((hit) => hit || fetch(req)));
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
