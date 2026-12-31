// POST /api/reward: gives the early bird code only to a play session that has reached the end of the game.
// The code lives in the private EARLYBIRD_CODE setting in Netlify, never in the site's files.
import { getStore } from "@netlify/blobs";

const MIN_ANSWERS = 5;          // decisions answered (players who fall early still count)
const MIN_MINUTES = 3;          // time from first event to now
const json = (o, s = 200) => Response.json(o, { status: s, headers: { "cache-control": "no-store" } });

export default async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  let b; try { b = JSON.parse(await req.text()); } catch { return json({ ok: false }, 400); }
  const sid = String(b.sid || ""), day = String(b.day || "");
  if (!/^[a-z0-9]{8,32}$/.test(sid) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return json({ ok: false }, 400);

  const code = String(process.env.EARLYBIRD_CODE || "").trim();
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(code)) return json({ ok: false, reason: "not_set" });
  try {
    const rw = await (await fetch(new URL("/reward.json", req.url))).json();
    if (!rw?.earlyBird?.endsAt || Date.parse(rw.earlyBird.endsAt) < Date.now()) return json({ ok: false, reason: "ended" });
  } catch { return json({ ok: false, reason: "ended" }); }

  // Check this session's anonymous game events: it must have finished, answered enough and taken some time
  const { blobs } = await getStore("game-plays").list({ prefix: `e/${day}/${sid}/` });
  let answers = new Set(), ended = false, first = Infinity;
  for (const { key } of blobs) {
    const rest = key.split("/")[3] || "", [stamp, ev, node] = rest.split("~");
    const t = parseInt((stamp || "").slice(0, 8), 36); if (t) first = Math.min(first, t);
    if (ev === "answer" && node) answers.add(node);
    if (ev === "end") ended = true;
  }
  if (!ended || answers.size < MIN_ANSWERS || Date.now() - first < MIN_MINUTES * 60000) return json({ ok: false, reason: "not_finished" });
  return json({ ok: true, code });
};

export const config = { path: "/api/reward" };
