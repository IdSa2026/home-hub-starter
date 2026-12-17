// Home Hub — src/modules/settings/CalendarLinks.jsx
// Settings → Calendars → Calendar links: add a published calendar (e.g. a work Outlook calendar).
// Read-only, refreshed every 15 minutes. The link is pasted here by a parent and kept on the server.
import React, { useState } from "react";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { FEED_ERRORS } from "../../lib/useGoogle.js";
import { WhoChips } from "./WhoChips.jsx";

const field = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "9px 10px", fontFamily: "inherit", fontSize: 14, background: "#FFFFFF", minHeight: 42, minWidth: 0 };
const ago = (ms) => { if (!ms) return "not yet"; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };

export function CalendarLinks({ feeds, members, isParent, notify }) {
  const blank = { name: "", url: "", memberIds: [], timesOnly: true, label: "Work" };
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn, done) => { setBusy(true); try { await fn(); if (done) notify(done, C.mint); return true; } catch (e) { notify(e.message, C.blush); return false; } finally { setBusy(false); } };
  const save = async () => {
    if (!form.url.trim()) return notify("Paste the calendar's ICS link first", C.blush);
    if (await run(() => feeds.add({ ...form, name: form.name || "Calendar" }), `Added ${form.name || "the calendar"} — its events are on the Calendar now`)) setForm(null);
  };
  return (
    <div style={{ marginTop: 16, borderTop: `1px solid ${C.line}`, paddingTop: 14, display: "flex", flexDirection: "column", gap: 10 }} data-testid="calendar-links">
      <div style={{ fontWeight: 600, fontSize: 16, color: C.ink }}>Calendar links</div>
      <div style={{ fontSize: 13.5, color: C.sub }}>
        For calendars Home Hub can't sign in to — like a work Outlook calendar. Publish it from Outlook and paste its ICS link here.
        Read-only; it refreshes every 15 minutes. The link stays private on Home Hub's server.
      </div>
      {feeds.feeds.map((f) => (
        <div key={f.id} data-testid="calendar-link" style={{ background: "#F6F9FD", borderRadius: 16, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ fontWeight: 600, fontSize: 15, color: C.ink }}>{f.name}</div>
              <div style={{ fontSize: 12.5, color: C.sub }}>{f.where} · {f.count ?? 0} events · updated {ago(f.lastSync)}</div>
            </div>
            {isParent && <BigButton tint="#FFFFFF" style={{ minHeight: 38 }} onClick={() => run(() => feeds.remove(f.id), `Removed ${f.name}`)}>Remove</BigButton>}
          </div>
          {f.error && <div style={{ background: C.blush, color: C.blushDeep, borderRadius: 12, padding: "6px 10px", fontSize: 13 }}>{FEED_ERRORS[f.error] || "Couldn't read this calendar last time"}</div>}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, color: C.sub }}>Whose:</span>
            <WhoChips value={f.memberIds} members={members} disabled={!isParent || busy} label={`Whose is ${f.name}`} onChange={(memberIds) => run(() => feeds.change(f.id, { memberIds }))} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: C.ink, minHeight: 34 }}>
              <input type="checkbox" checked={f.timesOnly} disabled={!isParent || busy} aria-label={`Times only for ${f.name}`} style={{ width: 18, height: 18 }}
                onChange={(e) => run(() => feeds.change(f.id, { timesOnly: e.target.checked }))} />
              Times only, shown as
            </label>
            <input aria-label={`Show ${f.name} as`} defaultValue={f.label} disabled={!isParent || busy} style={{ ...field, minHeight: 34, width: 110, padding: "4px 8px" }}
              onBlur={(e) => e.target.value !== f.label && run(() => feeds.change(f.id, { label: e.target.value }))} />
          </div>
        </div>
      ))}
      {isParent && !form && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <BigButton tint={C.lilac} deep={C.lilacDeep} style={{ minHeight: 44 }} onClick={() => setForm(blank)}>＋ Add a calendar link</BigButton>
          {feeds.feeds.length > 0 && <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={() => !busy && run(() => feeds.syncNow(), "Calendar links refreshed")}>Refresh links</BigButton>}
        </div>
      )}
      {isParent && form && (
        <div style={{ background: "#EEF5FE", borderRadius: 16, padding: 12, display: "flex", flexDirection: "column", gap: 8 }} data-testid="calendar-link-form">
          <input aria-label="Calendar name" placeholder="Name, e.g. Key Assets" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={field} />
          <input aria-label="Calendar link" placeholder="Paste the ICS link (https://… or webcal://…)" value={form.url} autoComplete="off" spellCheck={false}
            onChange={(e) => setForm({ ...form, url: e.target.value })} style={field} />
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12.5, color: C.sub }}>Whose:</span>
            <WhoChips value={form.memberIds} members={members} label="Whose is the new calendar" onChange={(memberIds) => setForm({ ...form, memberIds })} />
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, color: C.ink, minHeight: 36, flexWrap: "wrap" }}>
            <input type="checkbox" checked={form.timesOnly} aria-label="Times only for the new calendar" onChange={(e) => setForm({ ...form, timesOnly: e.target.checked })} style={{ width: 18, height: 18 }} />
            Times only, shown as
            <input aria-label="Show the new calendar as" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} style={{ ...field, minHeight: 34, width: 110, padding: "4px 8px" }} />
          </label>
          <div style={{ fontSize: 12.5, color: C.sub }}>Recommended for work calendars: the family sees when you're busy, not who or where.</div>
          <div style={{ display: "flex", gap: 8 }}>
            <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => !busy && save()}>{busy ? "Checking the link…" : "Add calendar"}</BigButton>
            <BigButton tint="#F1F6FC" onClick={() => setForm(null)}>Cancel</BigButton>
          </div>
        </div>
      )}
      {!isParent && feeds.feeds.length === 0 && <div style={{ fontSize: 13, color: C.sub }}>A parent can add calendar links here.</div>}
    </div>
  );
}
