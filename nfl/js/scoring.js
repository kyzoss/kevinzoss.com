// Pure functions. Everything the sheet used to compute by hand lives here:
// straight-up grading, weekly pot with rollovers, Last Man Standing rounds, the side bet,
// and the season money ledger. No DOM, no storage.

export const WIN = 1;

/** Which side is favored by the home-relative spread. */
export function favorite(game) {
  if (game.spread == null) return null;
  if (game.spread < 0) return "home";
  if (game.spread > 0) return "away";
  return null; // pick'em
}

/** Display string for a game's line, e.g. "NE -3" or "PK". */
export function lineText(game) {
  if (game.spread == null) return "no line";
  if (game.spread === 0) return "PK";
  const fav = game.spread < 0 ? game.home : game.away;
  return `${fav} ${formatSpread(-Math.abs(game.spread))}`;
}

export function formatSpread(n) {
  if (n == null) return "";
  const s = Math.abs(n) % 1 === 0 ? String(Math.abs(n)) : Math.abs(n).toFixed(1);
  return (n < 0 ? "-" : "+") + s;
}

export function isFinal(game) {
  return game.status === "post" && game.homeScore != null && game.awayScore != null;
}

export function hasStarted(game, now = Date.now()) {
  if (game.status === "in" || game.status === "post") return true;
  return game.kickoff ? new Date(game.kickoff).getTime() <= now : false;
}

/**
 * Straight up: did the team you picked win the game? The spread has nothing to
 * do with it -- it only decides which dogs are dup-eligible and what the slate
 * displays. A game with no line still grades. A tie is a loss: your team did
 * not win, so there are no half points anywhere in the pool.
 *
 * 'win' | 'loss' | null (not final, or no pick)
 */
export function gradePick(game, side) {
  if (!side || !isFinal(game)) return null;
  const diff = game.homeScore - game.awayScore;
  if (diff === 0) return "loss";
  return (side === "home") === (diff > 0) ? "win" : "loss";
}

export function pointsFor(grade) {
  return grade === "win" ? WIN : 0;
}

/**
 * Are the record guesses closed?
 *
 * They close when the team itself first takes the field -- not when the season
 * kicks off, which shut the door on a Wednesday night for a team that does not
 * play until Sunday -- and once closed they are closed for everyone, the
 * commissioner included. Four people have money on these. A guess that can
 * still be rewritten after games have been played is not a guess, and the
 * person holding the pen should be the last one able to do it.
 */
export function betLocked(state, cfg, now = Date.now()) {
  const team = cfg?.sideBet?.team;
  if (!team) return false;
  const g = firstGameFor(state, team);
  return Boolean(g && hasStarted(g, now));
}

/** The earliest game this team plays, across the whole season. */
export function firstGameFor(state, abbr) {
  let best = null;
  for (const wk of Object.values(state.weeks || {})) {
    for (const g of wk.games || []) {
      if (g.home !== abbr && g.away !== abbr) continue;
      const at = g.kickoff ? new Date(g.kickoff).getTime() : Infinity;
      if (!best || at < (best.kickoff ? new Date(best.kickoff).getTime() : Infinity)) best = g;
    }
  }
  return best;
}

/** Straight-up winner abbreviation, 'tie', or null when not final. */
export function straightUpWinner(game) {
  if (!isFinal(game)) return null;
  if (game.homeScore === game.awayScore) return "tie";
  return game.homeScore > game.awayScore ? game.home : game.away;
}

/**
 * How far a zone is from UTC at an instant, in ms. Read off Intl rather than
 * assumed, so daylight saving is whatever the zone actually did that day.
 */
function zoneOffset(utcMs, zone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const f = {};
  for (const { type, value } of parts) f[type] = value;
  const wall = Date.UTC(+f.year, +f.month - 1, +f.day, +f.hour % 24, +f.minute, +f.second);
  return wall - utcMs;
}

/**
 * The instant when a wall-clock time in `zone` happens. Guess, measure the
 * offset there, correct, then measure again in case the correction stepped
 * across a daylight-saving boundary.
 */
function zonedInstant({ y, m, d, hour = 0, minute = 0 }, zone) {
  const wall = Date.UTC(y, m - 1, d, hour, minute);
  let at = wall - zoneOffset(wall, zone);
  at = wall - zoneOffset(at, zone);
  return at;
}

/** The pool's clock. Everything scheduled is anchored to it, not to the phone. */
function poolZone(cfg) {
  return cfg.timeZone || "America/Los_Angeles";
}

/** Calendar date `days` after the configured week-1 Tuesday, week by week. */
function weekDate(week, days, cfg) {
  const [y, m, d] = String(cfg.week1Tuesday || "").split("-").map(Number);
  if (!y || !m || !d) return null;
  const at = new Date(Date.UTC(y, m - 1, d));
  at.setUTCDate(at.getUTCDate() + (week - 1) * 7 + days);
  return { y: at.getUTCFullYear(), m: at.getUTCMonth() + 1, d: at.getUTCDate() };
}

/**
 * Which week it is, on the pool's clock: a week runs from Tuesday midnight
 * Pacific. The phone's own midnight moved an Eastern or European phone on to
 * the next week before Monday night's game had finished.
 */
