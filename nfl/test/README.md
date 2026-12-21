# The QA gate

One command, everything: `bash nfl/test/qa.sh`. Green means safe to hand to the
pool. It exits non-zero on any failure, so it can gate a push.

    ── static
    audit.py        every reference the browser follows carries the CURRENT
                    build stamp, the hash covers index.html and the manifest,
                    cache headers exist wherever Vercel might read them, and
                    nothing resolves to a host that is down. This is the check
                    that answers "could a phone be running old code".
    parse           every module, plus sheet/Code.gs, and every JSON file

    ── logic (pure, no browser)
    suite           scoring: grading, dups, the weekly pot, LMS rounds, the
                    side bet, the money ledger, the Sunday cutoff across DST
    feeds           the ESPN and odds parsers, including the spread-sign trap
    sync-test       store behaviour: the read-before-write guard, merges,
                    game-id migration
    owned           the Apps Script merge: a save may only replace the saver's
                    own entries, never narrow anyone else's -- picks, LMS, dup
                    rankings and brown-of-week picks alike
    bigboard        the week 9 outage: Code.gs against a fake Sheet that
                    enforces the 50,000-character cell limit. A full season
                    saves, reads back byte for byte, and recovers from the log
    unsaved         the same outage from a phone: picks the board refused stay
                    on the phone through polls, reopening the app and a stale
                    refusal, and go up as soon as the board takes saves again
    browns-feed     the ESPN box-score mapping. NOTE: the payload it tests is
                    hand-built to ESPN's documented shape, because the sandbox
                    this was written in cannot reach espn.com. If the real shape
                    differs these still pass, so verify one real game's numbers
                    before trusting an automatic brown-of-week score.

    ── rendering (real Chromium)
    smoke           every tab, both layouts, as a player who has an LMS pick
                    and one who does not, on a board where nothing is empty.
                    Written after a ReferenceError reached production through a
                    branch no fixture exercised.
    platforms       a pick made on desktop reaching mobile and the Home Screen
                    app through one shared board
    cutoff          picks close 10:00 Pacific Sunday, identically for a phone
                    set to Los Angeles and one set to New York, and a game that
                    kicks off earlier locks at its own kickoff
    brown-unwatched brown of the week settles when nobody had the app open
                    during the Browns game: the first open after it finds the
                    game final and reads the box score (week 10's miss)
    brown-chase     week 13's miss: last week's Browns game is final with no box
                    score and the first read fails; coming back to the app reads
                    it, puts it on the board and names the winner
    brown-missing   a box score no phone could read: the commissioner's card on
                    the Browns tab names the week and why, and one tap reads it
    brown-site      the box score comes from the app's own site (api/brown.js)
                    when ESPN is unreachable from the phone, and a read that
                    fails everywhere writes its reason to the board (brownTry)
    brown-reread    a box score read mid-game is replaced by the final one the
                    moment the game ends (a last-drive TD used to never count)
    rowmenu         the commissioner's pencil opens line / score / remove, and a
                    removed game is remembered as dropped with its picks
    duplock         a dup whose game has kicked off keeps its place in your
                    ranking: it cannot be moved, dropped or shifted by an edit
                    above it (ranking Thursday's winner on Saturday)
    brown-bye       the Browns' bye: no brown pick can be made, every row
                    says "Bye week", a pick made before still scores nothing,
                    and the next Browns week shows the double pot
    resume          the app reloads itself for a new build and only for a new
                    build
    redirect        it moves origins only after proving the other host serves
                    this exact build; stale or 404 means stay put
    coldstart       a brand-new storage partition -- the Home Screen case --
                    fills itself from the shared board, and says plainly that it
                    cannot reach it rather than looking like an empty week
    brown           brown of the week end to end: the section on the week
                    view, the scores and payout, the depth-chart picker, a
                    player spent in the round greyed out, and the history and
                    money on the Browns page
    selfupdate      an app left sitting open notices a new build and reloads
                    itself, and never does it while a modal is open. Nobody in
                    the pool should ever be told to hard-refresh
    converge        three devices and one board, reproducing the failure where
                    the website showed every pick, one phone was missing Jim's
                    and Andrew's own picks were gone. Asserts all three agree
                    with the board -- against a server that returns its merge
                    AND one that does not -- and that a deliberate unpick still
                    sticks
    brown-live      while the Browns play, brown-of-week points move on their
                    own -- and a poll that changed nothing saves nothing, since
                    every open phone polls once a minute. No winner is declared
                    mid-game, where the lead means nothing
    lmsround        Kevin's board in week 7: Andrew the only one left after
                    week 6, but Monday night's game still "in progress" on the
                    board. Opening the app has to chase week 6 without anyone
                    going to it, pay Andrew as last man standing, and start
                    round 3 in week 7 with everybody back in
    stuckmoney      weeks 1 and 4 over but not final, so nothing in them had
                    paid. The Money tab names the week, names the game holding
                    it and offers to finish it; a week still being played is
                    not flagged. Also checks the money is itemised by game,
                    and that a week ESPN cannot close is finished by hand: the
                    stragglers in one form, a half-entered score refused, and a
                    game that was never played dropped with its picks
    forfeit         every live pick busts in one week, which settles the pot
                    early and puts the field back in for the rest of the block.
                    The man who entered nothing does not come back with them,
                    and the row says which week he went out and why
    staleweek       a week with a game stuck "in" since Sunday, because nobody
                    had the app open the minute it went final. Opening the week
                    has to chase it: the week completes, the pot can settle, and
                    LMS knocks out the player who never picked
    betlock         the Browns record guesses seal when the Browns first play,
                    for the commissioner too -- including through "Pick as",
                    which is the route that used to let a guess be rewritten
                    after the game was played
    brown-after     Monday morning, every game final and nothing on the board:
                    opening the app has to read the box score, because score
                    polling stopped when the last game ended. Runs a payload in
                    ESPN's REAL shape (machine names in keys, display strings in
                    labels), does not re-read a settled game, and says what the
                    feed sent when it cannot read it
    brown-final     once the game is final the week view names the winner with
                    their player and points (a tie says Split and names both),
                    and the Browns page lists every eligible Brown with his line
                    and score, fitting a phone without sliding
    linelock        from the end of Wednesday no line moves, including onto a
                    game that still has none -- a line appearing late is how the
                    dup pool changed under a draft that had already happened
    restore-dups    Restore fills a dup ranking that was wiped off the board
                    and leaves alone one somebody already has
    dupranks        every dup the draft has handed over reads as the team,
                    marked D; a dup that came in is gold and an ordinary win is
                    green, so 1.5 and 1 never look the same
    recover         recoverPicksFromLog rebuilds a narrowed board from the log

`clock.mjs` pins a browser test's clock inside week 1. Use it in anything that
seeds a week and asserts on what rendered: currentWeek() comes from today's
date, so without it the suite only passes during the real week 1 -- when the
calendar moved on, four suites went red at once and none of them because
anything was broken. Do NOT pin a test that measures elapsed time (selfupdate,
resume): freezing the clock stops the thing they test from happening.

Chromium comes from `/opt/pw-browsers/chromium`; the tests fake every external
host, so the suite is offline and touches nobody's real board.
