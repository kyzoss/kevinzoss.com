# Pick'em

The pool that used to live in a spreadsheet: four players, eighteen weeks,
straight-up picks, dups, a weekly pot, last man standing and the Browns bet.

Static app, no build step. Open `index.html` over any web server and it runs.

## Where it lives

- **Now:** it deploys with the rest of kevinzoss.com, so it is live at
  `https://kevinzoss.com/nfl/` as soon as this folder is on `main`.
- **nfl.kevinzoss.com:** finance and ops are each their own repo on Vercel behind
  Cloudflare. This one rides in the kevinzoss.com repo, so point Vercel at the
  folder instead of a repo:

  1. Vercel → Add New Project → import `kyzoss/kevinzoss.com`.
  2. Root Directory: `nfl`. Framework preset: Other. Leave build and output empty
     (it is static; `nfl/vercel.json` adds the noindex header).
  3. Project → Domains → add `nfl.kevinzoss.com`.
  4. Cloudflare DNS: CNAME `nfl` → `cname.vercel-dns.com`, proxy off (grey cloud)
     so Vercel can issue the certificate. Live in a minute or two.

  Every push to `main` redeploys both the Pages site and the Vercel project.

  Everything in the app uses relative paths, so it works at the root of a domain
  or under `/nfl/` without changes.

## Setup

Everything is in `config.js`: players, commissioner, pots, scoring, season dates,
API keys.

- **Schedule and scores** come from ESPN's public scoreboard feed. Free, no key.
  The same CDN serves all 32 team logos and the Browns mark used as the app icon.
- **Lines** come from The Odds API using `oddsApiKey`. The free tier is 500
  requests a month; the app pulls once when a week opens and only again when the
  commissioner asks, so a season costs a few dozen calls. The key ships to the
  browser, so treat this repo as private or rotate the key if it gets abused.
- **Shared board (recommended).** Without one, the app stores everything on the
  single device that opened it, exactly like the sheet: the commissioner enters
  everyone's picks. Two ways to put all four phones on one board, both free.
  `config.js` checks the Sheet first if both are filled in.

  **A Google Sheet — free, no new service, and it backs itself up.**
  1. Make a new Google Sheet.
  2. Extensions → Apps Script. Delete the placeholder, paste in `sheet/Code.gs`,
     save.
  3. Deploy → **New deployment** → Web app. *Execute as* **Me**, *Who has
     access* **Anyone**. Copy the `/exec` URL it gives you. (New deployment is
     for this first-time setup only — see below for updates.)
  4. Put that URL in the `sheet.url` field of `config.js`, commit, push. **Done —
     the pool is on the Sheet at `1XQhl30t…EJhtA`.** Setup → *Test the
     connection* reads the board and reports what it found, which is the quickest
     way to tell a deploy problem from a config one.

  **Updating the script on an install that already works.** When `sheet/Code.gs`
  changes in this repo, paste the new file over the old one in the Apps Script
  editor, save, then Deploy → **Manage deployments** → the pencil (*Edit*) →
  *Version* → **New version** → Deploy. That reuses the existing deployment, so
  the `/exec` URL stays the same and nothing in `config.js` or on anyone's phone
  needs to change. Using *New deployment* for an update instead mints a second
  `/exec` URL and leaves the old code serving the app, which silently breaks
  sync.

  Verify it two ways, because they fail differently. Before deploying, confirm
  the editor really holds the new file — search it for `SCRIPT_VERSION` and for
  the function the update added; the editor keeps whatever was last saved to
  Drive, which may be months older than the repo. After deploying, open
  `<the /exec URL>?season=2026` in a browser: the JSON must carry a `version`
  field matching `SCRIPT_VERSION` in `sheet/Code.gs`. A response with **no**
  `version` field at all is the pre-versioning script, i.e. the deploy did not
  take. Setup → *Test the connection* reports the same version from inside the
  app, which is the friendlier check once you trust the app is loading.

  The script creates three tabs on first save: `state` holds the JSON the app
  reads, `picks` is a readable grid rebuilt on every save — the old spreadsheet,
  basically — and `log` keeps the last 400 saves so a bad one can be undone by
  hand. Phones look for each other's picks every 15 seconds while the app is
  open, so a pick shows up on the others within a few seconds rather than
  instantly. Simultaneous saves are resolved by the script under a lock: the
  newer one wins and the other phone adopts it.

  A Sheets cell holds at most 50,000 characters and the season's JSON grows by
  about 5,200 a week, so `state` and `log` spread it across as many cells as it
  needs, from column D rightwards, each piece starting with `~` (which keeps
  Sheets from reading a piece as a number or a formula). Before this, week 9
  crossed the limit and every save was refused until the script was updated.
  A phone whose save fails keeps its picks and shows a red "not on the shared
  board" banner until a save gets through.

  A save says exactly what its user edited: "week 13 picks for Andrew", "the
  adjustments", "the line on LV@KC" (keys like `13.picks.az`, `adjustments`,
  `13.game.LV@KC`). The script (`claimed-1` and later) replaces exactly those
  entries, a clear included, and ignores everything else the save says about
  any player or table value, because that part is only the phone's copy of the
  board and may be days old. Scores, box scores and lines from the feeds are not
  edits. Games merge one at a time: a final game stays final and a hand-set line
  survives a feed copy. A game the commissioner removes is remembered as
  `dropped` and stays gone. A save from an older app build, which sends no list,
  still gets the previous rule.

  The app is safe on `chunked-1` too: against a script older than `claimed-1`,
  every save reads the board first and sends that copy with only this device's
  edits on top. The red "old code" banner is only for a script older than
  `chunked-1`; on `chunked-1` the Setup tab notes `claimed-1` as an optional
  update (it adds: a removed game stays removed, and phones still on an old app
  build cannot overwrite anything). Pending edits are stored with the value
  they set, so two tabs of the app on one phone never send or clear each
  other's edits.

  The `/exec` URL is the only credential — anyone with it can read and write the
  pool. That is the same trust model as sharing the spreadsheet link.

  **Supabase — instant instead of every-15-seconds.**
  1. Create a free project at supabase.com.
  2. Run `supabase/schema.sql` in the SQL editor.
  3. Copy *Project URL* and *anon public key* (Settings → API) into the
     `supabase` block of `config.js`.

  Realtime, so picks appear in under a second. Worth knowing: the free tier
  allows two projects and pauses one after a week with no traffic, which for a
  weekly app means it can be asleep when you open it.

