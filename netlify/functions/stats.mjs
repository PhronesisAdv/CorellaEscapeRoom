// Returns totals for the private stats page. Needs the STATS_KEY you set in Netlify.
import { getStore } from "@netlify/blobs";

const ACT = { war: ["inv","d1","pestel","d3"], care: ["care","d4","forces","d5"], studio: ["studio","delight","d6"], eng: ["eng","gist","d7","d8","d9"], board: ["board","lock","d10","d11"], stage: ["stage","d12","d13"] };
const ACT_OF = Object.fromEntries(Object.entries(ACT).flatMap(([a, ns]) => ns.map(n => [n, a])));

export default async (req) => {
  const key = process.env.STATS_KEY;
  if (!key || req.headers.get("x-stats-key") !== key) return new Response("Not allowed", { status: 401 });
  const url = new URL(req.url);
  const days = Math.max(1, Math.min(365, parseInt(url.searchParams.get("days") || "30", 10)));
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);

  const store = getStore("game-plays");
  const { blobs } = await store.list({ prefix: "s/" });
  const keys = blobs.map(b => b.key).filter(k => k.slice(2, 12) >= since);
  const recs = [];
  for (let i = 0; i < keys.length; i += 25) {
    const batch = await Promise.all(keys.slice(i, i + 25).map(k => store.get(k, { type: "json" }).catch(() => null)));
    recs.push(...batch.filter(Boolean));
  }

  const t = { since, days, visits: recs.length, started: 0, reached: {}, finished: 0, won: 0, keys: [], answers: {}, clicks: {}, sources: {}, byDay: {}, titles: {} };
  for (const r of recs) {
    const day = (r.first || "").slice(0, 10);
    t.byDay[day] = (t.byDay[day] || 0) + 1;
    t.sources[r.src || "direct"] = (t.sources[r.src || "direct"] || 0) + 1;
    if (r.started) t.started++;
    const acts = new Set((r.nodes || []).map(n => ACT_OF[n]).filter(Boolean));
    for (const a of acts) t.reached[a] = (t.reached[a] || 0) + 1;
    for (const [n, q] of Object.entries(r.answers || {})) { t.answers[n] ??= { best: 0, ok: 0, poor: 0 }; if (q in t.answers[n]) t.answers[n][q]++; }
    for (const [c, v] of Object.entries(r.clicks || {})) t.clicks[c] = (t.clicks[c] || 0) + 1;
    if (r.ended) { t.finished++; if (r.ended.win) t.won++; t.keys.push(r.ended.keys); t.titles[r.ended.title] = (t.titles[r.ended.title] || 0) + 1; }
  }
  t.avgKeys = t.keys.length ? +(t.keys.reduce((a, b) => a + b, 0) / t.keys.length).toFixed(1) : 0;
  delete t.keys;
  return Response.json(t, { headers: { "cache-control": "no-store" } });
};

export const config = { path: "/api/stats" };
