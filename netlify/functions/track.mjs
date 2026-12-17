// Saves anonymous game events. One record per play (session), so plays never overwrite each other.
import { getStore } from "@netlify/blobs";

const EVENTS = new Set(["open", "start", "node", "answer", "end", "click"]);
const NODES = /^[a-z0-9]{1,12}$/;
const SAFE = (v, n = 40) => String(v ?? "").replace(/[^\w .:/@+-]/g, "").slice(0, n);

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let body;
  try { body = JSON.parse(await req.text()); } catch { return new Response("Bad request", { status: 400 }); }
  const sid = String(body.sid || "");
  const ev = String(body.ev || "");
  if (!/^[a-z0-9]{8,32}$/.test(sid) || !EVENTS.has(ev)) return new Response("Bad request", { status: 400 });
  const d = body.data && typeof body.data === "object" ? body.data : {};

  const store = getStore("game-plays");
  const day = new Date().toISOString().slice(0, 10);
  const sday = /^\d{4}-\d{2}-\d{2}$/.test(String(body.day || "")) ? body.day : day;
  const key = `s/${sday}/${sid}`;
  const rec = (await store.get(key, { type: "json" })) || {
    first: new Date().toISOString(), src: SAFE(d.src) || "direct", started: false,
    nodes: [], answers: {}, clicks: {}, ended: null,
  };
  rec.last = new Date().toISOString();

  if (ev === "start") rec.started = true;
  if (ev === "node" && NODES.test(d.node || "") && !rec.nodes.includes(d.node) && rec.nodes.length < 60) rec.nodes.push(d.node);
  if (ev === "answer" && NODES.test(d.node || "") && ["best", "ok", "poor"].includes(d.q)) rec.answers[d.node] = d.q;
  if (ev === "end") rec.ended = { win: !!d.win, keys: Math.max(0, Math.min(30, +d.keys || 0)), title: SAFE(d.title), fellDay: +d.fellDay || null };
  if (ev === "click") { const t = SAFE(d.target, 20); if (t) rec.clicks[t] = (rec.clicks[t] || 0) + 1; }

  await store.setJSON(key, rec);
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/track" };