export function weekAt(now, cfg) {
  let week = 1;
  for (let n = 2; n <= (cfg.weeks || 18); n++) {
    const d = weekDate(n, 0, cfg);
    if (!d || now < zonedInstant(d, poolZone(cfg))) break;
    week = n;
  }
  return week;
}

/**
 * When week N's lines freeze. Anchored to the week's Tuesday like everything
 * else, then offset -- the pool locks at the end of Wednesday, because that is
 * when every game reliably has a number. Locking earlier leaves games unlined,
 * and an unlined game is not dup-eligible.
 */
export function lineLockAt(week, cfg) {
  const lock = cfg.lineLock || {};
  const date = weekDate(week, Number(lock.daysAfterTuesday ?? 0), cfg);
  if (!date) return null;
  return zonedInstant({
    ...date,
    hour: Number(lock.hour ?? cfg.lineLockHour ?? 12),   // lineLockHour: the old key
    minute: Number(lock.minute ?? 0),
  }, poolZone(cfg));
}

/**
 * The one deadline for picks: 10:00 in the pool's zone on that week's Sunday,
 * five days after the week's Tuesday. Not the phone's 10:00 -- everybody gets
 * the same instant wherever they are.
 */
export function pickCutoffAt(week, cfg) {
  const date = weekDate(week, Number(cfg.pickCutoff?.daysAfterTuesday ?? 5), cfg);
  if (!date) return null;
  return zonedInstant({ ...date, hour: Number(cfg.pickCutoff?.hour ?? 10) }, poolZone(cfg));
}

/**
 * Can this game still be picked or changed? Locked by whichever comes first:
 * the week's cutoff, or the game kicking off. The cutoff alone is not enough --
 * Thursday and Saturday games are over before Sunday morning, and nobody gets
 * to pick a result they have already watched.
 */
export function pickLocked(game, week, cfg, now = Date.now()) {
  if (hasStarted(game, now)) return true;
  const cut = pickCutoffAt(week, cfg);
  return cut != null && now >= cut;
}

/**
 * Lines are frozen once that moment passes. The commissioner can force it
 * either way for a week: `linesLocked` true locks early, false reopens.
 */
export function linesLocked(state, week, cfg, now = Date.now()) {
  const flag = state.weeks?.[week]?.linesLocked;
  if (flag === true) return true;
  if (flag === false) return false;
  const at = lineLockAt(week, cfg);
  return at != null && now >= at;
}

export function weekGames(state, week) {
  return state.weeks?.[week]?.games || [];
}

export function weekComplete(state, week) {
  const games = weekGames(state, week);
  return games.length > 0 && games.every(isFinal);
}

// ---- Dups ------------------------------------------------------------------
// Each week the big underdogs (spread >= minSpread, never the Browns, at least one
// per player) form the dup pool. Players draft one each in an order that rotates
// weekly, by submitting ranked choices: position 1 ranks one team, position 2
// ranks two, and so on, so nobody waits on anybody. Your dup forces your pick to that underdog and
// scores dup.win on a cover / dup.loss otherwise.

export function underdogOf(game) {
  if (game.spread == null || game.spread === 0) return null;
  return game.spread < 0 ? game.away : game.home;
}

export function dupCandidates(games, cfg, minCount, keep = null) {
  const excl = new Set((cfg.dup?.exclude || []).map((t) => t.toUpperCase()));
  // Only the Browns themselves are barred. When they are the favourite their
  // opponent is a dog like any other and can be drafted (Kevin's ruling, week
  // 12: LV +4.5 at CLE is a dup) -- whoever holds it is on the other side of
  // the Browns game that week, and that is the deal.
  const dogs = games
    .filter((g) => g.spread != null && g.spread !== 0)
    .map((g) => ({ gameId: g.id, team: underdogOf(g), points: Math.abs(g.spread), game: g }))
    .filter((d) => !excl.has(d.team))
    .sort((a, b) => b.points - a.points || new Date(a.game.kickoff) - new Date(b.game.kickoff));
  const min = Number(cfg.dup?.minSpread) || 0;
  let pool = dogs.filter((d) => d.points >= min);
  if (pool.length < minCount) {
    const rest = dogs.filter((d) => d.points < min);
    const need = minCount - pool.length;
    const extra = rest.slice(0, need);
    // include anything tied with the last one we took, so the cutoff is fair
    const cutoff = extra.length ? extra[extra.length - 1].points : null;
    pool = pool.concat(cutoff == null ? extra : rest.filter((d) => d.points >= cutoff));
  }
  // Anything already ranked stays eligible, whatever the lines do afterwards.
  // The pool is derived from the current spreads, and a dog that only made it
  // in as padding drops out the moment another game's line reaches the
  // threshold -- which silently moved a drafted dup to the owner's next choice
  // AFTER their game had been played and won. What somebody drafted is theirs.
  if (keep?.size) {
    const have = new Set(pool.map((d) => d.team));
    for (const d of dogs) if (keep.has(d.team) && !have.has(d.team)) pool.push(d);
  }
  return pool;
}

/**
 * Draft order rotates one seat a week for the whole season: whoever picked
 * first last week drops to last and everyone else moves up. Week 1 uses
 * `dupOrderBase` from the config, or the roster order. Nothing overrides it.
 */
