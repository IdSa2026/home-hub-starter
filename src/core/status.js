// Home Hub — src/core/status.js
// v1.30.0 — "is everything working?": the backend's raw facts about each connection → plain-words lines
// for Settings → Status and a warning on Home. Pure — tested in tests/regression.test.mjs.
//   raw = { now, cron: { at }, backups: { configured, last: { at }, count }, google: [{ email, lastSync, error }],
//           feeds: [{ name, lastSync, error }], solar: { configured, checkedAt, ok, error },
//           ecoflow: { … same }, hue: { configured, connected }, xero: { configured, connected, lastSync, error }, ai: { configured } }
// Each line: { id, label, level: "ok" | "warn" | "error" | "off", detail, fix? }
const MIN = 60_000, HOUR = 60 * MIN;

export function ago(ms, now) {
  if (!ms) return "never";
  const d = Math.max(0, now - ms);
  if (d < 2 * MIN) return "just now";
  if (d < HOUR) return `${Math.round(d / MIN)} min ago`;
  if (d < 48 * HOUR) return `${Math.round(d / HOUR)} hr ago`;
  return `${Math.round(d / (24 * HOUR))} days ago`;
}
const signInError = (e) => /invalid_grant|unauthor|expired|revoked|401|token/i.test(String(e || ""));

export function statusLines(raw) {
  const now = (raw && raw.now) || Date.now();
  const r = raw || {};
  const lines = [];

  const cronAt = r.cron && r.cron.at;
  lines.push(!cronAt ? { id: "cron", label: "Background jobs", level: "warn", quiet: true, detail: "Haven't run yet — they start within 5 minutes of going live." }
    : now - cronAt > 20 * MIN ? { id: "cron", label: "Background jobs", level: "error", detail: `Last ran ${ago(cronAt, now)} — calendars, solar and backups aren't updating.`, fix: "Check Cloudflare → Workers → home-hub → Triggers (the 5-minute schedule)." }
    : { id: "cron", label: "Background jobs", level: "ok", detail: `Running — last ${ago(cronAt, now)}.` });

  const b = r.backups || {};
  if (!b.configured) lines.push({ id: "backups", label: "Backups", level: "warn", detail: "Automatic backups need the photo storage (R2).", fix: "DEPLOY.md, photos step." });
  else if (!b.last) lines.push({ id: "backups", label: "Backups", level: "warn", quiet: true, detail: "No backup yet — the first one is tonight after 2 am (or tap Back up now)." });
  else if (now - b.last.at > 36 * HOUR) lines.push({ id: "backups", label: "Backups", level: "error", detail: `Last backup ${ago(b.last.at, now)} — the nightly backup has stopped.` });
  else lines.push({ id: "backups", label: "Backups", level: "ok", detail: `Last backup ${ago(b.last.at, now)} · ${b.count || 1} kept (30 days).` });

  for (const g of r.google || []) {
    const label = `Google Calendar · ${g.email}`;
    if (g.error) lines.push({ id: `google-${g.email}`, label, level: "error", detail: signInError(g.error) ? "Its sign-in has expired." : `Couldn't sync (${g.error}).`, fix: "Settings → Calendars → connect it again." });
    else if (!g.lastSync) lines.push({ id: `google-${g.email}`, label, level: "warn", quiet: true, detail: "Connected — first sync within 5 minutes." });
    else if (now - g.lastSync > 2 * HOUR) lines.push({ id: `google-${g.email}`, label, level: "error", detail: `Last synced ${ago(g.lastSync, now)}.`, fix: "Settings → Calendars → Sync now; if that fails, connect it again." });
    else if (now - g.lastSync > 30 * MIN) lines.push({ id: `google-${g.email}`, label, level: "warn", detail: `Last synced ${ago(g.lastSync, now)}.` });
    else lines.push({ id: `google-${g.email}`, label, level: "ok", detail: `Synced ${ago(g.lastSync, now)}.` });
  }
  for (const f of r.feeds || []) {
    const label = `Calendar link · ${f.name || "link"}`;
    if (f.error) lines.push({ id: `feed-${f.name}`, label, level: "error", detail: `Couldn't read it (${f.error}).`, fix: "Check the link still works — paste it again in Settings → Calendars." });
    else if (f.lastSync && now - f.lastSync > 3 * HOUR) lines.push({ id: `feed-${f.name}`, label, level: "warn", detail: `Last read ${ago(f.lastSync, now)}.` });
    else lines.push({ id: `feed-${f.name}`, label, level: f.lastSync ? "ok" : "warn", quiet: !f.lastSync, detail: f.lastSync ? `Read ${ago(f.lastSync, now)}.` : "Added — first read within 15 minutes." });
  }

  const device = (id, label, d, what) => {
    if (!d || !d.configured) return { id, label, level: "off", detail: `Not connected yet — showing sample figures.`, fix: what };
    if (d.ok === false) return { id, label, level: "error", detail: `Couldn't reach it (${d.error || "error"}) ${ago(d.checkedAt, now)}.` };
    if (d.checkedAt && now - d.checkedAt > HOUR) return { id, label, level: "warn", detail: `Last reading ${ago(d.checkedAt, now)}.` };
    return { id, label, level: "ok", detail: d.checkedAt ? `Reading ${ago(d.checkedAt, now)}.` : "Connected." };
  };
  lines.push(device("solar", "Solar · Victron VRM", r.solar, "Needs the VRM access token (DEPLOY.md, solar step)."));
  lines.push(device("ecoflow", "EcoFlow DELTA Pro 3", r.ecoflow, "Needs the EcoFlow developer keys once they're approved."));
  const h = r.hue || {};
  lines.push(!h.configured || !h.connected ? { id: "hue", label: "Philips Hue", level: "off", detail: "Not connected yet.", fix: "Settings → Smart home → Connect Hue." }
    : { id: "hue", label: "Philips Hue", level: "ok", detail: "Connected." });
  const x = r.xero || {};
  lines.push(!x.connected
    ? { id: "xero", label: "Xero", level: "off", detail: x.configured ? "Ready to connect — the business page shows sample figures until you do." : "Not set up yet — the business page shows sample figures.", fix: x.configured ? "Business → Connect Xero." : "DEPLOY.md, Xero step." }
    : x.error === "expired" ? { id: "xero", label: "Xero", level: "warn", detail: "The Xero sign-in has run out.", fix: "Business → Connect Xero." }   // warn, not error: business things stay off the family Home screen
    : x.error ? { id: "xero", label: "Xero", level: "warn", detail: `Couldn't refresh the figures${x.lastSync ? ` (last ${ago(x.lastSync, now)})` : ""}.`, fix: "Business → Refresh, or connect Xero again." }
    : { id: "xero", label: "Xero", level: "ok", detail: x.lastSync ? `Figures refreshed ${ago(x.lastSync, now)}.` : "Connected." });
  lines.push(r.ai && r.ai.configured ? { id: "ai", label: "Meal assistant (AI)", level: "ok", detail: "Ready." } : { id: "ai", label: "Meal assistant (AI)", level: "error", detail: "No AI key on the server.", fix: "DEPLOY.md, AI key step." });
  return lines;
}
// The worst line (for Home): errors first, then warnings about the calendar or backups. "off" never shows there.
export function homeWarning(lines) {
  const err = (lines || []).find((l) => l.level === "error");
  if (err) return err;
  return (lines || []).find((l) => l.level === "warn" && !l.quiet && /^(google|feed|backups|cron)/.test(l.id)) || null;
}
