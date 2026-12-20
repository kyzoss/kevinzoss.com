// Ready: pure logic. No DOM, no clock reads (dates are passed in), no storage.
// Search, bleach dosing, household supply maths, Morse, coordinate formatting,
// calendar (.ics) text, unit conversion and plan validation / export / import.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReadyLogic = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ------------------------------------------------------------ text helpers
  function norm(s) {
    return String(s == null ? "" : s).toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }

  // Flatten any content block (strings, arrays, objects) into plain text.
  function flatten(x, out) {
    out = out || [];
    if (x == null) return out;
    if (typeof x === "string" || typeof x === "number") { out.push(String(x)); return out; }
    if (Array.isArray(x)) { for (var i = 0; i < x.length; i++) flatten(x[i], out); return out; }
    if (typeof x === "object") { for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k) && k !== "id" && k !== "route") flatten(x[k], out); }
    return out;
  }

  // ------------------------------------------------------------ search
  // An index entry: { route, title, section, kw: [..], text }.
  function buildIndex(C) {
    var idx = [];
    var secTitle = {};
    (C.SECTIONS || []).forEach(function (s) { secTitle[s.id] = s.title; });
    (C.SECTIONS || []).forEach(function (s) {
      idx.push({ route: s.id, title: s.title, section: s.title, kw: s.kw || [], text: flatten([s.short, s.intro]).join(" ") });
      (s.articles || []).forEach(function (a) {
        idx.push({ route: s.id + "/" + a.id, title: a.title, section: s.title, kw: a.kw || [], text: flatten(a.blocks).join(" ") });
      });
    });
    (C.FIRST_AID || []).forEach(function (t) {
      idx.push({ route: "firstaid/" + t.id, title: t.title, section: secTitle.firstaid || "First aid", kw: t.kw || [], text: flatten([t.steps, t.call, t.dont, t.note]).join(" ") });
    });
    (C.TOOLS || []).forEach(function (t) {
      idx.push({ route: "tools/" + t.id, title: t.title, section: secTitle.tools || "Tools", kw: t.kw || [], text: t.short || "" });
    });
    (C.KITS || []).forEach(function (k) {
      idx.push({ route: "kits/" + k.id, title: k.title, section: secTitle.kits || "Kits", kw: k.kw || [], text: flatten([k.intro, k.items.map(function (i) { return i.t; })]).join(" ") });
    });
    (C.KNOTS || []).forEach(function (k) {
      idx.push({ route: "library/" + k.id, title: k.title, section: secTitle.library || "Library", kw: ["knot", "rope"].concat(k.kw || []), text: flatten([k.use, k.steps]).join(" ") });
    });
    if (C.PHRASES) idx.push({ route: "library/spanish", title: "Spanish emergency phrases", section: secTitle.library || "Library", kw: ["spanish", "espanol", "phrases", "translate"], text: flatten(C.PHRASES.map(function (p) { return [p.en, p.es]; })).join(" ") });
    idx.forEach(function (e) {
      e._t = norm(e.title); e._k = norm(e.kw.join(" ")); e._x = norm(e.text); e._s = norm(e.section);
    });
    return idx;
  }

  function wordHit(hay, term) {
    // whole word or word prefix match
    if (!hay) return 0;
    var i = (" " + hay + " ").indexOf(" " + term);
    return i >= 0 ? 1 : 0;
  }

  function search(index, query, limit) {
    var terms = norm(query).split(" ").filter(function (t) { return t.length > 1 || /\d/.test(t); });
    if (!terms.length) return [];
    var res = [];
    for (var i = 0; i < index.length; i++) {
      var e = index[i], score = 0, ok = true;
      for (var j = 0; j < terms.length; j++) {
        var t = terms[j], s = 0;
        if (wordHit(e._t, t)) s += 12;
        if (wordHit(e._k, t)) s += 8;
        if (wordHit(e._s, t)) s += 2;
        if (wordHit(e._x, t)) s += 3;
        else if (e._x.indexOf(t) >= 0 && t.length > 3) s += 1;
        if (!s) { ok = false; break; }
        score += s;
      }
      if (!ok) continue;
      if (e._t === terms.join(" ")) score += 20;
      if (e.route.indexOf("/") < 0) score -= 2; // prefer specific cards over whole sections
      res.push({ route: e.route, title: e.title, section: e.section, score: score, snippet: snippet(e.text, terms) });
    }
    res.sort(function (a, b) { return b.score - a.score || a.title.localeCompare(b.title); });
    var seen = {};
    res = res.filter(function (r) { if (seen[r.route]) return false; seen[r.route] = 1; return true; });
    return res.slice(0, limit || 25);
  }

  function snippet(text, terms) {
    var low = text.toLowerCase(), at = -1;
    for (var i = 0; i < terms.length && at < 0; i++) at = low.indexOf(terms[i]);
    if (at < 0) return text.slice(0, 110);
    var start = Math.max(0, at - 40);
    var s = text.slice(start, start + 130).trim();
    return (start > 0 ? "..." : "") + s + (start + 130 < text.length ? "..." : "");
  }

  // ------------------------------------------------------------ bleach
  // EPA / CDC: unscented household bleach. Drops per gallon for clear water;
  // double for cloudy water (after filtering through cloth). Let stand 30 min.
  var BLEACH = { "6": { clear: 8, cloudy: 16 }, "8.25": { clear: 6, cloudy: 12 } };
  var L_PER_GAL = 3.78541;
  var DROPS_PER_ML = 20; // a typical medicine dropper

  function bleachDose(opts) {
    var strength = String(opts.strength) === "8.25" ? "8.25" : "6";
    var cloudy = !!opts.cloudy;
    var amount = Number(opts.amount);
    if (!(amount > 0) || !isFinite(amount)) return { ok: false, error: "Enter how much water." };
    if (amount > 10000) return { ok: false, error: "That is more water than this calculator handles." };
    var unit = opts.unit === "L" ? "L" : "gal";
    var gallons = unit === "L" ? amount / L_PER_GAL : amount;
    var perGallon = BLEACH[strength][cloudy ? "cloudy" : "clear"];
    var exact = perGallon * gallons;
    // Round up unless within a quarter drop (the safer side for disinfection).
    var drops = Math.max(1, Math.ceil(exact - 0.25));
    var ml = drops / DROPS_PER_ML;
    return {
      ok: true, strength: strength, cloudy: cloudy, unit: unit, amount: amount, gallons: gallons,
      perGallon: perGallon, drops: drops, ml: Math.round(ml * 10) / 10, teaspoons: tspText(ml),
      waitMinutes: 30, retestMinutes: 15,
    };
  }

  function tspText(ml) {
    var tsp = ml / 4.93;
    if (tsp < 0.25) return "";
    var eighths = Math.round(tsp * 8);
    var whole = Math.floor(eighths / 8), rem = eighths % 8;
    var fr = { 1: "1/8", 2: "1/4", 3: "3/8", 4: "1/2", 5: "5/8", 6: "3/4", 7: "7/8" }[rem] || "";
    var txt = (whole ? whole + (fr ? " " : "") : "") + fr;
    return "about " + txt + " teaspoon" + (tsp > 1.05 ? "s" : "");
  }

  // ------------------------------------------------------------ household supplies
  // ready.gov: 1 gallon of water per person per day, at least 3 days, 2 weeks
  // better. Pets: about 1 ounce of water per pound per day; we round up to
  // 1/4 gallon a day for a cat or small dog and 3/4 gallon for a large dog.
  function supplies(h, days) {
    var adults = clampInt(h && h.adults, 0, 30), kids = clampInt(h && h.kids, 0, 30);
    var small = clampInt(h && h.smallPets, 0, 30), large = clampInt(h && h.largePets, 0, 30);
    var people = adults + kids;
    days = clampInt(days, 1, 365);
    var personWater = people * 1 * days;
    var petWater = (small * 0.25 + large * 0.75) * days;
    return {
      people: people, days: days,
      waterGallons: round1(personWater + petWater),
      personWaterGallons: personWater,
      petWaterGallons: round1(petWater),
      waterBottles: Math.ceil((personWater + petWater) * L_PER_GAL / 0.5), // 500 ml bottles
      cases24: Math.ceil(((personWater + petWater) * L_PER_GAL / 0.5) / 24),
      meals: people * 3 * days,
      calories: adults * 2000 * days + kids * 1600 * days,
      petFoodDays: (small + large) ? days : 0,
      flashlights: Math.max(1, people),
      batteriesSets: Math.max(1, people) * (days > 3 ? 3 : 1),
      masks: people * 2,
    };
  }
  function clampInt(v, lo, hi) { v = Math.floor(Number(v)); if (!isFinite(v)) v = lo; return Math.min(hi, Math.max(lo, v)); }
  function round1(x) { return Math.round(x * 10) / 10; }

  // ------------------------------------------------------------ morse
  var MORSE = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---",
    K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-",
    U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..",
    "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....",
    "7": "--...", "8": "---..", "9": "----.", ".": ".-.-.-", ",": "--..--", "?": "..--..", "/": "-..-.",
    "!": "-.-.--", "-": "-....-", "@": ".--.-.", "'": ".----.", ":": "---...", "=": "-...-", "+": ".-.-.",
  };
  function toMorse(text) {
    var words = String(text || "").toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().split(/\s+/);
    return words.map(function (w) {
      return w.split("").map(function (ch) { return MORSE[ch] || ""; }).filter(Boolean).join(" ");
    }).filter(Boolean).join(" / ");
  }
  // Timeline of [on(bool), units]: dot 1, dash 3, gap inside a letter 1,
  // between letters 3, between words 7.
  function morseTimeline(code) {
    var out = [];
    var words = String(code || "").split(" / ");
    words.forEach(function (w, wi) {
      var letters = w.split(" ").filter(Boolean);
      letters.forEach(function (l, li) {
        for (var i = 0; i < l.length; i++) {
          out.push([true, l[i] === "-" ? 3 : 1]);
          if (i < l.length - 1) out.push([false, 1]);
        }
        if (li < letters.length - 1) out.push([false, 3]);
      });
      if (wi < words.length - 1) out.push([false, 7]);
    });
    return out;
  }

  // ------------------------------------------------------------ coordinates
  function dms(value, isLat) {
    var v = Number(value);
    var hemi = isLat ? (v < 0 ? "S" : "N") : (v < 0 ? "W" : "E");
    var a = Math.abs(v);
    var totalSec = Math.round(a * 36000) / 10; // tenths of a second
    var deg = Math.floor(totalSec / 3600);
    var rem = Math.round((totalSec - deg * 3600) * 10) / 10;
    var min = Math.floor(rem / 60);
    var sec = Math.round((rem - min * 60) * 10) / 10;
    return { deg: deg, min: min, sec: sec, hemi: hemi, text: deg + "\u00B0 " + min + "' " + sec.toFixed(1) + "\" " + hemi };
  }
  function ddm(value, isLat) {
    var v = Number(value);
    var hemi = isLat ? (v < 0 ? "S" : "N") : (v < 0 ? "W" : "E");
    var a = Math.abs(v);
    var deg = Math.floor(a);
    var min = Math.round((a - deg) * 60 * 1000) / 1000;
    if (min >= 60) { deg += 1; min = 0; }
    return { deg: deg, min: min, hemi: hemi, text: deg + "\u00B0 " + min.toFixed(3) + "' " + hemi };
  }
  function formatCoords(lat, lon) {
    return {
      decimal: Number(lat).toFixed(5) + ", " + Number(lon).toFixed(5),
      dms: dms(lat, true).text + ", " + dms(lon, false).text,
      ddm: ddm(lat, true).text + ", " + ddm(lon, false).text,
      spoken: "Latitude " + Math.abs(lat).toFixed(5) + (lat < 0 ? " south" : " north") + ", longitude " + Math.abs(lon).toFixed(5) + (lon < 0 ? " west" : " east"),
    };
  }
  var CARD16 = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  function cardinal(deg) {
    var d = ((Number(deg) % 360) + 360) % 360;
    return CARD16[Math.round(d / 22.5) % 16];
  }

  // ------------------------------------------------------------ units
  var UNITS = {
    temperature: { C: "Celsius", F: "Fahrenheit" },
    weight: { kg: "kilograms", g: "grams", lb: "pounds", oz: "ounces" },
    volume: { gal: "gallons", qt: "quarts", L: "litres", cup: "cups", floz: "fluid ounces", ml: "millilitres", tbsp: "tablespoons", tsp: "teaspoons", drop: "drops" },
    distance: { km: "kilometres", m: "metres", mi: "miles", ft: "feet", yd: "yards", in: "inches", cm: "centimetres" },
  };
  var FACTOR = {
    weight: { kg: 1, g: 0.001, lb: 0.45359237, oz: 0.028349523 },
    volume: { gal: 3785.41, qt: 946.353, L: 1000, cup: 236.588, floz: 29.5735, ml: 1, tbsp: 14.7868, tsp: 4.92892, drop: 0.05 },
    distance: { km: 1000, m: 1, mi: 1609.344, ft: 0.3048, yd: 0.9144, in: 0.0254, cm: 0.01 },
  };
  function convert(value, cat, from, to) {
    var v = Number(value);
    if (!isFinite(v)) return NaN;
    if (cat === "temperature") {
      if (from === to) return v;
      return from === "C" ? v * 9 / 5 + 32 : (v - 32) * 5 / 9;
    }
    var f = FACTOR[cat];
    if (!f || !(from in f) || !(to in f)) return NaN;
    return v * f[from] / f[to];
  }
  function fmtNum(x) {
    if (!isFinite(x)) return "";
    var a = Math.abs(x);
    var d = a >= 100 ? 1 : a >= 1 ? 2 : 4;
    return String(Math.round(x * Math.pow(10, d)) / Math.pow(10, d));
  }

  // ------------------------------------------------------------ night / time
  function isNightHour(h) { return h >= 20 || h < 6; }
  function fmtClock(ms) {
    ms = Math.max(0, Math.round(ms / 1000));
    var h = Math.floor(ms / 3600), m = Math.floor((ms % 3600) / 60), s = ms % 60;
    var p = function (n) { return n < 10 ? "0" + n : String(n); };
    return (h ? h + ":" + p(m) : String(m)) + ":" + p(s);
  }
  // CPR metronome state for a given elapsed time
  function cprState(elapsedMs, bpm) {
    var beat = 60000 / (bpm || 110);
    var count = Math.floor(elapsedMs / beat + 1e-9);
    return { count: count, sinceSwapMs: elapsedMs % 120000, swaps: Math.floor(elapsedMs / 120000), swapDue: elapsedMs >= 120000 && (elapsedMs % 120000) < 10000 };
  }
  function daysBetween(isoA, nowMs) {
    var t = Date.parse(isoA);
    if (!isFinite(t)) return null;
    return Math.floor((nowMs - t) / 86400000);
  }

  // ------------------------------------------------------------ ics
  var REMINDERS = [
    { id: "water", title: "Ready: rotate stored water", desc: "Replace stored tap water every 6 months (commercial bottled water: check the date). Refill and date the containers.", rule: "FREQ=MONTHLY;INTERVAL=6" },
    { id: "dst-spring", title: "Ready: check batteries and flashlights", desc: "Clocks changed: test flashlights, radios, smoke and CO alarm batteries; charge power banks.", rule: "FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", nth: { month: 2, week: 2 } },
    { id: "dst-fall", title: "Ready: check batteries and flashlights", desc: "Clocks changed: test flashlights, radios, smoke and CO alarm batteries; charge power banks.", rule: "FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", nth: { month: 10, week: 1 } },
    { id: "food", title: "Ready: replace kit food", desc: "Eat and replace emergency food and check expiry dates once a year. Check medications and baby supplies too.", rule: "FREQ=YEARLY" },
    { id: "alarms", title: "Ready: test smoke and CO alarms", desc: "Press the test button on every smoke and carbon monoxide alarm.", rule: "FREQ=MONTHLY" },
  ];
  function nthSunday(year, month, week) {
    var d = new Date(Date.UTC(year, month, 1));
    var first = (7 - d.getUTCDay()) % 7; // days until first Sunday
    return new Date(Date.UTC(year, month, 1 + first + (week - 1) * 7));
  }
  function ymd(d) {
    var p = function (n) { return n < 10 ? "0" + n : String(n); };
    return d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate());
  }
  function icsEscape(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
  // RFC 5545: lines longer than 75 characters continue on the next line after a space.
  function fold(line) {
    var out = [];
    while (line.length > 75) { out.push(line.slice(0, 75)); line = " " + line.slice(75); }
    out.push(line);
    return out.join("\r\n");
  }
  function makeIcs(now) {
    now = now instanceof Date ? now : new Date(now);
    var today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    var stamp = ymd(now) + "T" + ("0" + now.getUTCHours()).slice(-2) + ("0" + now.getUTCMinutes()).slice(-2) + "00Z";
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ready//Family preparedness//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    REMINDERS.forEach(function (r) {
      var start;
      if (r.nth) {
        start = nthSunday(today.getUTCFullYear(), r.nth.month, r.nth.week);
        if (start < today) start = nthSunday(today.getUTCFullYear() + 1, r.nth.month, r.nth.week);
      } else {
        start = new Date(today.getTime() + 86400000 * (r.id === "alarms" ? 1 : r.id === "water" ? 182 : 365));
      }
      var end = new Date(start.getTime() + 86400000);
      lines.push("BEGIN:VEVENT", "UID:ready-" + r.id + "-" + ymd(today) + "@ready.local", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + ymd(start), "DTEND;VALUE=DATE:" + ymd(end), "RRULE:" + r.rule,
        "SUMMARY:" + icsEscape(r.title), "DESCRIPTION:" + icsEscape(r.desc),
        "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEscape(r.title), "TRIGGER:PT9H", "END:VALARM",
        "END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  // ------------------------------------------------------------ plan
  var MEMBER_FIELDS = ["name", "phone", "birthday", "blood", "meds", "allergies", "conditions", "doctor", "kid"];
  var PET_FIELDS = ["name", "kind", "vet", "chip", "meds"];
  var INS_FIELDS = ["kind", "company", "policy", "phone"];
  var NUM_FIELDS = ["label", "number"];
  var PLAN_FIELDS = ["outName", "outPhone", "outNotes", "meetHome", "meetHood", "meetOut", "school", "work", "kitWhere", "wrenchWhere", "gasWhere", "waterWhere", "electricWhere", "notes", "address"];

  var DEFAULT_NUMBERS = [
    { label: "Emergency (police, fire, ambulance)", number: "911", fixed: true },
    { label: "Poison Control", number: "1-800-222-1222", fixed: true },
    { label: "FEMA helpline", number: "1-800-621-3362", fixed: true },
    { label: "American Red Cross", number: "1-800-733-2767", fixed: true },
    { label: "Southern California Edison outages", number: "1-800-611-1911", fixed: true },
    { label: "SoCalGas", number: "1-800-427-2200", fixed: true },
    { label: "Suicide and Crisis Lifeline (call or text)", number: "988", fixed: true },
    { label: "El Segundo Police non-emergency (look up and save)", number: "" },
    { label: "El Segundo Fire non-emergency (look up and save)", number: "" },
    { label: "City water department (look up and save)", number: "" },
    { label: "Nearest hospital (look up and save)", number: "" },
    { label: "Family doctor or clinic (look up and save)", number: "" },
    { label: "Pharmacy (look up and save)", number: "" },
    { label: "Veterinarian (look up and save)", number: "" },
    { label: "School or daycare (look up and save)", number: "" },
    { label: "Work (look up and save)", number: "" },
  ];

  function defaultPlan() {
    var p = { v: 1, members: [], pets: [], insurance: [], numbers: DEFAULT_NUMBERS.map(function (n) { return { label: n.label, number: n.number, fixed: !!n.fixed }; }) };
    PLAN_FIELDS.forEach(function (f) { p[f] = ""; });
    return p;
  }
  function str(v, max) { return typeof v === "string" ? v.slice(0, max || 2000) : typeof v === "number" ? String(v) : ""; }
  function cleanRow(o, fields) {
    var r = {};
    fields.forEach(function (f) { r[f] = f === "kid" ? !!(o && o[f]) : str(o && o[f], 600); });
    return r;
  }
  function cleanList(arr, fields, max) {
    if (!Array.isArray(arr)) return [];
    return arr.slice(0, max).filter(function (x) { return x && typeof x === "object"; }).map(function (x) { return cleanRow(x, fields); });
  }
  function validatePlan(raw) {
    var p = defaultPlan();
    if (!raw || typeof raw !== "object") return p;
    PLAN_FIELDS.forEach(function (f) { p[f] = str(raw[f], f === "notes" ? 8000 : 1000); });
    p.members = cleanList(raw.members, MEMBER_FIELDS, 20);
    p.pets = cleanList(raw.pets, PET_FIELDS, 20);
    p.insurance = cleanList(raw.insurance, INS_FIELDS, 20);
    if (Array.isArray(raw.numbers)) {
      // keep the fixed national numbers as shipped; keep user labels and numbers for the rest
      var user = raw.numbers.filter(function (n) { return n && typeof n === "object" && !n.fixed; }).slice(0, 40).map(function (n) { return { label: str(n.label, 200), number: str(n.number, 60), fixed: false }; });
      var fixed = p.numbers.filter(function (n) { return n.fixed; });
      p.numbers = fixed.concat(user);
    }
    return p;
  }
  function exportPlan(plan, checks, now) {
    return JSON.stringify({ app: "ready", kind: "family-plan", version: 1, exported: now ? new Date(now).toISOString() : "", plan: validatePlan(plan), checks: cleanChecks(checks) }, null, 2);
  }
  function cleanChecks(c) {
    var out = { items: {}, dates: {}, house: {} };
    if (!c || typeof c !== "object") return out;
    if (c.items && typeof c.items === "object") for (var k in c.items) if (c.items[k] === true && k.length < 80) out.items[k] = true;
    if (c.dates && typeof c.dates === "object") for (var d in c.dates) if (typeof c.dates[d] === "string" && d.length < 80) out.dates[d] = c.dates[d].slice(0, 30);
    if (c.house && typeof c.house === "object") ["adults", "kids", "smallPets", "largePets"].forEach(function (f) { if (c.house[f] != null) out.house[f] = clampInt(c.house[f], 0, 30); });
    return out;
  }
  function importPlan(text) {
    var o;
    try { o = JSON.parse(String(text)); } catch (e) { return { ok: false, error: "That file is not a Ready plan (it is not valid JSON)." }; }
    if (!o || typeof o !== "object" || o.app !== "ready" || !o.plan) return { ok: false, error: "That file is not a Ready plan." };
    return { ok: true, plan: validatePlan(o.plan), checks: cleanChecks(o.checks) };
  }

  return {
    norm: norm, flatten: flatten, buildIndex: buildIndex, search: search,
    BLEACH: BLEACH, bleachDose: bleachDose,
    supplies: supplies,
    MORSE: MORSE, toMorse: toMorse, morseTimeline: morseTimeline,
    dms: dms, ddm: ddm, formatCoords: formatCoords, cardinal: cardinal,
    UNITS: UNITS, convert: convert, fmtNum: fmtNum,
    isNightHour: isNightHour, fmtClock: fmtClock, cprState: cprState, daysBetween: daysBetween,
    REMINDERS: REMINDERS, makeIcs: makeIcs, nthSunday: nthSunday,
    DEFAULT_NUMBERS: DEFAULT_NUMBERS, defaultPlan: defaultPlan, validatePlan: validatePlan,
    exportPlan: exportPlan, importPlan: importPlan, cleanChecks: cleanChecks,
  };
});
