// Home Hub — src/modules/settings/AvatarBuilder.jsx
// Make someone's cartoon: pick each feature, or start from a photo (the AI picks the features;
// the photo goes to the AI once and is never saved).
import { useRef, useState } from "react";
import { AVATAR_FIELDS, AVATAR_OPTIONS, avatarFromAi, avatarPhotoPrompt, normalizeAvatar } from "../../core/avatar.js";
import { askClaude } from "../../lib/ai.js";
import { shrinkPhoto } from "../../lib/photos.js";
import { Avatar } from "../../ui/Avatar.jsx";
import { BigButton } from "../../ui/atoms.jsx";
import { C, MEMBER_COLORS, SHADOW } from "../../ui/theme.js";

const GROUPS = [
  { field: "skin", label: "Skin", swatch: true },
  { field: "hair", label: "Hair" },
  { field: "hairColor", label: "Hair colour", swatch: true },
  { field: "glasses", label: "Glasses" },
  { field: "facialHair", label: "Facial hair" },
  { field: "extra", label: "Extras" },
  { field: "shirt", label: "Top", swatch: true },
];

const readAsBase64 = (blob) => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1]);
  r.onerror = () => fail(new Error("Couldn't read that photo"));
  r.readAsDataURL(blob);
});

export function AvatarBuilder({ member, onSave, onClose }) {
  const [draft, setDraft] = useState(() => normalizeAvatar(member.avatar, member.id || member.name));
  const [wave, setWave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const fileRef = useRef(null);
  const bg = MEMBER_COLORS[member.color % MEMBER_COLORS.length].tint;
  const set = (field, id) => setDraft((d) => ({ ...d, [field]: id }));

  const fromPhoto = async (file) => {
    setBusy(true); setMsg("Looking at the photo…");
    try {
      const small = await shrinkPhoto(file, 768, 0.8);
      const data = await readAsBase64(small);
      const text = await askClaude({ maxTokens: 4000, effort: "low", messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: small.type || "image/jpeg", data } },
        { type: "text", text: avatarPhotoPrompt() },
      ] }] });
      const next = avatarFromAi(text, member.id || member.name);
      if (!next) { setMsg("Couldn't see a person clearly in that photo — try another, or pick the features below."); return; }
      setDraft(next); setWave(true);
      setMsg("Done! Change anything that isn't quite right. (The photo wasn't saved.)");
    } catch (e) {
      setMsg(e.message);
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const surprise = () => {
    const r = {};
    for (const f of AVATAR_FIELDS) { const list = AVATAR_OPTIONS[f]; r[f] = list[Math.floor(Math.random() * list.length)].id; }
    setDraft(normalizeAvatar(r));
  };

  return (
    <div role="dialog" aria-label={`${member.name}'s avatar`} style={{ position: "fixed", inset: 0, zIndex: 140, background: "rgba(29,36,51,0.35)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: C.card, borderRadius: 30, boxShadow: SHADOW, width: "min(940px, 100%)", maxHeight: "100%", overflowY: "auto", padding: 24, display: "flex", gap: 24, flexWrap: "wrap" }}>
        <div style={{ flex: "0 0 230px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, margin: "0 auto" }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: C.ink }}>{member.name}</h2>
          <Avatar avatar={draft} seed={member.id || member.name} bg={bg} size={200} mood={wave ? "happy" : "idle"} label={member.name} />
          <div style={{ display: "flex", gap: 8 }}>
            <BigButton tint={C.soft} style={{ minHeight: 42, padding: "8px 14px", fontSize: 14, whiteSpace: "nowrap" }} onClick={() => setWave((w) => !w)}>{wave ? "Stop" : "Wave"}</BigButton>
            <BigButton tint={C.soft} style={{ minHeight: 42, padding: "8px 14px", fontSize: 14, whiteSpace: "nowrap" }} onClick={surprise}>Surprise me</BigButton>
          </div>
          <input ref={fileRef} type="file" accept="image/*" style={{ display: "none" }} data-testid="avatar-photo"
            onChange={(e) => e.target.files[0] && fromPhoto(e.target.files[0])} />
          <BigButton style={{ width: "100%" }} onClick={() => !busy && fileRef.current.click()}>{busy ? "Looking…" : "Start from a photo"}</BigButton>
          <div style={{ fontSize: 12.5, color: C.sub, textAlign: "center", lineHeight: 1.45 }} data-testid="avatar-msg">
            {msg || "The AI looks at the photo once to pick the features. The photo itself is never saved."}
          </div>
          <div style={{ display: "flex", gap: 8, width: "100%", marginTop: 4 }}>
            <BigButton tint={C.soft} style={{ flex: 1 }} onClick={onClose}>Cancel</BigButton>
            <BigButton tint={C.ink} deep="#FFFFFF" style={{ flex: 1.4, whiteSpace: "nowrap" }} onClick={() => onSave(draft)}>Save avatar</BigButton>
          </div>
        </div>
        <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          {GROUPS.map((g) => (
            <div key={g.field}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.sub, marginBottom: 6 }}>{g.label}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="radiogroup" aria-label={g.label}>
                {AVATAR_OPTIONS[g.field].map((o) => {
                  const on = draft[g.field] === o.id;
                  return g.swatch ? (
                    <button key={o.id} role="radio" aria-checked={on} aria-label={o.label} title={o.label} onClick={() => set(g.field, o.id)}
                      style={{ width: 44, height: 44, borderRadius: 22, background: o.color, cursor: "pointer", border: `3px solid ${on ? C.blue : "#FFFFFF"}`, boxShadow: on ? "0 0 0 2px #FFFFFF inset" : "0 0 0 1px #D5DEEA" }} />
                  ) : (
                    <button key={o.id} role="radio" aria-checked={on} aria-label={o.label} title={o.label} onClick={() => set(g.field, o.id)}
                      style={{ border: `2px solid ${on ? C.blue : "transparent"}`, borderRadius: 16, background: on ? "#EEF5FE" : C.soft, padding: 3, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 2, fontFamily: "inherit" }}>
                      <Avatar avatar={{ ...draft, [g.field]: o.id }} seed={member.id || member.name} bg={bg} size={46} still />
                      <span style={{ fontSize: 10.5, color: C.ink, padding: "0 4px" }}>{o.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
