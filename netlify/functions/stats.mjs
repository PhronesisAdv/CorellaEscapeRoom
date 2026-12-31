// Returns totals for the private stats page. Needs the STATS_KEY you set in Netlify.
import { getStore } from "@netlify/blobs";

const ACT = { war: ["inv","d1","pestel","d3"], care: ["care","d4","forces","d5"], studio: ["studio","delight","d6"], eng: ["eng","gist","d7","d8","d9"], board: ["board","lock","d10","d11"], stage: ["stage","d12","d13"] };
const ACT_OF = Object.fromEntries(Object.entries(ACT).flatMap(([a, ns]) => ns.map(n => [n, a])));
const blank = (day) => ({ first: day, src: "direct", started: false, nodes: [], answers: {}, clicks: {}, steps: {}, ended: null });

export default async (req) => {
  const key = process.env.STATS_KEY;
  if (!key || req.headers.get("x-stats-key") !== key) return new Response("Not allowed", { status: 401 });
  const url = new URL(req.url);
  const days = Math.max(1, Math.min(365, parseInt(url.searchParams.get("days") || "30", 10)));
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const store = getStore("game-plays");
  const plays = new Map();

  // New format: one record per event, data in the record's name (no reads needed)
  const { blobs: ev } = await store.list({ prefix: "e/" });
  for (const { key: k } of ev) {
    const [, day, sid, rest] = k.split("/");
    if (!day || day < since || !rest) continue;
    const p = rest.split("~").slice(1);
    const r = plays.get(sid) || blank(day); plays.set(sid, r);
    if (day < r.first) r.first = day;
    const [e, a, b, c] = p;
    if (e === "open") r.src = a || r.src;
    if (e === "start") { r.started = true; if (r.src === "direct" && a) r.src = a; }
    if (e === "node" && a && !r.nodes.includes(a)) r.nodes.push(a);
    if (e === "answer" && a) r.answers[a] = b;
    if (e === "click" && a) r.clicks[a] = 1;
    if (e === "step" && a) r.steps[a] = 1;
    if (e === "end") r.ended = { win: a === "win", keys: +b || 0, title: (c || "").replace(/_/g, " ") };
  }
  // Earlier format: one record per play (kept so older plays still count)
  const { blobs: old } = await store.list({ prefix: "s/" });
  const oldKeys = old.map(b => b.key).filter(k => k.slice(2, 12) >= since);
  for (let i = 0; i < oldKeys.length; i += 25) {
    const batch = await Promise.all(oldKeys.slice(i, i + 25).map(k => store.get(k, { type: "json" }).catch(() => null)));
    batch.forEach((r, j) => { if (r) plays.set("old:" + oldKeys[i + j], { ...r, first: (r.first || "").slice(0, 10) }); });
  }

  const t = { since, days, visits: plays.size, started: 0, reached: {}, finished: 0, won: 0, keys: [], answers: {}, clicks: {}, sources: {}, byDay: {}, titles: {}, email: { seen: 0, submitted: 0, interested: 0, ebShown: 0, rewardClicks: 0 } };
  for (const r of plays.values()) {
    t.byDay[r.first] = (t.byDay[r.first] || 0) + 1;
    t.sources[r.src || "direct"] = (t.sources[r.src || "direct"] || 0) + 1;
    if (r.started || (r.nodes || []).length) t.started++;
    const acts = new Set((r.nodes || []).map(n => ACT_OF[n]).filter(Boolean));
    for (const a of acts) t.reached[a] = (t.reached[a] || 0) + 1;
    for (const [n, q] of Object.entries(r.answers || {})) { t.answers[n] ??= { best: 0, ok: 0, poor: 0 }; if (q in t.answers[n]) t.answers[n][q]++; }
    for (const c of Object.keys(r.clicks || {})) t.clicks[c] = (t.clicks[c] || 0) + 1;
    if (r.steps?.email_seen) t.email.seen++;
    if (r.steps?.email_submit) t.email.submitted++;
    if (r.steps?.email_interest) t.email.interested++;
    if (r.steps?.eb_shown) t.email.ebShown++;
    if (Object.keys(r.clicks || {}).some(c => c.startsWith("reward"))) t.email.rewardClicks++;
    if (r.ended) { t.finished++; if (r.ended.win) t.won++; t.keys.push(r.ended.keys); t.titles[r.ended.title] = (t.titles[r.ended.title] || 0) + 1; }
  }
  t.avgKeys = t.keys.length ? +(t.keys.reduce((a, b) => a + b, 0) / t.keys.length).toFixed(1) : 0;
  delete t.keys;
  return Response.json(t, { headers: { "cache-control": "no-store" } });
};

export const config = { path: "/api/stats" };
