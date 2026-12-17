// Home Hub — src/modules/meals/WeekPlanner.jsx
// The week's meal grid. Tap a slot to pick a saved recipe (or type anything); set how many you're
// cooking for; build the week's shopping list in one tap (with a review step).
import { useState } from "react";
import { EFFORTS, buildListFromPlan, filterRecipes, findRecipeByTitle, shoppingLabel } from "../../core/meals.js";
import { MEAL_SLOTS, normalizeMealPlan } from "../../core/recipes.js";
import { BigButton, Card, SectionTitle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { field, pill } from "./bits.jsx";
import { ShopChecklist, toAdd } from "./ShopChecklist.jsx";
import { MealTop } from "./MealNow.jsx";
import { canMarkCooked, cellDate, cookedDish, planAfterSwap, recordCooked, unrecordCooked } from "../../core/cooked.js";
import { logMeal } from "../../core/tastes.js";
import { ReadyByRow } from "./CookTimes.jsx";
import { cookPlan, nextDate, readyBy, timeText, withReadyOn } from "../../core/mealTimes.js";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const CATS = ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"];

// servingsFor (optional): () => (day) => portions that day — fewer when a child in shared care is away.
// While the week is being planned: what it's doing and how long it's been (it takes a few minutes), and if it
// fails, why — kept on screen until dismissed (1.32.1).
function PlanProgress({ progress, onRetry, onClose }) {
  if (!progress) return null;
  if (progress.error) return (
    <div data-testid="plan-error" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", background: "#FFE2E9", color: C.blushDeep, borderRadius: 14, padding: "10px 14px", margin: "4px 0 10px", fontSize: 14, fontWeight: 600 }}>
      <span style={{ flex: 1, minWidth: 200 }}>{progress.error}</span>
      <BigButton tint="#FFFFFF" deep={C.blushDeep} style={{ minHeight: 38 }} onClick={onRetry}>Try again</BigButton>
      <button aria-label="Dismiss" onClick={onClose} style={{ border: "none", background: "transparent", color: C.blushDeep, fontSize: 18, cursor: "pointer", minWidth: 36, minHeight: 36 }}>×</button>
    </div>
  );
  const secs = Math.max(0, Math.floor((Date.now() - progress.startedAt) / 1000));
  const pct = Math.min(95, Math.round((secs / 180) * 100));
  return (
    <div data-testid="plan-progress" style={{ background: "#FFF2E8", borderRadius: 14, padding: "10px 14px", margin: "4px 0 10px", fontSize: 14, color: C.ink }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: 700 }}>
        <span>✦ Planning your week…</span><span style={{ fontVariantNumeric: "tabular-nums", color: C.peachDeep }}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
      </div>
      <div style={{ height: 6, background: "#FFFFFF", borderRadius: 99, margin: "8px 0", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: C.peachDeep, borderRadius: 99, transition: "width 1s linear" }} />
      </div>
      <div style={{ color: C.sub, fontSize: 13 }}>{progress.step} This usually takes 2 to 3 minutes — keep Home Hub open (other pages are fine).</div>
    </div>
  );
}