export function dupOrder(state, cfg, week) {
  const roster = state.players.map((p) => p.id);
  const configured = Array.isArray(cfg.dupOrderBase) ? cfg.dupOrderBase.filter((id) => roster.includes(id)) : [];
  // anyone missing from the configured base still gets a seat, at the back
  const base = configured.length ? [...configured, ...roster.filter((id) => !configured.includes(id))] : roster;
  const n = base.length;
  if (!n) return [];
  const shift = (((week - 1) % n) + n) % n;
  return [...base.slice(shift), ...base.slice(0, shift)];
}

/** Resolve the dup draft: { order, candidates, assigned, byTeam, byOwner, prefs, lockAt, secured } */
export function resolveDups(state, cfg, week) {
  const wk = state.weeks?.[week] || {};
  const games = wk.games || [];
  const order = dupOrder(state, cfg, week);
  const ranked = new Set(Object.values(wk.dupPrefs || {}).flat());
  const candidates = dupCandidates(games, cfg, state.players.length, ranked);
  const byTeam = Object.fromEntries(candidates.map((c) => [c.team, c]));
  const taken = new Set();
  const assigned = {};
  const prefs = {};
  order.forEach((pid, i) => {
    const list = (wk.dupPrefs?.[pid] || []).filter((t) => byTeam[t]).slice(0, i + 1);
    prefs[pid] = list;
    const hit = list.find((t) => !taken.has(t));
    if (hit) { assigned[pid] = hit; taken.add(hit); }
  });
  // The draft closes with everything else: 10:00 Pacific on the week's Sunday.
  // It used to close at the first kickoff among the dup games, which on a week
  // with an eligible Thursday dog gave the table about four hours to rank.
  // Ranking a dog whose own game has already kicked off is still refused --
  // that is per-game, and it is what stops anyone drafting a known result.
  const lockAt = candidates.length ? pickCutoffAt(week, cfg) : null;
  const byOwner = {};   // dup team -> the player who holds it
  for (const [pid, team] of Object.entries(assigned)) byOwner[team] = pid;

  // A dup counts as locked in the moment the draft hands it to you. It used to
  // stay provisional until everyone picking ahead had ranked, which meant one
  // person not getting round to it left the rest of the table looking unsettled
  // for days. It can still move if somebody above you ranks that dog later --
  // that is the draft working -- but until they do, it is yours and it reads
  // that way.
  const secured = Object.fromEntries(Object.values(assigned).map((team) => [team, true]));
  return { order, candidates, assigned, byTeam, byOwner, prefs, lockAt, secured };
}

/** The side a player is effectively on for a game (dup overrides the stored pick). */
/**
 * Which side a player is on in a game, and why. A dup is exclusive: the dog
 * belongs to whoever drafted it, and nobody else may take that team, so every
 * other player is locked onto the favorite. Sources:
 *
 *   "dup"     you drafted this dog; it is your pick at dup odds
 *   "locked"  someone else drafted this dog, so you are on the favorite
 *   "pick"    your own tap
 *   "default" you ranked this dog, nobody got it, and you left the game alone,
 *             so it sits on the favorite until you say otherwise
 */
export function sideFor(game, pid, dups, storedSide, ranked = null) {
  const dog = underdogOf(game);
  const owner = dog ? dups.byOwner?.[dog] : null;
  if (owner) {
    const dogSide = game.home === dog ? "home" : "away";
    if (owner === pid) return { side: dogSide, source: "dup", team: dog };
    return { side: dogSide === "home" ? "away" : "home", source: "locked", team: dog };
  }
  if (storedSide) return { side: storedSide, source: "pick" };
  if (dog && ranked?.has(dog)) {
    const fav = favorite(game);
    if (fav) return { side: fav, source: "default", team: dog };
  }
  return { side: null, source: null };
}

/** Kept for callers that only need the side. */
export function effectiveSide(game, storedSide, dupTeam) {
  if (dupTeam && (game.home === dupTeam || game.away === dupTeam)) return game.home === dupTeam ? "home" : "away";
  return storedSide || null;
}

/** Per-player ATS tally for a week: { points, w, l, p, picks, grades, sides, dup } */
export function weekTally(state, week, cfg = window.POOL_CONFIG) {
  const wk = state.weeks?.[week] || {};
  const games = wk.games || [];
  const dups = resolveDups(state, cfg, week);
  const out = {};
  for (const p of state.players) {
    const t = { points: 0, w: 0, l: 0, picks: 0, grades: {}, sides: {}, sources: {}, auto: {}, dup: dups.assigned[p.id] || null, dupGrade: null };
    const picks = wk.picks?.[p.id] || {};
    // dogs this player ranked, so an unclaimed one still falls back to the favorite
    const ranked = new Set((dups.prefs[p.id] || []).filter((team) => team !== t.dup));
    for (const g of games) {
      const { side, source, team } = sideFor(g, p.id, dups, picks[g.id], ranked);
      if (!side) continue;
      const isDup = source === "dup";
      t.picks++;
      t.sides[g.id] = side;
      t.sources[g.id] = source;
      if (source === "locked" || source === "default") t.auto[g.id] = team;
      const grade = gradePick(g, side);
      t.grades[g.id] = grade;
      if (grade === "win") t.w++;
      else if (grade === "loss") t.l++;
      if (isDup) {
        t.dupGrade = grade;
        if (grade === "win") t.points += Number(cfg.dup?.win ?? 1.5);
        else if (grade === "loss") t.points += Number(cfg.dup?.loss ?? 0);
      } else {
        t.points += pointsFor(grade);
      }
    }
    out[p.id] = t;
  }
  return out;
}

