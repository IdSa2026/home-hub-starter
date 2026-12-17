// Home Hub — src/modules/settings/CalendarsCard.jsx
// Settings → Calendars: connect each person's Google Calendar, pick which calendars show,
// where new events go, and which calendar is the family's.
import React, { useState } from "react";
import { BigButton, Card, SectionTitle, chipStyle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { calendarWho } from "../../core/gcal.js";
import { WhoChips } from "./WhoChips.jsx";
import { CalendarLinks } from "./CalendarLinks.jsx";

const ago = (ms) => { if (!ms) return "not yet"; const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
const select = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "9px 10px", fontFamily: "inherit", fontSize: 14, background: "#FFFFFF", minHeight: 42, maxWidth: "100%" };

function Account({ a, members, google, notify, canEdit }) {
  const [busy, setBusy] = useState(false);
  const person = members.find((m) => m.id === a.memberId);
  const run = async (fn, done) => { setBusy(true); try { await fn(); if (done) notify(done, C.mint); } catch (e) { notify(e.message, C.blush); } setBusy(false); };
  const writable = a.calendars.filter((c) => c.writable);
  return (
    <div style={{ background: "#F6F9FD", borderRadius: 20, padding: 14, display: "flex", flexDirection: "column", gap: 10 }} data-testid="google-account">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <div style={{ fontWeight: 600, fontSize: 15, color: C.ink }}>{a.email}</div>
          <div style={{ fontSize: 12.5, color: C.sub }}>Last synced {ago(a.lastSync)}</div>
        </div>
        <label style={{ fontSize: 13, color: C.sub, display: "flex", alignItems: "center", gap: 6 }}>Whose calendar
          <select aria-label={`Whose calendar is ${a.email}`} disabled={!canEdit || busy} value={a.memberId || ""} style={select}
            onChange={(e) => run(() => google.choose(a.id, { memberId: e.target.value }), "Calendar moved to " + ((members.find((m) => m.id === e.target.value) || {}).name || "the family"))}>
            <option value="">Whole family</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
      </div>
      {a.error === "expired" && (
        <div style={{ background: C.blush, color: C.blushDeep, borderRadius: 14, padding: "8px 12px", fontSize: 13.5, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ flex: 1 }}>The Google sign-in has run out, so this calendar isn't updating.</span>
          <BigButton tint="#FFFFFF" style={{ minHeight: 38 }} onClick={() => run(() => google.connect(a.memberId))}>Connect again</BigButton>
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: C.sub, letterSpacing: 0.5 }}>ITS CALENDARS</div>
        {a.calendars.map((c) => (
          <div key={c.id} data-testid="google-calendar-row" style={{ background: "#FFFFFF", borderRadius: 14, padding: "8px 10px", display: "flex", flexDirection: "column", gap: 6, opacity: c.show ? 1 : 0.75 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button disabled={!canEdit || busy} aria-pressed={c.show} data-testid="google-calendar"
                onClick={() => run(() => google.choose(a.id, { show: { [c.id]: !c.show } }))}
                style={{ ...chipStyle(c.show), display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 10, height: 10, borderRadius: 5, background: c.colour }} aria-hidden="true" />{c.show ? "Shown" : "Hidden"}
              </button>
              <span style={{ fontWeight: 600, fontSize: 14, color: C.ink, flex: 1, minWidth: 120 }}>{c.name}{!c.writable ? <span style={{ color: C.sub, fontWeight: 400 }}> · read-only</span> : null}</span>
              {c.show && (
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: C.ink, minHeight: 34 }}>
                  <input type="checkbox" disabled={!canEdit || busy} checked={!!c.timesOnly} aria-label={`Times only for ${c.name}`}
                    onChange={(e) => run(() => google.choose(a.id, { calendars: { [c.id]: { timesOnly: e.target.checked, label: c.label || "Busy" } } }))} style={{ width: 18, height: 18 }} />
                  Times only
                </label>
              )}
              {c.show && c.timesOnly && (
                <input aria-label={`Show ${c.name} as`} defaultValue={c.label || "Busy"} disabled={!canEdit || busy} style={{ ...select, minHeight: 34, width: 110, padding: "4px 8px" }}
                  onBlur={(e) => e.target.value !== c.label && run(() => google.choose(a.id, { calendars: { [c.id]: { label: e.target.value } } }))} />
              )}
            </div>
            {c.show && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 12.5, color: C.sub }}>Whose:</span>
                <WhoChips value={calendarWho(a, c, google.family)} members={members} disabled={!canEdit || busy} label={`Whose is ${c.name}`}
                  onChange={(who) => run(() => google.choose(a.id, { calendars: { [c.id]: { who } } }))} />
              </div>
            )}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ fontSize: 13, color: C.sub, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          New events for {person ? person.name : "them"} go to
          <select aria-label={`New events for ${person ? person.name : a.email} go to`} disabled={!canEdit || busy} value={a.writeTo || ""} style={select}
            onChange={(e) => run(() => google.choose(a.id, { writeTo: e.target.value || null }))}>
            <option value="">Home Hub only</option>
            {writable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <span style={{ flex: 1 }} />
        {canEdit && <BigButton tint="#FFFFFF" style={{ minHeight: 40 }} onClick={() => run(() => google.disconnect(a.id), "Disconnected " + a.email)}>Disconnect</BigButton>}
      </div>
    </div>
  );
}

export function CalendarsCard({ google, feeds, members, me, notify }) {
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  const isParent = !me || me.role === "parent";
  const st = google.status;
  const run = async (fn, done) => { setBusy(true); try { await fn(); if (done) notify(done, C.mint); } catch (e) { notify(e.code === "google_not_configured" ? "Google Calendar isn't set up online yet (DEPLOY.md, Google Calendar step)" : e.message, C.blush); } setBusy(false); };
  const familyOptions = google.accounts.flatMap((a) => a.calendars.filter((c) => c.writable).map((c) => ({ acc: a.id, cal: c.id, label: `${c.name} (${a.email})` })));
  const fam = google.family;
  return (
    <Card>
      <SectionTitle tint={C.lilac}>Calendars</SectionTitle>
      {!google.online ? (
        <div style={{ fontSize: 13.5, color: C.sub }}>Google Calendar connects once Home Hub is online. Until then you can import a calendar file on the Calendar page.</div>
      ) : !st ? <div style={{ color: C.sub }}>Checking…</div> : !st.configured ? (
        <div style={{ fontSize: 13.5, color: C.sub }}>Google Calendar isn't set up online yet. Follow the Google Calendar step in DEPLOY.md, then come back here.</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }} data-testid="calendars-card">
          <div style={{ fontSize: 13.5, color: C.sub }}>
            Each person connects their own Google Calendar. Their events show here in their colour; anything added or changed here is saved to Google too.
          </div>
          {google.accounts.map((a) => (
            <Account key={a.id} a={a} members={members} google={google} notify={notify}
              canEdit={isParent || (me && a.connectedBy === me.email)} />
          ))}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {isParent ? (
              <>
                <select aria-label="Connect Google Calendar for" value={who} onChange={(e) => setWho(e.target.value)} style={select}>
                  <option value="">Whole family</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
                <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => run(() => google.connect(who))} style={{ minHeight: 44 }}>
                  Connect Google Calendar{who ? ` for ${(members.find((m) => m.id === who) || {}).name}` : ""}
                </BigButton>
              </>
            ) : (
              <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => run(() => google.connect(""))} style={{ minHeight: 44 }}>Connect my Google Calendar</BigButton>
            )}
            {google.accounts.length > 0 && <BigButton tint="#F1F6FC" onClick={() => !busy && run(() => google.syncNow(), "Calendars synced")} style={{ minHeight: 44 }}>{busy ? "Syncing…" : "Sync now"}</BigButton>}
          </div>
          {isParent && familyOptions.length > 0 && (
            <label style={{ fontSize: 13.5, color: C.ink, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              Whole-family events go to
              <select aria-label="Whole-family events go to" value={fam ? `${fam.acc}|${fam.cal}` : ""} style={select}
                onChange={(e) => { const [acc, cal] = e.target.value.split("|"); const prev = fam && fam.acc;
                  run(() => e.target.value ? google.choose(acc, { family: { cal }, show: { [cal]: true } }) : google.choose(prev, { family: null }), "Family calendar set"); }}>
                <option value="">Home Hub only</option>
                {familyOptions.map((o) => <option key={`${o.acc}|${o.cal}`} value={`${o.acc}|${o.cal}`}>{o.label}</option>)}
              </select>
            </label>
          )}
          <div style={{ fontSize: 12.5, color: C.sub }}>Google calendars update every 5 minutes. Tick "Times only" to show a calendar as blocks (e.g. "Work") without titles or places.</div>
        </div>
      )}
      {google.online && feeds && <CalendarLinks feeds={feeds} members={members} isParent={isParent} notify={notify} />}
    </Card>
  );
}
