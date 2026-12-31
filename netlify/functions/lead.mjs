// POST /api/lead: saves a player's name, email, consent, interest and results. No emails are sent from here.
// Returns notify:true for a new lead, or one whose interest changed, so the page also sends Irene a Netlify form notification.
import { getStore } from "@netlify/blobs";
import { createHash, createHmac } from "node:crypto";

const CONSENT = "I agree to receive 💡Product Circle⭕Chat communications, and you'll send me my results and exclusive reward. I can unsubscribe at any time.";
const TITLES = ["Feature Factory", "Empowered Product Team", "Outcome-Focused Team", "Getting There"];
const EMAIL = /^[^\s@<>()",;:]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,}$/;
const json = (o, s = 200) => Response.json(o, { status: s, headers: { "cache-control": "no-store" } });
const sha = (s) => createHash("sha256").update(s).digest("hex");
const hmac = (s) => createHmac("sha256", process.env.CONTACTS_KEY || process.env.STATS_KEY || "corella").update(s).digest("hex");
const sydney = (d) => new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", dateStyle: "medium", timeStyle: "short" }).format(d);
const clean = (s, n) => String(s ?? "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, n);

// The game's decision text, used to work out the hardest decisions and recommended masterclasses
async function gameData(req) {
  try { const r = await fetch(new URL("/report-data.json", req.url)); return r.ok ? await r.json() : null; } catch { return null; }
}

export default async (req) => {
  if (req.method !== "POST") return json({ ok: false }, 405);
  let b; try { b = JSON.parse(await req.text()); } catch { return json({ ok: false, error: "bad" }, 400); }

  // Spam checks: a hidden field people never see, a minimum play time, and a limit per connection
  if (b.company) return json({ ok: true, notify: false });
  if (!(+b.elapsed >= 60)) return json({ ok: false, error: "too_fast" }, 400);
  const name = clean(b.name, 40), email = String(b.email || "").trim().toLowerCase();
  if (!name) return json({ ok: false, error: "name" }, 400);
  if (email.length > 254 || !EMAIL.test(email)) return json({ ok: false, error: "email" }, 400);
  if (b.consent !== true) return json({ ok: false, error: "consent" }, 400);

  const store = getStore("contacts");
  const ip = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-forwarded-for") || "unknown";
  const rlKey = `rl/${new Date().toISOString().slice(0, 13)}/${hmac(ip).slice(0, 24)}`;
  const tries = (await store.get(rlKey, { type: "json" }).catch(() => null)) || 0;
  if (tries >= 5) return json({ ok: false, error: "slow_down" }, 429);
  await store.setJSON(rlKey, tries + 1);

  const r = b.result || {};
  const answers = Object.fromEntries(Object.entries(r.answers || {}).filter(([k, v]) => /^[a-z0-9]{1,12}$/.test(k) && ["best", "ok", "poor"].includes(v)).slice(0, 20));
  const data = await gameData(req), D = data?.decisions || {}, order = Object.keys(D);
  const weakCh = [...new Set(order.filter((k) => answers[k] && answers[k] !== "best").map((k) => D[k].ch))].sort((x, y) => x - y);
  const recs = (weakCh.length ? weakCh : [8, 9, 10]).map((c) => `${c}. ${data?.chapters?.[c - 1] || ""}`.trim());
  const hard = [...order.filter((k) => answers[k] === "poor"), ...order.filter((k) => answers[k] === "ok")].slice(0, 3).map((k) => `${D[k].n}. ${D[k].q}`);
  const result = {
    win: !!r.win, title: TITLES.includes(r.title) ? r.title : "Feature Factory",
    keys: Math.max(0, Math.min(17, +r.keys || 0)), answers, recs, hard,
  };
  const interest = (Array.isArray(b.interest) ? b.interest : []).map((s) => clean(s, 100)).filter(Boolean).slice(0, 5);
  const invoice = b.invoice === true;

  // One record per email address. A repeat sign-up updates it instead of adding a duplicate.
  const key = `c/${sha(email)}`, now = new Date();
  const prev = await store.get(key, { type: "json" }).catch(() => null);
  const changed = !prev || JSON.stringify(prev.interest || []) !== JSON.stringify(interest) || !!prev.invoice !== invoice;
  const rec = {
    ...(prev || {}), name, email, interest, invoice, consent: CONSENT, consentAt: now.toISOString(), consentAtSydney: sydney(now),
    source: String(b.src || "direct").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 30), result,
    firstAt: prev?.firstAt || now.toISOString(), lastAt: now.toISOString(), plays: (prev?.plays || 0) + 1,
  };
  await store.setJSON(key, rec);
  return json({ ok: true, notify: changed, recs, hard });
};

export const config = { path: "/api/lead" };
