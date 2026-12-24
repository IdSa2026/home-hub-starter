// Home Hub — src/modules/meals/RecipeOptions.jsx (1.40.0)
// Real recipes found on the agreed websites, shown as cards to choose from: where it's from, why it suits,
// a link to the page, and one tap to save it to the recipe box (Home Hub reads the page for the full recipe).
import { useState } from "react";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

export const isSaved = (recipes, o) => (recipes || []).some((r) => (r.sourceUrl && r.sourceUrl === o.url) || String(r.title || "").toLowerCase() === o.title.toLowerCase());

export function RecipeOptions({ options, recipes, onSave }) {
  const [state, setState] = useState({}); // url → "saving" | "saved" | error text
  const save = async (o) => {
    if (state[o.url] === "saving") return;
    setState((s) => ({ ...s, [o.url]: "saving" }));
    try { await onSave(o); setState((s) => ({ ...s, [o.url]: "saved" })); }
    catch (e) { setState((s) => ({ ...s, [o.url]: e.message || "Couldn't read that page — try again" })); }
  };
  return (
    <div data-testid="recipe-options" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8, margin: "6px 0" }}>
      {options.map((o, i) => {
        const st = state[o.url], saved = st === "saved" || isSaved(recipes, o);
        return (
          <div key={o.url} data-testid="recipe-option" data-url={o.url} style={{ background: "#FFFFFF", borderRadius: 16, padding: "12px 14px", border: `1.5px solid ${saved ? C.mintDeep : C.line}`, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>{i + 1} · {o.site}{o.minutes ? ` · ${o.minutes} min` : ""}</div>
            <div style={{ fontWeight: 700, fontSize: 16, color: C.ink, lineHeight: 1.3 }}>{o.title}</div>
            {o.why && <div style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.4 }}>{o.why}</div>}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: "auto" }}>
              {saved
                ? <span style={{ fontSize: 13.5, fontWeight: 700, color: C.mintDeep }}>In your recipes ✓</span>
                : <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 42, padding: "6px 14px" }} onClick={() => save(o)} label={`Save ${o.title}`}>{st === "saving" ? "Saving…" : "Save to recipes"}</BigButton>}
              <a href={o.url} target="_blank" rel="noreferrer" style={{ fontSize: 13.5, fontWeight: 600, color: C.skyDeep }}>Open page ↗</a>
            </div>
            {st && st !== "saving" && st !== "saved" && <div style={{ fontSize: 12.5, color: C.blushDeep }}>{st}</div>}
          </div>
        );
      })}
    </div>
  );
}
