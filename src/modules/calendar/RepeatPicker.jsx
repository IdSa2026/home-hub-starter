// Home Hub — src/modules/calendar/RepeatPicker.jsx
// v1.29.0 — "Repeats" in the event form: quick choices (every day, every weekday, weekly, fortnightly,
// monthly, yearly), or Custom (every N days/weeks/months/years, which days), and when it ends.
import { useState } from "react";
import { nextStarts, normalizeRepeat, presetOf, presetRepeat, repeatLabel } from "../../core/repeat.js";
import { C } from "../../ui/theme.js";

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const sel = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 15, background: "#fff", minWidth: 0 };
const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
const short = (k) => new Date(k + "T12:00:00Z").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");

export function RepeatPicker({ repeat, date, onChange }) {
  const r = normalizeRepeat(repeat, date);
  const [custom, setCustom] = useState(() => presetOf(r, date) === "custom");
  const choice = custom ? "custom" : presetOf(r, date);
  const d = new Date(date + "T12:00:00Z"), dow = d.getUTCDay();
  const set = (patch) => onChange(normalizeRepeat({ ...(r || { freq: "weekly", every: 1, days: [dow] }), ...patch }, date));
  const pick = (v) => {
    if (v === "custom") { setCustom(true); if (!r) onChange(normalizeRepeat({ freq: "weekly", every: 1, days: [dow] }, date)); return; }
    setCustom(false);
    onChange(v === "none" ? null : normalizeRepeat({ ...presetRepeat(v, date), ...(r && r.until ? { until: r.until } : {}) }, date));
  };
  const next = r ? nextStarts({ date, repeat: r }, date, 4) : [];
  const unit = { daily: "day", weekly: "week", monthly: "month", yearly: "year" };

  return (
    <div data-testid="repeat-picker" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: C.sub }}>Repeats
          <select aria-label="Repeats" value={choice} onChange={(e) => pick(e.target.value)} style={sel}>
            <option value="none">Doesn't repeat</option>
            <option value="daily">Every day</option>
            <option value="weekdays">Every weekday (Mon–Fri)</option>
            <option value="weekly">Every week on {DAY_FULL[dow]}</option>
            <option value="fortnightly">Every 2 weeks on {DAY_FULL[dow]}</option>
            <option value="monthly">Every month on the {ord(d.getUTCDate())}</option>
            <option value="yearly">Every year on {d.toLocaleDateString("en-AU", { day: "numeric", month: "long", timeZone: "UTC" })}</option>
            <option value="custom">Custom…</option>
          </select>
        </label>
        {r && (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: C.sub }}>Stops repeating
            <span style={{ display: "flex", gap: 6 }}>
              <select aria-label="Repeat ends" value={r.until ? "on" : "never"} style={{ ...sel, flex: r.until ? "0 0 auto" : 1 }}
                onChange={(e) => onChange(normalizeRepeat({ ...r, until: e.target.value === "on" ? new Date(Date.parse(date + "T12:00:00Z") + 90 * 86_400_000).toISOString().slice(0, 10) : undefined }, date))}>
                <option value="never">Never</option><option value="on">On…</option>
              </select>
              {r.until && <input type="date" aria-label="Repeat until" value={r.until} min={date} onChange={(e) => onChange(normalizeRepeat({ ...r, until: e.target.value || undefined }, date))} style={{ ...sel, flex: 1 }} />}
            </span>
          </label>
        )}
      </div>
      {r && custom && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 14, color: C.ink }}>
          Every
          <input type="number" min={1} max={30} aria-label="Repeat every" value={r.every} onChange={(e) => set({ every: Number(e.target.value) || 1 })} style={{ ...sel, width: 70 }} />
          <select aria-label="Repeat unit" value={r.freq} onChange={(e) => set({ freq: e.target.value, days: e.target.value === "weekly" ? r.days || [dow] : undefined })} style={sel}>
            {Object.entries(unit).map(([f, u]) => <option key={f} value={f}>{u}{r.every > 1 ? "s" : ""}</option>)}
          </select>
          {r.freq === "weekly" && (
            <span style={{ display: "flex", gap: 4 }} role="group" aria-label="On these days">
              {DAYS.map((l, i) => {
                const on = r.days.includes(i);
                return (
                  <button key={i} type="button" aria-label={DAY_FULL[i]} aria-pressed={on}
                    onClick={() => set({ days: on ? (r.days.length > 1 ? r.days.filter((x) => x !== i) : r.days) : [...r.days, i] })}
                    style={{ width: 36, height: 36, borderRadius: 18, border: "none", fontFamily: "inherit", fontWeight: 700, fontSize: 13, cursor: "pointer", background: on ? C.lilacDeep : "#fff", color: on ? "#fff" : C.ink }}>{l}</button>
                );
              })}
            </span>
          )}
        </div>
      )}
      {r && <div data-testid="repeat-summary" style={{ fontSize: 12.5, color: C.lilacDeep, fontWeight: 600 }}>🔁 {repeatLabel(r, date)}{next.length > 1 ? ` — next: ${next.slice(1).map(short).join(", ")}` : ""}</div>}
    </div>
  );
}
