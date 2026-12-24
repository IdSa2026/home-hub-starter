// Home Hub — src/modules/Settings.jsx
// One screen of the app.
import { newId } from "../core/ids.js";
import { NIGHT_DEFAULTS } from "../core/screensaver.js";
import { MealTimesSetting } from "./meals/CookTimes.jsx";
import { BirdChimeCard } from "./settings/BirdChimeCard.jsx";
import { RecipeSitesSetting } from "./settings/RecipeSitesSetting.jsx";
import { AI_KEY_SETTING, aiIsHosted, hasAiKey } from "../lib/ai.js";
import { BackupCard, OnlineCard } from "./settings/OnlineCards.jsx";
import { StatusCard } from "./settings/StatusCard.jsx";
import { AlertsCard, SmartHomeCard, SolarSettingsCard } from "./settings/IntegrationCards.jsx";
import { CalendarsCard } from "./settings/CalendarsCard.jsx";
import { AvatarBuilder } from "./settings/AvatarBuilder.jsx";
import { MemberAge } from "./settings/MemberAge.jsx";
import { TastesCard } from "./meals/HomeCards.jsx";
import { LocationPicker } from "./weather/LocationPicker.jsx";
import { writeSetting } from "../lib/storage.js";
import { useState } from "react";
import { APP_VERSION } from "../core/version.js";
import { BigButton, Card, MemberAvatar, SectionTitle, SettingRow } from "../ui/atoms.jsx";
import { C, MEMBER_COLORS } from "../ui/theme.js";

