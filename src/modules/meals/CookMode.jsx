// Home Hub — src/modules/meals/CookMode.jsx
// v1.25.0 — cooking from a recipe, readable from across the kitchen: the whole screen, big type, one step at
// a time (Next / Back, swipe, or the arrow keys), ingredients to tick off, the step's own amounts, timers
// found in the step ("⏱ 10 min") that run like any other timer, and the screen kept awake while it's open.
// kitchen = { timers, setTimers, alarmingId, dismissAlarm } from App.
import { useEffect, useRef, useState } from "react";
import { cookAmount, stepIngredients, stepTimers } from "../../core/cook.js";
import { findRecipeByTitle, normalizeRecipe, siteName } from "../../core/meals.js";
import { notesForMeal, weekAhead } from "../../core/family.js";
import { MEAL_SLOTS } from "../../core/recipes.js";
import { newId } from "../../core/ids.js";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const ink = { color: C.ink };

// Keep the screen on, and tell App's screensaver to wait, while cook mode is open.
function useAwake() {
  useEffect(() => {
    let lock = null, gone = false;
    const get = async () => { try { if (navigator.wakeLock && document.visibilityState === "visible") lock = await navigator.wakeLock.request("screen"); } catch { lock = null; } };
    const onVis = () => { if (!gone && document.visibilityState === "visible") get(); };
    get();
    document.addEventListener("visibilitychange", onVis);
    document.documentElement.dataset.cooking = "1";
    return () => { gone = true; document.removeEventListener("visibilitychange", onVis); delete document.documentElement.dataset.cooking; try { lock && lock.release(); } catch { /* already released */ } };
  }, []);
}

