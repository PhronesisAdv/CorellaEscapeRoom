// Saves anonymous game events. Each event is its own small record whose name holds the data,
// so events can never overwrite each other.
import { getStore } from "@netlify/blobs";

const EVENTS = new Set(["open", "start", "node", "answer", "end", "click", "step"]);
const STEPS = new Set(["email_seen", "email_submit", "email_interest", "eb_shown"]);
const PART = (v, n = 30) => String(v ?? "").replace(/[^A-Za-z0-9_@.-]/g, "_").slice(0, n);

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let body;
  try { body = JSON.parse(await req.text()); } catch { return new Response("Bad request", { status: 400 }); }
  const sid = String(body.sid || "");
  const ev = String(body.ev || "");
  if (!/^[a-z0-9]{8,32}$/.test(sid) || !EVENTS.has(ev)) return new Response("Bad request", { status: 400 });
  const d = body.data && typeof body.data === "object" ? body.data : {};
  const today = new Date().toISOString().slice(0, 10);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(body.day || "")) ? body.day : today;

  const parts = [ev];
  if (ev === "open" || ev === "start") parts.push(PART(d.src) || "direct");
  if (ev === "node") { if (!/^[a-z0-9]{1,12}$/.test(d.node || "")) return new Response(null, { status: 204 }); parts.push(d.node); }
  if (ev === "answer") { if (!/^[a-z0-9]{1,12}$/.test(d.node || "") || !["best", "ok", "poor"].includes(d.q)) return new Response(null, { status: 204 }); parts.push(d.node, d.q); }
  if (ev === "click") parts.push(PART(d.target, 20) || "unknown");
  if (ev === "step") { if (!STEPS.has(d.step)) return new Response(null, { status: 204 }); parts.push(d.step); }
  if (ev === "end") parts.push(d.win ? "win" : "lose", String(Math.max(0, Math.min(30, +d.keys || 0))), PART(d.title, 30) || "none");

  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await getStore("game-plays").set(`e/${day}/${sid}/${stamp}~${parts.join("~")}`, "1");
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/track" };