/**
 * Weekly pot. Best record takes the pot; a tie rolls the pot into next week,
 * except in the final week where a tie splits. Returns per-week rows.
 */
export function weeklyPot(state, cfg) {
  const rows = {};
  let carry = 0;
  const pot = Number(cfg.weeklyPot) || 0;
  for (let w = 1; w <= cfg.weeks; w++) {
    // A week nobody has loaded yet, or one still being played, simply isn't
    // settled: it awards nothing and it does not roll. Earlier this loop stopped
    // at the first such week, which hid every later week's money.
    const inPlay = weekGames(state, w).length > 0;
    const complete = inPlay && weekComplete(state, w);
    const tally = weekTally(state, w, cfg);
    const row = {
      week: w, pot, carry, total: pot + carry, inPlay, complete,
      payouts: {}, winners: [], rolled: false, pending: !complete,
    };
    if (complete) {
      const played = state.players.filter((p) => tally[p.id].picks > 0);
      if (played.length) {
        const best = Math.max(...played.map((p) => tally[p.id].points));
        const winners = played.filter((p) => tally[p.id].points === best).map((p) => p.id);
        row.winners = winners;
        if (winners.length === 1 || w === cfg.weeks) {
          const each = Math.round(((pot + carry) / winners.length) * 100) / 100;
          winners.forEach((id) => (row.payouts[id] = each));
          carry = 0;
        } else {
          row.rolled = true;
          carry += pot;
        }
      } else {
        // Games were played but nobody picked; the pot just rolls.
        row.rolled = true;
        carry += pot;
      }
    }
    rows[w] = row;
  }
  return { rows, carry };
}

/** The side bet pot: everyone's stake. Older configs set a flat `pot`. */
export function sideBetPot(state, cfg) {
  const bet = cfg.sideBet || {};
  if (bet.perPlayer != null) return (Number(bet.perPlayer) || 0) * state.players.length;
  return Number(bet.pot) || 0;
}

/**
 * What goes into the LMS pot each week: every player's stake, counted whether or
 * not they are still alive in the round. Older configs set a flat `lmsPot`.
 */
export function lmsWeekly(state, cfg) {
  if (cfg.lmsPerPlayer != null) return (Number(cfg.lmsPerPlayer) || 0) * state.players.length;
  return Number(cfg.lmsPot) || 0;
}

/**
 * Last Man Standing, loser-pick flavour: every week each live player names a team
 * to LOSE. If that team wins (or ties, or you forgot to pick) you're out for the
 * round. The pot grows every week.
 *
 * A round runs for up to `lmsRoundWeeks` (4) weeks and ends the moment its pot
 * pays: the last man standing takes it outright, survivors split it if the four
 * weeks run out, or the players who picked split it if every live pick busts at
 * once. The next round starts the following week, everybody back in and every
 * team available again.
 *
 * That is the rule from week `lmsFloatFrom` (5) on. Before it, rounds were fixed
 * four-week blocks that played on with a single survivor, and those weeks are
 * left exactly as they settled -- changing the rule mid-season must not reach
 * back and move money that was already paid.
 */
