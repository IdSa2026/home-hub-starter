// Home Hub — src/modules/settings/IntegrationCards.jsx
// Settings for the Solar page (levels, battery size, connection test), the Smart home page
// (connect Philips Hue), and alerts on this phone/tablet.
import { useEffect, useState } from "react";
import { SOLAR_DEFAULTS, solarSettings } from "../../core/solar.js";
import { alertStatus, alertsSupported, isIOS, isStandalone, setAlerts, testAlert } from "../../lib/alerts.js";
import { ecoflowApi, hueApi, solarApi } from "../../lib/integrations.js";
import { BigButton, Card, SectionTitle, SettingRow } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : d; };

// A connection test's result: one line per step, ✓ or ✗, in plain words.
function StepList({ steps, testid }) {
  return (
    <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }} data-testid={testid}>
      {steps.map((s) => (
        <div key={s.name} style={{ display: "flex", gap: 10, fontSize: 14.5, flexWrap: "wrap" }}>
          <span style={{ color: s.ok ? C.mintDeep : C.blushDeep, fontWeight: 900, width: 18 }}>{s.ok ? "✓" : "✗"}</span>
          <span style={{ fontWeight: 800, minWidth: 150 }}>{s.name}</span>
          <span style={{ color: C.sub, minWidth: 0, overflowWrap: "anywhere" }}>{s.detail}</span>
        </div>
      ))}
    </div>
  );
}

export function SolarSettingsCard({ settings, setSettings, online, notify, inputS }) {
  const cfg = solarSettings(settings);
  const [steps, setSteps] = useState(null);
  const [testing, setTesting] = useState(false);
  const [efSteps, setEfSteps] = useState(null);
  const [efTesting, setEfTesting] = useState(false);
  const runEfTest = async () => {
    setEfTesting(true); setEfSteps(null);
    try { setEfSteps((await ecoflowApi.test()).steps); } catch (e) { notify(e.message, C.blush); }
    setEfTesting(false);
  };
  const set = (patch) => setSettings((x) => ({ ...x, solar: { ...solarSettings(x), ...patch } }));
  const numberField = (key, lo, hi, unit, label) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <input type="number" value={cfg[key]} min={lo} max={hi} aria-label={label}
        onChange={(e) => set({ [key]: clamp(e.target.value, lo, hi, SOLAR_DEFAULTS[key]) })}
        style={{ ...inputS, width: 84, textAlign: "center" }} />
      <span style={{ color: C.sub, fontWeight: 700 }}>{unit}</span>
    </span>
  );
  const runTest = async () => {
    setTesting(true); setSteps(null);
    try { setSteps((await solarApi.test()).steps); } catch (e) { notify(e.message, C.blush); }
    setTesting(false);
  };
  return (
    <Card>
      <SectionTitle tint="#FFF0C2">Solar</SectionTitle>
      <SettingRow label="Battery size" hint="Usable capacity, for the time-left estimate">{numberField("capacityKWh", 1, 500, "kWh", "Battery size")}</SettingRow>
      <SettingRow label="Start the generator at" hint="Alert when the battery drops to this">{numberField("startGenAt", 5, 80, "%", "Start the generator at")}</SettingRow>
      <SettingRow label="Generator can go off at" hint="Alert while it's running and the battery reaches this">{numberField("stopGenAt", 50, 100, "%", "Generator can go off at")}</SettingRow>
      <SettingRow label="Big appliances need" hint="Battery level for a 'good time to run' green light">{numberField("runAppliancesAt", 30, 100, "%", "Big appliances need")}</SettingRow>
      <SettingRow label="Big appliances" hint="Named in the advice">
        <input value={cfg.appliances} onChange={(e) => set({ appliances: e.target.value.slice(0, 80) })} style={{ ...inputS, width: 280, maxWidth: "100%" }} aria-label="Big appliances" />
      </SettingRow>
      <SettingRow label="VRM installation ID" hint="Leave empty to find it automatically">
        <input value={cfg.siteId} placeholder="automatic" onChange={(e) => set({ siteId: e.target.value.replace(/\D/g, "").slice(0, 12) })} style={{ ...inputS, width: 140 }} aria-label="VRM installation ID" />
      </SettingRow>
      <SettingRow label="EcoFlow serial number" hint="Leave empty to find the DELTA Pro 3 automatically">
        <input value={cfg.ecoflowSn} placeholder="automatic" onChange={(e) => set({ ecoflowSn: e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 20) })} style={{ ...inputS, width: 200 }} aria-label="EcoFlow serial number" />
      </SettingRow>
      {online ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <BigButton tint="#FFF0C2" deep="#7A5600" onClick={runTest}>{testing ? "Testing…" : "Test connection"}</BigButton>
            <BigButton tint="#E3F0E8" deep={C.mintDeep} onClick={runEfTest}>{efTesting ? "Testing…" : "Test EcoFlow connection"}</BigButton>
          </div>
          {efSteps && <StepList steps={efSteps} testid="ecoflow-test" />}
          {steps && <StepList steps={steps} testid="solar-test" />}
        </div>
      ) : (
        <div style={{ fontSize: 13.5, color: C.sub, marginTop: 10 }}>The Solar page shows sample figures here. It reads your Victron system and EcoFlow once Home Hub is online (DEPLOY.md, steps 12 and 12b).</div>
      )}
    </Card>
  );
}

