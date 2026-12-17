// Home Hub — src/core/cook.js
// v1.25.0 — cooking from a recipe in the kitchen. Pure — no React, no browser.
//   splitRecipes(text): a chat reply → text parts and recipe parts (shown as cards that open cook mode)
//   stepTimers(step):   "simmer for 10–12 minutes" → [{ seconds: 600, label: "10 min" }]
//   stepIngredients:    which of the recipe's ingredients a step uses (shown with their amounts)
import { normalizeRecipe, parseIngredientLine } from "./meals.js";
import { scaleAmount } from "./recipes.js";

// What the meal assistant is told, so a full recipe arrives in a shape the hub can show properly.
export const RECIPE_RULES = `RECIPES: when you give a full recipe (ingredients and method), put it in a fenced block that starts with \`\`\`recipe on its own line and holds JSON like {"title":"…","servings":4,"minutes":30,"ingredients":[{"name":"spaghetti","amount":400,"unit":"g"}],"steps":["…","…"]} — then \`\`\` on its own line. Steps short and clear, one action each, with times in minutes. Outside the block, just a line or two (what it uses from the pantry, what to buy). Don't repeat the recipe as text — the hub shows the block as a big, easy-to-read card.`;

const FENCE = /```(?:recipe|json)?[ \t]*\n([\s\S]*?)\n?```/g;
const isList = (l) => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l);
const unlist = (l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/\*\*|__/g, "").trim();
const heading = (l) => l.replace(/^\s*#{1,6}\s*/, "").replace(/\*\*|__/g, "").replace(/:\s*$/, "").trim();

// "400g spaghetti", "½ cup milk", "**2** eggs" → an ingredient
const VULGAR = { "½": ".5", "¼": ".25", "¾": ".75", "⅓": ".33", "⅔": ".67" };
export function ingredientFromText(line) {
  let s = unlist(line).replace(/(\d*)\s*([½¼¾⅓⅔])/g, (_, n, f) => `${n || 0}${VULGAR[f]}`);
  s = s.replace(/^(\d+(?:\.\d+)?)(g|kg|ml|l|tsp|tbsp)\b/i, "$1 $2").replace(/^(\d+(?:\.\d+)?)\s*x\s+/i, "$1 ");
  const ing = parseIngredientLine(s.replace(/\|/g, "/"));
  return ing && ing.name ? { ...ing, name: ing.name.replace(/^of\s+/i, "") } : null;
}

// A recipe written as ordinary text (headings "Ingredients" and "Method") — older replies, or when the
// assistant didn't use the block. → { recipe, before, after } or null.
export function recipeFromMarkdown(text) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  const iIng = lines.findIndex((l) => /^\s*(#{1,6}\s*)?(\*\*|__)?\s*ingredients\b/i.test(l));
  const iStep = lines.findIndex((l, i) => i > iIng && /^\s*(#{1,6}\s*)?(\*\*|__)?\s*(method|steps|instructions|directions|how to make it)\b/i.test(l));
  if (iIng < 0 || iStep < 0) return null;
  const ingredients = lines.slice(iIng + 1, iStep).filter(isList).map(ingredientFromText).filter(Boolean);
  let end = iStep + 1;
  const steps = [];
  for (; end < lines.length; end++) {
    const l = lines[end];
    if (isList(l)) steps.push(unlist(l));
    else if (l.trim() && steps.length) break;
  }
  if (ingredients.length < 2 || !steps.length) return null;
  // The title: the nearest heading or bold line above "Ingredients".
  let iTitle = -1;
  for (let i = iIng - 1; i >= 0 && i >= iIng - 4; i--) if (/^\s*#{1,6}\s+\S|^\s*(\*\*|__)[^*_].*(\*\*|__)\s*:?\s*$/.test(lines[i])) { iTitle = i; break; }
  const title = iTitle >= 0 ? heading(lines[iTitle]) : "Recipe";
  const all = lines.join("\n");
  const serves = all.match(/serves\s*(\d+)/i), mins = all.match(/(\d+)\s*(?:min|minutes)\b/i);
  try {
    const recipe = normalizeRecipe({ title, servings: serves ? +serves[1] : 4, minutes: mins ? +mins[1] : 30, ingredients, steps });
    return { recipe, before: lines.slice(0, iTitle >= 0 ? iTitle : iIng).join("\n").trim(), after: lines.slice(end).join("\n").trim() };
  } catch { return null; }
}

// A chat reply → [{ kind: "text", text } | { kind: "recipe", recipe }]
export function splitRecipes(text) {
  const src = String(text || "");
  const out = [];
  let last = 0, m;
  FENCE.lastIndex = 0;
  while ((m = FENCE.exec(src))) {
    let recipe = null;
    try { const j = JSON.parse(m[1]); if (j && j.title && Array.isArray(j.ingredients)) recipe = normalizeRecipe({ ...j, ingredients: j.ingredients.map((i) => (typeof i === "string" ? ingredientFromText(i) : i)).filter(Boolean) }); } catch { recipe = null; }
    if (!recipe) continue;
    if (src.slice(last, m.index).trim()) out.push({ kind: "text", text: src.slice(last, m.index).trim() });
    out.push({ kind: "recipe", recipe });
    last = m.index + m[0].length;
  }
  const rest = src.slice(last).trim();
  if (out.length) { if (rest) out.push({ kind: "text", text: rest }); return out; }
  const md = recipeFromMarkdown(src);
  if (md) return [md.before && { kind: "text", text: md.before }, { kind: "recipe", recipe: md.recipe }, md.after && { kind: "text", text: md.after }].filter(Boolean);
  return rest ? [{ kind: "text", text: rest }] : [];
}

// "for 10–12 minutes", "1 hour", "1½ hours", "30 seconds", "1 hr 20 min" → timers (the shorter end of a range,
// so you check early). At most 3 per step.
export function stepTimers(step) {
  const s = String(step || "").replace(/½/g, ".5").replace(/(\d)\s*\.5/g, "$1.5");
  const found = [];
  const re = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*\d+(?:\.\d+)?)?\s*(hours?|hrs?|h\b|minutes?|mins?|m\b|seconds?|secs?)(?:\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?))?/gi;
  let m;
  while ((m = re.exec(s)) && found.length < 3) {
    const n = parseFloat(m[1]), u = m[2].toLowerCase();
    let secs = u.startsWith("h") ? n * 3600 : u.startsWith("s") ? n : n * 60;
    if (m[3]) secs += Number(m[3]) * 60;
    secs = Math.round(secs);
    if (secs < 10 || secs > 12 * 3600 || found.some((f) => f.seconds === secs)) continue;
    found.push({ seconds: secs, label: timerLabel(secs) });
  }
  return found;
}
export function timerLabel(secs) {
  if (secs < 60) return `${secs} sec`;
  const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}

// The ingredients a step mentions, by their main words ("chicken thighs" matches "the chicken").
const SMALL = new Set(["fresh", "large", "small", "medium", "chopped", "sliced", "diced", "minced", "grated", "finely", "plain", "extra", "virgin", "whole", "dried", "ground", "cooked", "frozen", "tinned", "canned", "boneless", "skinless", "about", "with", "and", "for", "the", "of"]);
const keyWords = (name) => String(name || "").toLowerCase().replace(/\(.*?\)/g, "").split(/[^a-z]+/).filter((w) => w.length >= 3 && !SMALL.has(w));
const stem = (w) => w.replace(/(es|s)$/, "");
export function stepIngredients(step, ingredients) {
  const words = new Set(String(step || "").toLowerCase().split(/[^a-z]+/).filter(Boolean).map(stem));
  return (ingredients || []).map((ing, i) => ({ ...ing, i })).filter((ing) => {
    const k = keyWords(ing.name).map(stem);
    return k.length && k.some((w) => words.has(w));
  });
}

// Kitchen amounts: ½, 1½, ⅓ — not 0.5 or 0.33.
const FRACTIONS = [[0.25, "¼"], [0.33, "⅓"], [0.5, "½"], [0.67, "⅔"], [0.75, "¾"]];
export function cookAmount(amount, unit, base, target) {
  const a = scaleAmount(amount, base, target);
  if (!a) return "";
  const u = String(unit || "").toLowerCase();
  if (["g", "ml"].includes(u)) return `${a >= 100 ? Math.round(a / 5) * 5 : Math.round(a)} ${unit}`;
  const whole = Math.floor(a), part = a - whole;
  const f = FRACTIONS.find(([v]) => Math.abs(part - v) < 0.06);
  const num = part < 0.06 ? String(whole) : part > 0.94 ? String(whole + 1) : f ? `${whole || ""}${f[1]}` : String(Math.round(a * 10) / 10);
  return `${num}${unit ? ` ${unit}` : ""}`;
}
