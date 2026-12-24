// Home Hub — src/lib/recipeAI.js
// Getting recipes in with the AI: from a web link, a photo, pasted text, or fresh ideas.
// Every route returns recipes already cleaned by core/meals.normalizeRecipe.
import { CATEGORIES, CUISINES, EFFORTS, extractJson, normalizeRecipe, siteName } from "../core/meals.js";
import { MEAL_SLOTS } from "../core/recipes.js";
import { askClaude } from "./ai.js";
import { askWithSites } from "./askSites.js";
import { ideasPrompt, splitOptions } from "../core/recipeSearch.js";

const SHAPE = `{"title": string, "servings": number, "minutes": number,
 "cuisine": one of ${JSON.stringify(CUISINES)},
 "effort": one of ${JSON.stringify(EFFORTS.map((e) => e.id))} (quick = 20 min or less, easy = everyday, weekend = over an hour or fiddly),
 "meals": array from ${JSON.stringify(MEAL_SLOTS)},
 "ingredients": [{"name": string, "amount": number, "unit": string, "category": one of ${JSON.stringify(CATEGORIES)}}],
 "steps": [string]}`;
const RULES = `Use metric units as an Australian home cook would. If servings or minutes aren't stated, estimate sensibly. If an amount is unclear use 0. Respond with ONLY JSON, no markdown fences, no other text.`;

// From a website: the ingredients and the method (as short, clear steps for the kitchen screen),
// credited to the site with a link back to the original page for the cook's tips and photos.
export async function recipeFromLink(url) {
  const clean = String(url || "").trim();
  if (!/^https?:\/\/\S+$/i.test(clean)) throw new Error("That doesn't look like a web link");
  const text = await askClaude({
    maxTokens: 10000, effort: "low",
    tools: [{ type: "web_fetch_20250910", name: "web_fetch", max_uses: 2, max_content_tokens: 40000 }],
    messages: [{ role: "user", content: `Fetch this recipe page and extract the recipe for our family's recipe box: ${clean}\n\nReturn it as ${SHAPE}\nWrite the method as short, clear numbered-style steps that are easy to follow on a kitchen screen.\n${RULES}\nIf the page has no recipe, or can't be read, return {"error": "no recipe"}.` }],
  });
  const raw = extractJson(text);
  if (!raw || raw.error) throw new Error("Couldn't read a recipe from that page");
  return normalizeRecipe(raw, { sourceUrl: clean, sourceName: siteName(clean), imported: "link" });
}

export async function recipeFromPhoto(base64, mediaType) {
  const text = await askClaude({
    maxTokens: 8000, effort: "low",
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: mediaType || "image/jpeg", data: base64 } },
      { type: "text", text: `This is a photo of a recipe (cookbook page, handwritten card or screenshot). Extract it as ${SHAPE}\n${RULES}` },
    ] }],
  });
  return normalizeRecipe(extractJson(text), { scanned: true, imported: "photo" });
}

export async function recipeFromText(pasted) {
  if (String(pasted || "").trim().length < 20) throw new Error("Paste the whole recipe — ingredients and method");
  const text = await askClaude({
    maxTokens: 8000, effort: "low",
    messages: [{ role: "user", content: `Here is a recipe someone pasted:\n"""\n${String(pasted).slice(0, 15000)}\n"""\nExtract it as ${SHAPE}\n${RULES}` }],
  });
  return normalizeRecipe(extractJson(text), { imported: "text" });
}

// Three fresh recipe ideas that fit the brief. Returns an array (bad entries dropped).
export async function recipeIdeas({ meal, cuisine, effort, ingredients, avoid = [], tastes = "" }) {
  const brief = [
    meal && meal !== "All" ? `for ${meal.toLowerCase()}` : "",
    cuisine && cuisine !== "All" ? `${cuisine} cuisine` : "",
    effort && effort !== "All" ? `${EFFORTS.find((e) => e.id === effort).label.toLowerCase()} effort` : "",
    ingredients ? `using: ${ingredients}` : "",
  ].filter(Boolean).join(", ");
  const text = await askClaude({
    maxTokens: 12000, effort: "medium",
    messages: [{ role: "user", content: `Suggest 3 family-friendly recipes ${brief || "for a weeknight dinner"}. They should be different from each other${avoid.length ? ` and from these we already have: ${avoid.slice(0, 40).join(", ")}` : ""}.${tastes ? `\nOur family's tastes — suit them, keep dislikes out, and never use a NEVER food:\n${tastes}\n` : ""} Return a JSON array of 3 recipes, each shaped ${SHAPE}\n${RULES}` }],
  });
  const arr = extractJson(text);
  const out = [];
  for (const r of Array.isArray(arr) ? arr : [arr]) { try { out.push(normalizeRecipe(r, { imported: "ai" })); } catch { /* skip */ } }
  if (!out.length) throw new Error("The AI didn't return usable recipes — try again");
  return out;
}

// A new idea the family approved in the week planner → a full recipe for the recipe box.
export async function recipeForDish(dish, { uses = [], servings = 4, tastes = "" } = {}) {
  const text = await askClaude({
    maxTokens: 8000, effort: "low",
    messages: [{ role: "user", content: `Write a family recipe for "${String(dish).slice(0, 80)}" for ${servings} people.${uses.length ? ` It should use what we already have: ${uses.slice(0, 12).join(", ")}.` : ""}${tastes ? `\nOur family's tastes — keep dislikes out, and never use a NEVER food:\n${tastes}\n` : ""}
Keep the title close to "${String(dish).slice(0, 80)}". Return it as ${SHAPE}\nWrite the method as short, clear steps for a kitchen screen.\n${RULES}` }],
  });
  return normalizeRecipe(extractJson(text), { imported: "planner" });
}

// "Ideas from recipe sites" (1.40.0): real recipes found on the agreed websites, to choose from.
// → { options, searched }. With no web search available, options is empty and the caller falls back.
export async function recipeOptionsFromSites({ meal, cuisine, effort, ingredients, avoid = [], tastes = "", sites, favourite }) {
  const brief = [
    meal && meal !== "All" ? `for ${meal.toLowerCase()}` : "",
    cuisine && cuisine !== "All" ? `${cuisine} cuisine` : "",
    effort && effort !== "All" ? `${EFFORTS.find((e) => e.id === effort).label.toLowerCase()} effort` : "",
    ingredients ? `using: ${ingredients}` : "",
  ].filter(Boolean).join(", ");
  const { text, searched } = await askWithSites({ sites, searches: 4, fetches: 0, maxTokens: 6000, effort: "low",
    messages: [{ role: "user", content: ideasPrompt({ brief, avoid, tastes, sites, favourite }) }] });
  return { options: searched ? splitOptions(text, sites).options : [], searched };
}