/* ================= SETTINGS ================= */
export function SettingsModule({ members, setMembers, settings, setSettings, photos, weather, refreshWeather, notify, onResetChores, orientation, parent, hub, snapshot, uploadPhoto, tastes, setTastes, todayKey, google, feeds, status }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(null); // whose avatar is being made

  const addMember = () => {
    if (!name.trim()) return;
    const color = members.length % MEMBER_COLORS.length;
    setMembers((p) => [...p, { id: newId("m"), name: name.trim(), color, photo: null }]);
    setName("");
    notify(`Added ${name.trim()} to the household`, C.mint);
  };
  const saveAvatar = (id, avatar) => {
    setMembers((p) => p.map((m) => (m.id === id ? { ...m, avatar, photo: null } : m)));
    setEditing(null);
    notify("Avatar saved", C.mint);
  };
  const update = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const night = { ...NIGHT_DEFAULTS, ...settings };
  const [confirmRemove, setConfirmRemove] = useState(null); // ✕ asks "Remove Sam?" first
  const inputS = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 15 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 760 }}>
      <Card>
        <SectionTitle tint={C.mint}>Household members</SectionTitle>
        {editing && members.find((m) => m.id === editing) && (
          <AvatarBuilder member={members.find((m) => m.id === editing)} onSave={(a) => saveAvatar(editing, a)} onClose={() => setEditing(null)} />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
          {members.map((m) => {
            const col = MEMBER_COLORS[m.color % MEMBER_COLORS.length];
            return (
              <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 14, background: "#F7FAFE", borderRadius: 20, padding: "10px 14px", flexWrap: "wrap" }}>
                <button onClick={() => setEditing(m.id)} aria-label={`Edit ${m.name}'s avatar`} style={{ border: "none", background: "none", padding: 0, cursor: "pointer", borderRadius: "50%" }}>
                  <MemberAvatar member={m} size={56} />
                </button>
                <input value={m.name} onChange={(e) => setMembers((p) => p.map((x) => x.id === m.id ? { ...x, name: e.target.value } : x))}
                  style={{ ...inputS, flex: 1, minWidth: 0 }} />
                <div style={{ display: "flex", gap: 6 }}>
                  {MEMBER_COLORS.map((c, i) => (
                    <button key={i} onClick={() => setMembers((p) => p.map((x) => x.id === m.id ? { ...x, color: i } : x))}
                      style={{ width: 26, height: 26, borderRadius: 13, border: m.color === i ? `3px solid ${C.ink}` : "3px solid transparent", background: c.tint, cursor: "pointer" }} />
                  ))}
                </div>
                <BigButton tint={col.tint} deep={col.deep} style={{ minHeight: 42, padding: "8px 14px" }} onClick={() => setEditing(m.id)}>
                  {m.avatar ? "Edit avatar" : "Make avatar"}
                </BigButton>
                {confirmRemove === m.id ? (
                  <BigButton tint={C.blush} deep={C.blushDeep} style={{ minHeight: 42, padding: "8px 12px" }}
                    onClick={() => { setMembers((p) => p.filter((x) => x.id !== m.id)); setConfirmRemove(null); }}>Remove {m.name}?</BigButton>
                ) : (
                  <button aria-label={`Remove ${m.name}`} onClick={() => { setConfirmRemove(m.id); setTimeout(() => setConfirmRemove((c) => (c === m.id ? null : c)), 5000); }}
                    style={{ border: "none", background: "transparent", color: C.sub, fontSize: 20, cursor: "pointer", padding: 6 }}>✕</button>
                )}
                <MemberAge member={m} setMembers={setMembers} todayKey={todayKey} google={google} feeds={feeds} inputS={inputS} />
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={name} placeholder="New member name…" onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addMember()} style={{ ...inputS, flex: 1 }} />
          <BigButton tint={C.mint} deep={C.mintDeep} onClick={addMember}>Add member</BigButton>
        </div>
      </Card>
      {tastes && <TastesCard tastes={tastes} setTastes={setTastes} members={members} parent={parent} todayKey={todayKey}
        title="Food preferences" hint="Likes, dislikes and never-foods (allergies) — the meal planner follows these." />}

      <Card>
        <SectionTitle tint={C.sky}>Screensaver &amp; photos</SectionTitle>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <SettingRow label="Standby timeout" hint="Idle time before the photo screensaver appears.">
            <select value={settings.standbyMinutes} onChange={(e) => update({ standbyMinutes: Number(e.target.value) })} style={inputS}>
              {[1, 2, 3, 5, 10, 15, 30].map((v) => <option key={v} value={v}>{v} min</option>)}
              <option value={0}>Never</option>
            </select>
          </SettingRow>
          <SettingRow label="Photo rotation interval" hint="How long each photo shows before the next.">
            <select value={settings.rotationSeconds} onChange={(e) => update({ rotationSeconds: Number(e.target.value) })} style={inputS}>
              {[3, 5, 8, 10, 15, 30, 60].map((v) => <option key={v} value={v}>{v} sec</option>)}
            </select>
          </SettingRow>
          <SettingRow label="Night mode" hint="At night the hub rests on a dim clock instead of photos, and wakes by itself in the morning.">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <select value={night.nightMode ? "on" : "off"} onChange={(e) => update({ nightMode: e.target.value === "on" })} style={inputS} aria-label="Night mode">
                <option value="on">On</option><option value="off">Off</option>
              </select>
              {night.nightMode && <>
                <input type="time" value={night.nightFrom} onChange={(e) => e.target.value && update({ nightFrom: e.target.value })} style={inputS} aria-label="Night starts" />
                <span style={{ color: C.sub }}>to</span>
                <input type="time" value={night.nightTo} onChange={(e) => e.target.value && update({ nightTo: e.target.value })} style={inputS} aria-label="Night ends" />
              </>}
            </div>
          </SettingRow>
          <div style={{ fontSize: 13.5, color: C.sub }}>
            {photos.length} photo{photos.length === 1 ? "" : "s"} in rotation.{" "}
            {photos.length === 0 && "Add some in the Photos tab."}
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle tint={C.lilac}>Weather &amp; location</SectionTitle>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <LocationPicker settings={settings} onPick={update} notify={notify} />
          <SettingRow label="Name shown" hint="Next to the temperature in the top bar. Change it to anything, like Home.">
            <input value={settings.weatherLabel} onChange={(e) => update({ weatherLabel: e.target.value })} style={{ ...inputS, width: 200 }} aria-label="Location name" />
          </SettingRow>
          <details>
            <summary style={{ cursor: "pointer", fontSize: 13.5, color: C.sub, fontWeight: 600, minHeight: 32 }}>Fine-tune the exact spot (latitude and longitude)</summary>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginTop: 10 }}>
              <label style={{ fontSize: 13, color: C.sub, fontWeight: 700 }}>Latitude
                <input value={settings.weatherLat} onChange={(e) => update({ weatherLat: e.target.value })} style={{ ...inputS, display: "block", width: 130, marginTop: 4 }} />
              </label>
              <label style={{ fontSize: 13, color: C.sub, fontWeight: 700 }}>Longitude
                <input value={settings.weatherLon} onChange={(e) => update({ weatherLon: e.target.value })} style={{ ...inputS, display: "block", width: 130, marginTop: 4 }} />
              </label>
            </div>
          </details>
          <div><BigButton tint={C.lilac} deep={C.lilacDeep} style={{ minHeight: 44 }} onClick={refreshWeather}>Refresh weather</BigButton></div>
          <SettingRow label="Units" hint="">
            <select value={settings.tempUnit} onChange={(e) => update({ tempUnit: e.target.value })} style={inputS}>
              <option value="celsius">Celsius</option>
              <option value="fahrenheit">Fahrenheit</option>
            </select>
          </SettingRow>
          <div style={{ fontSize: 13.5, color: C.sub }}>
            {weather.ok ? `Currently ${weather.temp}° ${weather.label} in ${settings.weatherLabel}.` : "Weather unavailable — check the coordinates or your connection."}
          </div>
        </div>
      </Card>

      <Card>
        <SectionTitle tint={C.blush}>Reset</SectionTitle>
        <div style={{ fontSize: 14, color: C.sub, marginBottom: 12 }}>Clear today's chore ticks for everyone (chores stay, only completion resets).</div>
        <BigButton tint={C.blush} deep={C.blushDeep} onClick={onResetChores}>Reset today's chores</BigButton>
      </Card>

      <Card>
        <SectionTitle tint={C.lilac}>Display</SectionTitle>
        <SettingRow label="Orientation" hint={`Auto follows the tablet. Currently showing ${orientation}.`}>
          <select value={settings.orientation} onChange={(e) => update({ orientation: e.target.value })} style={inputS}>
            <option value="auto">Auto</option>
            <option value="landscape">Landscape</option>
            <option value="portrait">Portrait</option>
          </select>
        </SettingRow>
      </Card>

      <BirdChimeCard settings={settings} update={update} inputS={inputS} notify={notify} />

      <Card>
        <SectionTitle tint={C.peach}>Meals</SectionTitle>
        <MealTimesSetting settings={settings} update={update} SettingRow={SettingRow} inputS={inputS} />
        <RecipeSitesSetting settings={settings} update={update} inputS={inputS} />
      </Card>

      <Card>
        <SectionTitle tint={C.lilac}>Parent PIN</SectionTitle>
        <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 12 }}>
          Protects Settings, editing tasks, approving rewards and the business dashboard. Unlocks for 5 minutes at a time and
          locks again when the screensaver starts.
        </div>
        {parent && !parent.hasPin && (
          <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => parent.require(null, "Choose a PIN the kids won't guess")}>Set a parent PIN</BigButton>
        )}
        {parent && parent.hasPin && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={parent.changePin}>Change PIN</BigButton>
            <BigButton tint="#F1F6FC" onClick={parent.lock}>Lock now</BigButton>
          </div>
        )}
      </Card>

      {hub && hub.online && status && <StatusCard status={status} isParent={!!(hub.me && hub.me.role === "parent")} notify={notify} />}
      {hub && hub.online && <OnlineCard hub={hub} members={members} notify={notify} inputS={inputS} />}
      {snapshot && <BackupCard snapshot={snapshot} online={hub && hub.online} notify={notify} />}
      {google && <CalendarsCard google={google} feeds={feeds} members={members} me={hub && hub.me} notify={notify} />}
      <SolarSettingsCard settings={settings} setSettings={setSettings} online={!!(hub && hub.online)} notify={notify} inputS={inputS} />
      <SmartHomeCard online={!!(hub && hub.online)} notify={notify} />
      <AlertsCard online={!!(hub && hub.online)} notify={notify} />

      {aiIsHosted() ? (
        <Card>
          <SectionTitle tint={C.peach}>AI assistant</SectionTitle>
          <div style={{ fontSize: 13.5, color: C.sub }}>
            The meal assistant, week planner and recipe photo scan run through Home Hub online — no key needed on this device.
          </div>
        </Card>
      ) : <AiKeyCard notify={notify} inputS={inputS} />}

      <div style={{ fontSize: 12, color: C.sub, textAlign: "center" }}>Home Hub v{APP_VERSION}</div>
    </div>
  );
}

