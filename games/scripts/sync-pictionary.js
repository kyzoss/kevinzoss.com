// Copies the Mesa / Pictionary app (repo-root pictionary/) into the games site
// so it installs and works offline with everything else at /play/pictionary.
// The standalone app stays the source of truth: edit pictionary/, then run
//   node games/scripts/sync-pictionary.js
// The tests fail if this copy drifts from the source.
const fs = require("node:fs");
const path = require("node:path");

const SRC = path.join(__dirname, "..", "..", "pictionary");
const DEST = path.join(__dirname, "..", "private", "pictionary");
const FILES = ["index.html", "css/app.css", "js/extras.js", "js/words.js", "js/characters.js", "js/draw.js", "js/app.js", "js/games.js", "icon.svg"];

function transform(rel, text) {
  if (rel === "index.html") {
    return text
      .replace('<meta charset="utf-8" />', '<meta charset="utf-8" />\n  <base href="/play/pictionary/" />')
      // Social cards and the app's own install manifest belong to the standalone site.
      .replace(/\n\s*<link rel="canonical"[^>]*>/, "")
      .replace(/\n\s*<meta (property="og:|name="twitter:)[^>]*>/g, "")
      .replace(/\n\s*<!-- Served from the always-on Vercel host[^>]*-->/, "")
      .replace(/\n\s*<link rel="manifest"[^>]*>/, "")
      .replace(/\n\s*<link rel="apple-touch-icon"[^>]*>/, "")
      // Fonts are shared with the rest of the site at /fonts/.
      .replace(/href="\.\/fonts\//g, 'href="/fonts/')
      // The hub link shows on Mesa's home screen only: on every other screen that corner holds the app's own back button.
      .replace(/<body([^>]*)>/, '<body$1>\n  <style>body:has(.screen.on:not(#home)) .kz-back{display:none}</style>\n  <a href="/play/" class="kz-back" style="position:fixed;left:10px;top:max(8px,env(safe-area-inset-top));z-index:50;font:500 13px Jost,system-ui,sans-serif;color:#2F4B35;background:rgba(251,248,242,.92);border:1px solid rgba(74,56,36,.14);border-radius:999px;padding:8px 12px;text-decoration:none">&lsaquo; Games</a>');
  }
  if (rel === "css/app.css") return text.replace(/url\('\.\.\/fonts\//g, "url('/fonts/");
  // The games site's own service worker keeps this copy offline.
  if (rel === "js/app.js") return text.replace("if ('serviceWorker' in navigator && location.protocol === 'https:') {", "if (false) {");
  return text;
}

function build() {
  const out = {};
  for (const rel of FILES) out[rel] = transform(rel, fs.readFileSync(path.join(SRC, rel), "utf8"));
  return out;
}

function write() {
  fs.rmSync(DEST, { recursive: true, force: true });
  for (const [rel, text] of Object.entries(build())) {
    fs.mkdirSync(path.dirname(path.join(DEST, rel)), { recursive: true });
    fs.writeFileSync(path.join(DEST, rel), text);
  }
}

module.exports = { build, SRC, DEST, FILES };
if (require.main === module) { write(); console.log("synced " + FILES.length + " files to " + DEST); }