export function lastManStanding(state, cfg) {
  const all = state.players.map((p) => p.id);
  const potPerWeek = lmsWeekly(state, cfg);
  const roundLen = Number(cfg.lmsRoundWeeks) || 4;
  const floatFrom = Number(cfg.lmsFloatFrom) || 1;
  let alive = [...all];
  let pot = 0;
  let cur = null;          // the round in progress: { round, start, end }
  let endedPrev = false;   // did last week pay the pot out?
  // Teams each player has already spent this block. One team per player per
  // block: burn the obvious dog in week 1 and you can't come back to it.
  let used = Object.fromEntries(all.map((id) => [id, []]));
  // Who has forfeited in this block: alive, the week finished, and they entered
  // nothing at all. Kept because a whole-field bust puts everybody back in, and
  // the man who never picked must not be among them.
  let forfeited = new Set();
  const rows = {};
  for (let w = 1; w <= cfg.weeks; w++) {
    const wk = state.weeks?.[w] || {};
    const games = wk.games || [];
    // Which round this week belongs to. Fixed blocks before `floatFrom`; after
    // it, a round starts the week after the last one paid out, or when its four
    // weeks are up.
    const floating = w >= floatFrom;
    let fresh;
    if (!floating) {
      const n = Math.floor((w - 1) / roundLen) + 1;
      fresh = !cur || cur.round !== n;
      if (fresh) cur = { round: n, start: (n - 1) * roundLen + 1, end: Math.min(n * roundLen, cfg.weeks) };
    } else {
      fresh = !cur || w > cur.end || endedPrev;
      if (fresh) cur = { round: (cur?.round || 0) + 1, start: w, end: Math.min(w + roundLen - 1, cfg.weeks) };
    }
    endedPrev = false;
    const { round, start: roundStart } = cur;
    let roundEnd = cur.end;
    // A new round resets the field and everyone's used teams, even if the last
    // one's final week was never settled.
    if (fresh) {
      alive = [...all];
      used = Object.fromEntries(all.map((id) => [id, []]));
      forfeited = new Set();
      // The pot deliberately is not cleared here: an unpaid rollover carries
      // into the next round rather than evaporating.
    }

    const inPlay = games.length > 0;
    const complete = inPlay && weekComplete(state, w);
    if (inPlay) pot += potPerWeek; // an unplayed week does not grow the pot

    const row = {
      week: w, round, roundStart, roundEnd, pot, inPlay, complete,
      aliveEntering: [...alive], picks: {}, results: {}, eliminated: [], payouts: {},
      used: Object.fromEntries(all.map((id) => [id, [...used[id]]])),
      ended: false, rolled: false, pending: !complete,
    };
    for (const id of all) {
      const team = wk.lms?.[id] || null;
      row.picks[id] = team;
      if (!alive.includes(id)) { row.results[id] = "out"; continue; }
      if (team && used[id].includes(team)) { row.results[id] = "reused"; continue; }
      const game = team ? games.find((g) => g.home === team || g.away === team) : null;
      if (!game) {
        row.results[id] = complete ? (team ? "nogame" : "nopick") : "pending";
        continue;
      }
      const winner = straightUpWinner(game);
      if (winner === null) row.results[id] = "pending";
      else if (winner === team || winner === "tie") row.results[id] = "busted"; // the team didn't lose
      else row.results[id] = "safe";
    }
    if (complete) {
      const survivors = alive.filter((id) => row.results[id] === "safe");
      // A team is spent only if the pick actually resolved. One that was never
      // live -- a team on a bye, or a repeat that was voided -- does not use up
      // your one shot at it.
      for (const id of alive) {
        const team = row.picks[id];
        const resolved = row.results[id] === "safe" || row.results[id] === "busted";
        if (team && resolved && !used[id].includes(team)) used[id].push(team);
      }
      row.eliminated = alive.filter((id) => row.results[id] !== "safe");
      if (survivors.length > 0) {
        // One man left is the whole point of the game: he wins it there and
        // then. He used to play on alone until the block ran out -- Andrew was
        // the only one standing after week 6 and had to keep picking for two
        // more weeks to collect, with nothing at stake for anybody else.
        const lastMan = floating && survivors.length === 1;
        if (w === roundEnd || lastMan) {
          row.leftover = splitAmong(row.payouts, survivors, pot);
          row.ended = true;
          row.lastMan = lastMan;
        } else {
          alive = survivors;
        }
      } else {
        // Nobody's team lost. A forfeit does not share the pot: only players who
        // actually made a live pick and got beaten split it. If none of them
        // even picked, nothing is settled and the pot rolls into next week.
        const played = alive.filter((id) => row.results[id] === "busted");
        if (played.length) {
          row.leftover = splitAmong(row.payouts, played, pot);
          row.ended = true;
        } else {
          // Nothing happened this week: the pot carries and the field is intact,
          // so nobody is recorded as knocked out.
          row.rolled = true;
          row.eliminated = [];
        }
      }
      // Entering nothing is a forfeit, and it sticks for the rest of the block.
      // A bad pick is not: naming a team on a bye, or one already used, is still
      // turning up. And a week that settled nothing at all records nothing --
      // it knocks nobody out, so it must not quietly mark anyone either.
      if (!row.rolled) for (const id of alive) if (row.results[id] === "nopick") forfeited.add(id);
      if (row.ended) {
        // A dollar that would not split starts the next round's pot.
        pot = row.leftover || 0;
        if (floating) {
          // The round is over the week it pays, however that happened, and the
          // next one starts next week. Its rows say where it actually ended,
          // not where four weeks would have taken it.
          endedPrev = true;
          cur.end = roundEnd = w;
          row.roundEnd = w;
          for (const r of Object.values(rows)) if (r.round === round) r.roundEnd = w;
        } else {
          // Fixed blocks (before floatFrom): a block that ran its course starts
          // a fresh one, everybody in. One settled early because every live pick
          // busted puts the field back for the rest of the block -- but not the
          // forfeiters. They were not in the contest that just wiped out, and
          // "everyone else's team won" must not be the way back for the man who
          // entered nothing.
          alive = w === roundEnd ? [...all] : all.filter((id) => !forfeited.has(id));
        }
      }
      // a rollover leaves alive and used untouched by design
    }
    rows[w] = row;
  }
  return { rows, alive, pot, used, forfeited: [...forfeited] };
}

/**
 * Teams this player has already used in the block containing `week`, and so
 * cannot pick again until the block turns over.
 */
export function lmsUsed(state, cfg, week, pid) {
  // Where this week's round began. That is not arithmetic any more -- a round
  // ends early whenever its pot pays -- so it comes from the resolver itself,
  // which is the only thing that knows when the last one finished.
  const roundLen = Number(cfg.lmsRoundWeeks) || 4;
  const start = lastManStanding(state, cfg).rows[week]?.roundStart
    ?? Math.floor((week - 1) / roundLen) * roundLen + 1;
  const out = [];
  for (let w = start; w < week; w++) {
    const team = state.weeks?.[w]?.lms?.[pid];
    if (!team || out.some((u) => u.team === team)) continue;
    // Spent only if the pick actually resolved: the team was on that week's
    // slate and the game finished. Same rule the resolver applies.
    const game = weekGames(state, w).find((x) => x.home === team || x.away === team);
    if (game && isFinal(game)) out.push({ team, week: w });
  }
  return out;
}

