// Home Hub — src/ui/atoms.jsx
// Shared look and small building blocks used by every section.
import { useState, useEffect } from "react";
import { C, MEMBER_COLORS, SHADOW } from "./theme.js";
import { Avatar } from "./Avatar.jsx";

/* ---------------- small atoms ---------------- */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function BigButton({ children, tint, deep, onClick, style, label }) {
  return (
    <button
      onClick={onClick} aria-label={label}
      style={{
        background: tint || C.blue, color: deep || (tint ? C.ink : "#FFFFFF"), border: "none",
        borderRadius: 999, padding: "14px 22px", fontSize: 15.5, fontWeight: 600,
        fontFamily: "inherit", cursor: "pointer", minHeight: 52, ...style,
      }}
    >
      {children}
    </button>
  );
}

export function Card({ children, style, ...rest }) {
  return (
    <div {...rest} style={{
      background: C.card, borderRadius: 28, padding: 22,
      boxShadow: SHADOW,
      ...style,
    }}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, tint }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <span style={{ width: 12, height: 12, borderRadius: 6, background: tint, display: "inline-block" }} />
      <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: C.ink }}>{children}</h2>
    </div>
  );
}

/* ================= CHORES BOARD ================= */
// Everyone's animated cartoon (from Settings → Family → Avatar); a starter cartoon until one is made.
export function MemberAvatar({ member, size = 56, mood = "idle", still = false }) {
  const col = MEMBER_COLORS[member.color % MEMBER_COLORS.length];
  return <Avatar avatar={member.avatar} seed={member.id || member.name} bg={col.tint} size={size} mood={mood} still={still || size < 36} label={member.name} />;
}

export function chipStyle(active) {
  return {
    borderRadius: 999, border: "none", padding: "8px 16px", cursor: "pointer", fontFamily: "inherit",
    fontWeight: 600, fontSize: 13.5, minHeight: 40,
    background: active ? C.ink : C.soft, color: active ? "#FFFFFF" : C.ink,
  };
}

export function SettingRow({ label, hint, children }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
      <div>
        <div style={{ fontWeight: 600, color: C.ink, fontSize: 15.5 }}>{label}</div>
        {hint && <div style={{ fontSize: 13, color: C.sub }}>{hint}</div>}
      </div>
      {children}
    </div>
  );
}