export function SmartHomeCard({ online, notify }) {
  const [st, setSt] = useState(null);
  const refresh = () => solarApi.status().then((r) => setSt(r.hue)).catch(() => setSt({ error: true }));
  useEffect(() => { if (online) refresh(); }, [online]);
  const connect = async () => {
    try { const { url } = await hueApi.connect(); location.href = url; }
    catch (e) { notify(e.code === "hue_not_configured" ? "Philips Hue isn't set up online yet (DEPLOY.md, Hue step)" : e.message, C.blush); }
  };
  const disconnect = async () => {
    try { await hueApi.disconnect(); notify("Philips Hue disconnected", C.mint); refresh(); } catch (e) { notify(e.message, C.blush); }
  };
  return (
    <Card>
      <SectionTitle tint={C.butter}>Smart home</SectionTitle>
      {!online ? (
        <div style={{ fontSize: 13.5, color: C.sub }}>The Smart home page shows sample rooms here. Your Philips Hue lights appear once Home Hub is online and a parent connects Hue here.</div>
      ) : !st ? <div style={{ color: C.sub }}>Checking…</div> : st.connected ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ fontSize: 14.5 }}>✓ Philips Hue connected{st.connectedBy ? <span style={{ color: C.sub }}> by {st.connectedBy}</span> : null}</div>
          <BigButton tint="#F1F6FC" onClick={disconnect} style={{ minHeight: 42 }}>Disconnect</BigButton>
        </div>
      ) : (
        <div>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 10 }}>
            {st.configured ? "Sign in to Philips Hue once and allow Home Hub. Then everyone can switch lights from the Smart home page — at home or away."
              : "Philips Hue isn't set up online yet. Follow the Hue step in DEPLOY.md first, then come back here."}
          </div>
          {st.configured && <BigButton tint={C.butter} deep={C.butterDeep} onClick={connect}>Connect Philips Hue</BigButton>}
        </div>
      )}
      <div style={{ fontSize: 12.5, color: C.sub, marginTop: 10 }}>Google Home: planned for a later version.</div>
    </Card>
  );
}

export function AlertsCard({ online, notify }) {
  const [topics, setTopics] = useState(null);
  const [busy, setBusy] = useState(false);
  const supported = alertsSupported();
  useEffect(() => { if (online && supported) alertStatus().then(setTopics).catch(() => setTopics([])); }, [online, supported]);
  const on = (topics || []).includes("solar");
  const toggle = async () => {
    setBusy(true);
    try { const t = await setAlerts(on ? [] : ["solar"]); setTopics(t); notify(t.length ? "Generator alerts are on for this device" : "Alerts turned off for this device", C.mint); }
    catch (e) { notify(e.message, C.blush); }
    setBusy(false);
  };
  const test = async () => { try { await testAlert(); notify("Test alert sent — it should appear in a moment", C.mint); } catch (e) { notify(e.message, C.blush); } };
  return (
    <Card>
      <SectionTitle tint={C.blush}>Alerts on this device</SectionTitle>
      {!online ? (
        <div style={{ fontSize: 13.5, color: C.sub }}>Phone and tablet alerts work once Home Hub is online.</div>
      ) : !supported ? (
        <div style={{ fontSize: 13.5, color: C.sub }}>This browser can't receive alerts. On iPhone, add Home Hub to the Home Screen and open it from there.</div>
      ) : (
        <>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 10 }}>
            Get a notification on this device when the battery reaches the generator level, and when the generator can go off.
            {isIOS() && !isStandalone() ? " On iPhone: first add Home Hub to the Home Screen (Share → Add to Home Screen) and open it from there." : ""}
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <BigButton tint={on ? C.mint : C.blush} deep={on ? C.mintDeep : C.blushDeep} onClick={() => !busy && topics !== null && toggle()}>
              {topics === null ? "Checking…" : busy ? "One moment…" : on ? "✓ Generator alerts on — turn off" : "Turn on generator alerts"}
            </BigButton>
            {on && <BigButton tint="#F1F6FC" onClick={test}>Send a test alert</BigButton>}
          </div>
        </>
      )}
    </Card>
  );
}