/** A team's line from its own side: positive means it is getting points. */
export function ownSpread(game, abbr) {
  if (game.spread == null) return null;
  return abbr === game.home ? game.spread : -game.spread;
}

/**
 * Whole-dollar shares, and whatever will not divide is returned, not handed
 * out: Kevin's rule from week 14, when $4 three ways paid Andrew $2 only
 * because he sorts first. The caller rolls the leftover on to the next week.
 */
function splitAmong(payouts, ids, pot) {
  const base = Math.floor(pot / ids.length);
  ids.forEach((id) => { payouts[id] = base; });
  return Math.round((pot - base * ids.length) * 100) / 100;
}

/**
 * The old sheet's split, for a pot with no next week to roll into (the side
 * bet, settled once at the end of the season): $20 three ways = 7 / 7 / 6.
 */
function splitAll(payouts, ids, pot) {
  const base = Math.floor(pot / ids.length);
  let remainder = Math.round(pot - base * ids.length);
  ids.forEach((id) => { payouts[id] = base + (remainder > 0 ? 1 : 0); remainder--; });
}

/** Season ATS record and per-week points for every player. */
export function seasonRecords(state, cfg) {
  const out = {};
  for (const p of state.players) out[p.id] = { w: 0, l: 0, points: 0, byWeek: {}, weeklyWins: 0, lmsWins: 0 };
  for (let w = 1; w <= cfg.weeks; w++) {
    if (!state.weeks?.[w]) continue;
    const tally = weekTally(state, w, cfg);
    for (const p of state.players) {
      const t = tally[p.id];
      out[p.id].w += t.w; out[p.id].l += t.l; out[p.id].points += t.points;
      out[p.id].byWeek[w] = t.picks ? t.points : null;
    }
  }
  return out;
}

/** Actual record for the side-bet team from whatever weeks have been loaded. */
export function teamActual(state, cfg, team) {
  let w = 0, l = 0, t = 0, pf = 0, played = 0;
  for (let wk = 1; wk <= cfg.weeks; wk++) {
    for (const g of weekGames(state, wk)) {
      if (g.home !== team && g.away !== team || !isFinal(g)) continue;
      played++;
      const mine = g.home === team ? g.homeScore : g.awayScore;
      const theirs = g.home === team ? g.awayScore : g.homeScore;
      pf += mine;
      if (mine > theirs) w++; else if (mine < theirs) l++; else t++;
    }
  }
  return { w, l, t, pf, played };
}

/** Side bet: closest predicted win total takes the pot; points scored breaks ties. */
export function sideBet(state, cfg) {
  const team = cfg.sideBet?.team;
  const predictions = state.sideBet?.predictions || {};
  const manual = state.sideBet?.actual;
  const derived = team ? teamActual(state, cfg, team) : null;
  const actual = manual || (derived && derived.played ? derived : null);
  const seasonDone = state.players.length > 0 && Array.from({ length: cfg.weeks }, (_, i) => i + 1).every((w) => weekComplete(state, w));
  const settled = Boolean(manual) || seasonDone;
  const result = { team, predictions, actual, derived, settled, payouts: {}, winners: [], ranked: [] };
  if (!actual) return result;
  const ranked = state.players
    .filter((p) => predictions[p.id] && predictions[p.id].wins != null)
    .map((p) => {
      const pr = predictions[p.id];
      // Closest either way: a guess over the record counts the same as one
      // under it (Kevin's rule -- this is not "closest without going over").
      // `reach` says whether the record can still end exactly on the guess.
      const left = Math.max(0, (Number(cfg.sideBet?.games) || 17) - (actual.w + actual.l + (actual.t || 0)));
      const reach = pr.wins < actual.w ? "passed" : pr.wins > actual.w + left ? "out" : "in";
      return { id: p.id, winDiff: Math.abs(pr.wins - actual.w), ptsDiff: pr.points != null && actual.pf != null ? Math.abs(pr.points - actual.pf) : Infinity, reach, left };
    })
    .sort((a, b) => a.winDiff - b.winDiff || a.ptsDiff - b.ptsDiff);
  result.ranked = ranked;
  // Who would win if the season ended today, over or under, shown while it runs.
  if (ranked.length && !settled) {
    const top = ranked[0];
    result.leaders = ranked.filter((r) => r.winDiff === top.winDiff && r.ptsDiff === top.ptsDiff).map((r) => r.id);
  } else result.leaders = [];
  if (ranked.length && settled) {
    const top = ranked[0];
    const winners = ranked.filter((r) => r.winDiff === top.winDiff && r.ptsDiff === top.ptsDiff).map((r) => r.id);
    result.winners = winners;
    splitAll(result.payouts, winners, sideBetPot(state, cfg));
  }
  return result;
}

// ---- brown of the week -----------------------------------------------------

