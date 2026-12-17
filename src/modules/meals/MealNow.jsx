// Home Hub — src/modules/meals/MealNow.jsx (1.35.0)
// At the top of a meal on the week plan (after the plan is made):
//   • ✦ Suggest something else — one new idea for that meal; "Use this" puts it on the plan (saving its recipe
//     and offering only what's missing to buy).
//   • For today and the last couple of days: ✓ We had this / We had something else — what was actually
//     cooked comes off the pantry (a saved recipe's ingredients, or the pantry things you tick), the plan
//     shows what you had, and the planned meal can move to a free day. Marked by mistake? Undo.
import { useState } from "react";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { filterRecipes, findRecipeByTitle } from "../../core/meals.js";
import { cellDate, freeDaysFor } from "../../core/cooked.js";
import { field } from "./bits.jsx";

const when = (ago, date) => (ago === 0 ? "Today" : ago === 1 ? "Yesterday" : new Date(date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long" }));
const box = { background: "#FFF7EF", border: `1.5px solid #FFE0C7`, borderRadius: 18, padding: 14, marginBottom: 14 };
const link = { border: "none", background: "transparent", color: C.blueDeep, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "inherit", minHeight: 40, padding: "6px 4px" };

// ---- ✦ Suggest something else ----
export function SwapIdea({ day, slot, onSuggest, onUse }) {
  const [state, setState] = useState(null); // null | { loading } | { meal } | { error }
  const ask = async () => {
    setState({ loading: true });
    try { setState({ meal: await onSuggest(day, slot) }); } catch (e) { setState({ error: e.message || "Couldn't find another idea — try again" }); }
  };
  if (!state) return <BigButton tint={C.peach} deep={C.peachDeep} style={{ minHeight: 44 }} onClick={ask}>✦ Suggest something else</BigButton>;
  if (state.loading) return <div data-testid="swap-loading" style={{ ...box, color: C.peachDeep, fontWeight: 700 }}>✦ Finding another idea for {day} {slot.toLowerCase()}… (about a minute)</div>;
  if (state.error) return <div style={{ ...box, color: C.blushDeep, fontWeight: 600 }}>{state.error} <button style={link} onClick={ask}>Try again</button></div>;
  const m = state.meal;
  return (
    <div data-testid="swap-idea" style={box}>
      <div style={{ fontSize: 12, fontWeight: 800, color: C.peachDeep, textTransform: "uppercase", letterSpacing: 0.5 }}>Another idea</div>
      <div style={{ fontWeight: 800, fontSize: 18, color: C.ink, margin: "2px 0" }}>{m.dish}</div>
      {m.why && <div style={{ fontSize: 13.5, color: C.sub }}>{m.why}</div>}
      {m.uses && m.uses.length > 0 && <div style={{ fontSize: 13.5, color: C.mintDeep, marginTop: 4 }}>From the pantry: {m.uses.join(", ")}</div>}
      {m.needs && m.needs.length > 0 && <div style={{ fontSize: 13.5, color: C.ink, marginTop: 2 }}>To buy: {m.needs.map((n) => (typeof n === "string" ? n : n.name)).join(", ")}</div>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
        <BigButton tint={C.peach} deep={C.peachDeep} style={{ minHeight: 44 }} onClick={() => onUse(day, slot, m)}>Use this</BigButton>
        <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={ask}>Another idea</BigButton>
      </div>
    </div>
  );
}

// ---- what was actually cooked ----
export function CookedPanel({ day, slot, planned, cooked, todayKey, onHadThis, onUndo, onElse }) {
  const { date, ago } = cellDate(day, todayKey);
  if (cooked) return (
    <div data-testid="cooked" style={{ ...box, background: "#EAF8F0", borderColor: "#C7EBD7" }}>
      <span style={{ color: C.mintDeep, fontWeight: 700 }}>✓ {when(ago, date)}: {cooked}</span>
      <span style={{ color: C.sub, fontSize: 13.5 }}> — taken off the pantry.</span>
      <div><button style={link} onClick={onElse}>Change what we had</button><button style={link} onClick={onUndo}>Undo</button></div>
    </div>
  );
  return (
    <div style={{ ...box, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 180, fontSize: 14, color: C.ink }}>{when(ago, date)}{planned ? <> — <b>{planned}</b></> : ""}. Cooked it? It comes off the pantry.</span>
      {planned && <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 44 }} onClick={onHadThis}>✓ We had this</BigButton>}
      <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={onElse}>{planned ? "We had something else" : "We had…"}</BigButton>
    </div>
  );
}

// "We had something else": what (a saved recipe or anything typed) → for anything that isn't a saved recipe,
// what it used from the pantry → where the planned meal goes. Then onSave({ dish, recipe, items, moveTo }).
export function HadSomethingElse({ day, slot, planned, recipes, pantry, plan, todayKey, onSave, onBack }) {
  const [step, setStep] = useState("what");
  const [q, setQ] = useState("");
  const [dish, setDish] = useState("");
  const [used, setUsed] = useState({});       // pantry id → amount text ("" = some)
  const [moveTo, setMoveTo] = useState("");
  const recipe = findRecipeByTitle(recipes, dish);
  const list = filterRecipes(recipes, { meal: "All", effort: "All", q }).slice(0, 12);
  const free = freeDaysFor(plan, slot, day, todayKey);
  const askMove = planned && planned.toLowerCase() !== dish.toLowerCase();
  const save = () => onSave({ dish, recipe, moveTo: askMove ? moveTo : "",
    items: recipe ? [] : Object.entries(used).map(([id, a]) => ({ id, amount: a === "" ? null : Number(a) })).filter((x) => x.amount === null || isFinite(x.amount)) });
  const pick = (name) => {
    const r = findRecipeByTitle(recipes, name);
    const moving = planned && planned.toLowerCase() !== name.toLowerCase();
    setDish(name);
    if (r && !moving) onSave({ dish: name, recipe: r, items: [], moveTo: "" });   // nothing more to ask
    else setStep(r ? "planned" : "uses");
  };
  const items = (pantry && pantry.items) || [];
  return (
    <div data-testid="had-else" style={box}>
      {step === "what" && <>
        <div style={{ fontWeight: 800, fontSize: 16, color: C.ink, marginBottom: 8 }}>What did you have{planned ? " instead" : ""}?</div>
        <input aria-label="What we had" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && q.trim() && pick(q.trim())} placeholder="Search saved recipes, or type anything…" style={{ ...field, width: "100%" }} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
          {list.map((r) => <button key={r.id} onClick={() => pick(r.title)} style={{ border: `1.5px solid ${C.line}`, background: "#fff", borderRadius: 999, padding: "8px 14px", minHeight: 40, fontFamily: "inherit", fontWeight: 600, fontSize: 14, cursor: "pointer", color: C.ink }}>📖 {r.title}</button>)}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {q.trim() && !findRecipeByTitle(recipes, q.trim()) && <BigButton style={{ minHeight: 44 }} onClick={() => pick(q.trim())}>Use “{q.trim()}”</BigButton>}
          <button style={link} onClick={onBack}>Back</button>
        </div>
      </>}
      {step === "uses" && <>
        <div style={{ fontWeight: 800, fontSize: 16, color: C.ink }}>What did “{dish}” use from the pantry?</div>
        <div style={{ fontSize: 13.5, color: C.sub, margin: "2px 0 8px" }}>Tick what went in and how much (leave the amount blank for “some”). Or skip.</div>
        <div style={{ maxHeight: 260, overflowY: "auto" }}>
          {items.length === 0 && <div style={{ color: C.sub, fontSize: 14 }}>The pantry is empty.</div>}
          {items.map((it) => {
            const on = it.id in used;
            return (
              <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: "2px 4px" }}>
                <input type="checkbox" aria-label={`Used ${it.name}`} checked={on} onChange={() => setUsed((u) => { const n = { ...u }; if (on) delete n[it.id]; else n[it.id] = ""; return n; })} style={{ width: 20, height: 20, accentColor: C.mintDeep }} />
                <span style={{ flex: 1, fontSize: 14.5, color: C.ink }}>{it.name} <span style={{ color: C.sub, fontSize: 12.5 }}>{it.amount !== null ? `(${it.amount}${it.unit ? " " + it.unit : ""})` : ""}</span></span>
                {on && <><input aria-label={`How much ${it.name}`} inputMode="decimal" value={used[it.id]} onChange={(e) => setUsed((u) => ({ ...u, [it.id]: e.target.value }))} placeholder="some" style={{ ...field, width: 80, minHeight: 38, padding: "6px 8px" }} /><span style={{ fontSize: 13, color: C.sub, minWidth: 24 }}>{it.unit}</span></>}
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <BigButton style={{ minHeight: 44 }} onClick={() => (askMove ? setStep("planned") : save())}>Next</BigButton>
          <button style={link} onClick={() => setStep("what")}>Back</button>
        </div>
      </>}
      {step === "planned" && <>
        <div style={{ fontWeight: 800, fontSize: 16, color: C.ink }}>And “{planned}”?</div>
        <div style={{ fontSize: 13.5, color: C.sub, margin: "2px 0 8px" }}>Its ingredients are still in the pantry. Move it to another day, or leave it off.</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {free.map(({ day: d, ahead }) => <button key={d} aria-pressed={moveTo === d} onClick={() => setMoveTo(d)} style={{ border: "none", borderRadius: 999, padding: "8px 14px", minHeight: 40, fontFamily: "inherit", fontWeight: 700, fontSize: 14, cursor: "pointer", background: moveTo === d ? C.blue : "#EEF5FE", color: moveTo === d ? "#fff" : C.ink }}>{ahead === 0 ? "Today" : ahead === 1 ? "Tomorrow" : d}</button>)}
          <button aria-pressed={moveTo === ""} onClick={() => setMoveTo("")} style={{ border: "none", borderRadius: 999, padding: "8px 14px", minHeight: 40, fontFamily: "inherit", fontWeight: 700, fontSize: 14, cursor: "pointer", background: moveTo === "" ? C.blue : "#EEF5FE", color: moveTo === "" ? "#fff" : C.ink }}>Leave it off</button>
        </div>
        {free.length === 0 && <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>No free {slot.toLowerCase()} this week.</div>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 44 }} onClick={save}>Save</BigButton>
          <button style={link} onClick={() => setStep(recipe ? "what" : "uses")}>Back</button>
        </div>
      </>}
    </div>
  );
}

// The top of the meal picker: what was cooked (today and the last couple of days) and ✦ Suggest something else.
export function MealTop({ day, slot, planned, cooked, canCook, recipes, pantry, plan, todayKey, onHadThis, onUndo, onCooked, onSuggest, onUse }) {
  const [elseOpen, setElseOpen] = useState(false);
  if (elseOpen) return <HadSomethingElse day={day} slot={slot} planned={cooked || planned} recipes={recipes} pantry={pantry} plan={plan} todayKey={todayKey}
    onBack={() => setElseOpen(false)} onSave={(x) => { setElseOpen(false); onCooked(x); }} />;
  return (
    <div data-testid="meal-top">
      {canCook && <CookedPanel day={day} slot={slot} planned={planned} cooked={cooked} todayKey={todayKey} onHadThis={onHadThis} onUndo={onUndo} onElse={() => setElseOpen(true)} />}
      {planned && !cooked && onSuggest && <div style={{ marginBottom: 14 }}><SwapIdea day={day} slot={slot} onSuggest={onSuggest} onUse={onUse} /></div>}
    </div>
  );
}
