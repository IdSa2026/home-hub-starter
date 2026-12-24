// Home Hub — src/modules/settings/RecipeSitesSetting.jsx (1.40.0)
// Settings → Meals → Recipe websites: the sites the assistant, "Ideas from recipe sites" and the week planner
// search. The first is the favourite (searched first, used most). Shared with the whole family.
import { useState } from "react";
import { addSite, makeFavourite, recipeSites, removeSite, siteName } from "../../core/recipeSearch.js";
import { C } from "../../ui/theme.js";

const chip = { display: "inline-flex", alignItems: "center", gap: 6, borderRadius: 999, padding: "6px 6px 6px 12px", fontSize: 13.5, fontWeight: 600, background: "#F1F6FC", color: C.ink };
const tiny = { border: "none", borderRadius: 999, minWidth: 28, height: 28, background: "#FFFFFF", color: C.sub, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer" };

export function RecipeSitesSetting({ settings, update, inputS }) {
  const { sites } = recipeSites(settings);
  const [adding, setAdding] = useState("");
  const set = (list) => update({ recipeSites: list });
  const add = () => { const next = addSite(sites, adding); if (next !== sites) { set(next); setAdding(""); } };
  return (
    <div data-testid="recipe-sites" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 15, color: C.ink }}>Recipe websites</div>
        <div style={{ fontSize: 13, color: C.sub, marginTop: 2 }}>The assistant, “Ideas from recipe sites” and Plan my week search only these. The ★ favourite is searched first and used most.</div>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {sites.map((d, i) => (
          <span key={d} style={{ ...chip, ...(i === 0 ? { background: C.butter, color: C.butterDeep } : {}) }} data-testid="recipe-site">
            {i === 0 ? "★ " : ""}{siteName(d)}
            {i > 0 && <button type="button" style={tiny} onClick={() => set(makeFavourite(sites, d))} aria-label={`Make ${siteName(d)} the favourite`} title="Make favourite">★</button>}
            {sites.length > 1 && <button type="button" style={tiny} onClick={() => set(removeSite(sites, d))} aria-label={`Remove ${siteName(d)}`}>✕</button>}
          </span>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input aria-label="Add a recipe website" value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Add a website, e.g. taste.com.au" style={{ ...inputS, flex: 1, minWidth: 200 }} />
        <button type="button" onClick={add} style={{ ...tiny, minWidth: 70, height: 40, background: C.peach, color: C.peachDeep }}>Add</button>
        {settings && Array.isArray(settings.recipeSites) && <button type="button" onClick={() => update({ recipeSites: null })} style={{ ...tiny, height: 40, padding: "0 12px", background: "transparent" }}>Reset to the usual list</button>}
      </div>
    </div>
  );
}
