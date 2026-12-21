"use strict";
// Regression tests for UI bugs found in the family games play sweep.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const read = (p) => fs.readFileSync(path.join(__dirname, "..", "private", p), "utf8");

test("craps: table zones never overwrite their bet number with a style flag", () => {
  // z(key, kind, number, x, y, w, h, lines, extra) copies extra onto the zone, so an
  // extra {number: true} turned every Place bet into "Place true" and no place bet could be made.
  const src = read("craps/app.js");
  const calls = src.match(/lay\.zones\.push\(z\([^;]*\);/g) || [];
  assert.ok(calls.length > 5);
  calls.forEach((c) => assert.ok(!/\{\s*[^}]*\bnumber\s*:/.test(c.replace(/^lay\.zones\.push\(z\("[^"]*", "[^"]*", [^,]*,/, "")), c));
  assert.ok(/numbox: true/.test(src));
});

test("yahtzee: Escape on a sheet acts like its back button (no stranded pass screen)", () => {
  const src = read("yahtzee/app.js");
  assert.ok(/e\.key === "Escape"/.test(src));
  assert.ok(!/e\.key === "Escape" && !\(state\.g && state\.g\.over\) && !window\.YZReal\.active\(\)\) closeOverlay\(\)/.test(src));
});

test("brain quest: answer keys are ignored while a dialog is open", () => {
  const src = read("brain-quest/app.js");
  const i = src.indexOf('document.addEventListener("keydown"');
  assert.ok(i > 0);
  assert.ok(/!\$\("modal"\)\.hidden/.test(src.slice(i, i + 300)));
});

test("road trip: bingo columns can shrink so long labels never push the card off a phone screen", () => {
  const css = read("road-trip/style.css");
  assert.match(css, /\.bgrid \{[^}]*repeat\(5, minmax\(0, 1fr\)\)/);
});

test("pacific drift: the strings follow the layout after a resize or rotation", () => {
  const src = read("pacific-drift/drift.js");
  const frame = src.slice(src.indexOf("function frame(now){"), src.indexOf("g.drawImage(bg,0,0,W,H)"));
  assert.ok(/getBoundingClientRect\(\)/.test(frame) && /paint\(\)/.test(frame), "frame re-measures the strings box");
});

test("pictionary copy: the hub link only shows on Mesa's home screen, not over each screen's back button", () => {
  const html = read("pictionary/index.html");
  assert.ok(html.includes("body:has(.screen.on:not(#home)) .kz-back{display:none}"));
});
