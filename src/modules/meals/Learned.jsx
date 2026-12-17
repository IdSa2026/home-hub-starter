// Home Hub — src/modules/meals/Learned.jsx
// "What Home Hub has learned": things the family told the meal assistant, the kinds of meals they keep
// approving, and what they swap out — all used by the assistant and the week planner (1.21.0).
// Anything wrong can be removed (parent PIN).
import { forgetLearned, mealTypes, normalizeTastes } from "../../core/tastes.js";
import { C } from "../../ui/theme.js";

const KIND = { like: ["Likes", C.mintDeep], dislike: ["Doesn't like", C.butterDeep], never: ["Never", C.blushDeep], note: ["Noted", C.skyDeep] };

export function Learned({ tastes, setTastes, members, parent }) {
  const t = normalizeTastes(tastes);
  const types = mealTypes(t);
  const swapped = [...new Set(t.swapped.slice(-8).map((x) => x.dish))];
  if (!t.learned.length && !types.cuisines.length && !swapped.length) {
    return <div style={{ fontSize: 13, color: C.sub, marginTop: 10 }} data-testid="learned">Tell the meal assistant what the family likes — it remembers, and so does the week planner.</div>;
  }
  const who = (l) => (l.who ? ((members.find((m) => m.id === l.who) || {}).name || "Someone") : "Family");
  const forget = (id) => parent.require(() => setTastes((x) => forgetLearned(x, id)), "Enter the parent PIN to change what Home Hub has learned");
  return (
    <div style={{ marginTop: 12, borderTop: `1.5px solid ${C.line}`, paddingTop: 10 }} data-testid="learned">
      <div style={{ fontSize: 12.5, fontWeight: 700, color: C.sub, letterSpacing: 0.4, marginBottom: 6 }}>WHAT HOME HUB HAS LEARNED</div>
      {t.learned.slice().reverse().map((l) => (
        <div key={l.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", fontSize: 13.5, color: C.ink }} data-testid="learned-item">
          <span style={{ fontSize: 11.5, fontWeight: 700, color: KIND[l.kind][1], minWidth: 84 }}>{KIND[l.kind][0]}</span>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><b style={{ fontWeight: 600 }}>{who(l)}</b> · {l.text}</span>
          <button onClick={() => forget(l.id)} aria-label={`Forget: ${l.text}`} style={{ border: "none", background: "transparent", color: C.sub, cursor: "pointer", fontSize: 15, padding: "4px 8px" }}>✕</button>
        </div>
      ))}
      {types.cuisines.length > 0 && <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>Meals you usually approve: {types.cuisines.map(([c, n]) => `${c} (${n})`).join(", ")}</div>}
      {swapped.length > 0 && <div style={{ fontSize: 13, color: C.sub, marginTop: 4 }}>Swapped out lately (suggested less): {swapped.join(", ")}</div>}
    </div>
  );
}
