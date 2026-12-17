// Home Hub — src/modules/calendar/EventPanel.jsx
// The chosen day's agenda, plus adding and editing events (who it's for, start/end, place).
import { newId } from "../../core/ids.js";
import { useState } from "react";
import { baseEvent, eventsForDate, formatTimeRange, isFamilyEvent, withEndDate } from "../../core/calendar.js";
import { BigButton, Card, MemberAvatar, SectionTitle, chipStyle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { eventColour, eventPeople } from "./colours.js";
import { targetFor } from "../../core/gcal.js";
import { googleCalName } from "../../lib/useGoogle.js";
import { addDaysKey } from "../../core/dates.js";
import { normalizeRepeat, repeatLabel } from "../../core/repeat.js";
import { RepeatPicker } from "./RepeatPicker.jsx";

const field = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "11px 12px", fontFamily: "inherit", fontSize: 15, minWidth: 0, width: "100%", boxSizing: "border-box" };
const lbl = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: C.sub, minWidth: 0 };

export function blankEvent(dateKey, who) {
  return { id: null, title: "", date: dateKey, endDate: "", time: "", endTime: "", location: "", memberIds: who ? [who] : [] };
}

// An event (or one day of a multi-day event) → the form, always the real event with all its days.
// One occurrence of a repeating event (1.29.0) opens with that occurrence's dates; .occ says which one,
// and .seriesDate where the series starts (for "all of them").
export function formFor(ev) {
  const b = baseEvent(ev), series = b.series || null;
  const src = series ? { ...series, date: b.date, endDate: b.endDate } : b;
  const f = { ...src, endDate: src.endDate || "", time: src.time || "", endTime: src.endTime || "", location: src.location || "", memberIds: src.memberIds || [], repeat: src.repeat || null };
  delete f.series; delete f.base; delete f.span;
  return series ? { ...f, occ: b.occ, seriesDate: series.date } : f;
}
// What's saved: no form-only fields.
const strip = (e) => { const o = { ...e }; for (const k of ["occ", "seriesDate", "series", "base", "span"]) delete o[k]; if (!o.repeat) { delete o.repeat; delete o.skip; } return o; };
const dayDiff = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86_400_000);

// Swap every Home Hub copy of one Google event for what Google sent back.
const swapGoogle = (list, google, fresh) => [...list.filter((x) => !(x.google && x.google.acc === google.acc && x.google.cal === google.cal && x.google.id === google.id)), ...fresh];