export function CookMode({ recipe, startServings, onClose, kitchen, tips, portrait, onSave, saved }) {
  useAwake();
  const [servings, setServings] = useState(startServings || recipe.servings);
  const [step, setStep] = useState(0);
  const [got, setGot] = useState(() => new Set());          // ingredients ticked off
  const [tab, setTab] = useState(portrait ? "ingredients" : "steps");
  const [all, setAll] = useState(false);                     // every step as a list
  const steps = recipe.steps || [];
  const last = steps.length - 1;
  const amount = (ing) => cookAmount(ing.amount, ing.unit, recipe.servings, servings);
  const go = (d) => setStep((s) => Math.max(0, Math.min(last, s + d)));
  const swipe = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every timer that's running or ringing shows here, so any alarm can be stopped without leaving the recipe.
  const mine = ((kitchen && kitchen.timers) || []).filter((t) => t.running || t.remaining <= 0 || kitchen.alarmingId === t.id || t.cook === recipe.title);
  const startTimer = (t) => kitchen && kitchen.setTimers((p) => [...p, { id: newId("t"), label: `${recipe.title} — step ${step + 1}`, total: t.seconds, remaining: t.seconds, running: true, cook: recipe.title }]);
  const text = steps[step] || "";
  const uses = stepIngredients(text, recipe.ingredients);
  const big = portrait ? (text.length > 200 ? 22 : 26) : text.length > 260 ? 28 : text.length > 160 ? 32 : "clamp(34px, 3.2vw, 48px)";

  const ingredients = (
    <div data-testid="cook-ingredients" style={{ display: "flex", flexDirection: "column" }}>
      {recipe.ingredients.map((ing, i) => {
        const on = got.has(i);
        return (
          <button key={i} aria-pressed={on} onClick={() => setGot((g) => { const n = new Set(g); if (n.has(i)) n.delete(i); else n.add(i); return n; })}
            style={{ display: "flex", alignItems: "baseline", gap: 12, textAlign: "left", border: "none", borderBottom: `1px solid ${C.line}`, background: "transparent", padding: "11px 4px", minHeight: 52,
              cursor: "pointer", fontFamily: "inherit", fontSize: portrait ? 18 : 20, opacity: on ? 0.4 : 1, textDecoration: on ? "line-through" : "none" }}>
            <span aria-hidden="true" style={{ width: 24, flexShrink: 0, fontSize: 18, color: on ? C.mintDeep : C.line }}>{on ? "✓" : "○"}</span>
            <span style={{ fontWeight: 700, minWidth: portrait ? 70 : 92, flexShrink: 0, ...ink }}>{amount(ing)}</span>
            <span style={ink}>{ing.name}</span>
          </button>
        );
      })}
      {tips && Object.keys(tips).length > 0 && (
        <div data-testid="cook-tips" style={{ marginTop: 14, background: "#FFF0F4", borderRadius: 16, padding: "10px 14px", fontSize: 16, lineHeight: 1.45, ...ink }}>
          {Object.entries(tips).map(([n, t]) => <div key={n}>🧒 <b>{n}:</b> {t}</div>)}
        </div>
      )}
    </div>
  );

  const method = steps.length === 0 ? (
    <div style={{ fontSize: 20, lineHeight: 1.5, ...ink }}>
      {recipe.sourceUrl ? <>The method is on {recipe.sourceName || siteName(recipe.sourceUrl)}. <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" style={{ color: C.blueDeep, fontWeight: 700 }}>Open it ↗</a></> : "No method saved for this recipe."}
    </div>
  ) : all ? (
    <div data-testid="cook-all-steps" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {steps.map((s, i) => (
        <button key={i} onClick={() => { setStep(i); setAll(false); }} style={{ display: "flex", gap: 14, textAlign: "left", border: "none", borderRadius: 16, padding: "12px 12px", cursor: "pointer", fontFamily: "inherit",
          background: i === step ? "#EAF3FE" : "transparent", fontSize: portrait ? 18 : 21, lineHeight: 1.45, ...ink }}>
          <span style={{ minWidth: 36, height: 36, borderRadius: 18, background: i < step ? C.mint : C.blush, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 16, flexShrink: 0 }}>{i + 1}</span>
          <span>{s}</span>
        </button>
      ))}
    </div>
  ) : (
    <div data-testid="cook-step" style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1 }}
      onPointerDown={(e) => { swipe.current = e.clientX; }}
      onPointerUp={(e) => { const dx = swipe.current === null ? 0 : e.clientX - swipe.current; swipe.current = null; if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1); }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: C.blushDeep, letterSpacing: 0.3 }}>STEP {step + 1} OF {steps.length}</div>
      <div data-testid="cook-step-text" style={{ fontSize: big, lineHeight: 1.4, fontWeight: 500, ...ink }}>{text}</div>
      {uses.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {uses.map((ing) => <span key={ing.i} style={{ background: "#F1F6FC", borderRadius: 999, padding: "8px 14px", fontSize: portrait ? 16 : 18, ...ink }}><b>{amount(ing)}</b> {ing.name}</span>)}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {stepTimers(text).map((t) => (
          <BigButton key={t.seconds} tint={C.butter} deep={C.butterDeep} style={{ fontSize: 19, minHeight: 56, padding: "0 22px" }} onClick={() => startTimer(t)}>⏱ Start {t.label} timer</BigButton>
        ))}
      </div>
    </div>
  );

  return (
    <div role="dialog" aria-label={`Cooking ${recipe.title}`} data-testid="cook-mode"
      style={{ position: "fixed", inset: 0, zIndex: 160, background: "#FFFDF9", display: "flex", flexDirection: "column", paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      {/* top: close, title, serves, this recipe's timers */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: portrait ? "10px 12px" : "14px 24px", borderBottom: `1px solid ${C.line}`, flexWrap: "wrap" }}>
        <BigButton tint={C.soft} onClick={onClose} label="Close cook mode" style={{ minHeight: 48, padding: "0 18px" }}>✕ Close</BigButton>
        <h1 style={{ margin: 0, fontSize: portrait ? 20 : 26, fontWeight: 700, flex: 1, minWidth: 160, ...ink }}>{recipe.title}</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: C.blushDeep }}>Serves</span>
          <BigButton tint={C.blush} deep={C.blushDeep} label="Fewer servings" style={{ minHeight: 44, padding: "0 16px" }} onClick={() => setServings((s) => Math.max(1, s - 1))}>−</BigButton>
          <span data-testid="cook-servings" style={{ fontSize: 22, fontWeight: 800, minWidth: 28, textAlign: "center", ...ink }}>{servings}</span>
          <BigButton tint={C.blush} deep={C.blushDeep} label="More servings" style={{ minHeight: 44, padding: "0 16px" }} onClick={() => setServings((s) => Math.min(24, s + 1))}>+</BigButton>
        </div>
        {onSave && !saved && <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 44 }} onClick={onSave}>Save to recipes</BigButton>}
        {mine.length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", width: portrait ? "100%" : "auto" }}>
            {mine.map((t) => {
              const ringing = kitchen.alarmingId === t.id;
              return (
                <button key={t.id} data-testid="cook-timer" onClick={() => (ringing || t.remaining <= 0 ? kitchen.dismissAlarm(t.id) : kitchen.setTimers((p) => p.map((x) => (x.id === t.id ? { ...x, running: !x.running } : x))))}
                  style={{ border: "none", borderRadius: 999, padding: "10px 16px", fontFamily: "inherit", fontSize: 18, fontWeight: 700, cursor: "pointer",
                    background: ringing ? C.blushDeep : C.butter, color: ringing ? "#fff" : C.ink, fontVariantNumeric: "tabular-nums" }}>
                  ⏱ {ringing || t.remaining <= 0 ? "Done — tap to stop" : `${mmss(t.remaining)}${t.running ? "" : " (paused)"}`} · {t.cook === recipe.title ? `step ${t.label.split("step ").pop()}` : t.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {portrait && (
        <div role="tablist" style={{ display: "flex", gap: 8, padding: "10px 12px 0" }}>
          {[["ingredients", `Ingredients (${recipe.ingredients.length})`], ["steps", steps.length ? `Steps (${steps.length})` : "Method"]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              style={{ flex: 1, border: "none", borderRadius: 999, padding: "12px", fontFamily: "inherit", fontSize: 16, fontWeight: 700, cursor: "pointer", background: tab === id ? C.blue : C.soft, color: tab === id ? "#fff" : C.ink }}>{label}</button>
          ))}
        </div>
      )}

      {/* body: ingredients beside the step (landscape), or one of them (portrait) */}
      <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: portrait ? "1fr" : "minmax(300px, 1fr) minmax(0, 2fr)", gap: portrait ? 0 : 32, padding: portrait ? "12px 14px" : "20px 28px", overflow: "hidden" }}>
        {(!portrait || tab === "ingredients") && (
          <div style={{ overflowY: "auto", minHeight: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: C.blushDeep, letterSpacing: 0.3, marginBottom: 4 }}>INGREDIENTS · {got.size}/{recipe.ingredients.length} READY</div>
            {ingredients}
            {portrait && steps.length > 0 && <BigButton style={{ width: "100%", marginTop: 14, minHeight: 56, fontSize: 18 }} onClick={() => setTab("steps")}>Got everything — start cooking</BigButton>}
          </div>
        )}
        {(!portrait || tab === "steps") && <div style={{ overflowY: "auto", minHeight: 0, display: "flex", flexDirection: "column" }}>{method}</div>}
      </div>

      {/* bottom: back / progress / next */}
      {steps.length > 0 && (!portrait || tab === "steps") && (
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: portrait ? "10px 12px" : "14px 24px", borderTop: `1px solid ${C.line}` }}>
          <BigButton tint={C.soft} onClick={() => (all ? setAll(false) : go(-1))} style={{ minHeight: 64, fontSize: 20, padding: "0 26px", visibility: step > 0 || all ? "visible" : "hidden" }}>‹ Back</BigButton>
          <div style={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {!portrait && steps.map((_, i) => <span key={i} onClick={() => setStep(i)} style={{ width: i === step ? 26 : 12, height: 12, borderRadius: 6, background: i === step ? C.blue : i < step ? C.mint : C.line, cursor: "pointer", transition: "width .2s" }} />)}
            <button onClick={() => setAll((a) => !a)} style={{ border: "none", background: "transparent", color: C.blueDeep, fontWeight: 700, fontSize: 15, fontFamily: "inherit", cursor: "pointer", marginLeft: 8 }}>{all ? "One step at a time" : "All steps"}</button>
          </div>
          {step < last
            ? <BigButton onClick={() => { setAll(false); go(1); }} style={{ minHeight: 64, fontSize: 20, padding: "0 30px" }}>Next ›</BigButton>
            : <BigButton tint={C.mint} deep={C.mintDeep} onClick={onClose} style={{ minHeight: 64, fontSize: 20, padding: "0 26px" }}>Finished 🎉</BigButton>}
        </div>
      )}
    </div>
  );
}

