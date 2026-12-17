// Home Hub — src/modules/calendar/Views.jsx
// Day, week and month grids. All receive events already filtered to the chosen person.
import { useEffect, useRef } from "react";
import { eventsForDate, formatTimeRange, layoutDay, toMinutes } from "../../core/calendar.js";
import { toDateKey, daysFrom } from "../../core/dates.js";
import { C } from "../../ui/theme.js";
import { eventColour, eventPeople, memberColour } from "./colours.js";

function Dots({ ev, members }) {
  const people = eventPeople(ev, members);
  if (people.length < 2) return null;
  return (
    <span style={{ display: "inline-flex", gap: 2, marginRight: 4, verticalAlign: "middle" }}>
      {people.map((m) => <span key={m.id} style={{ width: 7, height: 7, borderRadius: 4, background: memberColour(m).deep }} />)}
    </span>
  );
}

export function EventChip({ ev, members, compact, line }) {
  const col = eventColour(ev, members);
  if (line) { // phone week list: when on the left, the title gets the rest of the row and can wrap
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", color: col.deep, background: col.tint, borderRadius: 10, padding: "6px 9px", minWidth: 0 }}>
        <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0 }}><Dots ev={ev} members={members} />{formatTimeRange(ev)}</span>
        <span style={{ fontSize: 13.5, fontWeight: 600, color: C.ink, minWidth: 0, overflowWrap: "anywhere" }}>{ev.title}</span>
      </div>
    );
  }
  if (compact) {
    // Week grid: start–end on its own line so the title gets the full width and can wrap to 3 lines (1.27.0).
    const big = compact === "wide";
    return (
      <div title={`${formatTimeRange(ev)} ${ev.title}`} style={{
        color: col.deep, background: col.tint, borderRadius: 12, padding: big ? "7px 8px 7px 9px" : "6px 6px 6px 7px", minWidth: 0,
      }}>
        <div style={{ fontSize: big ? 12 : 10.5, fontWeight: 600 }}><Dots ev={ev} members={members} />{ev.time ? formatTimeRange(ev) : "All day"}</div>
        <div style={{ fontSize: big ? 13.5 : 12, fontWeight: 600, lineHeight: 1.25, color: C.ink, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflowWrap: "break-word", hyphens: "auto" }}>{ev.title}</div>
      </div>
    );
  }
  return (
    <div title={`${formatTimeRange(ev)} ${ev.title}`} style={{
      fontSize: 12.5, fontWeight: 600, color: col.deep, background: col.tint,
      borderRadius: 10, padding: "4px 8px",
      whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
    }}>
      <Dots ev={ev} members={members} />{ev.time ? ev.time + " " : ""}{ev.title}
    </div>
  );
}

