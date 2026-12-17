// Home Hub — src/modules/tasks/NotDone.jsx (1.35.0)
// "Not done" on a task: pick when it will get done instead — later today, tomorrow or another day, with an
// optional time. It moves for that one person, that one day (core/chores.js moveChore).
import { useState } from "react";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { addDaysKey } from "../../core/dates.js";

export const dayLabel = (key, todayKey) => {
  if (key === todayKey) return "today";
  if (key === addDaysKey(todayKey, 1)) return "tomorrow";
  return new Date(key + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};
export const timeLabel = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ""));
  if (!m) return "";
  const h = Number(m[1]), ampm = h < 12 ? "am" : "pm";
  return `${((h + 11) % 12) + 1}:${m[2]} ${ampm}`;
};
const laterToday = (now) => { const h = Math.min(21, now.getHours() + 2); return `${String(h).padStart(2, "0")}:00`; };

export function NotDoneSheet({ task, member, todayKey, now, onMove, onClose }) {
  const [when, setWhen] = useState("tomorrow");          // "today" | "tomorrow" | "day"
  const [day, setDay] = useState(addDaysKey(todayKey, 2));
  const [time, setTime] = useState("");
  const to = when === "today" ? todayKey : when === "tomorrow" ? addDaysKey(todayKey, 1) : day;
  const t = when === "today" ? time || laterToday(now || new Date()) : time;
  const ok = !!to && to >= todayKey;
  const chip = (id, label) => (
    <button type="button" onClick={() => setWhen(id)} aria-pressed={when === id}
      style={{ border: "none", borderRadius: 999, padding: "10px 16px", minHeight: 44, fontFamily: "inherit", fontWeight: 700, fontSize: 15, cursor: "pointer",
        background: when === id ? C.blue : "#EEF5FE", color: when === id ? "#fff" : C.ink }}>{label}</button>
  );
  const field = { border: `1.5px solid ${C.line}`, borderRadius: 12, padding: "8px 10px", fontSize: 16, fontFamily: "inherit", color: C.ink, minHeight: 44, background: "#fff" };
  return (
    <div role="dialog" aria-label="Not done" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 140, background: "rgba(62,58,82,0.35)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <form onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); if (ok) onMove({ to, time: t }); }}
        style={{ background: C.card, borderRadius: 26, padding: 22, width: "min(460px, 100%)", boxShadow: "0 20px 60px rgba(62,58,82,0.25)" }}>
        <div style={{ fontWeight: 800, fontSize: 20, color: C.ink }}>Not done — when instead?</div>
        <div style={{ fontSize: 14, color: C.sub, margin: "4px 0 14px" }}>{task.emoji} {task.title} · {member.name}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{chip("today", "Later today")}{chip("tomorrow", "Tomorrow")}{chip("day", "Another day")}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 14 }}>
          {when === "day" && <input type="date" aria-label="Day" min={todayKey} value={day} onChange={(e) => setDay(e.target.value)} style={field} />}
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: C.ink, fontWeight: 600 }}>
            By
            <input type="time" aria-label="Time" value={when === "today" ? t : time} onChange={(e) => setTime(e.target.value)} style={field} />
          </label>
          {when !== "today" && !time && <span style={{ fontSize: 13, color: C.sub }}>any time</span>}
        </div>
        <div style={{ fontSize: 14, color: C.ink, marginTop: 12 }} data-testid="not-done-summary">
          Moves to <b>{dayLabel(to, todayKey)}</b>{t ? <> by <b>{timeLabel(t)}</b></> : ""} for {member.name}.
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
          <BigButton style={{ opacity: ok ? 1 : 0.5 }}>Move it</BigButton>{/* a button in a form submits */}
          <button type="button" onClick={onClose} style={{ border: "none", borderRadius: 999, padding: "14px 22px", fontSize: 15.5, fontWeight: 600, background: "#F1F6FC", color: C.ink, fontFamily: "inherit", cursor: "pointer" }}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
