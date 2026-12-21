#!/bin/bash
# One gate. Everything must pass before Jim touches it.
cd /home/user/kevinzoss.com
SP=/home/user/kevinzoss.com/nfl/test
# Parse checks need a copy with a .mjs extension. It goes to a temp dir, never
# into the repo: writing it under nfl/test/ left the tree dirty after every run.
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
fails=0
line() { printf "%-34s %s\n" "$1" "$2"; }

echo "── static"
if python3 $SP/audit.py | tail -2 | grep -q "0 failed"; then
  line "stamp + cache audit" "PASS ($(python3 $SP/audit.py | grep checks | tr -s ' ' | cut -d' ' -f2) checks)"
else line "stamp + cache audit" "FAIL"; fails=$((fails+1)); fi

for f in nfl/js/*.js; do
  cp "$f" "$TMP/$(basename $f).mjs"
  node --check "$TMP/$(basename $f).mjs" >/dev/null 2>&1 || { line "parse $(basename $f)" "FAIL"; fails=$((fails+1)); }
done
cp nfl/sheet/Code.gs $TMP/Code.js
node --check $TMP/Code.js >/dev/null 2>&1 && line "parse all js + Code.gs" "PASS" || { line "parse all js + Code.gs" "FAIL"; fails=$((fails+1)); }
for j in vercel.json nfl/vercel.json nfl/manifest.webmanifest nfl/version.json nfl/recover-week1.json; do
  python3 -c "import json;json.load(open('$j'))" 2>/dev/null || { line "valid json $j" "FAIL"; fails=$((fails+1)); }
done
line "all json valid" "PASS"

echo
echo "── logic"
for t in suite feeds sync-test owned browns-feed bigboard unsaved; do
  out=$(timeout 90 node $SP/$t.mjs 2>&1 | grep -E "passed" | tail -1)
  case "$out" in
    *"0 failed"*) line "$t" "PASS — $out" ;;
    *) line "$t" "FAIL — ${out:-no output}"; fails=$((fails+1)) ;;
  esac
done

echo
echo "── rendering, real browser"
out=$(timeout 115 node $SP/smoke.mjs 2>&1 | tail -2 | tr '\n' ' ')
case "$out" in *"no page errors"*) line "every tab, both layouts" "PASS — $out" ;;
  *) line "every tab, both layouts" "FAIL — $out"; fails=$((fails+1)) ;; esac

out=$(timeout 115 node $SP/platforms.mjs 2>&1 | tail -3 | tr '\n' ' ')
case "$out" in *'homescreen  sees -> {"NE@SEA":"home"}'*) line "desktop→mobile→homescreen sync" "PASS" ;;
  *) line "desktop→mobile→homescreen sync" "FAIL — $out"; fails=$((fails+1)) ;; esac

out=$(timeout 115 node $SP/cutoff.mjs 2>&1)
n=$(echo "$out" | grep -c "SNF: LOCKED | 10am kick: LOCKED | Thu: LOCKED")
o=$(echo "$out" | grep -c "SNF: open  | 10am kick: open  | Thu: LOCKED")
if [ "$n" = "2" ] && [ "$o" = "4" ]; then line "Sunday 10am cutoff, 2 zones" "PASS"
else line "Sunday 10am cutoff, 2 zones" "FAIL (locked=$n open=$o)"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/resume.mjs 2>&1 | tail -2 | tr '\n' ' ')
case "$out" in *"loads: 1"*"loads: 2"*) line "reloads only on a new build" "PASS" ;;
  *) line "reloads only on a new build" "FAIL — $out"; fails=$((fails+1)) ;; esac

out=$(timeout 115 node $SP/redirect.mjs 2>&1 | tail -4 | tr '\n' ' ')
case "$out" in *"MOVED"*"stayed put"*) line "origin move only if verified" "PASS" ;;
  *) line "origin move only if verified" "FAIL — $out"; fails=$((fails+1)) ;; esac

out=$(timeout 115 node $SP/brown.mjs 2>&1)
if echo "$out" | grep -q "KZ Quinshon Judkins 23 points" \
  && echo "$out" | grep -q "picker groups: RB WR TE K" \
  && ! echo "$out" | grep -q "D. Watson" \
  && echo "$out" | grep -q "Q. Judkins GREYED + disabled" \
  && echo "$out" | grep -q "page errors: none"; then
  line "brown of the week, end to end" "PASS"
else line "brown of the week, end to end" "FAIL — $(echo "$out" | tail -3 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 190 node $SP/selfupdate.mjs 2>&1)
if echo "$out" | grep -q "self-updates, and never mid-choice"; then
  line "self-updates while left open" "PASS"
else line "self-updates while left open" "FAIL — $(echo "$out" | tail -3 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/converge.mjs 2>&1)
if echo "$out" | grep -q "converged both ways, and an unpick still sticks"; then
  line "three devices converge" "PASS"
else line "three devices converge" "FAIL — $(echo "$out" | tail -4 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-live.mjs 2>&1)
if echo "$out" | grep -q "live badge: shown" \
  && echo "$out" | grep -q "after the TD     : 7 points · live | 18 points · live" \
  && echo "$out" | grep -q "saves added: 0 (want 0)" \
  && echo "$out" | grep -q "winner banner    : not yet, correct" \
  && echo "$out" | grep -q "page errors: none"; then
  line "brown points live in-game" "PASS"
else line "brown points live in-game" "FAIL — $(echo "$out" | tail -3 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-final.mjs 2>&1)
if echo "$out" | grep -q "winner   : WINNER KZ Kevin Quinshon Judkins · 23 pts \$4" \
  && echo "$out" | grep -q "tied week: SPLIT AZ Andrew KC Concepcion · 23 pts \$2 KZ Kevin Quinshon Judkins · 23 pts \$2" \
  && echo "$out" | grep -q "Jerry Jeudy         45" \
  && echo "$out" | grep -q "rows listed: 7 of 7" \
  && echo "$out" | grep -q "QB row says: QB · 4 · NOT IN THE POOL" \
  && echo "$out" | grep -q "a draftable row says: RB · 10" \
  && echo "$out" | grep -q "table h-overflow inside its own scroller: none" \
  && echo "$out" | grep -q "page errors: none"; then
  line "winner named, every Brown listed" "PASS"
else line "winner named, every Brown listed" "FAIL — $(echo "$out" | tail -4 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-after.mjs 2>&1)
if echo "$out" | grep -q "summary pulled on open : yes" \
  && echo "$out" | grep -q "rows                   : 17 points | 23 points | 12 points | 10 points" \
  && echo "$out" | grep -q "winner                 : WINNER KZ Kevin Quinshon Judkins · 23 pts \$4" \
  && echo "$out" | grep -q "re-reads a settled game: 0 (want 0)" \
  && echo "$out" | grep -q "what it tells the commish: passing\[1\]{somethingNew,alsoNew}" \
  && echo "$out" | grep -q "page errors: none"; then
  line "box score read after the game" "PASS"
else line "box score read after the game" "FAIL — $(echo "$out" | tail -4 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-unwatched.mjs 2>&1)
if echo "$out" | grep -q "game now               : CLE@JAX post 24-17" \
  && echo "$out" | grep -q "box score read         : yes" \
  && echo "$out" | grep -q "winner                 : WINNER KZ Kevin Quinshon Judkins" \
  && echo "$out" | grep -q "page errors: none"; then
  line "brown settles, game nobody watched" "PASS"
else line "brown settles, game nobody watched" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-chase.mjs 2>&1)
if echo "$out" | grep -q "first read            : tried, and it failed" \
  && echo "$out" | grep -q "box score on the board: yes" \
  && echo "$out" | grep -q "winner                : WINNER KZ Kevin Quinshon Judkins" \
  && echo "$out" | grep -q "page errors: none"; then
  line "last week's brown chased till it lands" "PASS"
else line "last week's brown chased till it lands" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-missing.mjs 2>&1)
if echo "$out" | grep -q "card says            : Missing: week 1 (last try .*read failed" \
  && echo "$out" | grep -q "after one tap        : 5 players, read after final: true" \
  && echo "$out" | grep -q "box score on the board: yes" \
  && echo "$out" | grep -q "page errors: none"; then
  line "commissioner sees and fixes a miss" "PASS"
else line "commissioner sees and fixes a miss" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 150 node $SP/brown-site.mjs 2>&1)
if echo "$out" | grep -q "site up, ESPN down  : 5 players on the board | read 5 players via this site" \
  && echo "$out" | grep -q "both down           : 0 players on the board | read failed: site 502; ESPN" \
  && echo "$out" | grep -q "page errors: none"; then
  line "box score via the site; misses reported" "PASS"
else line "box score via the site; misses reported" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-reread.mjs 2>&1)
if echo "$out" | grep -q "box score read         : yes (2)" \
  && echo "$out" | grep -q "winner                 : WINNER KZ Kevin Quinshon Judkins · 23 pts" \
  && echo "$out" | grep -q "marked read after final: true" \
  && echo "$out" | grep -q "page errors: none"; then
  line "final box score replaces the live one" "PASS"
else line "final box score replaces the live one" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/brown-bye.mjs 2>&1)
if echo "$out" | grep -q "rows        : Bye week | Bye week | Bye week | Bye week" \
  && echo "$out" | grep -q "tappable    : 0" \
  && echo "$out" | grep -q "rides on to the next Browns game, which pays double" \
  && echo "$out" | grep -q "next header : Brown of the week · \$8 Double" \
  && echo "$out" | grep -q "next says   : Double pot: week 1 was a bye" \
  && echo "$out" | grep -q "picker opens: no" \
  && echo "$out" | grep -q "page errors: none"; then
  line "no brown pick on a bye week" "PASS"
else line "no brown pick on a bye week" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/lmsround.mjs 2>&1)
if echo "$out" | grep -q "week 6 chased       : yes" \
  && echo "$out" | grep -q "week 6 now          : ARI@SEA post | NO@TB post | LAC@KC post" \
  && echo "$out" | grep -q "block               : ROUND 1 · WEEKS 1–4 · ANDREW & KEVIN \$8 EACH" \
  && echo "$out" | grep -q "block               : ROUND 2 · WEEKS 5–6 · ANDREW \$8" \
  && echo "$out" | grep -q "block               : ROUND 3 · WEEKS 7–10 · 4 STILL STANDING · \$4 IN THE POT" \
  && echo "$out" | grep -q "week 7 header       : Round 3 · weeks 7–10 · pot \$4" \
  && echo "$out" | grep -q "Kevin can pick wk 7 : yes" \
  && echo "$out" | grep -q "money, LMS row      : Last man standing .* | \$16 2× | \$8 1× | · | · | \$24" \
  && echo "$out" | grep -q "page errors: none"; then
  line "last man standing wins, new round" "PASS"
else line "last man standing wins, new round" "FAIL — $(echo "$out" | tail -6 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/stuckmoney.mjs 2>&1)
if echo "$out" | grep -q "headline : A week has not settled." \
  && echo "$out" | grep -q "row   : Week 4 SF@LAR, XXX@YYY have no final score Finish week 4" \
  && echo "$out" | grep -q "weekly   : 1 · · · \$4  |  4 open  |  5 open" \
  && echo "$out" | grep -q "chased on open: 1,4" \
  && echo "$out" | grep -q "still stuck: Week 4 SF@LAR, XXX@YYY have no final score" \
  && echo "$out" | grep -q "source   : Brown of the week" \
  && echo "$out" | grep -q "total    : Won | \$0 | \$0 | \$0 | \$4 | \$4" \
  && echo "$out" | grep -q "finish modal : opened" \
  && echo "$out" | grep -q "lists      : SF @ LAR, XXX @ YYY" \
  && echo "$out" | grep -q "half score : refused, form still open" \
  && echo "$out" | grep -q "week 4 now : SF@LAR post 17-24" \
  && echo "$out" | grep -q "dropped pick gone: true" \
  && echo "$out" | grep -q "stuck left : none" \
  && echo "$out" | grep -q "page errors: none"; then
  line "stuck weeks named and finishable" "PASS"
else line "stuck weeks named and finishable" "FAIL — $(echo "$out" | tail -5 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/forfeit.mjs 2>&1)
if echo "$out" | grep -q "JV Jim no pick, week 2 Out .*CANNOT pick" \
  && echo "$out" | grep -q "Jim can open the picker: no" \
  && echo "$out" | grep -q "Andrew can pick week 3: YES" \
  && echo "$out" | grep -q "3 STILL STANDING" \
  && echo "$out" | grep -q "tracker  : 3 NOW — — out —" \
  && echo "$out" | grep -q "page errors: none"; then
  line "a forfeit survives a wipeout" "PASS"
else line "a forfeit survives a wipeout" "FAIL — $(echo "$out" | tail -5 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/staleweek.mjs 2>&1)
if echo "$out" | grep -q "week 2 scoreboard pulls: 1$" \
  && echo "$out" | grep -q "slate now : NO@TB post 10-24 | ARI@LAC post 14-31" \
  && echo "$out" | grep -q "Jim       : JV Jim No pick" \
  && echo "$out" | grep -q "3 STILL STANDING" \
  && echo "$out" | grep -q "no pick\[X\]" \
  && echo "$out" | grep -q "page errors: none"; then
  line "a stale week finishes on open" "PASS"
else line "a stale week finishes on open" "FAIL — $(echo "$out" | tail -4 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/betlock.mjs 2>&1)
if echo "$out" | grep -q "before they play       edit buttons: 1" \
  && echo "$out" | grep -q "after they played      edit buttons: 0" \
  && echo "$out" | grep -qc "picking as Howard, edit buttons: 0" \
  && echo "$out" | grep -q "nobody can change one now, the commissioner included" \
  && [ "$(echo "$out" | grep -c 'picking as Howard, edit buttons: 1')" = "1" ] \
  && [ "$(echo "$out" | grep -c 'picking as Howard, edit buttons: 0')" = "1" ] \
  && ! echo "$out" | grep -q "page errors: [^n]"; then
  line "record guesses seal at kickoff" "PASS"
else line "record guesses seal at kickoff" "FAIL — $(echo "$out" | tail -4 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/coldstart.mjs 2>&1)
if echo "$out" | grep -q 'sheet reachable .*rows:2 .*my picks:2 .*sync:"Synced"' \
  && echo "$out" | grep -q 'sheet reachable .*reports owned-merge-2; this app expects claimed-1' \
  && echo "$out" | grep -q 'sheet, no version .*reports no version at all; this app expects claimed-1' \
  && echo "$out" | grep -q 'sheet unreachable .*Can.t reach the shared board' \
  && echo "$out" | grep -q 'sheet unreachable .*old-script alarm:"none"'; then
  line "cold start / Home Screen case" "PASS"
else line "cold start / Home Screen case" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/linelock.mjs 2>&1)
if echo "$out" | grep -q "lines are frozen from Wednesday night"; then
  line "lines frozen Wednesday night" "PASS"
else line "lines frozen Wednesday night" "FAIL — $(echo "$out" | tail -4 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/restore-dups.mjs 2>&1)
if echo "$out" | grep -q "Andrew TB, Kevin IND, Jim and Howard untouched"; then
  line "restore fills a wiped ranking" "PASS"
else line "restore fills a wiped ranking" "FAIL — $(echo "$out" | tail -3 | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/rowmenu.mjs 2>&1)
if echo "$out" | grep -q "menu options : Edit the line | Edit the score | Remove this game | Cancel" \
  && echo "$out" | grep -q 'dropped      : \["NYJ@BUF"\]' \
  && echo "$out" | grep -q "page errors: none"; then
  line "commissioner row menu, removal sticks" "PASS"
else line "commissioner row menu, removal sticks" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/duplock.mjs 2>&1)
if echo "$out" | grep -q 'NYG select disabled  : true' \
  && [ "$(echo "$out" | grep -c '\["BAL","NYG"\]$')" = "4" ] \
  && echo "$out" | grep -q 'add TEN below it     : \["BAL","NYG","TEN"\]' \
  && echo "$out" | grep -q "page errors: none"; then
  line "dup list frozen around a kicked-off dog" "PASS"
else line "dup list frozen around a kicked-off dog" "FAIL — $(echo "$out" | tr '\n' ' ')"; fails=$((fails+1)); fi

out=$(timeout 115 node $SP/dupranks.mjs 2>&1)
# Every assigned dup reads as the team with a D, in its own colour -- including
# Howard's, which the old provisional rule left as a bare number because Jim
# had not ranked.
if echo "$out" | grep -q 'SF\[D\]' \
  && echo "$out" | grep -q 'SF secured: ::after="D"' \
  && echo "$out" | grep -q 'TB dup win -> rgb(255, 197, 61)' \
  && echo "$out" | grep -q 'TEN     win -> rgb(53, 208, 127)' \
  && echo "$out" | grep -q 'tile: HZ  *1  2nd  4/4 picked Dup #4 · SF' \
  && echo "$out" | grep -q 'tile: KZ  *0  3rd' \
  && echo "$out" | grep -q 'tile: JV  *0  3rd' \
  && echo "$out" | grep -q 'dup bar: AZ TB  KZ IND  JV none  HZ SF' \
  && echo "$out" | grep -q "kz  *Dup #2 · IND is yours." \
  && echo "$out" | grep -q "jv  *Dup #3 · You haven't ranked a dup yet" \
  && echo "$out" | grep -q "ranked a taken dog)  *Dup #3 · You ranked TB, but Andrew has it" \
  && ! echo "$out" | grep -q 'provisional'; then
  line "dup D + gold, wins green" "PASS"
else line "dup D + gold, wins green" "FAIL — $(echo "$out" | sed -n '3,8p' | tr '\n' ' ')"; fails=$((fails+1)); fi

echo
if [ $fails -eq 0 ]; then echo "ALL GREEN — safe for Jim"; else echo "$fails FAILURE(S)"; fi
exit $fails
