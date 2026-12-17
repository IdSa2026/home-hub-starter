// Home Hub — src/modules/Calendar.jsx
// Family calendar: everyone's combined view or one person's, in day / week / month,
// with the chosen day's agenda beside it. Lands on this week + today.
import { useEffect, useState, useRef } from "react";
import { eventsForMember, parseICS } from "../core/calendar.js";
import { daysFrom, toDateKey } from "../core/dates.js";
import { BigButton, Card, MemberAvatar } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";
import { memberColour } from "./calendar/colours.js";
import { EventPanel, formFor } from "./calendar/EventPanel.jsx";
import { DayView, MonthView, WeekView, minutesNow } from "./calendar/Views.jsx";

export function CalendarModule({ events, setEvents, notify, now, portrait, phone, members = [], google, feeds }) {
  const today = now || new Date();
  const todayKey = toDateKey(today);
  const [view, setView] = useState("week"); // day | week | month
  const [who, setWho] = useState(null);     // null = everyone
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), today.getDate()));
  const [selected, setSelected] = useState(todayKey);
  const [form, setForm] = useState(null);
  const [importFor, setImportFor] = useState(null); // null = closed; [] = family; [id] = person
  const fileRef = useRef(null);
  // When the day panel sits under the calendar, opening an event (or adding one) brings it into view.
  const panelRef = useRef(null);
  const stacked = portrait || view === "week";
  useEffect(() => {
    if (!form || !stacked || !panelRef.current) return;
    const el = panelRef.current.querySelector('[data-testid="event-form"], [data-testid="event-read-only"]') || panelRef.current;
    if (el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [form ? form.id || "new" : null]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = eventsForMember(events, who);
  const selectDay = (key) => { setSelected(key); setForm(null); const d = new Date(key + "T00:00:00"); if (view === "day") setCursor(d); };

  const shift = (dir) => {
    setForm(null);
    if (view === "day") {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + dir);
      setCursor(d); setSelected(toDateKey(d));
    } else if (view === "week") setCursor((c) => new Date(c.getFullYear(), c.getMonth(), c.getDate() + dir * 7));
    else setCursor((c) => new Date(c.getFullYear(), c.getMonth() + dir, 1));
  };
  const goToday = () => { setCursor(new Date(today.getFullYear(), today.getMonth(), today.getDate())); setSelected(todayKey); setForm(null); };
  const switchView = (v) => { setView(v); if (v === "day" || v === "week") setCursor(new Date(selected + "T00:00:00")); };

  const week = daysFrom(cursor); // the week view: the cursor day (today, unless you've moved) and the 6 after it
  const label = view === "day"
    ? cursor.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
    : view === "week"
      ? `${week[0].toLocaleDateString(undefined, { day: "numeric", month: "short" })} – ${week[6].toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
      : cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const importICS = (file) => {
    const memberIds = importFor || [];
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseICS(reader.result, memberIds);
      if (!parsed.length) { notify("No events found in that file", C.blush); return; }
      setEvents((prev) => {
        const existing = new Set(prev.map((e) => e.id));
        const fresh = parsed.filter((e) => !existing.has(e.id));
        const whoName = memberIds.length ? (members.find((m) => m.id === memberIds[0]) || {}).name : "the family";
        notify(`Imported ${fresh.length} event${fresh.length === 1 ? "" : "s"} into ${whoName}'s calendar`, C.lilac);
        return [...prev, ...fresh];
      });
      setImportFor(null);
    };
    reader.readAsText(file);
  };

  const pill = (on, onBg = C.blue) => ({
    borderRadius: 999, border: "none", padding: "8px 16px", cursor: "pointer", fontFamily: "inherit", fontWeight: on ? 600 : 500, fontSize: 14, minHeight: 42,
    background: on ? onBg : C.card, color: on ? "#FFFFFF" : C.ink, display: "inline-flex", alignItems: "center", gap: 8,
    boxShadow: on ? "none" : "0 6px 16px rgba(40,90,160,0.06)",
  });
  const viewPill = (on) => ({ ...pill(on), background: on ? C.blue : C.soft, boxShadow: "none" });
  const round = { minHeight: 42, minWidth: 42, padding: "6px 14px" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* whose calendar */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }} aria-label="Whose calendar">
        <button onClick={() => setWho(null)} style={{ ...pill(who === null, C.ink), padding: "4px 16px 4px 4px" }} aria-pressed={who === null}>
          <span style={{ width: 34, height: 34, borderRadius: 17, background: C.yellow, color: C.ink, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15 }} aria-hidden="true">★</span>Everyone
        </button>
        {members.map((m) => (
          <button key={m.id} onClick={() => setWho(m.id)} style={{ ...pill(who === m.id, C.ink), padding: "4px 16px 4px 4px" }} aria-pressed={who === m.id}>
            <MemberAvatar member={m} size={34} still />{m.name}
          </button>
        ))}
      </div>

      {/* Week view takes the full width and the day panel goes underneath (1.27.0); day and month keep it beside. */}
      <div style={{ display: "grid", gridTemplateColumns: stacked ? "1fr" : "1.75fr 1fr", gap: 18, alignItems: "start" }}>
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: C.ink }}>{label}</h2>
            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
              {["day", "week", "month"].map((v) => (
                <button key={v} onClick={() => switchView(v)} style={viewPill(view === v)}>{v[0].toUpperCase() + v.slice(1)}</button>
              ))}
              <BigButton tint={C.soft} style={round} onClick={goToday}>Today</BigButton>
              <BigButton tint={C.soft} style={round} onClick={() => shift(-1)} aria-label="Previous">‹</BigButton>
              <BigButton tint={C.soft} style={round} onClick={() => shift(1)} aria-label="Next">›</BigButton>
            </div>
          </div>

          {view === "week" && <WeekView cursor={cursor} events={shown} members={members} todayKey={todayKey} selected={selected} onSelect={selectDay} portrait={portrait} phone={phone}
            onPick={(ev) => setForm(formFor(ev))} />}
          {view === "month" && <MonthView cursor={cursor} events={shown} members={members} todayKey={todayKey} selected={selected} onSelect={selectDay} />}
          {view === "day" && (
            <DayView dateKey={toDateKey(cursor)} events={shown} members={members}
              nowMinutes={toDateKey(cursor) === todayKey ? minutesNow(today) : null}
              onPick={(ev) => setForm(formFor(ev))} />
          )}

          <div style={{ marginTop: 16, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <input ref={fileRef} type="file" accept=".ics" style={{ display: "none" }} onChange={(e) => { if (e.target.files[0]) importICS(e.target.files[0]); e.target.value = ""; }} />
            {importFor === null ? (
              <BigButton tint={C.lilac} deep={C.lilacDeep} style={{ minHeight: 44 }} onClick={() => setImportFor(who ? [who] : [])}>Import calendar file (.ics)</BigButton>
            ) : (
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", background: "#EEF5FE", borderRadius: 16, padding: "8px 10px" }}>
                <span style={{ fontSize: 13.5, fontWeight: 800, color: C.lilacDeep }}>Import into:</span>
                <button onClick={() => setImportFor([])} style={pill(importFor.length === 0)}>Family</button>
                {members.map((m) => <button key={m.id} onClick={() => setImportFor([m.id])} style={pill(importFor[0] === m.id, memberColour(m).deep)}>{m.name}</button>)}
                <BigButton tint={C.lilacDeep} deep="#fff" style={{ minHeight: 40, padding: "6px 14px" }} onClick={() => fileRef.current.click()}>Choose file…</BigButton>
                <BigButton tint="#F1F6FC" style={{ minHeight: 40, padding: "6px 14px" }} onClick={() => setImportFor(null)}>Cancel</BigButton>
              </div>
            )}
            <span style={{ fontSize: 12.5, color: C.sub }}>{google && google.ready && google.accounts.length ? `Google Calendar syncs both ways (${google.accounts.length} account${google.accounts.length === 1 ? "" : "s"}) — manage it in Settings → Calendars.` : google && google.online ? "Connect Google Calendar in Settings → Calendars to sync both ways." : "Google Calendar sync works once Home Hub is online."}</span>
          </div>
        </Card>

        <div ref={panelRef} style={{ scrollMarginTop: 12 }}>
          <EventPanel dateKey={view === "day" ? toDateKey(cursor) : selected} todayKey={todayKey} events={shown} members={members}
            setEvents={setEvents} notify={notify} form={form} setForm={setForm} google={google} feeds={feeds} />
        </div>
      </div>
    </div>
  );
}
