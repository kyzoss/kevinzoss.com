// GET -> {version, urls}: every game file, for the service worker to keep offline.
// Same passcode session as the games themselves.
const { isAuthed } = require("../lib/auth");
const { offlineManifest } = require("../lib/offline");

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  if (!isAuthed(req)) return res.status(401).json({ ok: false });
  return res.status(200).json({ ok: true, ...offlineManifest() });
};
