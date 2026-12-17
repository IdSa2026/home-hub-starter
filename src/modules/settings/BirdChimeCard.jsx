// Home Hub — src/modules/settings/BirdChimeCard.jsx (1.37.0)
// Settings → Hourly bird chime: on or off for this device, which hours, how loud, and every bird with a ▶ to
// hear it, plus who recorded it (the recordings are used under their free licences, which ask for credit).
import { useState } from "react";
import { BIRDS, chimeSettings, hourLabel, nextChime, pageUrl } from "../../core/birdChime.js";
import { playBird } from "../../lib/birdSound.js";
import { Card, SectionTitle, SettingRow } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

const HOURS = BIRDS.map((b) => b.hour);

export function BirdChimeCard({ settings, update, inputS, notify }) {
  const cfg = chimeSettings(settings);
  const [credits, setCredits] = useState(false);
  const [playing, setPlaying] = useState(null);
  const set = (patch) => update({ birdChime: { ...cfg, ...patch } });
  const next = nextChime(new Date(), cfg);
  const hear = async (b) => {
    setPlaying(b.id);
    const ok = await playBird(b, cfg.volume || 0.5);
    setTimeout(() => setPlaying((p) => (p === b.id ? null : p)), ok ? 6500 : 0);
    if (!ok) notify("Couldn't play that one — check the hub is online, then try again", C.blush);
  };

  return (
    <Card>
      <SectionTitle tint={C.mint}>Hourly bird chime</SectionTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} data-testid="bird-chime">
        <SettingRow label="Chime on the hour" hint="A different Australian bird calls each hour, like a clock. Set on each device — turn it on for the hub, leave phones quiet.">
          <select value={cfg.on ? "on" : "off"} onChange={(e) => set({ on: e.target.value === "on" })} style={inputS} aria-label="Bird chime on this device">
            <option value="on">On</option><option value="off">Off</option>
          </select>
        </SettingRow>
        {cfg.on && <>
          <SettingRow label="Hours" hint="The last chime is at the 'to' hour.">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <select value={cfg.from} onChange={(e) => set({ from: Number(e.target.value), to: Math.max(Number(e.target.value), cfg.to) })} style={inputS} aria-label="First chime">
                {HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
              <span style={{ color: C.sub }}>to</span>
              <select value={cfg.to} onChange={(e) => set({ to: Number(e.target.value) })} style={inputS} aria-label="Last chime">
                {HOURS.filter((h) => h >= cfg.from).map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </div>
          </SettingRow>
          <SettingRow label="Volume" hint={next ? `Next: ${next.name} at ${hourLabel(next.hour)}` : ""}>
            <input type="range" min="0.1" max="1" step="0.1" value={cfg.volume} aria-label="Chime volume"
              onChange={(e) => set({ volume: Number(e.target.value) })} style={{ width: 160 }} />
          </SettingRow>
        </>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
          {BIRDS.map((b) => {
            const off = cfg.on && (b.hour < cfg.from || b.hour > cfg.to);
            return (
              <button key={b.id} type="button" onClick={() => hear(b)} aria-label={`Play ${b.name}`} data-testid="bird-sample"
                style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", border: `1.5px solid ${playing === b.id ? C.mintDeep : C.line}`,
                  background: playing === b.id ? C.mint : "#F7FAFE", borderRadius: 14, padding: "8px 10px", cursor: "pointer", opacity: off ? 0.5 : 1, fontFamily: "inherit" }}>
                <span style={{ fontWeight: 800, color: C.sub, fontSize: 12.5, minWidth: 44 }}>{hourLabel(b.hour)}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 700, color: C.ink, fontSize: 14.5 }}>{b.name}</span>
                  <span style={{ display: "block", fontSize: 12, color: C.sub }}>{b.about}</span>
                </span>
                <span aria-hidden="true" style={{ fontSize: 18 }}>{playing === b.id ? "🔊" : "▶"}</span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => setCredits((v) => !v)} aria-expanded={credits}
          style={{ alignSelf: "flex-start", border: "none", background: "none", color: C.skyDeep, fontWeight: 700, cursor: "pointer", padding: 0, fontFamily: "inherit" }}>
          {credits ? "Hide recording credits" : "Recording credits"}
        </button>
        {credits && (
          <div style={{ fontSize: 12.5, color: C.sub, lineHeight: 1.5 }} data-testid="bird-credits">
            Real recordings from Wikimedia Commons, shortened and faded for the chime. Thank you to the recordists:
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {BIRDS.map((b) => (
                <li key={b.id}>{b.name} — {b.author}, <a href={pageUrl(b)} target="_blank" rel="noreferrer">{b.licence}</a></li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