/**
 * Score one player's game line against the pool's table.
 *
 * `per` counts whole units and throws the remainder away: 149 passing yards is
 * one point, not one and a half. `each` is a straight multiple. A stat the feed
 * did not report counts as zero rather than breaking the total, because a
 * missing line and a zero line are the same thing for a player who did not do
 * that on the day.
 */
export function scoreBrownLine(line, cfg) {
  const table = cfg.brownOfWeek?.scoring || {};
  let total = 0;
  const parts = [];
  for (const [stat, rule] of Object.entries(table)) {
    const n = Number(line?.[stat] || 0);
    if (!n) continue;
    // Whole units, remainder thrown away -- toward zero, so -3 rushing yards is
    // 0 rather than -1 (floor took a full point off a run that lost a yard).
    const pts = rule.per ? Math.trunc(n / rule.per) * (rule.points ?? 1) : n * (rule.each ?? 0);
    if (!pts) continue;
    total += pts;
    parts.push({ stat, n, pts });
  }
  return { total, parts };
}

/**
 * The order a box-score line reads in, and the words for it. Fixed, so two
 * players' lines are comparable at a glance instead of arriving in whatever
 * order the feed happened to fill them in.
 */
const STAT_WORDS = [
  ["completions", "comp"], ["passYards", "pass yd"], ["passTD", "pass TD"], ["pass2pt", "pass 2pt"],
  ["rushYards", "rush yd"], ["rushTD", "rush TD"], ["rush2pt", "rush 2pt"],
  ["receptions", "rec"], ["recYards", "rec yd"], ["recTD", "rec TD"], ["rec2pt", "rec 2pt"],
  ["fg", "FG"], ["pat", "PAT"],
];

/**
 * One player's raw line in words: "18 comp · 214 pass yd · 2 pass TD".
 *
 * A stat the feed did not report is left out rather than printed as a zero --
 * a receiver's line should not carry nine passing categories. Anything the
 * table does not have a word for is still shown under its own key, so a stat
 * added to the scoring table later is never silently invisible here.
 */
export function brownStatLine(line) {
  if (!line) return "";
  const out = [];
  const known = new Set(STAT_WORDS.map(([k]) => k));
  for (const [key, word] of STAT_WORDS) {
    const n = Number(line[key] || 0);
    if (n) out.push(`${n} ${word}`);
  }
  for (const [key, raw] of Object.entries(line)) {
    if (known.has(key)) continue;
    const n = Number(raw || 0);
    if (n) out.push(`${n} ${key}`);
  }
  return out.join(" · ");
}

/** Which round a week falls in, and its bounds. Mirrors the LMS blocks. */
export function brownRound(week, cfg) {
  const len = Number(cfg.brownOfWeek?.roundWeeks) || 4;
  const round = Math.floor((week - 1) / len) + 1;
  return { round, start: (round - 1) * len + 1, end: Math.min(round * len, cfg.weeks) };
}

/**
 * Players this person has already spent in `week`'s round. A pick only counts
 * as spent once its week has actually been scored -- otherwise a pick you made
 * for a week that never got stats would lock the player away for nothing.
 */
export function brownUsed(state, cfg, week, pid) {
  const { start } = brownRound(week, cfg);
  const out = [];
  for (let w = start; w < week; w++) {
    const pick = state.weeks?.[w]?.brown?.[pid];
    if (pick && state.weeks?.[w]?.brownStats?.[pick]) out.push({ id: pick, week: w });
  }
  return out;
}

/**
 * The Browns are on a bye: the week's slate is loaded and they are not in it.
 * An empty slate is "not pulled yet", not a bye, so it stays open.
 */
export function brownBye(state, cfg, week) {
  const team = cfg.sideBet?.team || "CLE";
  const games = state.weeks?.[week]?.games || [];
  return games.length > 0 && !games.some((g) => g.home === team || g.away === team);
}

/** What the pot is worth each week: everyone's stake, in or out. */
export function brownWeekly(state, cfg) {
  return (Number(cfg.brownOfWeek?.perPlayer) || 0) * state.players.length;
}

/** A Browns game from before the post-game mark existed: its box score counts as read. */
export function premark(game, cfg) {
  const since = Date.parse(cfg.brownOfWeek?.markedSince || "");
  return Boolean(game?.kickoff && Number.isFinite(since) && Date.parse(game.kickoff) < since);
}

/**
 * The whole game, week by week: what everyone picked, what it scored, who took
 * the week and for how much. The pot pays weekly and a tie splits it. The one
 * thing that rolls over is a bye: everyone still pays in that week, and since
 * there is no game to pick from, its pot goes on top of the next Browns game
 * (week 11's bye makes week 12 a double pot, as Kevin ruled).
 */
