// Home Hub — src/modules/meals/CookTimes.jsx (1.36.0)
// When to start cooking and what time it's ready by — on Home, on the week plan, and in Settings.
import { C } from "../../ui/theme.js";
import { DEFAULT_TIMES, TIMED_SLOTS, cookingNow, suggestReadyBy, timeText, toMin } from "../../core/mealTimes.js";

const chip = (bg, fg) => ({ display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, padding: "5px 12px", background: bg, color: fg, fontSize: 13.5, fontWeight: 700 });
const linkBtn = { border: "none", background: "transparent", color: C.blueDeep, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", minHeight: 36, padding: "4px 6px" };

// One meal's times on Home: start / ready, early steps, and a calendar suggestion.
export function CookTimes({ item, now, usual, events, dateKey, eventsForDate, onReady }) {
  if (!item || !item.ready) return null;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const state = cookingNow(item, nowMin);
  if (state === "past") return null;
  const sugg = onReady ? suggestReadyBy(events, dateKey, item.slot, item.ready, eventsForDate) : null;
  const changed = usual && item.ready !== usual;
  const left = toMin(item.ready) - nowMin;
  return (
    <div data-testid={`cook-times-${item.slot}`} style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        {item.start && state === "later" && <span style={chip("#FFF1E5", C.peachDeep)}>🍳 Start {timeText(item.start)}</span>}
        {state === "start" && <span style={chip(C.peachDeep, "#fff")}>🍳 Time to start cooking</span>}
        {state === "late" && <span style={chip("#FFE2E9", C.blushDeep)}>🍳 Start now — {left} min left, it takes {item.minutes}</span>}
        <span style={chip("#EEF5FE", C.blueDeep)}>⏰ Ready {timeText(item.ready)}</span>
        {changed && onReady && <button style={linkBtn} onClick={() => onReady(null)}>Back to {timeText(usual)}</button>}
      </div>
      {(item.ahead || []).filter((a) => !a.overnight && a.start && toMin(a.start) > nowMin - 60).map((a) => (
        <div key={a.what} style={{ fontSize: 13, color: C.ink }}>🥣 {a.what} — <b>by {timeText(a.start)}</b></div>
      ))}
      {sugg && (
        <div data-testid="cook-suggest" style={{ fontSize: 13, color: C.ink, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          📅 {sugg.because} — eat at {timeText(sugg.time)}?
          <button style={linkBtn} onClick={() => onReady(sugg.time)}>Use {timeText(sugg.time)}</button>
        </div>
      )}
    </div>
  );
}

// "Ready by" on a meal in the week plan, for that meal's next date.
export function ReadyByRow({ slot, ready, usual, start, minutes, onReady, label }) {
  if (!TIMED_SLOTS.includes(slot)) return null;
  const field = { border: `1.5px solid ${C.line}`, borderRadius: 12, padding: "6px 10px", fontSize: 15, fontFamily: "inherit", color: C.ink, minHeight: 40, background: "#fff" };
  return (
    <div data-testid="ready-by" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "#F3F8FE", borderRadius: 16, padding: "10px 14px", marginBottom: 14 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700, color: C.ink }}>
        ⏰ Ready by
        <input type="time" aria-label={`Ready by (${label})`} value={ready} onChange={(e) => e.target.value && onReady(e.target.value)} style={field} />
      </label>
      <span style={{ fontSize: 14, color: C.ink }}>{start ? <>🍳 Start cooking <b>{timeText(start)}</b> ({minutes} min)</> : "Pick a saved recipe to see when to start."}</span>
      {ready !== usual && <button onClick={() => onReady(null)} style={{ border: "none", background: "transparent", color: C.blueDeep, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit" }}>Back to usual ({timeText(usual)})</button>}
      <span style={{ fontSize: 12.5, color: C.sub, width: "100%" }}>{label} only. The usual times are in Settings → Meal times.</span>
    </div>
  );
}

// Settings: the family's usual meal times.
export function MealTimesSetting({ settings, update, SettingRow, inputS }) {
  const t = { ...DEFAULT_TIMES, ...((settings && settings.mealTimes) || {}) };
  return (
    <SettingRow label="Meal times" hint="When each meal is usually ready. Home Hub works out when to start cooking from each recipe's time, and reminds you on the hub.">
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {TIMED_SLOTS.map((s) => (
          <label key={s} style={{ display: "flex", flexDirection: "column", fontSize: 12.5, fontWeight: 700, color: C.sub, gap: 2 }}>
            {s}
            <input type="time" aria-label={`${s} ready by`} value={t[s]} onChange={(e) => e.target.value && update({ mealTimes: { ...t, [s]: e.target.value } })} style={inputS} />
          </label>
        ))}
      </div>
    </SettingRow>
  );
}
