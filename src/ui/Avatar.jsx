// Home Hub — src/ui/Avatar.jsx
// A family member's animated cartoon, drawn in SVG from their choices (core/avatar.js).
// Idle: a gentle bob and a blink every few seconds. mood="happy": big smile, happy eyes and a wave.
// Calm for everyone: no movement when the device asks for reduced motion (global style in App).
import { useId } from "react";
import { hashText, normalizeAvatar, optionOf } from "../core/avatar.js";

export const AVATAR_CSS = `
@keyframes hhBob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }
@keyframes hhBlink { 0%, 93%, 100% { transform: scaleY(1); } 96% { transform: scaleY(0.12); } }
@keyframes hhWave { 0%, 100% { transform: rotate(0deg); } 30% { transform: rotate(-22deg); } 70% { transform: rotate(16deg); } }
.hh-av-bob { animation: hhBob 4.2s ease-in-out infinite; }
.hh-av-eyes { transform-box: fill-box; transform-origin: center; animation: hhBlink 5.5s infinite; }
.hh-av-arm { transform-box: fill-box; transform-origin: 30% 95%; animation: hhWave 0.8s ease-in-out infinite; }
`;

const INK = "#1D2433";

function HairBack({ hair, color }) {
  if (hair === "long") return <path d="M31 54c-1-24 12-32 29-32s30 8 29 32l3 40c-10 6-54 6-64 0z" fill={color} />;
  if (hair === "bob") return <path d="M31 54c-1-24 12-32 29-32s30 8 29 32l2 22c-8 5-54 5-62 0z" fill={color} />;
  if (hair === "ponytail") return <path d="M82 36c16 2 22 24 12 46-1-14-6-26-16-32z" fill={color} />;
  if (hair === "bun") return <circle cx="60" cy="23" r="11" fill={color} />;
  if (hair === "curly") return <g fill={color}><circle cx="33" cy="60" r="8" /><circle cx="87" cy="60" r="8" /></g>;
  return null;
}

function HairFront({ hair, color }) {
  switch (hair) {
    case "short": return <path d="M33 52c-2-18 10-28 27-28s29 10 27 28c-6-9-15-13-27-13s-21 4-27 13z" fill={color} />;
    case "side": return <path d="M33 54c-3-20 10-30 28-30 17 0 28 10 26 28-4-8-10-12-18-13-10 6-24 8-36 15z" fill={color} />;
    case "spiky": return <path d="M33 52l2-16 7 4 3-12 7 7 8-12 7 11 8-8 2 12 7-3 1 17c-6-8-15-12-27-12s-21 4-27 12z" fill={color} />;
    case "curly": return (
      <g fill={color}>
        <path d="M34 50c-1-16 11-24 26-24s27 8 26 24c-6-7-15-10-26-10s-20 3-26 10z" />
        <circle cx="37" cy="45" r="8" /><circle cx="43" cy="35" r="9" /><circle cx="53" cy="29" r="10" /><circle cx="65" cy="28" r="10" />
        <circle cx="76" cy="32" r="9" /><circle cx="83" cy="41" r="8" /><circle cx="86" cy="51" r="6" /><circle cx="34" cy="54" r="6" />
      </g>
    );
    case "buzz": return <path d="M35 46c1-14 11-21 25-21s24 7 25 21c-7-6-15-8-25-8s-18 2-25 8z" fill={color} opacity="0.85" />;
    case "long": case "bob": return <path d="M33 54c-1-20 11-30 27-30 17 0 29 10 27 30-5-10-12-15-20-16-4 5-12 9-20 10-6 1-11 3-14 6z" fill={color} />;
    case "ponytail": case "bun": return <path d="M33 50c-1-17 11-26 27-26s28 9 27 26c-6-8-15-11-27-11s-21 3-27 11z" fill={color} />;
    default: return null; // bald
  }
}