// App's side of cook mode: cook(recipe, { servings }) opens it from anywhere (recipe page, assistant chat,
// Home). Tonight's kids tips come along when the dish is in today's plan. A recipe from the chat can be saved.
export function useCook({ recipes, setRecipes, mealPlan, mealNotes, todayKey, servings, notify, kitchen, portrait }) {
  const [cooking, setCooking] = useState(null);
  const cook = (recipe, opts = {}) => setCooking({ recipe, servings: opts.servings || servings || recipe.servings });
  if (!cooking) return { cook, element: null };
  const r = cooking.recipe, day = weekAhead(todayKey)[0].day;
  const slot = MEAL_SLOTS.find((s) => mealPlan && mealPlan[day] && String(mealPlan[day][s] || "").trim().toLowerCase() === r.title.toLowerCase());
  const saved = !!findRecipeByTitle(recipes, r.title);
  const save = () => {
    try { setRecipes((p) => (findRecipeByTitle(p, r.title) ? p : [{ ...normalizeRecipe(r), id: newId("r"), tint: "#FFE6D3" }, ...p])); notify(`Saved “${r.title}” to your recipes`, C.mint); }
    catch { notify("That recipe couldn't be saved", C.blush); }
  };
  return {
    cook,
    element: <CookMode key={r.title} recipe={r} startServings={cooking.servings} onClose={() => setCooking(null)} kitchen={kitchen} portrait={portrait}
      tips={slot ? notesForMeal(mealNotes, mealPlan, day, slot) : null} onSave={save} saved={saved} />,
  };
}