export function EventPanel({ dateKey, todayKey, events, members, setEvents, notify, form, setForm, google, feeds }) {
  const dayEvents = eventsForDate(events, dateKey);
  const d = new Date(dateKey + "T00:00:00");
  const [busy, setBusy] = useState(false);
  const [toGoogle, setToGoogle] = useState(true);
  const g = google && google.ready ? google : null;
  const linked = form && form.google;
  const feedName = (link) => ((feeds && feeds.feeds.find((f) => f.id === link.feed)) || {}).name || "Calendar link";
  const readOnly = form && (form.link || (form.google && form.google.timesOnly));
  const target = g && form && !form.id ? targetFor(form, g.accounts, g.family) : null;
  const viaGoogle = async (fn, ok) => {
    setBusy(true);
    try { await fn(); setForm(null); if (ok) notify(ok, C.lilac); }
    catch (e) { notify(`Couldn't save to Google — ${e.message}. Nothing was changed; try again.`, C.blush); }
    setBusy(false);
  };
  // What Google sent back: one event's copies, or (after a repeating change) the whole calendar again.
  const fromGoogleReply = (r, google) => setEvents((p) => (r.refreshed
    ? [...p.filter((x) => !(x.google && x.google.acc === r.refreshed.acc && x.google.cal === r.refreshed.cal)), ...r.events]
    : google ? swapGoogle(p, google, r.events) : [...p.filter((x) => !r.events.some((y) => y.id === x.id)), ...r.events]));
  const googleSeries = !!(linked && (linked.master || linked.rec));   // one occurrence of a repeating Google event
  const localSeries = !!(form && form.occ && !linked);                // one occurrence of a repeating Home Hub event
  // scope: "one" (just this occurrence) or "all" (the whole series) — only asked for repeating events.
  const save = (scope = "all") => {
    if (!form.title.trim() || busy) return;
    const repeat = googleSeries ? null : normalizeRepeat(form.repeat, form.date);
    const ev = withEndDate({ ...form, title: form.title.trim(), time: form.time || null, endTime: form.time && form.endTime ? form.endTime : null, location: form.location.trim(), repeat }, form.endDate);
    if (linked && g) {
      if (googleSeries && scope === "all") return viaGoogle(async () => fromGoogleReply(await g.eventOp("update-series", strip(ev)), ev.google), `Changed every “${ev.title}” in Google`);
      return viaGoogle(async () => fromGoogleReply(await g.eventOp("update", strip(ev)), ev.google));
    }
    if (!ev.id && target && toGoogle) {
      return viaGoogle(async () => fromGoogleReply(await g.eventOp("create", strip(ev), target), null), `Added “${ev.title}” to ${googleCalName(target, g.accounts)} in Google`);
    }
    if (localSeries && scope === "one") {                              // this one becomes its own event; the series skips it
      const one = { ...strip({ ...ev, repeat: null }), id: newId("loc-"), source: "local" };
      setEvents((p) => [...p.map((x) => (x.id === form.id ? { ...x, skip: [...(x.skip || []), form.occ] } : x)), one]);
    } else if (localSeries) {                                          // every one: moved by as much as this one was
      const span = ev.endDate ? dayDiff(ev.date, ev.endDate) : 0;
      const date = repeat ? addDaysKey(form.seriesDate, dayDiff(form.occ, ev.date)) : ev.date;
      const all = { ...strip(ev), date, ...(span ? { endDate: addDaysKey(date, span) } : {}) };
      if (!span) delete all.endDate;
      setEvents((p) => p.map((x) => (x.id === form.id ? strip({ ...x, ...all, ...(repeat ? {} : { repeat: null }) }) : x)));
    } else if (ev.id) setEvents((p) => p.map((x) => (x.id === ev.id ? strip({ ...x, ...ev }) : x)));
    else { setEvents((p) => [...p, { ...strip(ev), id: newId("loc-"), source: "local" }]); notify(`Added “${ev.title}”${repeat ? ` — ${repeatLabel(repeat, ev.date).toLowerCase()}` : ""}`, C.lilac); }
    setForm(null);
  };
  const remove = (scope = "all") => {
    if (busy) return;
    if (linked && g) {
      if (googleSeries && scope === "all") return viaGoogle(async () => fromGoogleReply(await g.eventOp("delete-series", strip(form)), form.google), `Deleted every “${form.title}” from Google`);
      return viaGoogle(async () => { await g.eventOp("delete", strip(form)); setEvents((p) => swapGoogle(p, form.google, [])); }, `Deleted “${form.title}” from Google`);
    }
    if (localSeries && scope === "one") setEvents((p) => p.map((x) => (x.id === form.id ? { ...x, skip: [...(x.skip || []), form.occ] } : x)));
    else setEvents((p) => p.filter((x) => x.id !== form.id));
    setForm(null);
  };
  const asks = googleSeries || localSeries;                            // repeating: just this one, or all of them?
  const multi = !!(form && form.endDate && form.endDate > form.date);
  const days = multi ? Math.round((Date.parse(form.endDate) - Date.parse(form.date)) / 86_400_000) + 1 : 1;
  const toggleWho = (id) => setForm((f) => ({ ...f, memberIds: f.memberIds.includes(id) ? f.memberIds.filter((x) => x !== id) : [...f.memberIds, id] }));

  return (
    <Card>
      <SectionTitle tint={C.lilac}>
        {dateKey === todayKey ? "Today" : d.toLocaleDateString(undefined, { weekday: "long" })}
        <span style={{ fontSize: 14, fontWeight: 700, color: C.sub, marginLeft: 8 }}>{d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
      </SectionTitle>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
        {dayEvents.length === 0 && <div style={{ color: C.sub, fontSize: 15, padding: "12px 0" }}>Nothing planned.</div>}
        {dayEvents.map((ev) => {
          const col = eventColour(ev, members);
          const people = eventPeople(ev, members);
          return (
            <button key={ev.id} onClick={() => setForm(formFor(ev))}
              style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", background: "#F6F9FD", borderRadius: 20, border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
              <div style={{ display: "flex" }}>{people.slice(0, 2).map((m, i) => <span key={m.id} style={{ marginLeft: i ? -14 : 0 }}><MemberAvatar member={m} size={44} /></span>)}
                {people.length === 0 && <span style={{ width: 44, height: 44, borderRadius: 22, background: col.tint, color: col.deep, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }} aria-hidden="true">★</span>}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: C.ink, fontSize: 15 }}>{ev.title}{ev.occ || (ev.google && (ev.google.rec || ev.google.master)) ? <span title="Repeats" style={{ color: C.lilacDeep, marginLeft: 6, fontSize: 13 }}>🔁</span> : null}</div>
                <div style={{ fontSize: 12.5, color: C.sub }}>{isFamilyEvent(ev) ? "Family" : people.map((m) => m.name).join(", ")}{ev.location ? " · " + ev.location : ""}{ev.google ? ` · Google${g ? " · " + googleCalName(ev.google, g.accounts) : ""}` : ev.link ? ` · ${feedName(ev.link)}` : ev.source && ev.source !== "local" ? " · imported" : ""}</div>
              </div>
              <span style={{ fontWeight: 600, fontSize: 13, color: col.deep, textAlign: "right", whiteSpace: "nowrap" }}>{formatTimeRange(ev)}</span>
            </button>
          );
        })}
      </div>

      {!form && <BigButton style={{ width: "100%", boxShadow: "0 10px 24px rgba(30,116,218,0.3)" }} onClick={() => setForm(blankEvent(dateKey, null))}>＋ Add event</BigButton>}

      {form && readOnly && (
        <div style={{ background: "#EEF5FE", borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 10 }} data-testid="event-read-only">
          <div style={{ fontWeight: 600, fontSize: 16, color: C.ink }}>{form.title}</div>
          <div style={{ fontSize: 14, color: C.ink }}>{formatTimeRange({ ...form, endDate: form.endDate || undefined, time: form.time || null, endTime: form.endTime || null })}{form.location ? " · " + form.location : ""}</div>
          <div style={{ fontSize: 13, color: C.sub }}>
            {form.link ? `From the ${feedName(form.link)} calendar link. It's read-only here — change it in that calendar (e.g. Outlook) and it updates within 15 minutes.`
              : "This calendar shows times only. Change it in Google and it updates within 5 minutes."}
          </div>
          <div><BigButton tint="#F1F6FC" onClick={() => setForm(null)}>Close</BigButton></div>
        </div>
      )}

      {form && !readOnly && (
        <div data-testid="event-form" style={{ background: "#EEF5FE", borderRadius: 18, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          <input aria-label="Event title" value={form.title} placeholder="What's happening?" onChange={(e) => setForm({ ...form, title: e.target.value })} style={field} autoFocus />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <label style={lbl}>Starts
              <input aria-label="Date" type="date" value={form.date} style={field}
                onChange={(e) => { const date = e.target.value; setForm({ ...form, date, endDate: form.endDate && form.endDate < date ? date : form.endDate }); }} />
            </label>
            <label style={lbl}>Ends
              <input aria-label="End date" type="date" value={form.endDate || form.date} min={form.date} style={field}
                onChange={(e) => setForm({ ...form, endDate: e.target.value > form.date ? e.target.value : "" })} />
            </label>
            <label style={lbl}>Start time
              <input aria-label="Start time" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} style={field} />
            </label>
            <label style={lbl}>{multi ? "End time (last day)" : "End time"}
              <input aria-label="End time" type="time" value={form.endTime} disabled={!form.time} onChange={(e) => setForm({ ...form, endTime: e.target.value })} style={{ ...field, opacity: form.time ? 1 : 0.5 }} />
            </label>
          </div>
          <div style={{ fontSize: 12, color: C.sub, marginTop: -4 }} data-testid="event-days-hint">
            {multi ? `${days} days${form.time ? "" : ", all day"} — shows on each day.` : "Leave the start time empty for an all-day event. Pick a later end date for something over several days (a trip, holidays, leave)."}
          </div>
          <input aria-label="Location" value={form.location} placeholder="Where (optional)" onChange={(e) => setForm({ ...form, location: e.target.value })} style={field} />
          {googleSeries
            ? <div style={{ fontSize: 12.5, color: C.lilacDeep, fontWeight: 600 }} data-testid="google-repeats">🔁 Repeats in Google — change the pattern itself in Google Calendar.</div>
            : <RepeatPicker key={form.id || "new"} repeat={form.repeat} date={form.date} onChange={(repeat) => setForm((f) => ({ ...f, repeat }))} />}
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: C.sub, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.5 }}>Who's it for</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button disabled={!!linked} onClick={() => setForm({ ...form, memberIds: [] })} style={chipStyle(form.memberIds.length === 0)}>Whole family</button>
              {members.map((m) => <button key={m.id} disabled={!!linked} onClick={() => toggleWho(m.id)} style={chipStyle(form.memberIds.includes(m.id))}>{m.name}</button>)}
            </div>
            {linked && <div style={{ fontSize: 12.5, color: C.sub, marginTop: 6 }} data-testid="google-linked">From Google ({g ? googleCalName(linked, g.accounts) : "Google Calendar"}). Changes and deletes are saved to Google too.</div>}
          </div>
          {target && (
            <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: C.ink, minHeight: 40, cursor: "pointer" }}>
              <input type="checkbox" checked={toGoogle} onChange={(e) => setToGoogle(e.target.checked)} style={{ width: 22, height: 22 }} aria-label="Also add to Google Calendar" />
              Also add to Google · {googleCalName(target, g.accounts)}
            </label>
          )}
          {asks ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }} data-testid="series-buttons">
              <div style={{ fontSize: 12.5, color: C.sub }}>This is one of a repeating event ({form.occ ? new Date(form.occ + "T12:00:00Z").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "this day"}).</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => save("one")}>{busy ? "Saving…" : "Save just this one"}</BigButton>
                <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => save("all")}>{busy ? "Saving…" : "Save all of them"}</BigButton>
                <BigButton tint="#F1F6FC" onClick={() => setForm(null)}>Cancel</BigButton>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <BigButton tint={C.blush} deep={C.blushDeep} onClick={() => remove("one")}>Delete just this one</BigButton>
                <BigButton tint={C.blush} deep={C.blushDeep} onClick={() => remove("all")}>Delete all of them</BigButton>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => save()}>{busy ? "Saving to Google…" : form.id ? "Save changes" : "Add event"}</BigButton>
              {form.id && <BigButton tint={C.blush} deep={C.blushDeep} onClick={() => remove()}>Delete</BigButton>}
              <BigButton tint="#F1F6FC" onClick={() => setForm(null)}>Cancel</BigButton>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