export function Avatar({ avatar, seed = "", bg = "#CFE4FB", size = 56, mood = "idle", still = false, label }) {
  const clip = useId().replace(/:/g, "");
  const a = normalizeAvatar(avatar, seed);
  const skin = optionOf("skin", a.skin).color;
  const hairColor = optionOf("hairColor", a.hairColor).color;
  const shirt = optionOf("shirt", a.shirt).color;
  const happy = mood === "happy";
  const delay = `${-(hashText(seed) % 4000) / 1000}s`; // so the family don't all blink together
  const anim = (cls) => (still ? undefined : cls);
  const browColor = a.hair === "bald" ? "#5A4636" : hairColor;

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={label ? `${label}'s avatar` : "avatar"}
      style={{ display: "block", flexShrink: 0, borderRadius: "50%" }} data-testid="member-avatar">
      <defs><clipPath id={clip}><circle cx="60" cy="60" r="60" /></clipPath></defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="120" height="120" fill={bg} />
        <g className={anim("hh-av-bob")} style={{ animationDelay: delay }}>
          <HairBack hair={a.extra === "cap" && a.hair === "bun" ? "short" : a.hair} color={hairColor} />
          <path d="M51 72h18v16a9 9 0 0 1-18 0z" fill={skin} />
          <path d="M51 76h18v6c-6 3-12 3-18 0z" fill="#000" opacity="0.08" />
          <path d="M16 126c2-23 18-36 44-36s42 13 44 36z" fill={shirt} />
          <path d="M50 91c4 6 16 6 20 0" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="33" cy="58" r="6" fill={skin} /><circle cx="87" cy="58" r="6" fill={skin} />
          <ellipse cx="60" cy="55" rx="26" ry="28" fill={skin} />
          <HairFront hair={a.hair} color={hairColor} />
          <path d="M44 47q6-3.5 11 0M65 47q6-3.5 11 0" stroke={browColor} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          {happy ? (
            <path d="M46 58q4-5 8 0M66 58q4-5 8 0" stroke={INK} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          ) : (
            <g className={anim("hh-av-eyes")} style={{ animationDelay: delay }}>
              <circle cx="50" cy="57" r="3.4" fill={INK} /><circle cx="70" cy="57" r="3.4" fill={INK} />
              <circle cx="51.2" cy="55.8" r="1.1" fill="#FFFFFF" /><circle cx="71.2" cy="55.8" r="1.1" fill="#FFFFFF" />
            </g>
          )}
          <path d="M60 60q3 4-1 6" stroke="#000" strokeOpacity="0.18" strokeWidth="2" fill="none" strokeLinecap="round" />
          <ellipse cx="44" cy="66" rx="5" ry="3" fill="#FF7A8A" opacity="0.28" /><ellipse cx="76" cy="66" rx="5" ry="3" fill="#FF7A8A" opacity="0.28" />
          {a.extra === "freckles" && (
            <g fill="#9A5A35" opacity="0.55"><circle cx="44" cy="62" r="0.9" /><circle cx="47" cy="64" r="0.9" /><circle cx="42" cy="65" r="0.9" /><circle cx="76" cy="62" r="0.9" /><circle cx="73" cy="64" r="0.9" /><circle cx="78" cy="65" r="0.9" /></g>
          )}
          {a.facialHair === "stubble" && <path d="M36 62c2 18 12 26 24 26s22-8 24-26c-4 10-12 15-24 15s-20-5-24-15z" fill={hairColor} opacity="0.3" />}
          {a.facialHair === "beard" && <path d="M35 58c1 22 12 32 25 32s24-10 25-32c-3 8-8 12-14 12-3-3-7-4-11-4s-8 1-11 4c-6 0-11-4-14-12z" fill={hairColor} />}
          {happy ? (
            <g><path d="M51 68q9 12 18 0z" fill="#7A2E2E" /><path d="M55 73q5 3.5 10 0" fill="#FF8A8A" /></g>
          ) : (
            <path d="M53 70q7 6 14 0" stroke="#7A2E2E" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          )}
          {(a.facialHair === "moustache" || a.facialHair === "beard") && <path d="M50 67c4-4 8-3 10-1 2-2 6-3 10 1-3 2-7 2-10 1-3 1-7 1-10-1z" fill={hairColor} />}
          {a.glasses === "round" && (
            <g stroke={INK} strokeWidth="2.2" fill="#FFFFFF" fillOpacity="0.18"><circle cx="50" cy="57" r="8" /><circle cx="70" cy="57" r="8" /><path d="M58 57h4M42 56l-8-2M78 56l8-2" fill="none" /></g>
          )}
          {a.glasses === "square" && (
            <g stroke={INK} strokeWidth="2.2" fill="#FFFFFF" fillOpacity="0.18"><rect x="41.5" y="50.5" width="17" height="13" rx="3" /><rect x="61.5" y="50.5" width="17" height="13" rx="3" /><path d="M58.5 56h3M41.5 55l-7-2M78.5 55l7-2" fill="none" /></g>
          )}
          {a.extra === "cap" && (
            <g><path d="M31 46c0-18 13-27 29-27s29 9 29 27z" fill={shirt} /><path d="M58 44h40c3 0 3 6-1 7H58z" fill={shirt} /><path d="M58 44h40c3 0 3 6-1 7H58z" fill="#000" opacity="0.18" /><circle cx="60" cy="20" r="2.6" fill="#FFFFFF" opacity="0.8" /></g>
          )}
          {a.extra === "bow" && <g fill="#F06D94"><path d="M80 30l-12-8v16zM80 30l12-8v16z" /><circle cx="80" cy="30" r="3.6" /></g>}
          {a.extra === "headband" && <path d="M33.5 47c4-14 14-21 26.5-21s22.5 7 26.5 21" stroke={shirt} strokeWidth="5" fill="none" strokeLinecap="round" />}
          {happy && (
            <g className={anim("hh-av-arm")}>
              <path d="M94 124L101 88" stroke={shirt} strokeWidth="13" strokeLinecap="round" />
              <circle cx="102" cy="81" r="7.5" fill={skin} />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}
