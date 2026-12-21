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
    var allSecs = (C.SECTIONS || []).concat(C.EXTRAS || []);
    allSecs.forEach(function (s) { secTitle[s.id] = s.title; });
    allSecs.forEach(function (s) {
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
  function icsHead() { return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ready//Family preparedness//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"]; }
  function icsStamp(now) { return ymd(now) + "T" + ("0" + now.getUTCHours()).slice(-2) + ("0" + now.getUTCMinutes()).slice(-2) + "00Z"; }
  function icsEvent(lines, uid, stamp, start, rule, title, desc) {
    var end = new Date(start.getTime() + 86400000);
    lines.push("BEGIN:VEVENT", "UID:" + uid + "@ready.local", "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + ymd(start), "DTEND;VALUE=DATE:" + ymd(end), "RRULE:" + rule,
      "SUMMARY:" + icsEscape(title), "DESCRIPTION:" + icsEscape(desc),
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsEscape(title), "TRIGGER:PT9H", "END:VALARM",
      "END:VEVENT");
  }
  function icsDone(lines) { lines.push("END:VCALENDAR"); return lines.map(fold).join("\r\n") + "\r\n"; }
  function makeIcs(now) {
    now = now instanceof Date ? now : new Date(now);
    var today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    var stamp = icsStamp(now);
    var lines = icsHead();
    REMINDERS.forEach(function (r) {
      var start;
      if (r.nth) {
        start = nthSunday(today.getUTCFullYear(), r.nth.month, r.nth.week);
        if (start < today) start = nthSunday(today.getUTCFullYear() + 1, r.nth.month, r.nth.week);
      } else {
        start = new Date(today.getTime() + 86400000 * (r.id === "alarms" ? 1 : r.id === "water" ? 182 : 365));
      }
      icsEvent(lines, "ready-" + r.id + "-" + ymd(today), stamp, start, r.rule, r.title, r.desc);
    });
    return icsDone(lines);
  }
  // A gentle quarterly drill reminder, first one about 3 months from today.
  function makeDrillIcs(now, drillTitles) {
    now = now instanceof Date ? now : new Date(now);
    var today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    var start = new Date(today.getTime() + 86400000 * 91);
    var lines = icsHead();
    var list = (drillTitles || []).filter(Boolean).join(", ");
    icsEvent(lines, "ready-drills-" + ymd(today), icsStamp(now), start, "FREQ=MONTHLY;INTERVAL=3", "Ready: family drill",
      "Time for a 15 minute family drill. Open Ready > Family drills" + (list ? ". Ideas: " + list : "") + ". Then try the quiz together.");
    return icsDone(lines);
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

  // ------------------------------------------------------------ extras: shared
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  // Local clock time like "2:14 pm" for a timestamp (ms).
  function fmtTime(ms) {
    var d = new Date(ms); if (!isFinite(d.getTime())) return "";
    var h = d.getHours(), m = d.getMinutes();
    return ((h % 12) || 12) + ":" + pad2(m) + " " + (h < 12 ? "am" : "pm");
  }
  // Local calendar day "YYYY-MM-DD" for a timestamp (ms).
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function joinNames(names) {
    names = (names || []).filter(Boolean);
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  // ------------------------------------------------------------ I'm OK messages
  function cleanPhone(n) {
    var s = String(n == null ? "" : n).trim(), d = s.replace(/[^0-9]/g, "");
    return d ? (s.charAt(0) === "+" ? "+" : "") + d : "";
  }
  // iOS wants sms:NUMBERS&body=..., Android sms:NUMBERS?body=... Several
  // recipients are joined with commas. Duplicates and blanks are dropped.
  function smsLink(numbers, body, ios) {
    var nums = [];
    (numbers || []).forEach(function (n) { var c = cleanPhone(n); if (c && nums.indexOf(c) < 0) nums.push(c); });
    return "sms:" + nums.join(",") + (ios ? "&" : "?") + "body=" + encodeURIComponent(String(body || ""));
  }
  // Everyone in the plan with a phone number: the out-of-area contact first.
  function planRecipients(plan) {
    var out = [];
    if (plan && plan.outPhone && cleanPhone(plan.outPhone)) out.push({ name: plan.outName || "Out-of-area contact", phone: plan.outPhone, out: true });
    ((plan && plan.members) || []).forEach(function (m, i) { if (m && cleanPhone(m.phone)) out.push({ name: m.name || "Person " + (i + 1), phone: m.phone, out: false }); });
    return out;
  }
  var MEET = { meet1: ["meetHome", "our meeting place near the house"], meet2: ["meetHood", "our neighborhood meeting place"], meet3: ["meetOut", "our meeting place out of the area"] };
  var NEEDS = { injured: "someone is injured", trapped: "someone is trapped", water: "we have no water", medicine: "we need medicine", fire: "there is a fire", gas: "we smell gas" };
  // kind: home | meet1 | meet2 | meet3 | help | leaving.
  // o: { who: [names], place, time, needs: [keys], gps: {lat, lon} }
  function okMessage(kind, plan, o) {
    plan = plan || {}; o = o || {};
    var who = o.who || (plan.members || []).map(function (m) { return m && m.name; }).filter(Boolean);
    var names = joinNames(who);
    var pre = names ? names + ": " : "";
    var msg;
    if (kind === "help") {
      var needs = (o.needs || []).map(function (k) { return NEEDS[k]; }).filter(Boolean);
      msg = pre + "WE NEED HELP" + (needs.length ? ": " + joinNames(needs) : "") + "." + (plan.address ? " We are at " + plan.address + "." : "");
    } else if (MEET[kind]) {
      var mp = String(plan[MEET[kind][0]] || "").trim();
      var n = kind.slice(-1);
      msg = pre + "We are OK. Going to meeting place " + n + ": " + (mp || MEET[kind][1]) + ".";
    } else if (kind === "leaving") {
      var place = String(o.place || "").trim() || String(plan.meetOut || "").trim() || "a safe place";
      msg = pre + "We are OK. Leaving for " + place + " at " + (String(o.time || "").trim() || "now") + ".";
    } else {
      msg = pre + "We are OK at home." + (plan.address ? " (" + plan.address + ")" : "");
    }
    if (o.gps && isFinite(o.gps.lat) && isFinite(o.gps.lon)) msg += " GPS: " + Number(o.gps.lat).toFixed(5) + ", " + Number(o.gps.lon).toFixed(5) + ".";
    if (kind !== "help") msg += " Text, do not call.";
    return msg;
  }

  // ------------------------------------------------------------ roll call
  var ROLL = ["safe", "injured", "missing", "unknown"];
  function rollPart(list) {
    var c = { safe: 0, injured: 0, missing: 0, unknown: 0 };
    list.forEach(function (p) { c[ROLL.indexOf(p.status) >= 0 ? p.status : "unknown"]++; });
    var parts = [c.safe + " of " + list.length + " safe"];
    ["injured", "missing", "unknown"].forEach(function (k) { if (c[k]) parts.push(c[k] + " " + k); });
    return { counts: c, text: parts.join(", ") };
  }
  // list: [{ name, pet, status, t }]. "3 of 4 safe, 1 unknown, last update 2:14 pm"
  function rollcallSummary(list) {
    list = (list || []).filter(Boolean);
    if (!list.length) return "No one listed yet. Add people in Our plan or below.";
    var people = list.filter(function (p) { return !p.pet; }), pets = list.filter(function (p) { return p.pet; });
    var last = 0; list.forEach(function (p) { if (num(p.t) > last) last = num(p.t); });
    var txt = people.length ? rollPart(people).text : "No people listed";
    txt += ", " + (last ? "last update " + fmtTime(last) : "no updates yet");
    if (pets.length) txt += ". Pets: " + rollPart(pets).text;
    return txt;
  }

  // ------------------------------------------------------------ water and food
  // Planning figures shared with supplies(): 1 gallon per person per day, a
  // quarter gallon for a cat or small dog, three quarters for a large dog;
  // about 2,000 kcal per adult and 1,600 per child a day.
  function dailyNeed(h) {
    var adults = clampInt(h && h.adults, 0, 30), kids = clampInt(h && h.kids, 0, 30);
    var small = clampInt(h && h.smallPets, 0, 30), large = clampInt(h && h.largePets, 0, 30);
    return { people: adults + kids, water: adults + kids + small * 0.25 + large * 0.75, kcal: adults * 2000 + kids * 1600 };
  }
  function floor1(x) { return Math.floor(x * 10 + 1e-9) / 10; }
  // inv: { water: [{ gal }], food: [{ servings, kcal, pet }] }, usage: [{ date, gal, kcal }].
  // The forecast uses the larger of the planned need and the logged rate
  // (never plan on rationing water).
  function supplyForecast(inv, h, usage) {
    inv = inv || {}; usage = (usage || []).filter(Boolean);
    var stored = 0, kcal = 0;
    (inv.water || []).forEach(function (w) { stored += Math.max(0, num(w && w.gal)); });
    (inv.food || []).forEach(function (f) { if (f && !f.pet) kcal += Math.max(0, num(f.servings)) * Math.max(0, num(f.kcal)); });
    var usedW = 0, usedK = 0, days = {};
    usage.forEach(function (u) { usedW += Math.max(0, num(u.gal)); usedK += Math.max(0, num(u.kcal)); if (u.date) days[u.date] = 1; });
    var nDays = Object.keys(days).length;
    var need = dailyNeed(h);
    var obsW = nDays ? usedW / nDays : 0, obsK = nDays ? usedK / nDays : 0;
    var rateW = Math.max(need.water, obsW), rateK = Math.max(need.kcal, obsK);
    var leftW = Math.max(0, stored - usedW), leftK = Math.max(0, kcal - usedK);
    return {
      need: need, storedWater: round1(stored), storedKcal: Math.round(kcal), leftWater: round1(leftW), leftKcal: Math.round(leftK),
      loggedDays: nDays, observedWater: round1(obsW), observedKcal: Math.round(obsK), waterRate: round1(rateW), kcalRate: Math.round(rateK),
      waterDays: rateW > 0 ? floor1(leftW / rateW) : null, foodDays: rateK > 0 ? floor1(leftK / rateK) : null,
    };
  }
  function forecastText(f) {
    if (!f || f.waterDays == null) return "Add the people in your household to see how long supplies last.";
    function d(x) { return (x === Math.floor(x) ? String(x) : x.toFixed(1)) + (x === 1 ? " day" : " days"); }
    return "Water lasts " + d(f.waterDays) + ", food " + d(f.foodDays) + " at this rate.";
  }
  // "expired" | "soon" (within soonDays) | "ok" | "" for no or bad date.
  function expiryStatus(iso, nowMs, soonDays) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var t = new Date(+m[1], +m[2] - 1, +m[3]).getTime(), now = new Date(nowMs);
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var days = Math.round((t - today) / 86400000);
    return days < 0 ? "expired" : days <= (soonDays == null ? 60 : soonDays) ? "soon" : "ok";
  }

  // ------------------------------------------------------------ power
  // Usable charges: bank capacity x about 0.65 (voltage conversion and heat
  // losses) / phone battery capacity.
  function powerBankCharges(bankMah, phoneMah, eff) {
    var b = num(bankMah), p = num(phoneMah), e = eff == null ? 0.65 : num(eff);
    if (!(b > 0) || !(p > 0)) return { ok: false, error: "Enter the power bank and phone battery sizes in mAh." };
    if (b > 1e6 || p > 1e6) return { ok: false, error: "That number looks too big. Check the label (mAh)." };
    var usable = b * e;
    return { ok: true, usableMah: Math.round(usable), charges: floor1(usable / p), eff: e };
  }
  // Rough gasoline generator fuel use: an idle share that grows with the size
  // of the generator plus a share for the load. Real use varies; the run time
  // printed on the generator or in its manual is better.
  function generatorRuntime(o) {
    o = o || {};
    var tank = num(o.tankGal), rated = num(o.ratedW), load = Math.max(0, num(o.loadW));
    if (!(tank > 0)) return { ok: false, error: "Enter the fuel tank size in gallons." };
    if (!(rated > 0)) return { ok: false, error: "Enter the generator's running watts (on its label)." };
    var gph = 0.05 * rated / 1000 + 0.17 * load / 1000;
    return { ok: true, galPerHour: Math.round(gph * 1000) / 1000, hours: floor1(tank / gph), loadPct: Math.round(load / rated * 100), overload: load > rated };
  }
  // items: [{ watts, start, qty }] -> running total and the worst start-up peak.
  function applianceLoad(items) {
    var run = 0, surge = 0;
    (items || []).forEach(function (a) {
      var q = clampInt(a && a.qty, 0, 50); if (!q) return;
      run += num(a.watts) * q;
      if (a.start) surge = Math.max(surge, num(a.start) - num(a.watts));
    });
    return { running: run, peak: run + surge };
  }

  // ------------------------------------------------------------ event log
  // entries: [{ t, kind, strength, note }] -> [{ day, total, aftershocks }] newest day first.
  function logCounts(entries) {
    var by = {};
    (entries || []).forEach(function (e) {
      if (!e || !isFinite(e.t)) return;
      var k = dayKey(e.t); by[k] = by[k] || { day: k, total: 0, aftershocks: 0 };
      by[k].total++; if (e.kind === "aftershock") by[k].aftershocks++;
    });
    return Object.keys(by).sort().reverse().map(function (k) { return by[k]; });
  }
  var LOG_KINDS = { aftershock: "Aftershock", power: "Power out", powerback: "Power back", water: "Water off", gas: "Gas off", help: "Help arrived", road: "Road closed", note: "Note" };
  function logText(entries) {
    var list = (entries || []).filter(function (e) { return e && isFinite(e.t); }).slice().sort(function (a, b) { return a.t - b.t; });
    return list.map(function (e) {
      return dayKey(e.t) + " " + fmtTime(e.t) + "  " + (LOG_KINDS[e.kind] || "Note") + (e.strength ? " (" + e.strength + ")" : "") + (e.note ? ": " + e.note : "");
    }).join("\n");
  }

  // ------------------------------------------------------------ neighbors
  // group: "skills" | "tools" | "needs"
  function neighborFilter(list, group, tag) {
    return (list || []).filter(function (n) { return n && Array.isArray(n[group]) && n[group].indexOf(tag) >= 0; });
  }
  var CHECK_ORDER = { help: 0, "": 1, away: 2, checked: 3 };
  // Neighbors with needs who are not yet OK: needs help first, then not yet
  // checked, then not home, then checked; more needs first.
  function checkFirst(list) {
    return (list || []).filter(function (n) { return n && Array.isArray(n.needs) && n.needs.length && n.status !== "ok"; })
      .sort(function (a, b) {
        var sa = CHECK_ORDER[a.status || ""], sb = CHECK_ORDER[b.status || ""];
        if (sa == null) sa = 1; if (sb == null) sb = 1;
        return sa - sb || b.needs.length - a.needs.length || String(a.name || "").localeCompare(String(b.name || ""));
      });
  }

  // ------------------------------------------------------------ quiz
  function quizStars(score, total) {
    if (!(total > 0)) return 0;
    var p = score / total;
    return p >= 0.9 ? 3 : p >= 0.7 ? 2 : p >= 0.4 ? 1 : 0;
  }
  // Indexes of up to n questions for a level, shuffled with rand() (0..1).
  function pickQuiz(quiz, level, n, rand) {
    rand = rand || Math.random;
    var ids = [];
    (quiz || []).forEach(function (q, i) { if (q.level === level) ids.push(i); });
    for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = ids[i]; ids[i] = ids[j]; ids[j] = t; }
    return ids.slice(0, n || ids.length);
  }

  // ------------------------------------------------------------ damage log
  function fitSize(w, h, max) {
    w = num(w); h = num(h); max = max || 1600;
    if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
    var s = Math.min(1, max / Math.max(w, h));
    return { w: Math.round(w * s), h: Math.round(h * s) };
  }
  function fmtMoney(n) {
    n = Math.round(num(n));
    return "$" + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }
  function damageTotal(entries) { var t = 0; (entries || []).forEach(function (e) { if (e) t += Math.max(0, num(e.value)); }); return t; }
  function cleanDamage(e) {
    if (!e || typeof e !== "object") return null;
    var photo = typeof e.photo === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(e.photo) && e.photo.length < 15e6 ? e.photo : "";
    var thumb = typeof e.thumb === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(e.thumb) && e.thumb.length < 2e6 ? e.thumb : "";
    return { id: str(e.id, 40) || String(num(e.ts)), ts: num(e.ts), room: str(e.room, 200), desc: str(e.desc, 4000), value: Math.max(0, num(e.value)), photo: photo, thumb: thumb };
  }
  function exportDamage(entries, now) {
    return JSON.stringify({ app: "ready", kind: "damage-log", version: 1, exported: now ? new Date(now).toISOString() : "", entries: (entries || []).map(cleanDamage).filter(Boolean) });
  }
  function importDamage(text) {
    var o;
    try { o = JSON.parse(String(text)); } catch (e) { return { ok: false, error: "That file is not a Ready damage log (it is not valid JSON)." }; }
    if (!o || o.app !== "ready" || o.kind !== "damage-log" || !Array.isArray(o.entries)) return { ok: false, error: "That file is not a Ready damage log." };
    return { ok: true, entries: o.entries.slice(0, 2000).map(cleanDamage).filter(Boolean) };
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
    makeDrillIcs: makeDrillIcs, fmtTime: fmtTime, dayKey: dayKey, joinNames: joinNames,
    cleanPhone: cleanPhone, smsLink: smsLink, planRecipients: planRecipients, okMessage: okMessage, OK_NEEDS: NEEDS,
    ROLL: ROLL, rollcallSummary: rollcallSummary,
    dailyNeed: dailyNeed, supplyForecast: supplyForecast, forecastText: forecastText, expiryStatus: expiryStatus,
    powerBankCharges: powerBankCharges, generatorRuntime: generatorRuntime, applianceLoad: applianceLoad,
    LOG_KINDS: LOG_KINDS, logCounts: logCounts, logText: logText,
    neighborFilter: neighborFilter, checkFirst: checkFirst,
    quizStars: quizStars, pickQuiz: pickQuiz,
    fitSize: fitSize, fmtMoney: fmtMoney, damageTotal: damageTotal, exportDamage: exportDamage, importDamage: importDamage,
  };
});
