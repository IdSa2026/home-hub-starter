// Home Hub — src/core/recipeSearch.js (1.40.0)
// The family's agreed recipe websites, and how the assistant and "Ideas from recipe sites" use them: search
// only those sites (the favourite — RecipeTin Eats — first), and offer a few REAL recipes to choose from, each
// with its page, rather than inventing one. Pure: no browser APIs.
import { RECIPE_SITES } from "./planner.js";

export const DEFAULT_SITES = RECIPE_SITES;
const NAMES = {
  "recipetineats.com": "RecipeTin Eats", "womensweeklyfood.com.au": "Women's Weekly Food", "sbs.com.au": "SBS Food",
  "abc.net.au": "ABC Everyday", "woolworths.com.au": "Woolworths", "coles.com.au": "Coles", "donnahay.com.au": "Donna Hay",
  "marionskitchen.com": "Marion's Kitchen", "myfoodbook.com.au": "myfoodbook", "aldi.com.au": "ALDI",
  "gourmettraveller.com.au": "Gourmet Traveller", "4ingredients.com.au": "4 Ingredients", "sprinklesandsprouts.com.au": "Sprinkles and Sprouts",
  "stayathomemum.com.au": "Stay at Home Mum", "jamieoliver.com": "Jamie Oliver", "nigella.com": "Nigella", "budgetbytes.com": "Budget Bytes",
  "olivemagazine.com": "olive", "kitchensanctuary.com": "Kitchen Sanctuary", "cafedelites.com": "Cafe Delites",
  "onceuponachef.com": "Once Upon a Chef", "natashaskitchen.com": "Natasha's Kitchen", "themediterraneandish.com": "The Mediterranean Dish",
  "justonecookbook.com": "Just One Cookbook", "rasamalaysia.com": "Rasa Malaysia", "hot-thai-kitchen.com": "Hot Thai Kitchen",
  "indianhealthyrecipes.com": "Swasthi's Recipes", "loveandlemons.com": "Love and Lemons",
};
export const siteName = (domain) => NAMES[domain] || String(domain || "").replace(/^www\./, "");

// "https://www.RecipeTinEats.com/x/" or "recipetineats.com" → "recipetineats.com" (or "" if it isn't a site).
export function cleanDomain(v) {
  let s = String(v || "").trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#\s]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : "";
}

// The agreed sites from Settings (the first one is the favourite), or the defaults.
export function recipeSites(settings) {
  const own = settings && Array.isArray(settings.recipeSites) ? settings.recipeSites.map(cleanDomain).filter(Boolean) : null;
  const sites = [...new Set(own && own.length ? own : DEFAULT_SITES)].slice(0, 40);
  return { sites, favourite: sites.length ? { domain: sites[0], name: siteName(sites[0]) } : null };
}
// Changes to the list in Settings.
export const addSite = (list, v) => { const d = cleanDomain(v); return d && !list.includes(d) ? [...list, d] : list; };
export const removeSite = (list, d) => list.filter((x) => x !== d);
export const makeFavourite = (list, d) => (list.includes(d) ? [d, ...list.filter((x) => x !== d)] : list);

// The AI's web tools, limited to the agreed sites.
export function searchTools(sites, { searches = 3, fetches = 3 } = {}) {
  return [
    { type: "web_search_20250305", name: "web_search", max_uses: searches, allowed_domains: sites },
    ...(fetches > 0 ? [{ type: "web_fetch_20250910", name: "web_fetch", max_uses: fetches, allowed_domains: sites, max_content_tokens: 30000 }] : []),
  ];
}

const OPTION_SHAPE = `{"title":"the recipe's real title","site":"the website's name","url":"the exact recipe page you found","minutes":total minutes if the page says,"why":"one short line on why it suits them"}`;
// The assistant's rules for recipe ideas.
export function optionsRules({ sites, favourite }) {
  return `FINDING RECIPES: you can search these agreed recipe websites, and only these: ${sites.join(", ")}.${favourite ? ` ${favourite.name} (${favourite.domain}) is the family's favourite — search it first.` : ""}
When someone asks for recipe ideas, something to cook, or options for a meal, search the sites and offer 3 to 5 REAL recipes to choose from — mostly ${favourite ? favourite.name : "the first site"}, plus one or two from other sites for variety. Suit what's in the pantry and the family's tastes. Put the choices in a fenced block that starts with \`\`\`options on its own line and holds a JSON array of ${OPTION_SHAPE}, then \`\`\` on its own line. Only list pages you actually found — never make up a link. Outside the block, just a line or two. Home Hub shows each choice as a card with a button to save it to the recipe box (it reads the page for the full recipe). If they ask to put one on the plan, use its exact title in the PLAN line — Home Hub saves it first.
Their saved recipes come first when they fit. Write your own recipe (the recipe block) only if they ask you to, or the sites have nothing that fits.`;
}

// Pull the options block out of a reply. Only links on the agreed sites are kept.
export function splitOptions(text, sites = DEFAULT_SITES) {
  const raw = String(text || "");
  const m = raw.match(/```options[ \t]*\n([\s\S]*?)\n?```/);
  if (!m) return { text: raw, options: [] };
  let list = [];
  try { const j = JSON.parse(m[1]); list = Array.isArray(j) ? j : []; } catch { list = []; }
  const seen = new Set(), options = [];
  for (const o of list) {
    if (!o || typeof o !== "object") continue;
    const url = String(o.url || "").trim();
    if (!/^https?:\/\/[^\s"]+$/i.test(url)) continue;
    const host = cleanDomain(url);
    const site = sites.find((d) => host === d || host.endsWith("." + d));
    const title = String(o.title || "").replace(/\s+/g, " ").trim().slice(0, 90);
    if (!site || !title || seen.has(url)) continue;
    seen.add(url);
    const minutes = Math.round(Number(o.minutes));
    options.push({ title, url, site: siteName(site), ...(minutes > 0 && minutes < 1440 ? { minutes } : {}), why: String(o.why || "").replace(/\s+/g, " ").trim().slice(0, 140) });
    if (options.length >= 6) break;
  }
  return { text: (raw.slice(0, m.index) + raw.slice(m.index + m[0].length)).replace(/\n{3,}/g, "\n\n").trim(), options };
}

// "Ideas from recipe sites" in Add a recipe: a brief → a request for real options.
export function ideasPrompt({ brief, avoid = [], tastes = "", sites, favourite }) {
  return `Find 5 family-friendly recipes ${brief || "for a weeknight dinner"} on these recipe websites only: ${sites.join(", ")}.${favourite ? ` Search ${favourite.domain} (${favourite.name}) first — most should come from there, with one or two from other sites for variety.` : ""} They should be different from each other${avoid.length ? ` and from these we already have: ${avoid.slice(0, 40).join(", ")}` : ""}.${tastes ? `\nOur family's tastes — suit them, keep dislikes out, and never a NEVER food:\n${tastes}\n` : ""}
Reply with ONLY a fenced block that starts with \`\`\`options on its own line, holding a JSON array of ${OPTION_SHAPE}, then \`\`\`. Only pages you actually found — never make up a link.`;
}
