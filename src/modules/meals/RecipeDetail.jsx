// Home Hub — src/modules/meals/RecipeDetail.jsx
// One recipe: serves scaler, ingredients → shopping list, method, and its categories (editable).
import { useState } from "react";
import { siteName, CUISINES, EFFORTS, recipeEffort } from "../../core/meals.js";
import { MEAL_SLOTS } from "../../core/recipes.js";
import { cookAmount } from "../../core/cook.js";
import { BigButton, Card } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { RecipeTags, field, pill } from "./bits.jsx";

export function RecipeDetail({ recipe, onBack, onChange, onDelete, addToShopping, notify, onCook }) {
  const [servings, setServings] = useState(recipe.servings);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (patch) => onChange({ ...recipe, ...patch });
  const toggleMeal = (m) => {
    const cur = recipe.meals && recipe.meals.length ? recipe.meals : ["Dinner"];
    const next = cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m];
    set({ meals: next.length ? next : cur });
  };

  return (
    <Card>
      <button onClick={onBack} style={{ border: "none", background: "transparent", color: C.blushDeep, fontWeight: 800, fontSize: 15, cursor: "pointer", padding: "4px 0", marginBottom: 8, fontFamily: "inherit" }}>‹ All recipes</button>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: "0 0 6px", fontSize: 28, fontWeight: 800, color: C.ink }}>{recipe.title}</h2>
          <div style={{ color: C.sub, fontSize: 14, marginBottom: 8 }}>
            {recipe.minutes} min · recipe serves {recipe.servings}
            {recipe.scanned ? " · scanned from a photo" : ""}
            {recipe.sourceUrl && <> · <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" style={{ color: C.blueDeep, fontWeight: 600 }}>From {recipe.sourceName || siteName(recipe.sourceUrl)} ↗</a></>}
          </div>
          <RecipeTags r={recipe} />
          {onCook && (
            <BigButton tint={C.peach} deep={C.peachDeep} style={{ marginTop: 14, minHeight: 60, fontSize: 19, padding: "0 28px" }} onClick={() => onCook(recipe, { servings })}>
              🍳 Start cooking
            </BigButton>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, background: "#FFF0F4", borderRadius: 16, padding: "8px 12px" }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: C.blushDeep }}>Serves</span>
          <BigButton tint={C.blush} deep={C.blushDeep} style={{ padding: "6px 16px", minHeight: 42 }} onClick={() => setServings((s) => Math.max(1, s - 1))}>−</BigButton>
          <span style={{ fontSize: 20, fontWeight: 800, minWidth: 26, textAlign: "center" }}>{servings}</span>
          <BigButton tint={C.blush} deep={C.blushDeep} style={{ padding: "6px 16px", minHeight: 42 }} onClick={() => setServings((s) => Math.min(24, s + 1))}>+</BigButton>
        </div>
      </div>

      <div style={{ marginTop: 12 }}>
        {!editing && <button onClick={() => setEditing(true)} style={{ ...pill(false), padding: "6px 12px" }}>✎ Edit categories</button>}
        {editing && (
          <div style={{ background: "#F6F9FD", borderRadius: 16, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <label style={{ fontSize: 13, fontWeight: 800, color: C.sub }}>Cuisine{" "}
              <select aria-label="Cuisine" value={recipe.cuisine || "Other"} onChange={(e) => set({ cuisine: e.target.value })} style={{ ...field, marginLeft: 8 }}>
                {CUISINES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: C.sub, marginRight: 4 }}>Effort</span>
              {EFFORTS.map((e) => <button key={e.id} onClick={() => set({ effort: e.id })} style={pill(recipeEffort(recipe) === e.id, C.butter, C.butterDeep)} title={e.hint}>{e.label}</button>)}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: C.sub, marginRight: 4 }}>Meals</span>
              {MEAL_SLOTS.map((m) => <button key={m} onClick={() => toggleMeal(m)} style={pill((recipe.meals || ["Dinner"]).includes(m))}>{m}</button>)}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <BigButton tint="#F1F6FC" style={{ minHeight: 42 }} onClick={() => setEditing(false)}>Done</BigButton>
              {!confirmDelete && <BigButton tint="#F1F6FC" deep={C.blushDeep} style={{ minHeight: 42 }} onClick={() => setConfirmDelete(true)}>Delete recipe…</BigButton>}
              {confirmDelete && <BigButton tint={C.blush} deep={C.blushDeep} style={{ minHeight: 42 }} onClick={onDelete}>Yes, delete “{recipe.title}”</BigButton>}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 22, marginTop: 18 }}>
        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: 16, color: C.blushDeep }}>Ingredients</h3>
          {recipe.ingredients.map((ing, i) => (
            <div key={i} style={{ display: "flex", gap: 10, padding: "9px 0", borderBottom: `1px dashed ${C.line}`, fontSize: 17 }}>
              <span style={{ fontWeight: 800, color: C.ink, minWidth: 84 }}>{cookAmount(ing.amount, ing.unit, recipe.servings, servings)}</span>
              <span style={{ color: C.ink }}>{ing.name}</span>
            </div>
          ))}
          <BigButton tint={C.mint} deep={C.mintDeep} style={{ marginTop: 14, width: "100%" }}
            onClick={() => { addToShopping(recipe, servings); notify(`Ingredients for ${servings} added to the shopping list`, C.mint); }}>
            Add to shopping list
          </BigButton>
        </div>
        <div>
          <h3 style={{ margin: "0 0 10px", fontSize: 16, color: C.blushDeep }}>Method</h3>
          {recipe.steps.length === 0 && recipe.sourceUrl && (
            <div style={{ background: C.soft, borderRadius: 18, padding: 16 }} data-testid="method-link">
              <div style={{ color: C.ink, fontSize: 15, marginBottom: 10 }}>The method and tips are on {recipe.sourceName || siteName(recipe.sourceUrl)}.</div>
              <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", minHeight: 48, padding: "0 22px", borderRadius: 999, background: C.blue, color: "#FFFFFF", fontWeight: 600, textDecoration: "none" }}>
                Open the method ↗
              </a>
            </div>
          )}
          {recipe.steps.length === 0 && !recipe.sourceUrl && <div style={{ color: C.sub }}>No method saved.</div>}
          {recipe.steps.length > 0 && recipe.sourceUrl && (
            <div style={{ fontSize: 13.5, color: C.sub, marginTop: 6 }} data-testid="recipe-credit">
              Recipe from {recipe.sourceName || siteName(recipe.sourceUrl)} — <a href={recipe.sourceUrl} target="_blank" rel="noreferrer" style={{ color: C.blueDeep, fontWeight: 600 }}>see the original for tips and photos ↗</a>
            </div>
          )}
          {recipe.steps.map((s, i) => (
            <div key={i} style={{ display: "flex", gap: 12, marginBottom: 12 }}>
              <span style={{ minWidth: 30, height: 30, borderRadius: 15, background: C.blush, color: C.ink, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 14 }}>{i + 1}</span>
              <span style={{ fontSize: 17.5, lineHeight: 1.55, color: C.ink }}>{s}</span>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
