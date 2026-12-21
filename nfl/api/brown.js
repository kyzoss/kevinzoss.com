// GET /api/brown?event=401873130
//
// The Browns' box score, fetched here on the server and handed to the app from
// its own site. Phones used to download ESPN's whole game summary themselves
// -- 600 KB from another site -- and twice (weeks 13 and 15) a finished game's
// box score never reached the board from any phone, while the same read always
// worked on a desktop. Same-site and a few KB, there is far less to go wrong.
// The app still falls back to ESPN directly if this is not there.
module.exports = async (req, res) => {
  const event = String((req.query && req.query.event) || "");
  res.setHeader("Cache-Control", "no-store");
  if (!/^\d{6,12}$/.test(event)) {
    res.status(400).json({ error: "event must be an ESPN game id" });
    return;
  }
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=${event}`, {
      headers: { accept: "application/json" },
    });
    if (!r.ok) {
      res.status(502).json({ error: `ESPN responded ${r.status}` });
      return;
    }
    const d = await r.json();
    // Only what the app reads: each team's player blocks, and the game state.
    res.status(200).json({
      boxscore: { players: (d && d.boxscore && d.boxscore.players) || [] },
      header: { competitions: [{ status: d && d.header && d.header.competitions && d.header.competitions[0] && d.header.competitions[0].status || null }] },
    });
  } catch (e) {
    res.status(502).json({ error: String((e && e.message) || e) });
  }
};