export function brownOfWeek(state, cfg) {
  const rows = {};
  const totals = Object.fromEntries(state.players.map((p) => [p.id, { won: 0, weeks: 0, points: 0, paid: 0 }]));
  const pot = brownWeekly(state, cfg);
  let carry = 0, carriedFrom = [], splitFrom = [];
  for (let w = 1; w <= cfg.weeks; w++) {
    const wk = state.weeks?.[w];
    if (!wk) continue;
    if (brownBye(state, cfg, w)) {
      // A pick made for a bye week has nothing to score and is not a pick at
      // all (week 11's were made before the picker knew about byes). The
      // stake is still in, and it rides to the next Browns game.
      carry += pot; carriedFrom.push(w);
      rows[w] = { week: w, bye: true, picks: {}, best: null, winners: [], payouts: {}, pot: 0,
                  rollsOn: carry, settled: false };
      continue;
    }
    const weekPot = pot + carry;
    const fromBye = carriedFrom, fromSplit = splitFrom;
    carry = 0; carriedFrom = []; splitFrom = [];
    const picks = wk.brown || {};
    const stats = wk.brownStats || {};
    const scored = {};
    let best = -Infinity;
    for (const p of state.players) {
      const who = picks[p.id];
      if (!who) continue;
      const line = stats[who];
      if (!line) { scored[p.id] = { who, points: null }; continue; }
      const { total, parts } = scoreBrownLine(line, cfg);
      scored[p.id] = { who, points: total, parts };
      totals[p.id].points += total;
      if (total > best) best = total;
    }
    const anyScored = Object.values(scored).some((s) => s.points != null);
    // Who is ahead, from the first stat in. Who has WON waits for the final:
    // the money tab used to pay the pot to whoever led at the time it looked,
    // mid-game, and a touchdown on the last drive did not take it back.
    const leaders = anyScored ? Object.entries(scored).filter(([, s]) => s.points === best).map(([id]) => id) : [];
    const team = cfg.sideBet?.team || "CLE";
    const game = (wk.games || []).find((g) => g.home === team || g.away === team);
    // ...and for the box score read after it ended (brownFinal), so the last
    // live read never pays. Weeks before last week predate that mark.
    // Only games from before the mark existed are exempt, by date. A rolling
    // "older than last week" exemption used to start paying a mid-game box
    // score nine days after a post-game read failed.
    const settled = anyScored && Boolean(game && isFinal(game)) && Boolean(wk.brownFinal || premark(game, cfg));
    const winners = settled ? leaders : [];
    const payouts = {};
    const leftover = winners.length ? splitAmong(payouts, winners, weekPot) : 0;
    // The dollar that would not split rides on to the next Browns game.
    if (leftover) { carry += leftover; splitFrom.push({ week: w, amount: leftover }); }
    for (const [id, amt] of Object.entries(payouts)) { totals[id].won += amt; totals[id].weeks++; }
    rows[w] = { week: w, picks: scored, best: anyScored ? best : null, leaders, winners, payouts, pot: weekPot, fromBye, fromSplit, leftover, settled };
  }
  for (const p of state.players) totals[p.id].paid = pot / state.players.length * Object.keys(rows).length;
  return { rows, totals, pot };
}

/** Everything the money tab needs. */
export function ledger(state, cfg) {
  const weekly = weeklyPot(state, cfg);
  const lms = lastManStanding(state, cfg);
  const bet = sideBet(state, cfg);
  const brown = brownOfWeek(state, cfg);
  const n = state.players.length || 1;
  const totals = {};
  for (const p of state.players) {
    let weeklyWon = 0, lmsWon = 0, weeklyWins = 0, lmsWins = 0;
    const brownWon = brown.totals[p.id]?.won || 0;
    const brownWins = brown.totals[p.id]?.weeks || 0;
    for (const row of Object.values(weekly.rows)) {
      if (row.payouts[p.id]) { weeklyWon += row.payouts[p.id]; weeklyWins++; }
    }
    for (const row of Object.values(lms.rows)) {
      if (row.payouts[p.id]) { lmsWon += row.payouts[p.id]; lmsWins++; }
    }
    const betWon = bet.payouts[p.id] || 0;
    const adjustments = (state.adjustments || []).filter((a) => a.player === p.id).reduce((s, a) => s + Number(a.amount || 0), 0);
    const won = weeklyWon + lmsWon + betWon + brownWon + adjustments;
    const lmsStake = (cfg.lmsPerPlayer != null ? Number(cfg.lmsPerPlayer) || 0 : (Number(cfg.lmsPot) || 0) / n) * cfg.weeks;
    const betStake = cfg.sideBet?.perPlayer != null ? Number(cfg.sideBet.perPlayer) || 0 : sideBetPot(state, cfg) / n;
    // Brown of the week is staked every week of the season, in or out, the
    // same as LMS -- the buy-in has to include it or every net figure is wrong.
    const brownStake = (Number(cfg.brownOfWeek?.perPlayer) || 0) * cfg.weeks;
    const buyIn = (Number(cfg.weeklyPot) || 0) / n * cfg.weeks + lmsStake + betStake + brownStake;
    totals[p.id] = { weeklyWon, lmsWon, betWon, brownWon, adjustments, won, buyIn,
                     net: won - buyIn, weeklyWins, lmsWins, brownWins };
  }
  const seasonBuyIn = ((Number(cfg.weeklyPot) || 0) + lmsWeekly(state, cfg) + brownWeekly(state, cfg)) * cfg.weeks
    + sideBetPot(state, cfg);
  return { weekly, lms, bet, brown, totals, seasonBuyIn };
}

export function money(n) {
  if (n == null || Number.isNaN(n)) return "";
  const neg = n < 0;
  const abs = Math.abs(n);
  const s = abs % 1 === 0 ? String(abs) : abs.toFixed(2);
  return (neg ? "-$" : "$") + s;
}
