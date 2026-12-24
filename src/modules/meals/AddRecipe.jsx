// Home Hub — src/modules/meals/AddRecipe.jsx
// Five ways in: a web link, a photo, pasted text, ideas from the agreed recipe sites, or typed by hand.
// AI routes show a preview first; nothing is saved until "Save".
import { useState, useRef } from "react";
import { CUISINES, EFFORTS, effortFor, normalizeRecipe, parseIngredientLine, parseLinks, siteName } from "../../core/meals.js";
import { MEAL_SLOTS } from "../../core/recipes.js";
import { hasAiKey } from "../../lib/ai.js";
import { recipeFromLink, recipeFromPhoto, recipeFromText, recipeIdeas, recipeOptionsFromSites } from "../../lib/recipeAI.js";
import { recipeSites } from "../../core/recipeSearch.js";
import { RecipeOptions } from "./RecipeOptions.jsx";
import { BigButton, Card, SectionTitle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { RecipeTags, field, pill } from "./bits.jsx";

const MODES = [["link", "🔗 From links"], ["photo", "📷 Scan a photo"], ["text", "📋 Paste text"], ["ideas", "✦ Ideas from recipe sites"], ["manual", "✎ Type it in"]];

export function AddRecipe({ recipes, onSave: save, onClose, tasteNote = "", siteInfo = recipeSites(null) }) {
  const [saved, setSaved] = useState([]); // titles saved while this panel is open
  const onSave = (r, close, quiet) => { setSaved((p) => [r.title, ...p]); save(r, close, quiet); };
  const [mode, setMode] = useState("link");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [previews, setPreviews] = useState([]);
  const [url, setUrl] = useState("");
  const [pasted, setPasted] = useState("");
  const [brief, setBrief] = useState({ meal: "Dinner", cuisine: "All", effort: "All", ingredients: "" });
  const [manual, setManual] = useState({ title: "", servings: "4", minutes: "30", ingredients: "", steps: "", meals: ["Dinner"], cuisine: "Other" });
  const photoRef = useRef(null);
  const [batch, setBatch] = useState(null); // [{ url, status: waiting|reading|saved|failed, title, error }]
  const stopRef = useRef(false);
  const links = parseLinks(url, recipes);

  // Many links: read them one after another, saving each as it comes in (Stop keeps what's done).
  const importAll = async () => {
    const list = links.todo.map((u) => ({ url: u, status: "waiting" }));
    setBatch(list); setError(""); setPreviews([]); stopRef.current = false; setBusy(true);
    for (let i = 0; i < list.length; i++) {
      if (stopRef.current) break;
      setBatch((b) => b.map((x, j) => (j === i ? { ...x, status: "reading" } : x)));
      try {
        const r = await recipeFromLink(list[i].url);
        onSave(r, false, true);
        setBatch((b) => b.map((x, j) => (j === i ? { ...x, status: "saved", title: r.title } : x)));
      } catch (e) {
        setBatch((b) => b.map((x, j) => (j === i ? { ...x, status: "failed", error: e.message } : x)));
      }
    }
    setBusy(false);
  };
  const ai = hasAiKey();
  // Ideas: real recipes from the agreed sites to choose from; if search isn't available, the AI's own (1.40.0).
  const [options, setOptions] = useState([]);
  const [note, setNote] = useState("");
  const findIdeas = async () => {
    if (busy) return;
    setBusy(true); setError(""); setPreviews([]); setOptions([]); setNote("");
    const ask = { ...brief, avoid: recipes.map((r) => r.title), tastes: tasteNote };
    try {
      const { options: found } = await recipeOptionsFromSites({ ...ask, ...siteInfo });
      if (found.length) setOptions(found);
      else { setPreviews(await recipeIdeas(ask)); setNote("Couldn't search the recipe sites just now — here are the AI's own ideas instead."); }
    } catch (e) { setError(e.message || "Something went wrong"); }
    finally { setBusy(false); }
  };
  const saveOption = async (o) => { const r = await recipeFromLink(o.url); onSave(r, false, true); return r; };

  const run = async (fn) => {
    setBusy(true); setError(""); setPreviews([]);
    try { const r = await fn(); setPreviews(Array.isArray(r) ? r : [r]); }
    catch (e) { setError(e.message || "Something went wrong"); }
    finally { setBusy(false); }
  };
  const onPhoto = (file) => {
    const reader = new FileReader();
    reader.onload = () => run(() => recipeFromPhoto(String(reader.result).split(",")[1], file.type));
    reader.readAsDataURL(file);
  };
  const saveManual = () => {
    try {
      const r = normalizeRecipe({
        title: manual.title, servings: manual.servings, minutes: manual.minutes, meals: manual.meals, cuisine: manual.cuisine,
        effort: effortFor(manual.minutes),
        ingredients: manual.ingredients.split("\n").map(parseIngredientLine).filter(Boolean),
        steps: manual.steps.split("\n"),
      });
      onSave(r, true);
    } catch { setError("Add a title and at least one ingredient"); }
  };

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <SectionTitle tint={C.blush}>Add a recipe</SectionTitle>
        <BigButton tint="#F1F6FC" style={{ minHeight: 40, padding: "6px 14px" }} onClick={onClose}>Close</BigButton>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {MODES.map(([id, label]) => <button key={id} onClick={() => { setMode(id); setError(""); setPreviews([]); setOptions([]); setNote(""); }} style={pill(mode === id)}>{label}</button>)}
      </div>

      {!ai && mode !== "manual" && (
        <div style={{ background: "#FFF2E8", color: C.peachDeep, borderRadius: 14, padding: "10px 14px", fontWeight: 700, fontSize: 14, marginBottom: 12 }}>
          This uses the AI — add your Anthropic key in Settings → AI assistant. “Type it in” works without one.
        </div>
      )}

      {mode === "link" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea aria-label="Recipe links" value={url} onChange={(e) => { setUrl(e.target.value); setBatch(null); }} rows={3}
            placeholder={"Paste one recipe link, or a whole list (one per line), e.g.\nhttps://www.recipetineats.com/…"} style={{ ...field, resize: "vertical" }} />
          <div style={{ fontSize: 13, color: C.sub, lineHeight: 1.5 }}>
            Home Hub saves the ingredients and the method, credited to the website with a link back to the original page.
            {links.already.length > 0 && <> {links.already.length} already in your recipe box.</>}
            {links.extra > 0 && <> Only the first 30 links are read at once.</>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {links.todo.length <= 1
              ? <BigButton onClick={() => run(() => recipeFromLink(links.todo[0] || url))}>{busy ? "Reading page…" : "Get recipe"}</BigButton>
              : <BigButton onClick={() => !busy && importAll()}>{busy ? "Importing…" : `Import ${links.todo.length} recipes`}</BigButton>}
            {busy && batch && <BigButton tint={C.soft} onClick={() => { stopRef.current = true; }}>Stop</BigButton>}
          </div>
          {batch && (
            <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }} data-testid="batch-import">
              <div style={{ fontWeight: 600, fontSize: 14, color: C.ink }}>{batch.filter((b) => b.status === "saved").length} of {batch.length} saved{busy ? "…" : ""}</div>
              {batch.map((b) => (
                <div key={b.url} style={{ display: "flex", gap: 8, fontSize: 13.5, color: b.status === "failed" ? C.blushDeep : C.ink }}>
                  <span style={{ width: 18 }}>{{ waiting: "·", reading: "…", saved: "✓", failed: "✗" }[b.status]}</span>
                  <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{b.title || b.url}{b.error ? ` — ${b.error}` : ""}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {mode === "photo" && (
        <div>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={(e) => { if (e.target.files[0]) onPhoto(e.target.files[0]); e.target.value = ""; }} />
          <BigButton tint={C.blush} deep={C.blushDeep} onClick={() => photoRef.current.click()}>{busy ? "Reading photo…" : "Take or choose a photo"}</BigButton>
          <span style={{ fontSize: 13, color: C.sub, marginLeft: 10 }}>Cookbook page, recipe card or screenshot — good light helps.</span>
        </div>
      )}
      {mode === "text" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea aria-label="Recipe text" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste the whole recipe: title, ingredients and method" style={{ ...field, minHeight: 140 }} />
          <BigButton tint={C.blush} deep={C.blushDeep} style={{ alignSelf: "flex-start" }} onClick={() => run(() => recipeFromText(pasted))}>{busy ? "Reading…" : "Tidy it up"}</BigButton>
        </div>
      )}
      {mode === "ideas" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{MEAL_SLOTS.map((m) => <button key={m} onClick={() => setBrief({ ...brief, meal: m })} style={pill(brief.meal === m)}>{m}</button>)}</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select aria-label="Cuisine for ideas" value={brief.cuisine} onChange={(e) => setBrief({ ...brief, cuisine: e.target.value })} style={field}>
              <option value="All">Any cuisine</option>{CUISINES.filter((c) => c !== "Other").map((c) => <option key={c}>{c}</option>)}
            </select>
            {[{ id: "All", label: "Any effort" }, ...EFFORTS].map((e) => <button key={e.id} onClick={() => setBrief({ ...brief, effort: e.id })} style={pill(brief.effort === e.id, C.butter, C.butterDeep)}>{e.label}</button>)}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input aria-label="Ingredients to use" value={brief.ingredients} onChange={(e) => setBrief({ ...brief, ingredients: e.target.value })} placeholder="Ingredients to use up (optional), e.g. chicken, spinach" style={{ ...field, flex: 1, minWidth: 220 }} />
            <BigButton tint={C.peach} deep={C.peachDeep} onClick={findIdeas}>{busy ? "Searching the recipe sites…" : "✦ Find 5"}</BigButton>
          </div>
          <div style={{ fontSize: 13, color: C.sub }}>Searches {siteInfo.favourite ? <><b>{siteInfo.favourite.name}</b> first, then </> : ""}your other recipe websites (Settings → Meals).</div>
          {note && <div style={{ fontSize: 13.5, color: C.peachDeep, fontWeight: 600 }}>{note}</div>}
          {options.length > 0 && <RecipeOptions options={options} recipes={recipes} onSave={saveOption} />}
        </div>
      )}
      {mode === "manual" && (
        <div style={{ display: "grid", gap: 10 }}>
          <input aria-label="Title" style={field} placeholder="Title" value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label style={{ fontSize: 13, fontWeight: 800, color: C.sub }}>Serves <input aria-label="Serves" style={{ ...field, width: 80 }} value={manual.servings} onChange={(e) => setManual({ ...manual, servings: e.target.value })} /></label>
            <label style={{ fontSize: 13, fontWeight: 800, color: C.sub }}>Minutes <input aria-label="Minutes" style={{ ...field, width: 80 }} value={manual.minutes} onChange={(e) => setManual({ ...manual, minutes: e.target.value })} /></label>
            <select aria-label="Cuisine" value={manual.cuisine} onChange={(e) => setManual({ ...manual, cuisine: e.target.value })} style={field}>{CUISINES.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <textarea aria-label="Ingredients" style={{ ...field, minHeight: 100 }} value={manual.ingredients} onChange={(e) => setManual({ ...manual, ingredients: e.target.value })}
            placeholder={"One per line, e.g.\n400 g spaghetti | Pantry\n2 lemons | Produce\n1/2 cup milk | Dairy"} />
          <textarea aria-label="Method" style={{ ...field, minHeight: 90 }} value={manual.steps} onChange={(e) => setManual({ ...manual, steps: e.target.value })} placeholder="One step per line" />
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {MEAL_SLOTS.map((m) => { const on = manual.meals.includes(m); return <button key={m} onClick={() => setManual((x) => ({ ...x, meals: on ? x.meals.filter((y) => y !== m) : [...x.meals, m] }))} style={pill(on)}>{m}</button>; })}
          </div>
          <BigButton tint={C.blush} deep={C.blushDeep} style={{ alignSelf: "flex-start" }} onClick={saveManual}>Save recipe</BigButton>
        </div>
      )}

      {saved.length > 0 && (
        <div style={{ marginTop: 14, background: C.mint, color: C.mintDeep, borderRadius: 16, padding: "10px 14px", fontSize: 14, fontWeight: 500, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }} data-testid="saved-recipes">
          <span style={{ flex: 1, minWidth: 0 }}>✓ Saved to the recipe box: {saved.slice(0, 6).join(", ")}{saved.length > 6 ? ` and ${saved.length - 6} more` : ""}</span>
          <BigButton tint={C.card} style={{ minHeight: 40, padding: "6px 14px" }} onClick={onClose}>Done</BigButton>
        </div>
      )}
      {error && <div role="alert" style={{ marginTop: 12, color: C.blushDeep, fontWeight: 700, fontSize: 14 }}>{error}</div>}

      {previews.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12, marginTop: 16 }}>
          {previews.map((r, i) => (
            <div key={i} data-testid="recipe-preview" style={{ border: `1px solid ${C.line}`, borderRadius: 18, padding: 14, background: "#FFFFFF" }}>
              <div style={{ fontWeight: 800, fontSize: 17, color: C.ink }}>{r.title}</div>
              <div style={{ fontSize: 13, color: C.sub, margin: "4px 0 8px" }}>{r.minutes} min · serves {r.servings} · {r.ingredients.length} ingredients · {r.steps.length ? `${r.steps.length} steps` : r.sourceUrl ? `method on ${r.sourceName || siteName(r.sourceUrl)}` : "no method"}</div>
              <RecipeTags r={r} small />
              <div style={{ fontSize: 13, color: C.ink, margin: "10px 0", lineHeight: 1.5 }}>{r.ingredients.slice(0, 6).map((x) => x.name).join(", ")}{r.ingredients.length > 6 ? "…" : ""}</div>
              <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 42, width: "100%" }} onClick={() => { onSave(r); setPreviews((p) => p.filter((_, j) => j !== i)); }}>Save to recipe box</BigButton>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
