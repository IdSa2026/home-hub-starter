// Home Hub — src/ui/PinPad.jsx
// Big touch-friendly number pad for the parent PIN.
//   mode "enter": type the PIN once → onSubmit(pin) returns true (ok) or false (wrong)
//   mode "set":   type a new PIN twice → onSubmit(pin)
import { useState } from "react";
import { PIN_LENGTH } from "../core/pin.js";
import { C } from "./theme.js";

export function PinPad({ mode = "enter", title, subtitle, onSubmit, onCancel }) {
  const [digits, setDigits] = useState("");
  const [first, setFirst] = useState(null); // set mode: first entry
  const [error, setError] = useState("");

  const heading = title || (mode === "set" ? (first ? "Enter the PIN again" : "Choose a 4-digit parent PIN") : "Parent PIN");

  const press = (d) => {
    if (digits.length >= PIN_LENGTH) return;
    const next = digits + d;
    setError("");
    setDigits(next);
    if (next.length === PIN_LENGTH) setTimeout(() => finish(next), 120);
  };
  const finish = (pin) => {
    if (mode === "set") {
      if (!first) { setFirst(pin); setDigits(""); return; }
      if (pin !== first) { setError("Those didn't match — start again"); setFirst(null); setDigits(""); return; }
      onSubmit(pin);
      return;
    }
    const ok = onSubmit(pin);
    if (!ok) { setError("Wrong PIN"); setDigits(""); }
  };

  const key = (label, onClick, extra = {}) => (
    <button key={label} onClick={onClick}
      style={{
        height: 64, borderRadius: 20, border: "none", cursor: "pointer", fontFamily: "inherit",
        fontSize: 26, fontWeight: 800, background: "#F1F5FA", color: C.ink, ...extra,
      }}>{label}</button>
  );

  return (
    <div style={{ width: 300, maxWidth: "100%", margin: "0 auto", textAlign: "center" }}>
      <div style={{ fontSize: 30, marginBottom: 4 }}>🔒</div>
      <div style={{ fontWeight: 800, fontSize: 19, color: C.ink }}>{heading}</div>
      {subtitle && <div style={{ fontSize: 13.5, color: C.sub, marginTop: 4 }}>{subtitle}</div>}
      <div style={{ display: "flex", gap: 14, justifyContent: "center", margin: "18px 0 6px" }} aria-label={`${digits.length} of ${PIN_LENGTH} digits entered`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} style={{ width: 16, height: 16, borderRadius: 8, background: i < digits.length ? C.lilacDeep : "#E6E1F5" }} />
        ))}
      </div>
      <div style={{ minHeight: 20, fontSize: 13.5, fontWeight: 700, color: C.blushDeep }}>{error}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginTop: 6 }}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => key(d, () => press(d)))}
        {key(onCancel ? "Cancel" : "", onCancel || (() => {}), { fontSize: 15, background: onCancel ? "#F1F5FA" : "transparent", cursor: onCancel ? "pointer" : "default" })}
        {key("0", () => press("0"))}
        {key("⌫", () => { setDigits((v) => v.slice(0, -1)); setError(""); }, { fontSize: 22 })}
      </div>
    </div>
  );
}

// Full-screen modal wrapper around the pad.
export function PinModal(props) {
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(62,58,82,0.35)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: C.card, borderRadius: 28, padding: "26px 24px", boxShadow: "0 20px 60px rgba(62,58,82,0.25)" }}>
        <PinPad {...props} />
      </div>
    </div>
  );
}
