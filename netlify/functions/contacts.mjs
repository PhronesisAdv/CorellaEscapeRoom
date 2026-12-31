// GET /api/contacts: downloads everyone who gave their email, as a CSV spreadsheet. Needs the CONTACTS_KEY set in Netlify.
import { getStore } from "@netlify/blobs";

const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export default async (req) => {
  const key = process.env.CONTACTS_KEY;
  if (!key || req.headers.get("x-contacts-key") !== key) return new Response("Not allowed", { status: 401 });
  const store = getStore("contacts");
  const { blobs } = await store.list({ prefix: "c/" });
  const rows = [["First name", "Email", "Interested in", "Prefers an invoice", "Recommended masterclasses", "Hardest decisions", "Team title", "Escaped", "Keys (of 17)", "Last played (UTC)", "Plays", "Source", "Consent wording", "Consented (Sydney)", "Consented (UTC)"]];
  const recs = [];
  for (let i = 0; i < blobs.length; i += 25) recs.push(...(await Promise.all(blobs.slice(i, i + 25).map((b) => store.get(b.key, { type: "json" }).catch(() => null)))).filter(Boolean));
  recs.sort((a, b) => String(b.lastAt || b.consentAt).localeCompare(String(a.lastAt || a.consentAt)));
  for (const r of recs) rows.push([r.name, r.email, (r.interest || []).join("; ") || "Report only", r.invoice ? "Yes" : "", (r.result?.recs || []).join("; "), (r.result?.hard || []).join("; "), r.result?.title, r.result?.win ? "Yes" : "No", r.result?.keys, r.lastAt || r.consentAt, r.plays, r.source, r.consent, r.consentAtSydney, r.consentAt]);
  return new Response("\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="corella-leads-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
};

export const config = { path: "/api/contacts" };
