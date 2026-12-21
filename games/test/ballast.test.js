'use strict';
// Ballast keeps its simulation inside game.js, so this loads the page script in a
// stub DOM (capture mode: no animation loop) and drives window.__ballast.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '..', 'private', 'ballast');

function load() {
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, set: () => true });
  const el = { getContext: () => any, addEventListener() {}, setPointerCapture() {}, width: 0, height: 0, hidden: false };
  const win = {
    innerWidth: 390, innerHeight: 844, devicePixelRatio: 1,
    location: { search: '?capture' },
    matchMedia: () => ({ matches: false }),
    addEventListener() {}, requestAnimationFrame() {},
    localStorage: { getItem: () => null, setItem() {} },
    performance: { now: () => 0 },
    document: { getElementById: () => el, querySelector: () => el, fonts: null },
  };
  win.window = win;
  const ctx = vm.createContext(Object.assign(win, { URLSearchParams, Math, Date, String, Array, Object, Number, parseInt, console }));
  vm.runInContext(fs.readFileSync(path.join(DIR, 'game.js'), 'utf8'), ctx);
  return win;
}

test('a tap drops the block where it was aimed, after the balloon glides there', () => {
  const w = load();
  const B = w.__ballast;
  B.restart();
  B.setAim(0.8);
  B.drop(); // the human taps far right while the balloon is still in the middle
  for (let i = 0; i < 120; i++) B.step();
  const b = B.state.blocks;
  assert.strictEqual(b.length, 1);
  assert.ok(Math.abs(b[0].u - 0.8) < 1e-9, 'landed at ' + b[0].u);
});

test('a run ends after five lost blocks and records the score', () => {
  const w = load();
  const B = w.__ballast;
  B.restart();
  for (let n = 0; n < 200 && !B.state.over; n++) {
    B.setAim(0.95);
    B.drop();
    for (let i = 0; i < 90; i++) B.step();
  }
  assert.ok(B.state.over, 'piling on one rim tips the platform');
  assert.strictEqual(B.state.lost, 5);
});

test('page contract: base href first, noindex, back link to the games list', () => {
  const html = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
  assert.match(html, /<head>\s*<base href="\/play\/ballast\/" \/>/);
  assert.match(html, /noindex/);
  assert.match(html, /<a class="back" href="\/play\/">/);
  assert.ok(!/\u2014/.test(html + fs.readFileSync(path.join(DIR, 'game.js'), 'utf8')), 'no em dash');
});
