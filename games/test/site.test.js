// The public shell: home screen manifest and icons, the share image, and noindex.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const PUB = path.join(__dirname, "..", "public");
// Width, height and colour type straight from a PNG's IHDR chunk.
function png(file) {
  const b = fs.readFileSync(path.join(PUB, file));
  assert.equal(b.toString("ascii", 12, 16), "IHDR", file + " is a PNG");
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] };
}

test("manifest: start_url is the games, every icon exists at its declared size", () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, "manifest.webmanifest"), "utf8"));
  assert.equal(m.start_url, "/play/");
  assert.equal(m.display, "standalone");
  assert.ok(m.icons.some((i) => i.sizes === "192x192") && m.icons.some((i) => i.sizes === "512x512"));
  assert.ok(m.icons.some((i) => i.purpose === "maskable"));
  for (const i of m.icons) {
    const d = png(i.src.replace(/^\//, ""));
    assert.equal(`${d.w}x${d.h}`, i.sizes, i.src);
  }
});

test("the iPhone home screen icon is 180 px and opaque (iOS paints transparent corners black)", () => {
  const d = png("apple-touch-icon.png");
  assert.deepEqual([d.w, d.h], [180, 180]);
  assert.ok(d.colorType === 2 || d.colorType === 0, "no alpha channel, colour type " + d.colorType);
});

test("share image and tags: 1200 x 630, absolute URLs, on the gate and the hub", () => {
  const d = png("og.png");
  assert.deepEqual([d.w, d.h], [1200, 630]);
  for (const f of [path.join(PUB, "index.html"), path.join(__dirname, "..", "private", "index.html")]) {
    const html = fs.readFileSync(f, "utf8");
    assert.match(html, /property="og:image" content="https:\/\/play\.kevinzoss\.com\/og\.png"/, f);
    assert.match(html, /name="twitter:card" content="summary_large_image"/, f);
    assert.match(html, /name="robots" content="noindex, nofollow"/, f);
    assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/, f);
    assert.match(html, /rel="apple-touch-icon" href="\/apple-touch-icon\.png"/, f);
  }
});

test("noindex everywhere: robots.txt and a header on every response", () => {
  assert.match(fs.readFileSync(path.join(PUB, "robots.txt"), "utf8"), /Disallow: \//);
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));
  const all = v.headers.find((h) => h.source === "/(.*)");
  assert.ok(all.headers.some((h) => h.key === "X-Robots-Tag" && /noindex/.test(h.value)));
  const sw = v.headers.find((h) => h.source === "/sw.js");
  assert.ok(sw.headers.some((h) => h.key === "Cache-Control" && /no-cache/.test(h.value)), "the worker itself is never cached");
});

test("the passcode field suits a phone keyboard: plain text, no autocorrect, 16px+ so iOS does not zoom", () => {
  const html = fs.readFileSync(path.join(PUB, "index.html"), "utf8");
  const field = /<input[^>]*id="code"[^>]*>/s.exec(html)[0];
  for (const a of ['type="text"', 'autocapitalize="off"', 'autocorrect="off"', 'spellcheck="false"', 'enterkeyhint="go"']) assert.ok(field.includes(a), a);
  const css = fs.readFileSync(path.join(PUB, "home.css"), "utf8");
  const size = Number(/\.field \{[^}]*font-size: (\d+)px/.exec(css)[1]);
  assert.ok(size >= 16, "font-size " + size);
});
