// Home Hub — src/modules/SmartHome.jsx
// Philips Hue lights: a big tile per room (tap = on/off), a dimmer, scenes, each light on its own,
// and one "All off" button. Everyone can use it. Taps show straight away; the bridge confirms after.
import { useCallback, useEffect, useRef, useState } from "react";
import { applyLocally } from "../core/hue.js";
import { hueApi, sampleHue } from "../lib/integrations.js";
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C, SHADOW } from "../ui/theme.js";

const ON = { tint: "#FFF0C2", deep: C.blue };

function Dimmer({ value, disabled, onChange, label }) {
  const [v, setV] = useState(value);
  const timer = useRef(null);
  useEffect(() => { setV(value); }, [value]);
  const change = (n) => {
    setV(n);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(n), 250); // send once the finger settles
  };
  return (
    <input type="range" min="1" max="100" value={v || 1} disabled={disabled} aria-label={label}
      onChange={(e) => change(Number(e.target.value))} onClick={(e) => e.stopPropagation()}
      style={{ width: "100%", accentColor: ON.deep, height: 28, cursor: disabled ? "default" : "pointer" }} />
  );
}

function LightRow({ light, send }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px dashed ${C.line}` }}>
      <button onClick={() => send({ kind: "light", id: light.id, on: !light.on })} disabled={!light.reachable}
        aria-label={`${light.name} ${light.on ? "on" : "off"}`}
        style={{ width: 44, height: 44, borderRadius: 22, border: "none", cursor: "pointer", flexShrink: 0, fontSize: 18,
          background: light.on ? (light.color || ON.tint) : "#E8EFF8", boxShadow: light.on ? `0 0 14px ${light.color || "#F4D27A"}` : "none" }}>
        {light.on ? "💡" : "○"}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 14.5, color: C.ink }}>{light.name}{!light.reachable && <span style={{ color: C.blushDeep, fontSize: 12.5 }}> · not responding</span>}</div>
        {light.dimmable && <Dimmer value={light.on ? light.brightness : 1} label={`${light.name} brightness`} disabled={!light.reachable} onChange={(b) => send({ kind: "light", id: light.id, brightness: b })} />}
      </div>
    </div>
  );
}

function RoomTile({ room, send, open, onToggleOpen }) {
  const anyDimmable = room.lights.some((l) => l.dimmable);
  const lit = room.lights.filter((l) => l.on).length;
  return (
    <div style={{ background: C.card, borderRadius: 26, padding: 16,
      display: "flex", flexDirection: "column", gap: 10, transition: "box-shadow 0.25s", boxShadow: room.on ? "0 12px 32px rgba(255,194,26,0.25)" : SHADOW }} data-testid="room-tile">
      <button onClick={() => room.groupId && send({ kind: "group", id: room.groupId, on: !room.on })}
        aria-label={`${room.name}: ${room.on ? "on, tap to switch off" : "off, tap to switch on"}`}
        style={{ border: "none", background: "transparent", padding: 0, textAlign: "left", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 50, height: 50, borderRadius: 25, background: room.on ? ON.tint : C.soft, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0, transition: "background 0.25s" }} aria-hidden="true">{room.icon}</span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 18, fontWeight: 600, color: C.ink }}>{room.name}</span>
          <span style={{ display: "block", fontSize: 13, fontWeight: 700, color: C.sub }}>
            {room.on ? `${lit} of ${room.lights.length} on${anyDimmable ? ` · ${room.brightness}%` : ""}` : `${room.lights.length} light${room.lights.length === 1 ? "" : "s"} · off`}
          </span>
        </span>
        <span style={{ width: 56, height: 32, borderRadius: 16, background: room.on ? ON.deep : "#D5DEEA", position: "relative", flexShrink: 0, transition: "background 0.2s" }} aria-hidden="true">
          <span style={{ position: "absolute", top: 4, left: room.on ? 28 : 4, width: 24, height: 24, borderRadius: 12, background: "#fff", transition: "left 0.2s" }} />
        </span>
      </button>
      {anyDimmable && room.groupId && <Dimmer value={room.on ? room.brightness : 1} label={`${room.name} brightness`} onChange={(b) => send({ kind: "group", id: room.groupId, brightness: b })} />}
      {room.scenes.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {room.scenes.map((sc) => (
            <button key={sc.id} onClick={() => send({ kind: "scene", id: sc.id })}
              style={{ border: "none", borderRadius: 999, padding: "8px 14px", minHeight: 38, fontWeight: 800, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit",
                background: sc.active ? ON.deep : C.soft, color: sc.active ? "#fff" : C.ink }}>
              {sc.name}
            </button>
          ))}
        </div>
      )}
      <button onClick={onToggleOpen} style={{ border: "none", background: "transparent", color: C.sub, fontWeight: 800, fontSize: 13, cursor: "pointer", textAlign: "left", padding: "2px 0", fontFamily: "inherit" }}>
        {open ? "▾ Hide lights" : `▸ Each light (${room.lights.length})`}
      </button>
      {open && room.lights.map((l) => <LightRow key={l.id} light={l} send={send} />)}
    </div>
  );
}

export function SmartHomeModule({ online, notify, portrait, canSettings, goSettings }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState({});
  const src = online ? hueApi : sampleHue;
  const busy = useRef(0);

  const load = useCallback(async () => {
    if (busy.current) return; // don't overwrite a tap that's on its way
    try {
      const r = await src.home();
      setData(online && r.configured !== undefined && !r.connected ? { ...sampleHue.home(), notConnected: true, configured: r.configured } : r);
    } catch (e) { setData((d) => ({ ...(d || {}), ok: false, message: e.message })); }
  }, [online, src]);

  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState !== "hidden") load(); }, online ? 8000 : 60000);
    return () => clearInterval(t);
  }, [load, online]);

  const send = async (cmd) => {
    setData((d) => (d && d.home ? { ...d, home: applyLocally(d.home, cmd) } : d));
    if (data && (data.sample || data.notConnected)) { sampleHue.command(cmd); return; }
    busy.current++;
    try { await hueApi.command(cmd); }
    catch (e) { notify(e.message || "Philips Hue didn't respond", C.blush); }
    finally { busy.current--; setTimeout(load, 1200); }
  };

  if (!data) return <div style={{ color: C.sub, padding: 20 }}>Looking for the lights…</div>;
  if (data.ok === false && !data.home) {
    return (
      <Card>
        <SectionTitle tint={C.blush}>Can't reach the lights</SectionTitle>
        <div style={{ fontSize: 15 }}>{data.message || "Philips Hue didn't answer."}</div>
        {data.error === "hue_expired" && canSettings && <BigButton tint={C.lilac} deep={C.lilacDeep} style={{ marginTop: 12 }} onClick={goSettings}>Connect again in Settings</BigButton>}
      </Card>
    );
  }
  const home = data.home;
  const onCount = home.rooms.reduce((n, r) => n + r.lights.filter((l) => l.on).length, 0);
  const groups = [...home.rooms, ...home.zones];
  const cols = portrait ? "1fr" : "repeat(auto-fill, minmax(290px, 1fr))";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {(data.sample || data.notConnected) && (
        <div style={{ background: "#F1F6FC", borderRadius: 16, padding: "10px 14px", fontSize: 13.5, color: C.sub, fontWeight: 700, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }} data-testid="hue-sample">
          <span style={{ flex: 1 }}>Sample rooms — {data.notConnected
            ? (data.configured ? "a parent can connect Philips Hue in Settings → Smart home." : "Philips Hue isn't set up online yet (DEPLOY.md, Hue step).")
            : "your own lights appear when Home Hub is online and connected to Philips Hue."}</span>
          {data.notConnected && data.configured && canSettings && <button onClick={goSettings} style={{ border: "none", background: C.lilac, color: C.lilacDeep, borderRadius: 999, padding: "8px 14px", fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>Connect</button>}
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: C.ink }} data-testid="lights-on">{onCount ? `${onCount} light${onCount === 1 ? "" : "s"} on` : "All lights are off"}</div>
        <BigButton tint={onCount ? C.blush : "#E8EFF8"} deep={onCount ? C.blushDeep : C.sub} onClick={() => onCount && send({ kind: "all-off" })} style={{ minWidth: 160 }}>
          ⏻ All off
        </BigButton>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 14 }}>
        {home.rooms.map((r) => <RoomTile key={r.id} room={r} send={send} open={!!open[r.id]} onToggleOpen={() => setOpen((o) => ({ ...o, [r.id]: !o[r.id] }))} />)}
      </div>
      {home.zones.length > 0 && (
        <>
          <div style={{ fontSize: 15, fontWeight: 900, color: C.sub, marginTop: 4 }}>Zones</div>
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 14 }}>
            {home.zones.map((z) => <RoomTile key={z.id} room={z} send={send} open={!!open[z.id]} onToggleOpen={() => setOpen((o) => ({ ...o, [z.id]: !o[z.id] }))} />)}
          </div>
        </>
      )}
      {!groups.length && <Card><div style={{ color: C.sub }}>No rooms with lights yet — set rooms up in the Philips Hue app and they'll appear here.</div></Card>}
    </div>
  );
}
