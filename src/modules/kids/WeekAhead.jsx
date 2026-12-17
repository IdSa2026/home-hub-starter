// Home Hub — src/modules/kids/WeekAhead.jsx
// v1.24.0 — the Sunday "week ahead": four short steps — the week and who's home, meals, shopping, the kids.
// Opened from Home (a nudge on Saturday and Sunday afternoons, and a button any time).
import { useState } from "react";
import { weekAhead, servingsOn } from "../../core/family.js";
import { agendaTime } from "../../core/home.js";
import { normalizeMealPlan } from "../../core/recipes.js";
import { checklistOf, normalizeKids, trackedBabies, weekAheadDays } from "../../core/kids.js";
import { groceryList, listSummary } from "../../core/stores.js";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { FirstFoodsSummary, ReplanBanner } from "./KidsCards.jsx";

const STEPS = ["The week", "Meals", "Shopping", "The kids"];
const row = { display: "flex", gap: 10, alignItems: "flex-start", borderTop: `1px solid ${C.line}`, padding: "9px 2px" };
const tag = (bg, fg) => ({ background: bg, color: fg, borderRadius: 999, padding: "3px 10px", fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap" });

export function WeekAhead({ fam, events, planner, mealPlan, shopping, servings, go, onClose, portrait }) {
  const [step, setStep] = useState(0);
  const { members, presence, todayKey, setKids } = fam;
  const days = weekAheadDays(todayKey, events, members, presence);
  const plan = normalizeMealPlan(mealPlan);
  const dayName = (key) => weekAhead(key)[0].day;
  const sum = listSummary(shopping);
  const list = groceryList(shopping) || { name: "Shopping", items: [] };
  const left = list.items.filter((i) => !i.done);
  const others = sum.filter((l) => l.id !== list.id && l.left);
  const finish = () => { setKids((k) => ({ ...normalizeKids(k), reviewed: todayKey })); onClose(); };
  const shared = members.filter((m) => checklistOf(m).length || (m.days && m.days.calendar));

  return (
    <div role="dialog" aria-label="The week ahead" data-testid="week-ahead"
      style={{ position: "fixed", inset: 0, zIndex: 140, background: "rgba(29,36,51,0.35)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: portrait ? 8 : 20 }}>
      <div style={{ background: C.bg, borderRadius: 24, width: "100%", maxWidth: 860, maxHeight: "100%", overflowY: "auto", padding: portrait ? 14 : 22, boxShadow: "0 20px 60px rgba(20,40,80,0.25)", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: C.ink, flex: 1 }}>The week ahead</h2>
          <button onClick={onClose} aria-label="Close" style={{ border: "none", background: "transparent", fontSize: 22, color: C.sub, cursor: "pointer" }}>✕</button>
        </div>
        <div role="tablist" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {STEPS.map((s, i) => (
            <button key={s} role="tab" aria-selected={i === step} onClick={() => setStep(i)}
              style={{ border: "none", borderRadius: 999, padding: "7px 14px", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer",
                background: i === step ? C.blue : i < step ? C.mint : C.soft, color: i === step ? "#fff" : C.ink }}>{i < step ? "✓ " : `${i + 1}. `}{s}</button>
          ))}
        </div>

        {step === 0 && (
          <div data-testid="wa-week">
            {days.map((d) => (
              <div key={d.key} style={row}>
                <span style={{ width: 86, flexShrink: 0, fontWeight: 700, color: C.blueDeep, fontSize: 14.5 }}>{d.label}</span>
                <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                  {d.events.slice(0, 4).map((e) => <span key={e.id + d.key} style={{ fontSize: 14, color: C.ink }}><span style={{ color: C.sub }}>{agendaTime(e)}</span> · {e.title}</span>)}
                  {d.events.length > 4 && <span style={{ fontSize: 13, color: C.sub }}>+{d.events.length - 4} more</span>}
                  {!d.events.length && <span style={{ fontSize: 13.5, color: C.sub }}>Nothing on</span>}
                </span>
                <span style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
                  {d.changeovers.map((c) => <span key={c.name} style={tag("#FFE6D3", C.peachDeep)}>🎒 {c.name} {c.kind === "leaving" ? "goes" : "arrives"}</span>)}
                  {d.away.map((n) => <span key={n} style={tag(C.soft, C.sub)}>{n} away</span>)}
                </span>
              </div>
            ))}
          </div>
        )}

        {step === 1 && (
          <div data-testid="wa-meals" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <ReplanBanner planner={planner} />
            {days.map((d) => {
              const p = plan[dayName(d.key)] || {};
              return (
                <div key={d.key} style={row}>
                  <span style={{ width: 86, flexShrink: 0, fontWeight: 700, color: C.peachDeep, fontSize: 14.5 }}>{d.label}<div style={{ fontWeight: 500, fontSize: 12, color: C.sub }}>for {servingsOn(servings, members, presence, d.key)}</div></span>
                  <span style={{ flex: 1, fontSize: 14, color: p.Dinner ? C.ink : C.sub }}>{p.Dinner ? <><b>Dinner:</b> {p.Dinner}</> : "No dinner planned"}{p.Lunch ? <span style={{ color: C.sub }}> · Lunch: {p.Lunch}</span> : null}</span>
                </div>
              );
            })}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <BigButton onClick={planner.planWeek}>{planner.planning ? "Planning…" : "Plan my week"}</BigButton>
              <BigButton tint={C.soft} onClick={() => { onClose(); go("assistant"); }}>Open the meal planner</BigButton>
            </div>
          </div>
        )}

        {step === 2 && (
          <div data-testid="wa-shopping" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: 15, color: C.ink }}><b>{list.name}:</b> {left.length ? `${left.length} thing${left.length === 1 ? "" : "s"} to get` : "nothing on the list"}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {left.slice(0, 18).map((i) => <span key={i.id || i.name} style={tag(C.soft, C.ink)}>{i.name}</span>)}
              {left.length > 18 && <span style={tag(C.soft, C.sub)}>+{left.length - 18} more</span>}
            </div>
            {others.map((l) => <div key={l.id} style={{ fontSize: 14.5, color: C.ink }}>{l.emoji} <b>{l.name}:</b> {l.items.slice(0, 8).map((i) => i.name).join(", ")}{l.left > 8 ? ` +${l.left - 8} more` : ""}</div>)}
            <div><BigButton tint={C.soft} onClick={() => { onClose(); go("shopping"); }}>Open shopping</BigButton></div>
          </div>
        )}

        {step === 3 && (
          <div data-testid="wa-kids" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {shared.map((m) => {
              const co = days.flatMap((d) => d.changeovers.filter((c) => c.name === m.name).map((c) => `${d.label} (${c.kind === "leaving" ? "goes" : "arrives"})`));
              const home = days.filter((d) => !d.away.includes(m.name)).map((d) => d.label.split(" ")[0]);
              return (
                <div key={m.id} style={{ fontSize: 14.5, color: C.ink, lineHeight: 1.5 }}>
                  <b>{m.name}</b> is home {home.length === 7 ? "all week" : home.length ? home.join(", ") : "none of these days"}.
                  {co.length ? ` Changeovers: ${co.join(", ")}.` : ""}
                  {checklistOf(m).length ? ` The bag checklist will show on those days.` : " Add a bag checklist in Settings → Household members."}
                </div>
              );
            })}
            {trackedBabies(members, todayKey).map((m) => <FirstFoodsSummary key={m.id} fam={fam} member={m} portrait={portrait} />)}
            <div><BigButton tint={C.soft} onClick={() => { onClose(); go("chores"); }}>Open Tasks</BigButton></div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
          {step > 0 && <BigButton tint={C.soft} onClick={() => setStep(step - 1)}>Back</BigButton>}
          {step < STEPS.length - 1 ? <BigButton onClick={() => setStep(step + 1)}>Next</BigButton> : <BigButton tint={C.mint} deep={C.mintDeep} onClick={finish}>Done — have a good week</BigButton>}
        </div>
      </div>
    </div>
  );
}
