// Home Hub — src/modules/meals/bits.jsx
// Small shared pieces for the recipes, planner and shopping screens.
import { effortLabel, recipeEffort } from "../../core/meals.js";
import { C } from "../../ui/theme.js";

export const field = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "11px 12px", fontFamily: "inherit", fontSize: 15, minWidth: 0, boxSizing: "border-box" };

export function pill(on) {
  return { borderRadius: 999, border: "none", padding: "8px 15px", minHeight: 38, cursor: "pointer", fontFamily: "inherit", fontWeight: on ? 600 : 500, fontSize: 13.5, background: on ? C.ink : C.soft, color: on ? "#FFFFFF" : C.ink };
}

const EFFORT_ICON = { quick: "⚡", easy: "🙂", weekend: "🕰️" };
export function RecipeTags({ r, small }) {
  const s = { fontSize: small ? 11 : 12.5, fontWeight: 600, borderRadius: 999, padding: small ? "2px 8px" : "4px 10px" };
  const e = recipeEffort(r);
  return (
    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
      <span style={{ ...s, background: C.lilac, color: C.lilacDeep }}>{r.cuisine || "Other"}</span>
      <span style={{ ...s, background: C.butter, color: C.butterDeep }}>{EFFORT_ICON[e]} {effortLabel(e)}</span>
      {(r.meals || ["Dinner"]).map((m) => <span key={m} style={{ ...s, background: C.blush, color: C.blushDeep }}>{m}</span>)}
    </div>
  );
}