## How it plays

- **Picks.** One row per game, laid out like the sheet: **Fav | Spr | Dog**, then
  every player's pick, then the dup picker. Tap the team you think **wins** —
  picks are graded straight up and the spread has nothing to do with it. A win
  is 1 point, and nothing else scores: a tie counts as a loss. Picks lock at
  kickoff. The spread still decides which dogs go up for the dup draft, so it is
  still pulled and still shown, and it freezes for everyone
  once anyone picks the game, at kickoff, or automatically at the end of that
  week's Wednesday (`lineLock`) — by then every game reliably has a number, and
  from that moment everyone plays the same line. The commissioner can lock earlier
  or reopen a week. The middle column shows the line before kickoff and the score over
  the line after; each player's column shows the team they took, coloured by
  result, with a dot when a dup forced the pick.
- **Dups.** Underdogs of 4.5+ points (never the Browns), padded to at least one
  per player, go up for a draft whose order rotates a seat each week: whoever
  picked first last week drops to last and everyone moves up (week 1 order comes
  from `dupOrderBase`). The rotation runs the whole season; nothing overrides a
  single week. You rank your choices in the Dup column of the slate
  itself — no separate screen. Position 1 ranks one team,
  position 2 ranks two, and so on; each player gets their highest-ranked team
  still available. Your dup is your pick in that game and it has to win
  outright: +1.5 if it does, 0 if it doesn't. A dup is **locked in as soon as
  the draft hands it to you** -- marked `D` on the slate, in its own colour. It
  can still move if somebody picking above you ranks that dog later, which is
  the draft working; it does not sit looking unsettled in the meantime just
  because one person has not got round to ranking. A dup that comes in is
  **gold** on the slate, where an ordinary win is green -- it is worth 1.5, not
  1, so it should not look the same. And **a dog somebody has ranked stays
  eligible whatever the lines do afterwards**: the pool is derived from the
  current spreads, so a dog that only made it in as padding would otherwise drop
  out the moment another game's line reached the threshold, silently moving a
  drafted dup to that player's next choice -- which happened once, after the
  game had been played and won. From the end of Wednesday -- by when every game
  reliably has a number -- the lines do not move at all, including onto a game
  that still has none: it stays unlined and is not dup-eligible, rather than
  gaining a line later and reshaping the pool.
  **If a team you ranked goes to someone above you, that game reconciles to the
  favorite** — ranking a dog as a dup isn't the same as picking it, and it stops
  a game sitting unpicked while you wait on the draft. Tap
  the dog yourself and your own pick stands instead. The draft closes when the
  picks do, at 10:00 Pacific on the week's Sunday -- except that a dog whose own
  game has already kicked off can no longer be ranked, which is what stops
  anyone drafting a result they have already watched.
- **Nobody is ever told to hard-refresh.** The app carries the build it was
  served with, and compares it against `version.json` when it is opened, when it
  is resumed, and on a timer while it sits open (`buildCheckMinutes`). If a newer
  build is live it reloads itself, unless a modal is open -- it will not yank the
  page away mid-choice. Assume the pool will not clear a cache on request,
  because they will not.
