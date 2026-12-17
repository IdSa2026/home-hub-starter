// Home Hub — src/modules/Solar.jsx
// The off-grid solar system at a glance: battery, where the power is coming from and going,
// whether it's a good time for big appliances, generator reminders, and 24 h / 7 day charts.
import { useEffect } from "react";
import { applianceAdvice, formatHours, formatWatts as fmtW, solarSettings, timeLeft } from "../core/solar.js";
import { Card, SectionTitle } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";
import { ChartKey, EnergyBars, SocChart } from "./solar/Charts.jsx";
import { EcoflowCard } from "./solar/EcoflowCard.jsx";

const ago = (ms) => { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? "just now" : m === 1 ? "1 min ago" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
const ADVICE = {
  go: { tint: C.mint, deep: C.mintDeep, icon: "✓" },
  maybe: { tint: C.butter, deep: C.butterDeep, icon: "½" },
  wait: { tint: C.blush, deep: C.blushDeep, icon: "✋" },
  unknown: { tint: "#E8EFF8", deep: C.sub, icon: "?" },
};

function BatteryRing({ soc, colour, size = 170 }) {
  const r = size / 2 - 12, c = 2 * Math.PI * r, f = Math.max(0, Math.min(100, soc || 0)) / 100;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E6EDF6" strokeWidth="16" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth="16" strokeLinecap="round"
        strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: "stroke-dasharray 0.6s ease" }} />
    </svg>
  );
}

function Node({ icon, label, value, sub, active, tint }) {
  return (
    <div style={{ background: active ? tint : "#F6F9FD", borderRadius: 20, padding: "12px 14px", textAlign: "center", minWidth: 0, transition: "background 0.3s" }}>
      <div style={{ fontSize: 26 }} aria-hidden="true">{icon}</div>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: C.sub, textTransform: "uppercase", letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 900, color: C.ink, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub && <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 700 }}>{sub}</div>}
    </div>
  );
}

function Arrow({ on, dir = "right", colour }) {
  const rot = { right: 0, down: 90, left: 180, up: 270 }[dir];
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", opacity: on ? 1 : 0.18, transform: `rotate(${rot}deg)`, fontSize: 26, color: colour, fontWeight: 900 }} aria-hidden="true">
      <span style={{ animation: on ? "flow 1.2s linear infinite" : "none" }}>➜</span>
    </div>
  );
}

