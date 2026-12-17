// Home Hub — src/modules/settings/WhoChips.jsx
// Pick whose a calendar is: everyone, or one or more family members.
import React from "react";
import { chipStyle } from "../../ui/atoms.jsx";

export function WhoChips({ value, members, onChange, disabled, label }) {
  const ids = Array.isArray(value) ? value : [];
  const toggle = (id) => onChange(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
  const small = { ...chipStyle(false), minHeight: 34, padding: "4px 12px", fontSize: 12.5 };
  const on = (active) => ({ ...chipStyle(active), minHeight: 34, padding: "4px 12px", fontSize: 12.5 });
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }} role="group" aria-label={label}>
      <button disabled={disabled} aria-pressed={ids.length === 0} onClick={() => onChange([])} style={ids.length === 0 ? on(true) : small}>Everyone</button>
      {members.map((m) => (
        <button key={m.id} disabled={disabled} aria-pressed={ids.includes(m.id)} onClick={() => toggle(m.id)} style={on(ids.includes(m.id))}>{m.name}</button>
      ))}
    </div>
  );
}
