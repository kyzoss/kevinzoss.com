// The games-site copy of Mesa / Pictionary must match its source in pictionary/.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sync = require("../scripts/sync-pictionary");

test("games/private/pictionary is in sync with pictionary/ (run node games/scripts/sync-pictionary.js)", () => {
  for (const [rel, text] of Object.entries(sync.build())) {
    const file = path.join(sync.DEST, rel);
    assert.ok(fs.existsSync(file), "missing " + rel);
    assert.equal(fs.readFileSync(file, "utf8"), text, rel + " is out of date");
  }
});

test("the copy pins its base path, links back to the hub and leaves offline to the site worker", () => {
  const html = fs.readFileSync(path.join(sync.DEST, "index.html"), "utf8");
  assert.match(html.replace(/\s+/g, " "), /<head> <meta charset="utf-8" \/> <base href="\/play\/pictionary\/" \/>/);
  assert.ok(html.includes('href="/play/"'));
  assert.ok(!html.includes('rel="manifest"'));
  assert.ok(fs.readFileSync(path.join(sync.DEST, "js/app.js"), "utf8").includes("if (false) {"));
  assert.ok(!fs.readFileSync(path.join(sync.DEST, "css/app.css"), "utf8").includes("../fonts/"));
  assert.ok(!html.includes('"./fonts/'), "fonts must come from /fonts/ (the copy has no fonts folder)");
});