// Phones: the week as a list of days, each with its events at full width (1.20.0).
function WeekList({ cursor, events, members, todayKey, selected, onSelect, onPick }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }} data-testid="week-list">
      {daysFrom(cursor).map((d) => {
        const key = toDateKey(d);
        const isToday = key === todayKey, isSel = key === selected;
        const evs = eventsForDate(events, key);
        return (
          <div key={key} role="button" tabIndex={0} aria-label={d.toDateString()} onClick={() => onSelect(key)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(key); } }}
            style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 10px", borderRadius: 16, cursor: "pointer",
              background: isToday ? "#E8F1FD" : "#F7FAFE", border: isSel ? `2px solid ${C.blue}` : "2px solid transparent" }}>
            <div style={{ width: 44, flexShrink: 0, textAlign: "center" }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: isToday ? C.blueDeep : C.sub }}>{d.toLocaleDateString(undefined, { weekday: "short" })}</div>
              <div style={{ fontSize: 18, fontWeight: 600, color: isToday ? "#FFFFFF" : C.ink, width: 32, height: 32, lineHeight: "32px", borderRadius: 16, margin: "1px auto 0", background: isToday ? C.blue : "transparent" }}>{d.getDate()}</div>
            </div>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4, paddingTop: 2 }}>
              {evs.length === 0 && <div style={{ fontSize: 13, color: C.sub, paddingTop: 8 }}>—</div>}
              {evs.map((ev) => (
                <span key={ev.id} role="button" tabIndex={0} aria-label={`Edit ${ev.title}`} style={{ display: "block", minWidth: 0 }}
                  onClick={(e) => { if (onPick) { e.stopPropagation(); onSelect(key); onPick(ev); } }}
                  onKeyDown={(e) => { if (onPick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); onSelect(key); onPick(ev); } }}>
                  <EventChip ev={ev} members={members} line />
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// The week across the full width with every event shown (1.27.0: no more "+2 more").
export function WeekView({ cursor, events, members, todayKey, selected, onSelect, onPick, portrait, phone }) {
  if (phone) return <WeekList cursor={cursor} events={events} members={members} todayKey={todayKey} selected={selected} onSelect={onSelect} onPick={onPick} />;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 6 }}>
      {daysFrom(cursor).map((d) => {
        const key = toDateKey(d);
        const isToday = key === todayKey, isSel = key === selected;
        const evs = eventsForDate(events, key);
        return (
          <button key={key} onClick={() => onSelect(key)} aria-label={d.toDateString()}
            style={{
              textAlign: "left", border: isSel ? `2px solid ${C.blue}` : "2px solid transparent",
              background: isToday ? "#E8F1FD" : "#F7FAFE", borderRadius: 20, padding: "10px 4px",
              cursor: "pointer", fontFamily: "inherit", minHeight: portrait ? 160 : 260, display: "flex", flexDirection: "column", gap: 5, minWidth: 0,
            }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: isToday ? C.blueDeep : C.sub }}>{d.toLocaleDateString(undefined, { weekday: "short" })}</div>
              <div style={{ fontSize: 19, fontWeight: 600, color: isToday ? "#FFFFFF" : C.ink, width: 36, height: 36, lineHeight: "36px", borderRadius: 18, margin: "2px auto 2px", background: isToday ? C.blue : "transparent" }}>{d.getDate()}</div>
            </div>
            {evs.map((ev) => (
              // tapping an event opens it; tapping elsewhere in the day just picks the day
              <span key={ev.id} role="button" tabIndex={0} aria-label={`Edit ${ev.title}`} style={{ display: "block", minWidth: 0 }}
                onClick={(e) => { if (onPick) { e.stopPropagation(); onSelect(key); onPick(ev); } }}
                onKeyDown={(e) => { if (onPick && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); onSelect(key); onPick(ev); } }}>
                <EventChip ev={ev} members={members} compact={portrait ? true : "wide"} />
              </span>
            ))}
          </button>
        );
      })}
    </div>
  );
}

export function MonthView({ cursor, events, members, todayKey, selected, onSelect }) {
  const firstDow = (new Date(cursor.getFullYear(), cursor.getMonth(), 1).getDay() + 6) % 7;
  const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: days }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1))];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6 }}>
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} style={{ textAlign: "center", fontSize: 12, fontWeight: 800, color: C.sub, padding: 4 }}>{d}</div>)}
      {cells.map((d, i) => {
        if (!d) return <div key={"e" + i} />;
        const key = toDateKey(d);
        const evs = eventsForDate(events, key);
        const cols = [...new Map(evs.map((ev) => { const c = eventColour(ev, members); return [c.deep, c]; })).values()].slice(0, 4);
        const isToday = key === todayKey, isSel = key === selected;
        return (
          <button key={key} onClick={() => onSelect(key)} aria-label={d.toDateString()}
            style={{ minHeight: 64, borderRadius: 14, border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 15, fontWeight: isToday ? 800 : 600, background: isSel ? C.lilac : isToday ? "#E8F1FD" : "#F7FAFE", color: C.ink, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6 }}>
            {d.getDate()}
            <span style={{ display: "flex", gap: 3, height: 7 }}>{cols.map((c) => <span key={c.deep} style={{ width: 7, height: 7, borderRadius: 4, background: c.deep }} />)}</span>
          </button>
        );
      })}
    </div>
  );
}

