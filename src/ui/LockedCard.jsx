// Home Hub — src/ui/LockedCard.jsx
// Shown in place of a parents-only screen until the PIN is entered.
import { C } from "./theme.js";

export function LockedCard({ what, onUnlock }) {
  return (
    <div style={{ maxWidth: 460, margin: "40px auto", textAlign: "center", background: C.card, borderRadius: 24, padding: "34px 24px", border: `1px solid ${C.line}` }}>
      <div style={{ fontSize: 44 }}>🔒</div>
      <div style={{ fontWeight: 800, fontSize: 20, color: C.ink, marginTop: 8 }}>{what} is for parents</div>
      <div style={{ fontSize: 14.5, color: C.sub, margin: "6px 0 18px" }}>Enter the parent PIN to continue.</div>
      <button onClick={onUnlock} style={{ border: "none", borderRadius: 18, padding: "14px 28px", background: C.lilac, color: C.lilacDeep, fontWeight: 800, fontSize: 16, cursor: "pointer", fontFamily: "inherit" }}>Unlock</button>
    </div>
  );
}
