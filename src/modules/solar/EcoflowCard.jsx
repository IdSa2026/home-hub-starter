// Home Hub — src/modules/solar/EcoflowCard.jsx
// The EcoFlow DELTA Pro 3 on the Solar page: battery %, charging or using, time left, and energy in/out
// per day for the last 7 days (logged by Home Hub every 5 minutes — EcoFlow keeps no history for us).
import { useCallback, useEffect, useState } from "react";
import { formatHours, formatWatts as fmtW } from "../../core/solar.js";
import { ecoflowApi, sampleEcoflow } from "../../lib/integrations.js";
import { Card, SectionTitle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

const IN = "#E0A526", OUT = "#1A63BF";

function DayBars({ days }) {
  const has = days && days.some((d) => d.inKWh !== null || d.outKWh !== null);
  if (!has) return <div style={{ color: C.sub, fontSize: 13.5, padding: "10px 0" }}>The 7-day chart fills in from the first day Home Hub is online.</div>;
  const max = Math.max(1, ...days.map((d) => Math.max(d.inKWh || 0, d.outKWh || 0)));
  const dayName = (key) => new Date(key + "T12:00:00").toLocaleDateString("en-AU", { weekday: "short" });
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`, gap: 6, alignItems: "end", height: 110, marginTop: 6 }} data-testid="ecoflow-days">
      {days.map((d) => (
        <div key={d.day} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, height: "100%", justifyContent: "flex-end" }}>
          <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 80 }}>
            <div title={`In ${d.inKWh ?? "—"} kWh`} style={{ width: 10, height: `${((d.inKWh || 0) / max) * 100}%`, minHeight: d.inKWh ? 3 : 0, background: IN, borderRadius: 4 }} />
            <div title={`Out ${d.outKWh ?? "—"} kWh`} style={{ width: 10, height: `${((d.outKWh || 0) / max) * 100}%`, minHeight: d.outKWh ? 3 : 0, background: OUT, borderRadius: 4 }} />
          </div>
          <span style={{ fontSize: 11.5, color: C.sub, fontWeight: 700 }}>{dayName(d.day)}</span>
        </div>
      ))}
    </div>
  );
}

export function EcoflowCard({ online }) {
  const [live, setLive] = useState(null);
  const load = useCallback(async () => {
    if (!online) { setLive(sampleEcoflow()); return; }
    try {
      const r = await ecoflowApi.live();
      setLive(r.configured ? r : { ...sampleEcoflow(), notConnected: true });
    } catch (e) { setLive((p) => ({ ...(p || {}), ok: false, message: e.message })); }
  }, [online]);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState !== "hidden") load(); }, 30_000);
    return () => clearInterval(t);
  }, [load]);

  if (!live) return null;
  const s = live.state;
  const name = (live.device && (live.device.product || live.device.name)) || "EcoFlow";
  const nickname = live.device && live.device.product && live.device.name !== live.device.product ? live.device.name : null; // what it's called in the EcoFlow app
  return (
    <div data-testid="ecoflow-card"><Card>
      <SectionTitle tint="#E3F0E8">EcoFlow {name.replace(/^EcoFlow\s*/i, "")}{nickname ? <span style={{ color: C.sub, fontWeight: 700 }}> · {nickname}</span> : null}</SectionTitle>
      {(live.sample || live.notConnected) && (
        <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 700, marginBottom: 8 }} data-testid="ecoflow-sample">
          Sample figures — {live.notConnected ? "EcoFlow isn't connected yet (DEPLOY.md, EcoFlow step)." : "live once Home Hub is online."}
        </div>
      )}
      {!s ? (
        <div style={{ fontSize: 14.5, color: C.blushDeep }}>{live.message || "Can't read the EcoFlow right now."}</div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
            <div style={{ fontSize: 40, fontWeight: 900, color: C.ink, fontVariantNumeric: "tabular-nums", lineHeight: 1 }} data-testid="ecoflow-soc">{s.soc === null ? "—" : `${Math.round(s.soc)}%`}</div>
            <div style={{ flex: 1, minWidth: 160 }}>
              <div style={{ height: 14, background: "#E6EDF6", borderRadius: 7, overflow: "hidden" }}>
                <div style={{ width: `${Math.max(0, Math.min(100, s.soc || 0))}%`, height: "100%", background: (s.soc ?? 0) <= 20 ? C.blushDeep : C.mintDeep, transition: "width .6s" }} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 800, marginTop: 6, color: s.charging ? C.mintDeep : C.ink }}>
                {s.charging ? `Charging ${fmtW(s.inW - s.outW)}` : s.draining ? `Using ${fmtW(s.outW - s.inW)}` : "Holding steady"}
                {s.hoursToEmpty ? <span style={{ color: C.sub, fontWeight: 700 }}> · empty in about {formatHours(s.hoursToEmpty)}</span> : null}
                {s.hoursToFull ? <span style={{ color: C.sub, fontWeight: 700 }}> · full in about {formatHours(s.hoursToFull)}</span> : null}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 13.5, color: C.sub, fontWeight: 700, margin: "10px 0 4px" }}>
            <span>In {fmtW(s.inW)}{s.solarW ? ` (solar ${fmtW(s.solarW)})` : ""}</span>
            <span>Out {fmtW(s.outW)}</span>
            {live.device && live.device.online === false && <span style={{ color: C.blushDeep }}>Offline — check its Wi-Fi in the EcoFlow app</span>}
          </div>
          <DayBars days={live.days} />
          <div style={{ display: "flex", gap: 14, fontSize: 12.5, color: C.sub, fontWeight: 700, marginTop: 6 }}>
            <span><span style={{ display: "inline-block", width: 9, height: 9, background: IN, borderRadius: 3, marginRight: 5 }} />In (kWh)</span>
            <span><span style={{ display: "inline-block", width: 9, height: 9, background: OUT, borderRadius: 3, marginRight: 5 }} />Out</span>
          </div>
        </>
      )}
    </Card></div>
  );
}
