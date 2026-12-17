// Home Hub — src/modules/kids/KidsCards.jsx
// v1.24.0 — the baby's first foods, the changeover-day bag checklist, and the "days have changed" banner.
// `fam` is the bundle App passes down: { members, presence, todayKey, kids, setKids, jobTime }.
import { handoversOn, toggleHandover } from "../../core/kids.js";
import { BigButton } from "../../ui/atoms.jsx";
import { C, SHADOW } from "../../ui/theme.js";

const card = { background: C.card, borderRadius: 24, boxShadow: SHADOW, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 };
const h2 = { margin: 0, fontSize: 18, fontWeight: 600, color: C.ink };

/* ---------------- first foods: the chart is in ./FirstFoods.jsx (v1.28.0) ---------------- */
export { FirstFoodsCards, FirstFoodsChart, FirstFoodsOverlay, FirstFoodsSummary, firstFoodsLine } from "./FirstFoods.jsx";

/* ---------------- changeover-day checklist ---------------- */
export function HandoverCard({ fam, compact }) {
  const { members, presence, todayKey, kids, setKids } = fam;
  const today = handoversOn(members, presence, todayKey, kids);
  if (!today.length) return null;
  return today.map(({ member, kind, items }) => {
    const left = items.filter((i) => !i.done).length;
    return (
      <section key={member.id} style={{ ...card, ...(compact ? { boxShadow: "none", padding: 0 } : {}) }} data-testid={`handover-${member.name}`} aria-label={`${member.name}'s changeover checklist`}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <h2 style={{ ...h2, flex: 1 }}>🎒 {member.name} {kind === "leaving" ? "goes today" : "arrives today"}</h2>
          <span style={{ fontSize: 13, color: left ? C.peachDeep : C.mintDeep, fontWeight: 600 }}>{left ? `${left} to go` : "All packed ✓"}</span>
        </div>
        <div style={{ fontSize: 13, color: C.sub }}>{kind === "leaving" ? "Pack the bag:" : "Check everything came back:"}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {items.map((i) => (
            <button key={i.text} aria-pressed={i.done} onClick={() => setKids((k) => toggleHandover(k, member.id, todayKey, i.text))}
              style={{ border: "none", borderRadius: 999, padding: "8px 14px", minHeight: 40, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 600,
                background: i.done ? C.mint : C.soft, color: i.done ? C.mintDeep : C.ink, textDecoration: i.done ? "line-through" : "none" }}>
              {i.done ? "✓ " : ""}{i.text}
            </button>
          ))}
        </div>
      </section>
    );
  });
}

/* ---------------- "days have changed" ---------------- */
export function ReplanBanner({ planner, compact }) {
  if (!planner || !planner.changes || !planner.changes.length) return null;
  return (
    <div data-testid="replan" style={{ background: "#FFF4D1", borderRadius: 16, padding: compact ? "8px 10px" : "10px 14px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 14, color: C.ink, lineHeight: 1.4 }}>
        📅 {planner.changesText} ({planner.changes.map((c) => c.day).join(", ")}).
      </span>
      <BigButton tint={C.butter} deep={C.butterDeep} style={{ minHeight: 40, padding: "6px 14px" }} onClick={planner.updateForChanges}>
        {planner.updating ? "Updating…" : "Update the plan"}
      </BigButton>
    </div>
  );
}