export function WeekPlanner({ recipes, mealPlan, setMealPlan, servings, setServings, onPlanWeek, planning, addItemsToShopping, activeListName, compact, servingsFor, progress, onCloseProgress, pantry, setPantry, todayKey, planner, setTastes, notify, settings, setSettings }) {
  const [picking, setPicking] = useState(null); // { day, slot }
  const [review, setReview] = useState(null);   // build result + unticked set
  const plan = normalizeMealPlan(mealPlan);
  const setCell = (day, slot, value) => setMealPlan((prev) => { const p = normalizeMealPlan(prev); p[day][slot] = value; return p; });
  const filled = DAYS.reduce((n, d) => n + MEAL_SLOTS.filter((s) => plan[d][s]).length, 0);

  const perDay = servingsFor ? servingsFor() : null;
  const fewer = (d) => (perDay && perDay(d) < servings ? <span title="Fewer at home this day" style={{ fontWeight: 600, color: C.sub, fontSize: 12 }}> · {perDay(d)}</span> : null);
  // 1.36.0 — when to start cooking, for a meal's next date
  const timesFor = (d, s) => {
    const date = todayKey ? nextDate(d, todayKey) : null, recipe = findRecipeByTitle(recipes, plan[d][s]);
    if (!date || !settings) return null;
    const ready = readyBy(settings, date, s);
    return ready ? { date, ready, usual: readyBy({ mealTimes: settings.mealTimes }, date, s), ...cookPlan(recipe, ready) } : null;
  };
  const startTag = (d, s) => { const t = findRecipeByTitle(recipes, plan[d][s]) && timesFor(d, s); return t && t.start ? <span data-cook-start style={{ display: "block", fontSize: 11, fontWeight: 600, color: C.sub, marginTop: 2 }}>🍳 {timeText(t.start)}</span> : null; };
  // 1.35.0 — what was actually cooked comes off the pantry; the plan shows it; the planned meal can move.
  const markCooked = (day, slot, { dish, recipe, items, moveTo }) => {
    const { date } = cellDate(day, todayKey);
    const r = recipe || findRecipeByTitle(recipes, dish);
    setPantry((p) => recordCooked(p, { date, slot, dish, recipe: r, servings: perDay ? perDay(day) : servings, items }));
    if (plan[day][slot] !== dish || moveTo) setMealPlan((prev) => planAfterSwap(prev, day, slot, dish, moveTo));
    if (slot === "Dinner" && setTastes) setTastes((t) => logMeal(t, date, dish));   // the dinner log (thumbs, the planner's memory)
    if (notify) notify(`${dish} — ${r || (items && items.length) ? "taken off the pantry" : "noted"}${moveTo ? ` · ${plan[day][slot]} moved to ${moveTo}` : ""}`, "#D8F2E4");
    setPicking(null);
  };
  const openReview = () => { const b = buildListFromPlan(plan, recipes, perDay || servings); setReview({ ...b, items: b.items.map((x) => ({ ...x, keep: true })) }); };

  return (
    <Card style={{ overflowX: "auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
        <SectionTitle tint={C.peach}>This week's meals</SectionTitle>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#FFF2E8", borderRadius: 14, padding: "4px 8px" }} aria-label="Cooking for">
            <span style={{ fontSize: 13, fontWeight: 800, color: C.peachDeep }}>Cooking for</span>
            <BigButton tint={C.peach} deep={C.peachDeep} style={{ minHeight: 36, padding: "4px 12px" }} onClick={() => setServings(Math.max(1, servings - 1))}>−</BigButton>
            <span style={{ fontWeight: 900, minWidth: 18, textAlign: "center" }} data-testid="servings">{servings}</span>
            <BigButton tint={C.peach} deep={C.peachDeep} style={{ minHeight: 36, padding: "4px 12px" }} onClick={() => setServings(Math.min(20, servings + 1))}>+</BigButton>
          </div>
          <BigButton tint={C.peach} deep={C.peachDeep} style={{ minHeight: 44 }} onClick={onPlanWeek}>{planning ? "Planning…" : "✦ Plan my week"}</BigButton>
          <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 44 }} onClick={openReview}>🛒 Shopping list from this week</BigButton>
        </div>
      </div>
      <PlanProgress progress={progress} onRetry={onPlanWeek} onClose={onCloseProgress} />
      <div style={{ fontSize: 13, color: C.sub, marginBottom: 10 }}>Tap a meal to pick a saved recipe or type anything. {filled ? `${filled} meals planned.` : ""}</div>

      {compact ? (
        // phone: one small card per day, the four meals in a 2 × 2 grid
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {DAYS.map((d) => (
            <div key={d} style={{ background: "#FFFFFF", border: `1px solid ${C.line}`, borderRadius: 16, padding: 10 }}>
              <div style={{ fontWeight: 800, color: C.peachDeep, fontSize: 14, marginBottom: 6 }}>{d}{fewer(d)}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
                {MEAL_SLOTS.map((s) => {
                  const v = plan[d][s];
                  const linked = !!findRecipeByTitle(recipes, v);
                  return (
                    <button key={s} aria-label={`${d} ${s}`} onClick={() => setPicking({ day: d, slot: s })}
                      style={{ minHeight: 52, borderRadius: 12, border: `1px solid ${linked ? C.peach : C.line}`, background: linked ? "#FFF2E8" : "#F7FAFE", padding: "6px 8px", fontFamily: "inherit", fontSize: 13, color: v ? C.ink : C.sub, textAlign: "left", cursor: "pointer", fontWeight: linked ? 700 : 500, lineHeight: 1.25, minWidth: 0, overflowWrap: "anywhere" }}>
                      <span style={{ display: "block", fontSize: 10.5, fontWeight: 800, color: C.peachDeep, textTransform: "uppercase", marginBottom: 2 }}>{s}</span>
                      {v ? <>{linked && "📖 "}{v}{startTag(d, s)}</> : "＋"}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
      <div style={{ minWidth: 620 }}>
        <div style={{ display: "grid", gridTemplateColumns: "56px repeat(4, 1fr)", gap: 6, marginBottom: 6 }}>
          <div />{MEAL_SLOTS.map((s) => <div key={s} style={{ fontSize: 12, fontWeight: 800, color: C.peachDeep, textTransform: "uppercase", textAlign: "center" }}>{s}</div>)}
        </div>
        {DAYS.map((d) => (
          <div key={d} style={{ display: "grid", gridTemplateColumns: "56px repeat(4, 1fr)", gap: 6, marginBottom: 6 }}>
            <div style={{ display: "flex", alignItems: "center", fontWeight: 800, color: C.peachDeep, fontSize: 14 }}>{d}{fewer(d)}</div>
            {MEAL_SLOTS.map((s) => {
              const v = plan[d][s];
              const linked = !!findRecipeByTitle(recipes, v);
              return (
                <button key={s} aria-label={`${d} ${s}`} onClick={() => setPicking({ day: d, slot: s })}
                  style={{ minHeight: 48, borderRadius: 12, border: `1px solid ${linked ? C.peach : C.line}`, background: linked ? "#FFF2E8" : "#F7FAFE", padding: "6px 8px", fontFamily: "inherit", fontSize: 13, color: v ? C.ink : C.sub, textAlign: "left", cursor: "pointer", fontWeight: linked ? 700 : 500, lineHeight: 1.25 }}>
                  {v ? <>{linked && "📖 "}{v}{startTag(d, s)}</> : "＋"}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      )}

      {picking && <PlanPicker recipes={recipes} day={picking.day} slot={picking.slot} current={plan[picking.day][picking.slot]}
        top={pantry && setPantry && todayKey ? <>
          {(() => { const t = timesFor(picking.day, picking.slot); return t && setSettings ? <ReadyByRow slot={picking.slot} ready={t.ready} usual={t.usual} start={t.start} minutes={t.minutes}
            label={new Date(t.date + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
            onReady={(time) => setSettings((x) => withReadyOn(x, t.date, picking.slot, time, todayKey))} /> : null; })()}
          <MealTop day={picking.day} slot={picking.slot} planned={plan[picking.day][picking.slot]} recipes={recipes} pantry={pantry} plan={plan} todayKey={todayKey}
          canCook={canMarkCooked(picking.day, todayKey)} cooked={cookedDish(pantry, cellDate(picking.day, todayKey).date, picking.slot)}
          onHadThis={() => markCooked(picking.day, picking.slot, { dish: plan[picking.day][picking.slot] })}
          onUndo={() => { setPantry((p) => unrecordCooked(p, cellDate(picking.day, todayKey).date, picking.slot)); setPicking(null); }}
          onCooked={(x) => markCooked(picking.day, picking.slot, x)}
          onSuggest={planner && planner.suggestOne} onUse={planner && ((d, s, m) => { setPicking(null); planner.takeSuggestion(d, s, m); })} /></> : null}
        onPick={(v) => { setCell(picking.day, picking.slot, v); setPicking(null); }} onClose={() => setPicking(null)} />}
      {review && <ListReview review={review} setReview={setReview} servings={servings} activeListName={activeListName} pantry={pantry} setPantry={setPantry} todayKey={todayKey}
        onAdd={(items) => { addItemsToShopping(items, `Added ${items.length} item${items.length === 1 ? "" : "s"} to ${activeListName}`); setReview(null); }} />}
    </Card>
  );
}

function Modal({ children, onClose, label }) {
  return (
    <div role="dialog" aria-label={label} onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 140, background: "rgba(62,58,82,0.35)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: C.card, borderRadius: 26, padding: 22, width: "min(680px, 100%)", maxHeight: "86vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(62,58,82,0.25)" }}>{children}</div>
    </div>
  );
}

function PlanPicker({ recipes, day, slot, current, onPick, onClose, top }) {
  const [q, setQ] = useState("");
  const [effort, setEffort] = useState("All");
  const [all, setAll] = useState(false);
  const [typed, setTyped] = useState(findRecipeByTitle(recipes, current) ? "" : current);
  const list = filterRecipes(recipes, { meal: all ? "All" : slot, effort, q });
  return (
    <Modal onClose={onClose} label="Pick a meal">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontWeight: 800, fontSize: 20, color: C.ink }}>{day} · {slot}</div>
        <BigButton tint="#F1F6FC" style={{ minHeight: 40, padding: "6px 14px" }} onClick={onClose}>Close</BigButton>
      </div>
      {top}
      {top && current && <div style={{ fontSize: 13, fontWeight: 700, color: C.sub, margin: "0 0 8px" }}>Or change the plan — pick a saved recipe or type a meal:</div>}
      <input aria-label="Search saved recipes" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search saved recipes…" style={{ ...field, width: "100%" }} />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "10px 0" }}>
        {[{ id: "All", label: "Any effort" }, ...EFFORTS].map((e) => <button key={e.id} onClick={() => setEffort(e.id)} style={pill(effort === e.id, C.butter, C.butterDeep)}>{e.label}</button>)}
        <button onClick={() => setAll((a) => !a)} style={pill(all, C.lilac, C.lilacDeep)}>{all ? "Showing all meals" : `Only ${slot.toLowerCase()} recipes`}</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 8, marginBottom: 14 }}>
        {list.length === 0 && <div style={{ color: C.sub, fontSize: 14 }}>No saved recipes match.</div>}
        {list.map((r) => (
          <button key={r.id} onClick={() => onPick(r.title)} style={{ textAlign: "left", border: `1.5px solid ${r.title === current ? C.peachDeep : C.line}`, borderRadius: 14, padding: "10px 12px", background: "#FFFFFF", cursor: "pointer", fontFamily: "inherit" }}>
            <div style={{ fontWeight: 800, color: C.ink, fontSize: 14.5 }}>{r.title}</div>
            <div style={{ fontSize: 12, color: C.sub }}>{r.cuisine || "Other"} · {r.minutes} min</div>
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input aria-label="Or type a meal" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && typed.trim() && onPick(typed.trim())} placeholder="…or type anything (e.g. Leftovers, Takeaway)" style={{ ...field, flex: 1, minWidth: 200 }} />
        <BigButton tint={C.peach} deep={C.peachDeep} style={{ minHeight: 44 }} onClick={() => typed.trim() && onPick(typed.trim())}>Use this</BigButton>
        {current && <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={() => onPick("")}>Clear</BigButton>}
      </div>
    </Modal>
  );
}

function ListReview({ review, setReview, servings, activeListName, onAdd, pantry, setPantry, todayKey }) {
  const keep = review.items.filter((i) => i.keep);
  return (
    <Modal onClose={() => setReview(null)} label="Shopping list from this week">
      <div style={{ fontWeight: 800, fontSize: 20, color: C.ink }}>Shopping list from this week</div>
      <div style={{ fontSize: 14, color: C.sub, margin: "4px 0 12px" }}>
        {review.meals} planned meal{review.meals === 1 ? "" : "s"} from {review.recipes.length} recipe{review.recipes.length === 1 ? "" : "s"}, for {servings}. The same things are combined into one line.
        Untick what you don't need, or tick <b>In pantry</b> and say how much you have — it goes into the pantry and comes off this list.
      </div>
      {review.items.length === 0 && <div style={{ color: C.sub, padding: "10px 0" }}>None of this week's meals are saved recipes yet, so there's nothing to add. Pick meals from the recipe box to fill the list.</div>}
      <ShopChecklist items={review.items} setItems={(f) => setReview((r) => ({ ...r, items: f(r.items) }))} pantry={pantry} setPantry={setPantry} todayKey={todayKey} groups={CATS} />
      {review.unmatched.length > 0 && (
        <div style={{ background: "#FFF8E1", borderRadius: 14, padding: "10px 12px", fontSize: 13.5, color: C.butterDeep, fontWeight: 700, margin: "8px 0" }}>
          Not in the recipe box, so add what these need by hand: {review.unmatched.join(", ")}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <BigButton tint={C.mint} deep={C.mintDeep} onClick={() => onAdd(toAdd(review.items))} style={{ opacity: keep.length ? 1 : 0.5 }}>Add {keep.length} item{keep.length === 1 ? "" : "s"} to {activeListName}</BigButton>
        <BigButton tint="#F1F6FC" onClick={() => setReview(null)}>Cancel</BigButton>
      </div>
    </Modal>
  );
}