export function SolarModule({ solar, settings, portrait, goSettings, canSettings, online }) {
  const cfg = solarSettings({ solar: settings }); // `settings` here is settings.solar
  const { live, history, loadHistory, refresh } = solar;
  useEffect(() => { loadHistory(); refresh(); }, [loadHistory, refresh]);

  if (!live) return <div style={{ color: C.sub, padding: 20 }}>Loading the solar system…</div>;
  if (live.configured && !live.ok && !live.state) {
    return (
      <Card>
        <SectionTitle tint={C.blush}>Can't read the solar system</SectionTitle>
        <div style={{ fontSize: 15, color: C.ink }}>{live.message || "Something went wrong reading VRM."}</div>
        <div style={{ fontSize: 13.5, color: C.sub, marginTop: 8 }}>A parent can run <b>Settings → Solar → Test connection</b> to see which step isn't working.</div>
      </Card>
    );
  }
  const s = live.state;
  const left = timeLeft(s, cfg);
  const advice = applianceAdvice(s, cfg, new Date().getHours());
  const a = ADVICE[advice.level];
  const low = s.soc !== null && s.soc <= cfg.startGenAt;
  const ringColour = low ? C.blushDeep : s.soc < cfg.startGenAt + 20 ? C.butterDeep : C.mintDeep;
  const charging = (s.batteryW ?? 0) > 50, draining = (s.batteryW ?? 0) < -50;
  const banner = live.alert === "low" || (low && !s.genOn) ? "start" : s.genOn && s.soc >= cfg.stopGenAt ? "stop" : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{"@keyframes flow { 0% { transform: translateX(-6px); opacity: .35 } 50% { opacity: 1 } 100% { transform: translateX(6px); opacity: .35 } }"}</style>
      {(live.sample || live.notConnected) && (
        <div style={{ background: "#F1F6FC", borderRadius: 16, padding: "10px 14px", fontSize: 13.5, color: C.sub, fontWeight: 700 }} data-testid="solar-sample">
          Sample figures — {live.notConnected ? "VRM isn't connected yet (see DEPLOY.md, solar step)." : "they go live when Home Hub is online and connected to your Victron system."}
        </div>
      )}
      {banner && (
        <div style={{ background: banner === "start" ? C.blush : C.mint, color: banner === "start" ? C.blushDeep : C.mintDeep, borderRadius: 20, padding: "16px 20px", fontWeight: 900, fontSize: 20 }} data-testid="generator-banner">
          {banner === "start" ? `🔋 Battery ${Math.round(s.soc)}% — start the generator` : `✓ Battery ${Math.round(s.soc)}% — the generator can go off`}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: portrait ? "1fr" : "minmax(280px, 0.9fr) 1.4fr", gap: 16 }}>
        <Card style={{ display: "flex", alignItems: "center", gap: 18, flexWrap: "wrap", justifyContent: "center" }}>
          <div style={{ position: "relative", width: 170, height: 170 }}>
            <BatteryRing soc={s.soc} colour={ringColour} />
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
              <div style={{ fontSize: 44, fontWeight: 900, color: C.ink, fontVariantNumeric: "tabular-nums", lineHeight: 1 }} data-testid="solar-soc">{s.soc === null ? "—" : `${Math.round(s.soc)}%`}</div>
              <div style={{ fontSize: 13, fontWeight: 800, color: C.sub, marginTop: 4 }}>battery</div>
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 20, fontWeight: 900, color: charging ? C.mintDeep : draining ? C.ink : C.sub }}>
              {charging ? `Charging ${fmtW(s.batteryW)}` : draining ? `Using ${fmtW(-s.batteryW)}` : s.soc >= 99 ? "Full" : "Holding steady"}
            </div>
            {left && left.hours !== null && (
              <div style={{ fontSize: 15, color: C.ink, marginTop: 4 }}>
                {left.kind === "toGenerator" ? <>About <b>{formatHours(left.hours)}</b> until {cfg.startGenAt}% at this rate</> : <>Full in about <b>{formatHours(left.hours)}</b></>}
              </div>
            )}
            <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>
              {s.yieldTodayKWh !== null && <>Solar today: <b style={{ color: C.ink }}>{s.yieldTodayKWh} kWh</b><br /></>}
              {cfg.capacityKWh} kWh battery{s.chargeState ? ` · charger: ${s.chargeState}` : ""}
            </div>
          </div>
        </Card>

        <Card>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 40px 1fr 40px 1fr", alignItems: "center", gap: 6 }}>
            <Node icon="☀" label="Solar" value={fmtW(s.solarW)} active={(s.solarW || 0) > 50} tint="#FFF0C2" />
            <Arrow on={(s.solarW || 0) > 50} colour="#E0A526" />
            <Node icon="🔋" label="Battery" value={s.soc === null ? "—" : `${Math.round(s.soc)}%`} sub={charging ? "charging" : draining ? "supplying" : ""} active tint={C.mint} />
            <Arrow on={s.genOn} dir="left" colour={C.peachDeep} />
            <Node icon="⚡" label="Generator" value={s.genOn ? fmtW(s.genW) : "Off"} active={s.genOn} tint={C.peach} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 40px 1fr 40px 1fr", gap: 6 }}>
            <div /><Arrow on={(s.loadW || 0) > 20} dir="down" colour={C.lilacDeep} /><div /><div /><div />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
            <div />
            <Node icon="🏠" label="House" value={fmtW(s.loadW)} active={(s.loadW || 0) > 20} tint={C.lilac} />
            <div />
          </div>
        </Card>
      </div>

      <div style={{ background: a.tint, borderRadius: 22, padding: "16px 20px", display: "flex", gap: 14, alignItems: "center" }} data-testid="appliance-advice" data-level={advice.level}>
        <div style={{ width: 46, height: 46, borderRadius: 23, background: "#FFFFFFAA", color: a.deep, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 900, flexShrink: 0 }} aria-hidden="true">{a.icon}</div>
        <div>
          <div style={{ fontSize: 19, fontWeight: 900, color: a.deep }}>{advice.title}</div>
          <div style={{ fontSize: 14.5, color: C.ink }}>{advice.detail}</div>
        </div>
      </div>

      <EcoflowCard online={online} />

      <div style={{ display: "grid", gridTemplateColumns: portrait ? "1fr" : "1fr 1fr", gap: 16 }}>
        <Card>
          <SectionTitle tint={C.mint}>Battery, last 24 hours</SectionTitle>
          <SocChart series={history && history.soc24h} startGenAt={cfg.startGenAt} width={portrait ? 340 : 600} />
        </Card>
        <Card>
          <SectionTitle tint="#FFF0C2">Last 7 days</SectionTitle>
          <EnergyBars days={history && history.days} width={portrait ? 340 : 600} />
          <ChartKey />
        </Card>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", fontSize: 13, color: C.sub, fontWeight: 700 }}>
        <span>{s.updatedAt ? `Updated ${ago(s.updatedAt)}` : ""}{live.site && live.site.name && !live.sample ? ` · ${live.site.name} (VRM)` : ""}{s.stale && !live.sample ? " · data is old — check the Cerbo GX is online" : ""}</span>
        {canSettings && <button onClick={goSettings} style={{ border: "none", background: "transparent", color: C.lilacDeep, fontWeight: 800, cursor: "pointer", fontFamily: "inherit", fontSize: 13 }}>Solar settings →</button>}
      </div>
    </div>
  );
}
