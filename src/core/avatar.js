// Home Hub — src/core/avatar.js
// Each family member's cartoon: the choices, a starter cartoon from their name, cleaning up saved
// (or AI-suggested) cartoons, and the prompt that turns a photo into choices. Pure — no browser.

export const AVATAR_OPTIONS = {
  skin: [
    { id: "s1", label: "Very light", color: "#FFE3CC" }, { id: "s2", label: "Light", color: "#F6CBA6" },
    { id: "s3", label: "Medium", color: "#E3AE82" }, { id: "s4", label: "Tan", color: "#C68B59" },
    { id: "s5", label: "Brown", color: "#91603E" }, { id: "s6", label: "Dark brown", color: "#5E3B25" },
  ],
  hair: [
    { id: "short", label: "Short" }, { id: "side", label: "Side part" }, { id: "spiky", label: "Spiky" },
    { id: "curly", label: "Curly" }, { id: "buzz", label: "Buzz cut" }, { id: "long", label: "Long" },
    { id: "bob", label: "Bob" }, { id: "ponytail", label: "Ponytail" }, { id: "bun", label: "Bun" },
    { id: "bald", label: "Bald" },
  ],
  hairColor: [
    { id: "black", label: "Black", color: "#2A2220" }, { id: "darkbrown", label: "Dark brown", color: "#4A2F22" },
    { id: "brown", label: "Brown", color: "#7A4B2A" }, { id: "blonde", label: "Blonde", color: "#D9A441" },
    { id: "lightblonde", label: "Light blonde", color: "#EDD08A" }, { id: "red", label: "Red", color: "#B4532A" },
    { id: "grey", label: "Grey", color: "#9AA0A6" }, { id: "white", label: "White", color: "#E8E8E8" },
  ],
  glasses: [{ id: "none", label: "None" }, { id: "round", label: "Round" }, { id: "square", label: "Square" }],
  facialHair: [{ id: "none", label: "None" }, { id: "stubble", label: "Stubble" }, { id: "moustache", label: "Moustache" }, { id: "beard", label: "Beard" }],
  extra: [{ id: "none", label: "None" }, { id: "freckles", label: "Freckles" }, { id: "cap", label: "Cap" }, { id: "bow", label: "Bow" }, { id: "headband", label: "Headband" }],
  shirt: [
    { id: "blue", label: "Blue", color: "#1E74DA" }, { id: "yellow", label: "Yellow", color: "#FFC21A" },
    { id: "pink", label: "Pink", color: "#F06D94" }, { id: "green", label: "Green", color: "#2FB57A" },
    { id: "purple", label: "Purple", color: "#7B5CE0" }, { id: "orange", label: "Orange", color: "#F2853A" },
    { id: "teal", label: "Teal", color: "#1FA6A6" }, { id: "navy", label: "Navy", color: "#2B3A67" },
  ],
};
export const AVATAR_FIELDS = Object.keys(AVATAR_OPTIONS);

const ids = (field) => AVATAR_OPTIONS[field].map((o) => o.id);
export const optionOf = (field, id) => AVATAR_OPTIONS[field].find((o) => o.id === id) || AVATAR_OPTIONS[field][0];

// A small, stable number from any text (so the same name always gets the same starter cartoon).
export function hashText(text) {
  let h = 2166136261;
  for (const ch of String(text || "")) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// A friendly starter cartoon, the same every time for the same seed.
export function starterAvatar(seed) {
  const h = hashText(seed);
  const pick = (field, salt, list = ids(field)) => list[(h >>> salt) % list.length];
  return {
    skin: pick("skin", 0, ["s1", "s2", "s3", "s4", "s5"]),
    hair: pick("hair", 3, ["short", "side", "curly", "long", "bob", "ponytail", "spiky"]),
    hairColor: pick("hairColor", 7, ["black", "darkbrown", "brown", "blonde", "red"]),
    glasses: "none", facialHair: "none", extra: "none",
    shirt: pick("shirt", 11),
  };
}

// Keep only known choices; anything missing or unknown falls back to the starter cartoon's choice.
export function normalizeAvatar(raw, seed = "") {
  const base = starterAvatar(seed);
  if (!raw || typeof raw !== "object") return base;
  const out = {};
  for (const f of AVATAR_FIELDS) out[f] = ids(f).includes(raw[f]) ? raw[f] : base[f];
  return out;
}

// What the AI is asked when someone starts from a photo. Only these choices come back — the photo is never kept.
export function avatarPhotoPrompt() {
  const list = (f) => AVATAR_OPTIONS[f].map((o) => `"${o.id}" (${o.label})`).join(", ");
  return `Look at the main person in this photo and choose features for a friendly cartoon avatar of them.
Pick the closest option for each:
- skin: ${list("skin")}
- hair: ${list("hair")}
- hairColor: ${list("hairColor")}
- glasses: ${list("glasses")}
- facialHair: ${list("facialHair")}
- extra: ${list("extra")}
- shirt: ${list("shirt")} (the closest to what they're wearing)
Respond with ONLY JSON like {"skin":"s2","hair":"curly","hairColor":"brown","glasses":"none","facialHair":"none","extra":"none","shirt":"blue"}.
If there is no clear person in the photo, respond {"error":"no person"}.`;
}

// Turn the AI's reply into a clean cartoon (or null when it couldn't see a person).
export function avatarFromAi(text, seed = "") {
  const m = String(text || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  let raw;
  try { raw = JSON.parse(m[0]); } catch { return null; }
  if (!raw || raw.error) return null;
  const known = AVATAR_FIELDS.filter((f) => ids(f).includes(raw[f])).length;
  return known >= 3 ? normalizeAvatar(raw, seed) : null;
}
