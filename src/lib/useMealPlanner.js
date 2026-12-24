// Home Hub — src/lib/useMealPlanner.js
// "Plan my week", shared by the Recipes page and the Assistant (v1.19):
//   1. the AI gets the whole pantry, the saved recipes and the family's tastes, and searches recipe sites;
//   2. its suggestions come back as a draft to check — swap any meal, or take one out;
//   3. "Use this plan" puts the week in the planner, imports the web recipes and writes up the new ideas
//      into the recipe box, then offers only what the pantry doesn't cover for the shopping list.
import { useState } from "react";
import { buildListFromPlan, findRecipeByTitle } from "../core/meals.js";
import {
  PLAN_DAYS, PLAN_SLOTS, RECIPE_SITES, cleanMeal, refusedSites, eachMeal, missingForPlan, needsRecipe, pantryForPlanner,
  planFromSuggestions, plannerJson, plannerPrompt, setSuggestion, suggestionsFromAi, swapPrompt,
} from "../core/planner.js";
import { recipesForMeal } from "../core/recipes.js";
import { plannerDateText } from "../core/assistant.js";
import { newId } from "../core/ids.js";
import { listAdditions as toAdd } from "../core/consolidate.js";
import { babyFromAi, changesLine, isKid, mealNotesFrom, normalizeMealNotes, planChanges, plannedAway, plannerFamilyText, servingsOn, weekAhead } from "../core/family.js";
import { firstFoodsText } from "../core/kids.js";
import { normalizeMealPlan } from "../core/recipes.js";
import { noteApproved, noteSwap, preferenceWarnings, tasteSummary } from "../core/tastes.js";
import { askClaude } from "./ai.js";
import { recipeSites } from "../core/recipeSearch.js";
import { recipeForDish, recipeFromLink } from "./recipeAI.js";

const TINTS = ["#DCEBFD", "#FFF0C2", "#FFE2E9", "#D8F2E4", "#FFE6D3", "#E2DBFB"];
const webTool = (max, sites) => [{ type: "web_search_20250305", name: "web_search", max_uses: max, allowed_domains: sites }];
// Errors that mean "the AI can't be reached at all" — no point trying again without web search.
const HARD = /reach the AI|sign in|isn't set up|API key|ran out of room/i;

// Run jobs a few at a time (importing a week of recipes one by one is slow).
async function pool(jobs, size, onDone) {
  let next = 0;
  const worker = async () => { while (next < jobs.length) { const i = next++; await jobs[i](); onDone(); } };
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, worker));
}

