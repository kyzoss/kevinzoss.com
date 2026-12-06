// The list of game files a phone keeps for offline play, plus a version that
// changes whenever any of them changes, so the service worker knows to refresh.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ROOT = path.join(__dirname, "..", "private");

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function offlineManifest() {
  const files = walk(ROOT, []).sort();
  const hash = crypto.createHash("sha256");
  const urls = [];
  for (const f of files) {
    const rel = path.relative(ROOT, f).split(path.sep).join("/");
    hash.update(rel).update(fs.readFileSync(f));
    if (rel === "index.html") urls.push("/play/");
    else if (rel.endsWith("/index.html")) urls.push("/play/" + rel.slice(0, -"index.html".length));
    else urls.push("/play/" + rel);
  }
  return { version: hash.digest("hex").slice(0, 16), urls };
}

module.exports = { offlineManifest };