const HOUR_PX = 52;
export function DayView({ dateKey, events, members, onPick, nowMinutes }) {
  const day = eventsForDate(events, dateKey);
  const allDay = day.filter((e) => !e.time);
  const laid = layoutDay(day);
  const startH = Math.min(6, ...laid.map((x) => Math.floor(x.start / 60)));
  const endH = Math.max(22, ...laid.map((x) => Math.ceil(x.end / 60)));
  const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
  const y = (min) => ((min - startH * 60) / 60) * HOUR_PX;
  const scrollRef = useRef(null);
  const focusMin = nowMinutes != null ? nowMinutes - 60 : laid.length ? laid[0].start - 30 : 8 * 60;
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = Math.max(0, y(focusMin));
  }, [dateKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      {allDay.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: C.sub, alignSelf: "center" }}>ALL DAY</span>
          {allDay.map((ev) => <button key={ev.id} onClick={() => onPick(ev)} style={{ border: "none", background: "none", padding: 0, cursor: "pointer", maxWidth: 260 }}><EventChip ev={ev} members={members} /></button>)}
        </div>
      )}
      <div ref={scrollRef} style={{ maxHeight: 9 * HOUR_PX, overflowY: "auto", paddingTop: 10, borderRadius: 12 }} data-testid="day-scroll">
      <div style={{ position: "relative", height: hours.length * HOUR_PX, marginLeft: 52 }} data-testid="day-timeline">
        {hours.map((h) => (
          <div key={h} style={{ position: "absolute", left: -52, right: 0, top: y(h * 60), borderTop: `1px solid ${C.line}` }}>
            <span style={{ position: "absolute", left: 0, top: -9, fontSize: 11.5, fontWeight: 700, color: C.sub, width: 44, textAlign: "right", background: C.card }}>{String(h).padStart(2, "0")}:00</span>
          </div>
        ))}
        {nowMinutes != null && nowMinutes >= startH * 60 && nowMinutes <= endH * 60 && (
          <div style={{ position: "absolute", left: -6, right: 0, top: y(nowMinutes), borderTop: `2px solid ${C.blushDeep}`, zIndex: 2 }}>
            <span style={{ position: "absolute", left: -2, top: -5, width: 8, height: 8, borderRadius: 4, background: C.blushDeep }} />
          </div>
        )}
        {laid.map(({ ev, start, end, col, cols }) => {
          const c = eventColour(ev, members);
          const people = eventPeople(ev, members);
          return (
            <button key={ev.id} onClick={() => onPick(ev)}
              style={{
                position: "absolute", top: y(start) + 1, height: Math.max(22, y(end) - y(start) - 2),
                left: `calc(${(col / cols) * 100}% + 4px)`, width: `calc(${100 / cols}% - 8px)`,
                background: c.tint, border: "none", borderRadius: 12,
                textAlign: "left", padding: "4px 8px", cursor: "pointer", fontFamily: "inherit", overflow: "hidden", zIndex: 1,
              }}>
              {y(end) - y(start) < 40 ? (
                <div style={{ fontSize: 12.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", lineHeight: "16px" }}>
                  <b style={{ color: C.ink }}>{ev.title}</b> <span style={{ fontWeight: 700, color: c.deep }}>{formatTimeRange(ev)}</span>
                </div>
              ) : (
                <>
                  <div style={{ fontWeight: 800, fontSize: 13.5, color: C.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ev.title}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: c.deep }}>{formatTimeRange(ev)}{people.length ? " · " + people.map((m) => m.name).join(", ") : " · Family"}</div>
                </>
              )}
            </button>
          );
        })}
      </div>
      </div>
      {day.length === 0 && <div style={{ color: C.sub, fontSize: 14, marginTop: 10 }}>Nothing on this day.</div>}
    </div>
  );
}

export function minutesNow(now) {
  return toMinutes(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
}