- **Brown of the week.** $1 each a week. Pick one Cleveland player -- a back,
  receiver, tight end or kicker; **no quarterbacks**, because one man throws
  for the whole team, so he is not a choice between Browns -- and score
  their game against the pool's table: a point per 100 passing yards and per
  completion, 2 a passing TD; a point per 5 rushing yards, 6 a rushing TD; a
  point per 10 receiving yards, 3 a reception, 6 a receiving TD; 2 a two-point
  conversion of any kind; 2 a PAT and 6 a field goal. Per-unit stats count whole
  units only -- 149 passing yards is one point, not one and a half. Best score
  takes the pot and a tie splits it, so nothing rolls over. Rounds are the same
  fixed four-week blocks as LMS: a player you have used is spent until the
  round resets, and only a week that actually got scored spends them. Picked
  under Last man standing on the Week tab, from the roster grouped by position
  (`brownOfWeek.positions` in config.js is what you may draft; `rosterPositions`
  is the wider list the roster loads, so a quarterback's box-score line still
  has a name on it in the every-Brown table);
  it locks when the Browns kick off. All the money and history is on the Browns
  page. Scores come from the ESPN box score, pulled by the commissioner once
  the game is final -- **verify one real game by hand before trusting it**, for
  the reason in the note at the top of `js/browns.js`.
- **Weekly pot.** $4 a week. Best SCORE takes it, not most wins -- a dup that
  comes in is worth 1.5, so two players on the same number of wins are not
  necessarily level. **Any tie at the top pays nobody**: two tied or all four,
  the whole pot rolls into the next week and keeps stacking until somebody wins
  outright. Week 18 is the only exception, having no next week to roll into, so
  a tie there splits.
- **Last man standing.** The picker lists every team biggest-underdog-first with
  its own line, since the plus numbers are the whole read. **One team per
  four-week block**: once a week settles, that team is spent and shows struck
  through, with a strip at the top of the picker listing what you've already
  used. Picking a spent team is void, same as no pick. $1 from everyone every
  week, **including the weeks you're already out** — that dead money is what the survivors are playing for.
  Name a team to lose; wins, ties and no-picks knock you out for the round.
  **The last one standing takes the pot the week it happens**, and a new round
  starts the following week: everybody back in, every team available again. A
  round runs at most four weeks; if more than one is still standing at the end
  of the fourth, they split it. If every live pick busts in the same week, the
  players who actually picked split it and the round ends -- **a forfeit never
  shares**, so entering nothing gets you nothing. If nobody made a live pick at
  all, nothing is settled: the pot rolls into the next week and nobody goes
  out, and it keeps rolling into the next round if it has to.

  That is the rule from week 5 (`lmsFloatFrom` in config.js). Weeks 1-4 were
  played as a fixed four-week block, where a lone survivor played on until the
  block ran out and a whole-field bust put everybody but the forfeiters back in
  for the rest of the block. Those weeks stay settled the way they were played
  and paid: changing the rule mid-season must not reach back and move money.
- **Browns record.** $10. One guess each, in before the Browns first take the
  field -- not before the season kicks off, which shut the door on a Wednesday
  night for a team that plays on Sunday. The moment they kick off every guess is
  final for everyone, commissioner included: the override that let a guess be
  fixed afterwards is the same edit as rigging it, and the man holding the pen
  runs the pool. Closest wins, points scored breaks ties. Actual record is
  computed from finals as weeks load.
- **The LMS tracker** on the Standings tab is the season's history: a row per week,
  a column per player. A struck-through pick is the one that knocked them out,
  green is through, and each block's header names every payout it produced. A
  week marked *rolled* settled nothing, so nobody there is struck out. Read a
  column inside a block and you have that player's spent teams.

- **Money.** Every payout is derived from results. Manual adjustments cover
  anything else. Export/import JSON from Setup for backups.

## Commissioner tools

Whoever is `commissioner` in `config.js` gets: lock the lines early or reopen
them, add or remove games, edit lines and scores by hand (pinned against future
pulls), pick on behalf of others, adjustments, side-bet override, and reset.
Identity is honor-system, same as the sheet.

## Design notes

Type follows Oura: their faces (PP Editorial New, Akkurat) are licensed, so this
ships the closest freely-licensable equivalents -- Instrument Serif for display,
Instrument Sans for everything operational -- loaded from Google Fonts.

Game ids are derived from the matchup (`AWAY@HOME`), never generated. That is
what keeps a pick attached to its game across a slate re-pull, a new device and a
sync; an earlier build used random ids and picks could come unstuck from them.

## Changing anything under `nfl/`

Run `python3 nfl/stamp.py` before you commit. It stamps one build version onto
`index.html`'s asset links **and** onto the ES module imports inside `js/*.js`,
because stamping the HTML alone still lets a fresh `app.js` pull a cached
`scoring.js`. Without it a phone — a home-screen install especially — can run a
stale mix of files and appear not to have picked up a change at all.

## Files

```
index.html            shell
config.js             everything you'd want to change
css/app.css           the look: scarlet on near-black, Oura-style type
js/app.js             views, actions, data pulls
js/scoring.js         all the math (pure functions)
js/store.js           localStorage + optional Supabase mirror
js/espn.js            schedule/scores feed
js/odds.js            The Odds API client
js/teams.js           32 teams, colours, logos
stamp.py              cache-busts every asset with one build version
sheet/Code.gs         Google Sheet backend + the readable backup grid
supabase/schema.sql   one table, two policies, realtime
```
