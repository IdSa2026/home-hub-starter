// Home Hub — src/modules/Recipes.jsx
// The meals home ("Kitchen Table" layout in Sky colours): this week's dinners, Plan my week with notes,
// the recipe box with search and filters, and down the side tonight's thumbs, the shopping list and
// each person's tastes. Opening a recipe or adding one takes over the page.
import { newId } from "../core/ids.js";
import { useState } from "react";
import { CUISINES, EFFORTS, filterRecipes, findRecipeByTitle } from "../core/meals.js";
import { MEAL_SLOTS } from "../core/recipes.js";
import { BigButton, Card } from "../ui/atoms.jsx";
import { C, SHADOW } from "../ui/theme.js";
import { recipeSites } from "../core/recipeSearch.js";
import { AddRecipe } from "./meals/AddRecipe.jsx";
import { RecipeDetail } from "./meals/RecipeDetail.jsx";
import { PlanCard, ShoppingPeek, TastesCard, TonightCard, WeekStrip } from "./meals/HomeCards.jsx";
import { RecipeTags, field, pill } from "./meals/bits.jsx";
import { tasteSummary } from "../core/tastes.js";

const TINTS = ["#DCEBFD", "#FFF0C2", "#FFE2E9", "#D8F2E4", "#FFE6D3", "#E2DBFB"];

function RecipeCard({ r, onOpen }) {
  return (
    <button onClick={onOpen} style={{ textAlign: "left", border: "none", borderRadius: 24, cursor: "pointer", background: C.card, padding: 0, overflow: "hidden", fontFamily: "inherit", boxShadow: SHADOW, display: "flex", flexDirection: "column" }}>
      <div style={{ height: 74, background: r.tint && r.tint.startsWith("#") ? r.tint : TINTS[0], display: "flex", alignItems: "center", justifyContent: "center" }} aria-hidden="true">
        <svg width="70" height="56" viewBox="0 0 70 56"><ellipse cx="35" cy="44" rx="30" ry="8" fill="#000" opacity="0.06" /><path d="M8 28h54c0 14-12 22-27 22S8 42 8 28z" fill="#FFFFFF" /><ellipse cx="35" cy="28" rx="27" ry="6" fill="#FFFFFF" opacity="0.7" /><circle cx="27" cy="26" r="4" fill="#F06D94" /><circle cx="37" cy="24" r="3.5" fill="#2FB57A" /><circle cx="45" cy="27" r="3.5" fill="#FFC21A" /></svg>
      </div>
      <div style={{ padding: "12px 14px 14px" }}>
        <div style={{ fontWeight: 600, fontSize: 16, color: C.ink, marginBottom: 2, lineHeight: 1.3 }}>{r.title}</div>
        <div style={{ fontSize: 12.5, color: C.sub, marginBottom: 8 }}>{r.minutes} min · serves {r.servings}{r.sourceName ? ` · ${r.sourceName}` : r.scanned ? " · scanned" : ""}</div>
        <RecipeTags r={r} small />
      </div>
    </button>
  );
}

export function RecipesModule({ settings, recipes, setRecipes, addToShopping, notify, mealPlan, tastes, setTastes, members, shopping, setShopping, onBought, planner, parent, now, todayKey, go, portrait, onCook }) {
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState({ meal: "All", cuisine: "All", effort: "All", q: "" });
  const open = recipes.find((r) => r.id === openId);
  const shown = filterRecipes(recipes, filter);
  const usedCuisines = CUISINES.filter((c) => recipes.some((r) => (r.cuisine || "Other") === c));

  const save = (r, quiet) => {
    const recipe = { ...r, id: newId("r"), tint: TINTS[Math.floor(Math.random() * TINTS.length)] };
    setRecipes((p) => [recipe, ...p]);
    if (!quiet) notify(`Saved “${recipe.title}” to the recipe box`, C.blush);
  };

  if (open) {
    return (
      <RecipeDetail key={open.id} recipe={open} onBack={() => setOpenId(null)} addToShopping={addToShopping} notify={notify} onCook={onCook}
        onChange={(r) => setRecipes((p) => p.map((x) => (x.id === r.id ? r : x)))}
        onDelete={() => { setRecipes((p) => p.filter((x) => x.id !== open.id)); setOpenId(null); notify(`Deleted “${open.title}”`, C.blush); }} />
    );
  }
  if (adding) {
    return <AddRecipe recipes={recipes} siteInfo={recipeSites(settings)} tasteNote={tasteSummary(tastes, members, todayKey)} onSave={(r, close, quiet) => { save(r, quiet); if (close) setAdding(false); }} onClose={() => setAdding(false)} />;
  }

  const pickDay = (key, dinner) => {
    const r = findRecipeByTitle(recipes, dinner);
    if (r) setOpenId(r.id); else go("assistant");
  };

  const tonight = <TonightCard tastes={tastes} setTastes={setTastes} members={members} mealPlan={mealPlan} now={now} />;
  const narrow = portrait && typeof window !== "undefined" && window.innerWidth < 640;
  return (
    <div style={{ display: "grid", gridTemplateColumns: portrait ? "minmax(0, 1fr)" : "minmax(0, 1fr) 330px", gap: 20, alignItems: "start" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
        <WeekStrip mealPlan={mealPlan} now={now} onPickDay={pickDay} narrow={narrow} />
        {portrait && tonight}
        <PlanCard tastes={tastes} setTastes={setTastes} planner={planner} onOpenPlanner={() => go("assistant")} narrow={narrow} />

        <Card style={{ padding: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <h2 style={{ margin: 0, flex: 1, fontSize: 19, fontWeight: 600, color: C.ink }}>Our recipes <span style={{ fontSize: 14, color: C.sub, fontWeight: 500 }}>{recipes.length}</span></h2>
            <BigButton style={{ minHeight: 44, padding: "8px 18px" }} onClick={() => setAdding(true)}>＋ Add a recipe</BigButton>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input aria-label="Search recipes" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} placeholder="Search recipes or ingredients…" style={{ ...field, flex: 1, minWidth: 180, background: C.soft, border: "none" }} />
            <select aria-label="Filter by cuisine" value={filter.cuisine} onChange={(e) => setFilter({ ...filter, cuisine: e.target.value })} style={{ ...field, background: C.soft, border: "none" }}>
              <option value="All">All cuisines</option>
              {usedCuisines.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
            {["All", ...MEAL_SLOTS].map((m) => <button key={m} onClick={() => setFilter({ ...filter, meal: m })} style={pill(filter.meal === m)}>{m === "All" ? "All meals" : m}</button>)}
            <span style={{ width: 8 }} />
            {[{ id: "All", label: "Any effort" }, ...EFFORTS].map((e) => <button key={e.id} title={e.hint} onClick={() => setFilter({ ...filter, effort: e.id })} style={pill(filter.effort === e.id)}>{e.label}</button>)}
          </div>
        </Card>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 14 }}>
          {shown.length === 0 && <div style={{ color: C.sub }}>No recipes match. Try another filter, or add some.</div>}
          {shown.map((r) => <RecipeCard key={r.id} r={r} onOpen={() => setOpenId(r.id)} />)}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18, minWidth: 0 }}>
        {!portrait && tonight}
        <ShoppingPeek shopping={shopping} setShopping={setShopping} onBought={onBought} onOpen={() => go("shopping")} />
        <TastesCard tastes={tastes} setTastes={setTastes} members={members} parent={parent} todayKey={todayKey} />
      </div>
    </div>
  );
}