// AI assistant key — kept on this device only (moves to the shared backend in v2.0).
function AiKeyCard({ notify, inputS }) {
  const [saved, setSaved] = useState(hasAiKey());
  const [draft, setDraft] = useState("");
  const save = () => {
    const k = draft.trim();
    if (!k) return;
    writeSetting(AI_KEY_SETTING, k);
    setSaved(true); setDraft("");
    notify("AI assistant switched on", C.peach);
  };
  const remove = () => { writeSetting(AI_KEY_SETTING, ""); setSaved(false); notify("AI key removed", C.blush); };
  return (
    <Card>
      <SectionTitle tint={C.peach}>AI assistant</SectionTitle>
      <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 12 }}>
        The meal assistant, week planner and recipe photo scan use the Anthropic API. Paste your own key
        (from console.anthropic.com) — it stays on this device. Everything else works without one.
      </div>
      {saved ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontWeight: 800, color: C.peachDeep }}>✦ AI is on</span>
          <BigButton tint="#F1F6FC" style={{ minHeight: 42 }} onClick={remove}>Remove key</BigButton>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <input type="password" value={draft} placeholder="sk-ant-…" onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()} style={{ ...inputS, flex: 1 }} />
          <BigButton tint={C.peach} deep={C.peachDeep} onClick={save}>Save key</BigButton>
        </div>
      )}
    </Card>
  );
}