export function useMealPlanner({ recipeSiteList, recipes, setRecipes, servings, tastes, setTastes, members, todayKey, now, setMealPlan, notify, pantry, addItemsToShopping, activeListName, presence, setMealNotes, mealNotes, mealPlan, kids }) {
  const [planning, setPlanning] = useState(false);
  const [progress, setProgress] = useState(null); // { startedAt, step } while planning; { error } after a failed try (1.32.1)
  const [warnings, setWarnings] = useState([]);
  const [draft, setDraft] = useState(null);     // { sugg, searched, note }
  const [swapping, setSwapping] = useState(""); // "Mon|Dinner"
  const [stage, setStage] = useState(null);     // { kind: "saving", done, total } | { kind: "shop", items, covered, saved }

  const summary = () => tasteSummary(tastes, members, todayKey);
  const home = presence || (() => true);
  // Portions by plan day: the usual number, fewer on days a child in shared care is away.
  const servingsFor = () => { const keys = Object.fromEntries(weekAhead(todayKey).map((d) => [d.day, d.key])); return (day) => servingsOn(servings, members, home, keys[day] || todayKey); };
  const siteInfo = recipeSites({ recipeSites: recipeSiteList }); // the agreed sites, favourite first (1.40.0)
  const base = () => ({ sites: siteInfo.sites, favourite: siteInfo.favourite, recipes, servings, summary: summary(), pantryText: pantryForPlanner(pantry, todayKey), recipesForSlot: recipesForMeal,
    dateText: plannerDateText(now || new Date(), todayKey), familyText: [plannerFamilyText(members, todayKey, home, servings), firstFoodsText(members, kids, todayKey)].filter(Boolean).join("\n") });

  // Ask with web search. If some sites refuse the search, drop them and try again; if search isn't
  // available at all, ask again without it (and say so).
  const ask = async (makePrompt, searches) => {
    let sites = siteInfo.sites;
    for (let tries = 0; tries < 2; tries++) {
      try {
        return { text: await askClaude({ maxTokens: 16000, effort: "medium", join: "", tools: webTool(searches, sites), messages: [{ role: "user", content: makePrompt(true) }] }), searched: true };
      } catch (e) {
        if (HARD.test(e.message || "")) throw e;
        const refused = refusedSites(e.message);
        if (!refused.length) break;
        sites = sites.filter((x) => !refused.includes(x));
        if (sites.length < 3) break;
      }
    }
    return { text: await askClaude({ maxTokens: 16000, effort: "medium", join: "", messages: [{ role: "user", content: makePrompt(false) }] }), searched: false };
  };

  const showWarnings = (sugg) => {
    const warn = preferenceWarnings(planFromSuggestions(sugg), recipes, tastes, members);
    setWarnings(warn);
    return warn.filter((w) => w.kind === "never").length;
  };

  const planWeek = async () => {
    if (planning) return null;
    setPlanning(true);
    const startedAt = Date.now();
    setProgress({ startedAt, step: "Checking the pantry and searching recipe sites, then writing the week…" });
    try {
      const { text, searched } = await ask((webSearch) => plannerPrompt({ ...base(), webSearch }), 4);
      let sugg = suggestionsFromAi(plannerJson(text), recipes, pantry), json = plannerJson(text);
      if (!sugg && String(text || "").trim().length > 200) {
        // The plan came back but couldn't be read: ask once for it as clean JSON rather than lose it.
        setProgress({ startedAt, step: "Almost there — tidying up the plan…" });
        const fixed = await askClaude({ maxTokens: 16000, effort: "low", join: "", messages: [{ role: "user", content:
          `Below is a week's meal plan that should have been JSON but couldn't be read. Return ONLY the same plan as valid JSON shaped {"Mon":{"Breakfast":{…},"Lunch":{…},"Dinner":{…},"Snacks":{…}}, … "Sun":{…}} (keep a "Baby" part if there is one). Keep every meal and field exactly; change nothing else.\n\n${String(text).slice(0, 60000)}` }] }).catch(() => "");
        json = plannerJson(fixed);
        sugg = suggestionsFromAi(json, recipes, pantry);
      }
      if (!sugg) throw new Error("The AI's plan didn't come through properly — your current plan is unchanged. Try again.");
      const nevers = showWarnings(sugg);
      const next = { sugg, searched, baby: babyFromAi(json && (json.Baby || json.baby), members, todayKey), note: searched ? "" : "Couldn't search recipe sites just now — these ideas come from your recipes and the pantry." };
      setDraft(next);
      setStage(null);
      setProgress(null);
      notify(nevers ? `Here's a week to check — ${nevers === 1 ? "one meal is" : `${nevers} meals are`} flagged for allergies` : "Here's a week to check over ✦", nevers ? "#FFE2E9" : "#FFE6D3");
      return next;
    } catch (e) {
      const error = e.message || "Couldn't build a plan just now — try again";
      setProgress({ error });   // stays on screen (a toast is easy to miss after a few minutes' wait)
      notify(error, "#FFE2E9");
      return null;
    } finally { setPlanning(false); }
  };

  const swap = async (day, slot) => {
    if (!draft || swapping) return;
    setSwapping(`${day}|${slot}`);
    try {
      const current = draft.sugg[day][slot];
      if (current && setTastes) setTastes((t) => noteSwap(t, current.dish, todayKey)); // learns what the family doesn't fancy
      const others = eachMeal(draft.sugg).map((x) => x.meal.dish);
      const web = slot === "Lunch" || slot === "Dinner";
      const make = (webSearch) => swapPrompt({ ...base(), day, slot, current: current && current.dish, others, webSearch: web && webSearch });
      const { text } = web ? await ask(make, 2) : { text: await askClaude({ maxTokens: 6000, effort: "low", join: "", messages: [{ role: "user", content: make(false) }] }) };
      const meal = cleanMeal(plannerJson(text, "meal"), recipes, pantry);
      if (!meal) throw new Error("Couldn't come up with another idea just now — try again");
      setDraft((d) => (d ? { ...d, sugg: setSuggestion(d.sugg, day, slot, meal) } : d));
      showWarnings(setSuggestion(draft.sugg, day, slot, meal));
    } catch (e) {
      notify(e.message || "Couldn't swap that meal — try again", "#FFE2E9");
    } finally { setSwapping(""); }
  };

  const remove = (day, slot) => {
    const current = draft && draft.sugg[day] && draft.sugg[day][slot];
    if (current && setTastes) setTastes((t) => noteSwap(t, current.dish, todayKey));
    setDraft((d) => (d ? { ...d, sugg: setSuggestion(d.sugg, day, slot, null) } : d));
  };
  const discard = () => { setDraft(null); setWarnings([]); };

  // "Use this plan".
  const approve = async () => {
    if (!draft || stage) return;
    const { sugg } = draft;
    const plan = planFromSuggestions(sugg);
    setMealPlan(plan);
    if (setMealNotes) setMealNotes(mealNotesFrom(sugg, plan, draft.baby, members, todayKey, plannedAway(members, home, todayKey)));
    setDraft(null);
    const todo = eachMeal(sugg).filter(({ meal, slot }) => needsRecipe(meal, slot));
    const tastesText = summary();
    let book = recipes.slice();
    const saved = [], byKey = new Map(), renamed = [];
    const jobs = [];
    for (const { day, slot, meal } of todo) {
      const key = (meal.url || meal.dish).toLowerCase();
      if (!byKey.has(key)) {
        const already = (meal.url && book.find((r) => r.sourceUrl === meal.url)) || findRecipeByTitle(book, meal.dish);
        byKey.set(key, already ? Promise.resolve(already) : null);
        if (!already) {
          let resolve;
          byKey.set(key, new Promise((ok) => { resolve = ok; }));
          jobs.push(async () => {
            let r = null;
            if (meal.from === "web") { try { r = await recipeFromLink(meal.url); } catch { r = null; } }
            if (!r) { try { r = await recipeForDish(meal.dish, { uses: meal.uses, servings, tastes: tastesText }); } catch { r = null; } }
            if (r) {
              const meals = [...new Set([...(r.meals || []), slot])].filter((s) => PLAN_SLOTS.includes(s));
              r = { ...r, meals, id: newId("r"), tint: TINTS[saved.length % TINTS.length] };
              saved.push(r);
              book = [r, ...book];
            }
            resolve(r);
          });
        }
      }
      renamed.push({ day, slot, dish: meal.dish, key });
    }
    if (jobs.length) {
      let done = 0;
      setStage({ kind: "saving", done: 0, total: jobs.length });
      await pool(jobs, 3, () => setStage({ kind: "saving", done: ++done, total: jobs.length }));
    }
    for (const x of renamed) {
      const r = await byKey.get(x.key);
      if (r && r.title !== x.dish) plan[x.day][x.slot] = r.title;
    }
    if (saved.length) {
      setRecipes((p) => [...saved.filter((s) => !findRecipeByTitle(p, s.title)), ...p]);
      if (setMealNotes) setMealNotes(mealNotesFrom(sugg, plan, draft.baby, members, todayKey, plannedAway(members, home, todayKey))); // keep notes with renamed dishes
      setMealPlan((prev) => {
        const next = { ...prev };
        for (const x of renamed) if (prev[x.day] && prev[x.day][x.slot] === x.dish) next[x.day] = { ...next[x.day], [x.slot]: plan[x.day][x.slot] };
        return next;
      });
    }
    // learns the kinds of meals the family approves (cuisine and effort, from the saved recipes)
    if (setTastes) {
      const kinds = eachMeal(sugg).map(({ day, slot, meal }) => {
        const r = findRecipeByTitle(book, plan[day][slot]) || findRecipeByTitle(book, meal.dish); // the saved recipe, after any renaming
        return { dish: plan[day][slot] || meal.dish, slot, cuisine: (r && r.cuisine) || "", effort: (r && r.effort) || "" };
      });
      setTastes((t) => noteApproved(t, kinds, todayKey));
    }
    const missing = missingForPlan({ plan, recipes: book, servings: servingsFor(), pantry, sugg, buildList: buildListFromPlan });
    setStage({ kind: "shop", items: missing.items.map((x) => ({ ...x, keep: true })), covered: missing.covered, saved: saved.length, failed: todo.length && jobs.length - saved.length });
    showWarnings(sugg);
    notify(saved.length ? `Week planned — ${saved.length} new recipe${saved.length === 1 ? "" : "s"} saved ✦` : "Week planned ✦", "#FFE6D3");
  };

  // 1.35.0: swapping a meal on the plan after it's made. suggestOne asks for one idea (the rest of the week
  // in mind); takeSuggestion puts it on the plan, saves its recipe if it's new, and offers only what's missing.
  const suggestOne = async (day, slot) => {
    const plan = normalizeMealPlan(mealPlan);
    const current = plan[day][slot];
    const others = PLAN_DAYS.flatMap((d) => PLAN_SLOTS.map((s) => plan[d][s])).filter((x) => x && x !== current);
    const web = slot === "Lunch" || slot === "Dinner";
    const make = (webSearch) => swapPrompt({ ...base(), day, slot, current, others, webSearch: web && webSearch });
    const { text } = web ? await ask(make, 2) : { text: await askClaude({ maxTokens: 6000, effort: "low", join: "", messages: [{ role: "user", content: make(false) }] }) };
    const meal = cleanMeal(plannerJson(text, "meal"), recipes, pantry);
    if (!meal) throw new Error("Couldn't come up with another idea just now — try again");
    return meal;
  };
  const takeSuggestion = async (day, slot, meal) => {
    if (stage) return;
    const before = normalizeMealPlan(mealPlan)[day][slot];
    if (before && setTastes) setTastes((t) => noteSwap(t, before, todayKey));   // learns what the family didn't fancy
    let title = meal.dish, saved = null;
    if (needsRecipe(meal, slot)) {
      let r = (meal.url && recipes.find((x) => x.sourceUrl === meal.url)) || findRecipeByTitle(recipes, meal.dish);
      if (!r) {
        setStage({ kind: "saving", done: 0, total: 1 });
        if (meal.from === "web") { try { r = await recipeFromLink(meal.url); } catch { r = null; } }
        if (!r) { try { r = await recipeForDish(meal.dish, { uses: meal.uses, servings, tastes: summary() }); } catch { r = null; } }
        if (r) {
          saved = { ...r, meals: [...new Set([...(r.meals || []), slot])].filter((x) => PLAN_SLOTS.includes(x)), id: newId("r"), tint: TINTS[0] };
          setRecipes((p) => (findRecipeByTitle(p, saved.title) ? p : [saved, ...p]));
          r = saved;
        }
      }
      if (r) title = r.title;
    }
    setMealPlan((prev) => { const p = normalizeMealPlan(prev); p[day][slot] = title; return p; });
    const book = saved ? [saved, ...recipes] : recipes;
    const one = normalizeMealPlan({ [day]: { [slot]: title } });
    const missing = missingForPlan({ plan: one, recipes: book, servings: servingsFor(), pantry, sugg: setSuggestion(null, day, slot, meal), buildList: buildListFromPlan });
    if (missing.items.length) setStage({ kind: "shop", items: missing.items.map((x) => ({ ...x, keep: true })), covered: missing.covered, saved: saved ? 1 : 0, failed: needsRecipe(meal, slot) && !saved && !findRecipeByTitle(recipes, title) ? 1 : 0 });
    else setStage(null);
    notify(`${day} ${slot.toLowerCase()} is now ${title}${missing.items.length ? "" : " — everything's in the pantry"}`, "#FFE6D3");
  };

  // v1.24.0: someone's days changed since the plan was approved → tips and extra shopping for just those days.
  const [updating, setUpdating] = useState(false);
  const changes = mealNotes ? planChanges(mealNotes.planned, members, home, todayKey) : [];
  const updateForChanges = async () => {
    if (!changes.length || updating || !setMealNotes) return;
    setUpdating(true);
    try {
      const plan = normalizeMealPlan(mealPlan);
      const notes = normalizeMealNotes(mealNotes);
      for (const c of changes) for (const slot of PLAN_SLOTS) {           // tips for children now away that day go
        const n = notes.notes[c.day] && notes.notes[c.day][slot];
        if (n) { for (const name of c.after) delete n.kids[name]; if (!Object.keys(n.kids).length) delete notes.notes[c.day][slot]; }
      }
      const arriving = changes.filter((c) => c.more).map((c) => ({ ...c, names: c.before.filter((x) => !c.after.includes(x) && members.some((m) => m.name === x && isKid(m, todayKey))) })).filter((c) => c.names.length);
      if (arriving.length) {                                               // tips for children now home
        const lines = arriving.map((c) => `${c.day}: ${PLAN_SLOTS.filter((s) => plan[c.day][s]).map((s) => `${s} "${plan[c.day][s]}"`).join(", ")} — now home: ${c.names.join(", ")}`).join("\n");
        try {
          const text = await askClaude({ maxTokens: 4000, effort: "low", join: "", messages: [{ role: "user", content:
            `${plannerFamilyText(members, todayKey, home, servings)}\n\nThese meals are already planned, and these children are now home those days:\n${lines}\nFor each meal, a short tip on serving it for each of those children if they need one (leave a child out when it's fine as it is). Answer ONLY with JSON like {"Mon":{"Dinner":{"Name":"tip"}}}.` }] });
          const t = String(text || ""), json = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
          for (const c of arriving) for (const slot of PLAN_SLOTS) {
            const tips = json && json[c.day] && json[c.day][slot];
            if (!tips || !plan[c.day][slot]) continue;
            const n = (notes.notes[c.day] = notes.notes[c.day] || {})[slot] || { dish: plan[c.day][slot], kids: {} };
            for (const name of c.names) if (tips[name]) n.kids[name] = String(tips[name]);
            if (Object.keys(n.kids).length) notes.notes[c.day][slot] = n;
          }
        } catch { /* the tips are a nice-to-have: portions and shopping still update */ }
      }
      const planned = { ...(notes.planned || {}) };
      for (const c of changes) planned[c.day] = { key: c.key, away: c.after };
      setMealNotes(normalizeMealNotes({ ...notes, planned }));
      const more = Object.fromEntries(changes.filter((c) => c.more).map((c) => [c.day, c.before.length - c.after.length]));
      const extraPlan = Object.fromEntries(Object.keys(more).map((d) => [d, plan[d]]));
      const extra = Object.keys(more).length ? buildListFromPlan(extraPlan, recipes, (day) => more[day] || 1).items : [];
      const what = changes.map((c) => `${c.day}: cooking for ${servingsOn(servings, members, home, c.key)}`).join(", ");
      if (extra.length) setStage({ kind: "shop", items: extra.map((x) => ({ ...x, keep: true })), covered: 0, saved: 0, extra: what });
      notify(`Plan updated — ${what}`, "#FFE6D3");
    } finally { setUpdating(false); }
  };

  const setShopItems = (f) => setStage((s) => (s && s.kind === "shop" ? { ...s, items: f(s.items) } : s));
  const toggleShop = (i) => setStage((s) => (s && s.kind === "shop" ? { ...s, items: s.items.map((x, j) => (j === i ? { ...x, keep: !x.keep } : x)) } : s));
  const addMissing = () => {
    if (!stage || stage.kind !== "shop") return;
    const keep = toAdd(stage.items);   // what's ticked to buy (In pantry ones already went to the pantry — 1.34.0)
    if (keep.length) addItemsToShopping(keep, `Added ${keep.length} thing${keep.length === 1 ? "" : "s"} to ${activeListName || "the shopping list"}`);
    setStage(null);
  };
  const closeStage = () => setStage(null);

  return {
    servingsFor, changes, changesText: changesLine(changes), updating, updateForChanges, planning, planWeek, progress, clearProgress: () => setProgress(null), warnings, clearWarnings: () => setWarnings([]),
    draft, swapping, swap, remove, discard, approve, stage, toggleShop, setShopItems, addMissing, closeStage, suggestOne, takeSuggestion,
  };
}
