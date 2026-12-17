// Home Hub — src/modules/Timers.jsx
// One screen of the app.
import { newId } from "../core/ids.js";
import { useState } from "react";
import { formatClock } from "../core/dates.js";
import { normalizePresets, presetLength, removePreset, upsertPreset } from "../core/timers.js";
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";

/* ================= TIMERS ================= */
export const TIMER_PRESETS = [
  { label: "Soft eggs", mins: 6 }, { label: "Pasta", mins: 10 },
  { label: "Rice", mins: 12 }, { label: "Roast check", mins: 30 },
];

export function TimersModule({ timers, setTimers, presets, setPresets, alarmingId, onDismissAlarm }) {
  const [mins, setMins] = useState(5);
  const [secs, setSecs] = useState(0);
  const [name, setName] = useState("");

  const start = () => {
    const total = mins * 60 + secs;
    if (total <= 0) return;
    const label = name.trim();
    if (label) setPresets((p) => upsertPreset(p, label, total));
    setTimers((p) => [...p, {
      id: newId("t"),
      label: label || "Timer", total, remaining: total, running: true,
    }]);
    setName("");
  };
  const startPreset = (label, m) => {
    setTimers((p) => [...p, {
      id: newId("t"),
      label, total: m * 60, remaining: m * 60, running: true,
    }]);
  };
  const bump = (field, delta) => {
    if (field === "m") setMins((v) => Math.max(0, Math.min(180, v + delta)));
    else setSecs((v) => Math.max(0, Math.min(59, v + delta)));
  };

  // The most relevant timer to show big: the alarming one, else the running one closest to done.
  const featured = timers.find((t) => t.id === alarmingId)
    || [...timers].filter((t) => t.running).sort((a, b) => a.remaining - b.remaining)[0]
    || timers[0];

  const numBtn = { width: 44, height: 44, minHeight: 44, borderRadius: 12, padding: 0, fontSize: 22 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* BIG display */}
      <Card style={{ textAlign: "center", padding: "30px 22px" }}>
        {featured ? (
          <div>
            <div style={{ fontSize: 18, fontWeight: 800, color: featured.id === alarmingId ? C.blushDeep : C.butterDeep, marginBottom: 6 }}>
              {featured.label}{featured.id === alarmingId ? " — time's up!" : featured.running ? "" : " (paused)"}
            </div>
            <div style={{
              fontSize: "clamp(64px, 16vw, 150px)", fontWeight: 800, lineHeight: 1,
              color: featured.id === alarmingId ? C.blushDeep : C.ink, fontVariantNumeric: "tabular-nums",
              letterSpacing: 2,
            }}>
              {formatClock(featured.remaining)}
            </div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 18, flexWrap: "wrap" }}>
              {featured.id === alarmingId ? (
                <BigButton tint={C.blush} deep={C.blushDeep} style={{ minWidth: 140 }} onClick={() => onDismissAlarm(featured.id)}>Stop alarm</BigButton>
              ) : (
                <>
                  <BigButton tint={C.butter} deep={C.butterDeep} style={{ minWidth: 120 }}
                    onClick={() => setTimers((p) => p.map((x) => x.id === featured.id ? { ...x, running: !x.running } : x))}>
                    {featured.running ? "Pause" : "Resume"}
                  </BigButton>
                  <BigButton tint="#F1F6FC" style={{ minWidth: 100 }}
                    onClick={() => setTimers((p) => p.filter((x) => x.id !== featured.id))}>Stop</BigButton>
                </>
              )}
            </div>
          </div>
        ) : (
          <div style={{ color: C.sub, fontSize: 17, padding: "20px 0" }}>No timer running. Set one below and press Start.</div>
        )}
      </Card>

      {/* setup */}
      <Card>
        <SectionTitle tint={C.butter}>New timer</SectionTitle>
        <div style={{ display: "flex", gap: 24, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.sub, marginBottom: 6 }}>MINUTES</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BigButton tint={C.butter} deep={C.butterDeep} style={numBtn} onClick={() => bump("m", -1)}>−</BigButton>
              <input value={mins} inputMode="numeric" onChange={(e) => setMins(Math.max(0, Math.min(180, parseInt(e.target.value.replace(/\D/g, "")) || 0)))}
                style={{ width: 72, textAlign: "center", fontSize: 28, fontWeight: 800, borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "6px 4px", fontFamily: "inherit" }} />
              <BigButton tint={C.butter} deep={C.butterDeep} style={numBtn} onClick={() => bump("m", 1)}>＋</BigButton>
            </div>
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, color: C.sub, paddingBottom: 8 }}>:</div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.sub, marginBottom: 6 }}>SECONDS</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BigButton tint={C.butter} deep={C.butterDeep} style={numBtn} onClick={() => bump("s", -5)}>−</BigButton>
              <input value={secs} inputMode="numeric" onChange={(e) => setSecs(Math.max(0, Math.min(59, parseInt(e.target.value.replace(/\D/g, "")) || 0)))}
                style={{ width: 72, textAlign: "center", fontSize: 28, fontWeight: 800, borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "6px 4px", fontFamily: "inherit" }} />
              <BigButton tint={C.butter} deep={C.butterDeep} style={numBtn} onClick={() => bump("s", 5)}>＋</BigButton>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.sub, marginBottom: 6 }}>NAME (OPTIONAL — SAVED FOR REUSE)</div>
            <input value={name} placeholder="e.g. Bread proof" onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && start()}
              style={{ width: "100%", borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "12px 14px", fontFamily: "inherit", fontSize: 15 }} />
          </div>
          <BigButton tint={C.butterDeep} deep="#fff" style={{ minWidth: 120, minHeight: 52 }} onClick={start}>Start</BigButton>
        </div>

        <div style={{ marginTop: 20 }}>
          <div style={{ fontSize: 12, fontWeight: 800, color: C.sub, marginBottom: 8 }}>QUICK START</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {TIMER_PRESETS.map((p) => (
              <BigButton key={p.label} tint={C.butter} deep={C.butterDeep} style={{ minHeight: 44, padding: "8px 16px" }} onClick={() => startPreset(p.label, p.mins)}>
                {p.label} · {p.mins}m
              </BigButton>
            ))}
            {normalizePresets(presets).map((p) => (
              <span key={p.id} style={{ display: "inline-flex", alignItems: "center", background: "#FFF8E1", borderRadius: 18 }}>
                <BigButton tint="transparent" deep={C.butterDeep} style={{ minHeight: 44, padding: "8px 6px 8px 16px" }}
                  onClick={() => (p.seconds ? startPreset(p.label, p.seconds / 60) : setName(p.label))}>
                  ↺ {p.label}{p.seconds ? ` · ${presetLength(p.seconds)}` : ""}
                </BigButton>
                <button aria-label={`Forget the ${p.label} timer`} onClick={() => setPresets((list) => removePreset(list, p.id))}
                  style={{ border: "none", background: "transparent", color: C.sub, fontSize: 15, cursor: "pointer", padding: "8px 12px 8px 4px", minHeight: 44 }}>✕</button>
              </span>
            ))}
          </div>
        </div>
      </Card>

      {/* all running timers */}
      {timers.length > 1 && (
        <Card>
          <SectionTitle tint={C.butter}>All timers</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12 }}>
            {timers.map((t) => {
              const done = t.remaining <= 0;
              const pct = t.total ? (t.remaining / t.total) * 100 : 0;
              return (
                <div key={t.id} style={{ borderRadius: 18, padding: 16, background: done ? C.blush : "#FFF8E1", border: `1px solid ${C.line}` }}>
                  <div style={{ fontWeight: 800, color: C.ink, marginBottom: 4 }}>{t.label}</div>
                  <div style={{ fontSize: 30, fontWeight: 800, color: done ? C.blushDeep : C.butterDeep, fontVariantNumeric: "tabular-nums" }}>
                    {done ? "Done!" : formatClock(t.remaining)}
                  </div>
                  <div style={{ height: 6, borderRadius: 3, background: "#EFE7CF", margin: "8px 0" }}>
                    <div style={{ height: 6, borderRadius: 3, width: `${pct}%`, background: C.butterDeep }} />
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    {done ? (
                      <BigButton tint={C.blush} deep={C.blushDeep} style={{ minHeight: 38, padding: "6px 12px", fontSize: 14 }} onClick={() => onDismissAlarm(t.id)}>Dismiss</BigButton>
                    ) : (
                      <BigButton tint={C.butter} deep={C.butterDeep} style={{ minHeight: 38, padding: "6px 12px", fontSize: 14 }}
                        onClick={() => setTimers((p) => p.map((x) => x.id === t.id ? { ...x, running: !x.running } : x))}>
                        {t.running ? "Pause" : "Resume"}
                      </BigButton>
                    )}
                    <BigButton tint="#F1F6FC" style={{ minHeight: 38, padding: "6px 12px", fontSize: 14 }} onClick={() => setTimers((p) => p.filter((x) => x.id !== t.id))}>Stop</BigButton>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
