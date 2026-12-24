// Home Hub — src/modules/Assistant.jsx
// Meal planning: AI chat beside the week's meal grid. The conversation is kept and shared across the family's
// devices (the "chat" collection), and anything lasting someone tells it is learned into the tastes (1.21.0).
import { TIMED_SLOTS, readyBy, timeText } from "../core/mealTimes.js";
import { useState, useEffect, useRef } from "react";
import { findRecipeByTitle, normalizeRecipe, recipeEffort } from "../core/meals.js";
import { splitRecipes } from "../core/cook.js";
import { addMessage, applyPlanChanges, assistantContext, chatBlocks, chatForAi, normalizeChat, planLine, splitActions, undoPlanChanges, updateMessage } from "../core/assistant.js";
import { newId } from "../core/ids.js";
import { pantryForPlanner } from "../core/planner.js";
import { addLearned, tasteSummary } from "../core/tastes.js";
import { AllergyWarnings } from "./meals/HomeCards.jsx";
import { askWithSites } from "../lib/askSites.js";
import { recipeFromLink } from "../lib/recipeAI.js";
import { optionsRules, recipeSites, splitOptions } from "../core/recipeSearch.js";
import { RecipeOptions } from "./meals/RecipeOptions.jsx";
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";
import { WeekPlanner } from "./meals/WeekPlanner.jsx";
import { assistantFamilyText } from "../core/family.js";
import { FirstFoodsCards, ReplanBanner } from "./kids/KidsCards.jsx";

// The assistant's reply with its **bold**, lists and headings drawn properly (no stray asterisks).
// A recipe in a reply shows as a card: what it is at a glance, and one tap into cook mode (1.25.0).
function RecipeChatCard({ recipe, onCook, saved }) {
  return (
    <div data-testid="chat-recipe" style={{ background: "#FFFFFF", borderRadius: 16, padding: "12px 14px", margin: "6px 0", border: `1.5px solid ${C.line}`, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontWeight: 700, fontSize: 17, color: C.ink }}>🍳 {recipe.title}</div>
      <div style={{ fontSize: 13.5, color: C.sub }}>{recipe.minutes} min · serves {recipe.servings} · {recipe.ingredients.length} ingredients · {recipe.steps.length} steps{saved ? " · in your recipes ✓" : ""}</div>
      <div style={{ fontSize: 13.5, color: C.ink, lineHeight: 1.4 }}>{recipe.ingredients.slice(0, 6).map((i) => i.name).join(", ")}{recipe.ingredients.length > 6 ? "…" : ""}</div>
      {onCook && <BigButton tint={C.peach} deep={C.peachDeep} style={{ alignSelf: "flex-start", minHeight: 46 }} onClick={() => onCook(recipe)}>Open the recipe</BigButton>}
    </div>
  );
}
// Real recipes it found on the agreed sites come as cards to choose from (1.40.0).
function Reply({ text, onCook, recipes, sites, onSaveOption }) {
  const { text: rest, options } = splitOptions(text, sites);
  return <>
    {splitRecipes(rest).map((part, i) => (part.kind === "recipe"
      ? <RecipeChatCard key={i} recipe={part.recipe} onCook={onCook} saved={!!findRecipeByTitle(recipes || [], part.recipe.title)} />
      : <ReplyText key={i} text={part.text} />))}
    {options.length > 0 && <RecipeOptions options={options} recipes={recipes} onSave={onSaveOption} />}
  </>;
}
function ReplyText({ text }) {
  const span = (b) => b.parts.map((p, j) => (p.bold ? <strong key={j} style={{ fontWeight: 700 }}>{p.text}</strong> : <span key={j}>{p.text}</span>));
  return chatBlocks(text).map((b, i) => (
    b.kind === "gap" ? <div key={i} style={{ height: 8 }} />
      : b.kind === "li" ? <div key={i} data-testid="chat-li" style={{ display: "flex", gap: 8, paddingLeft: 4 }}><span aria-hidden="true" style={{ color: C.peachDeep }}>•</span><span>{span(b)}</span></div>
      : b.kind === "h" ? <div key={i} style={{ fontWeight: 700, marginTop: 4 }}>{span(b)}</div>
      : <div key={i}>{span(b)}</div>
  ));
}

export function AssistantModule({ settings, setSettings, recipes, setRecipes, mealPlan, setMealPlan, setPantry, notify, portrait, servings, setServings, addItemsToShopping, activeListName, planner, tastes, setTastes, chat, setChat, members, todayKey, pantry, now, presence, fam, onCook }) {
  const msgs = normalizeChat(chat).messages;
  const say = (role, content, extra = {}) => setChat((c) => addMessage(c, { id: newId("chat"), role, content, at: new Date().toISOString(), ...extra }));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef(null);

  // Follow the conversation only when there's something new, and only if you were already at the bottom
  // (or just sent a message). Scrolled up to read? It stays put and offers "New reply ↓" instead (1.31.1).
  const followRef = useRef(true), firstRef = useRef(true);
  const [unseen, setUnseen] = useState(false);
  const last = msgs[msgs.length - 1];
  const atBottom = (el) => el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  const onScroll = (e) => { followRef.current = atBottom(e.currentTarget); if (followRef.current) setUnseen(false); };
  const toLatest = (smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    const bubbles = el.querySelectorAll("[data-msg]"), lastEl = bubbles[bubbles.length - 1];
    // A long reply opens at its start (so a recipe reads from the top), anything else at the bottom.
    const top = last && last.role === "assistant" && lastEl && lastEl.offsetHeight > el.clientHeight - 40
      ? lastEl.offsetTop - el.offsetTop - 8 : el.scrollHeight;
    el.scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
    setUnseen(false);
  };
  useEffect(() => {
    if (firstRef.current) { firstRef.current = false; const el = scrollRef.current; if (el) el.scrollTop = el.scrollHeight; return; }
    if (followRef.current) toLatest(); else if (last) setUnseen(true);
  }, [msgs.length, last && last.id, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const siteInfo = recipeSites(settings);
  // Save a recipe it found: Home Hub reads the page for the whole recipe (1.40.0).
  const saveOption = async (o) => {
    const have = recipes.find((r) => (r.sourceUrl && r.sourceUrl === o.url) || r.title.toLowerCase() === o.title.toLowerCase());
    if (have) return have;
    const r = { ...(await recipeFromLink(o.url)), id: newId("r"), tint: "#DCEBFD" };
    setRecipes((p) => [r, ...p.filter((x) => x.sourceUrl !== r.sourceUrl)]);
    notify(`Saved “${r.title}” to the recipe box`, C.mint);
    return r;
  };
  // The choices it has offered lately, so "put number 2 on Tuesday" can save that one first.
  const offered = () => msgs.filter((m) => m.role === "assistant").slice(-6).flatMap((m) => splitOptions(m.content, siteInfo.sites).options);
  const book = recipes.map((r) => `${r.title} (${r.cuisine || "Other"}, ${recipeEffort(r)}, ${r.minutes} min)`).join("; ") || "none yet";
  // Asked fresh for every message, so the date, time, plan and pantry are always current.
  const context = () => assistantContext({
    now: now || new Date(), todayKey, servings, recipeBook: book, mealPlan,
    pantryText: pantryForPlanner(pantry, todayKey), tastes: tasteSummary(tastes, members, todayKey),
    family: assistantFamilyText(members, todayKey, presence),
    searchRules: optionsRules(siteInfo),
    mealTimes: TIMED_SLOTS.map((s) => { const r = readyBy(settings || {}, todayKey, s), u = readyBy({ mealTimes: (settings || {}).mealTimes }, todayKey, s); return `${s.toLowerCase()} ${timeText(r)}${r !== u ? ` today (usually ${timeText(u)})` : ""}`; }).join(", "),
  });

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || busy) return;
    const mine = { id: newId("chat"), role: "user", content, at: new Date().toISOString() };
    setChat((c) => addMessage(c, mine));
    followRef.current = true;   // you asked: follow the answer
    setInput(""); setBusy(true);
    try {
      const history = chatForAi(addMessage(chat, mine), 20); // the conversation so far, including earlier visits
      const { text: reply } = await askWithSites({ sites: siteInfo.sites, searches: 3, fetches: 2, system: context(), maxTokens: 8000, effort: "low", messages: history });
      const { text: shown, learned, plan: changes } = splitActions(reply);
      // A recipe it found and is putting on the plan is saved first, so the shopping list and cook mode have it.
      const picks = [...splitOptions(shown, siteInfo.sites).options, ...offered()];
      for (const c of changes) {
        const o = picks.find((x) => x.title.toLowerCase() === String(c.meal || "").trim().toLowerCase());
        if (o) { try { c.meal = (await saveOption(o)).title; } catch { /* keep the name on the plan */ } }
      }
      let notes = [];
      if (learned.length && setTastes) {
        const r = addLearned(tastes, learned, members, todayKey);
        notes = r.added.map((l) => l.text);
        if (r.added.length) setTastes(r.tastes);
      }
      const planned = changes.length ? putOnPlan(changes, shown) : [];
      say("assistant", shown || "Hmm, I lost my train of thought — try again?", { ...(notes.length ? { learned: notes } : {}), ...(planned.length ? { planned } : {}) });
    } catch (e) {
      say("assistant", e.message);
    } finally { setBusy(false); }
  };

  // The assistant asked to change the plan (1.32.0): a recipe it wrote and planned is saved to the recipes,
  // so the shopping list and cook mode can use it.
  const putOnPlan = (changes, shown) => {
    const written = splitRecipes(shown).filter((p) => p.kind === "recipe").map((p) => p.recipe);
    const wanted = new Set(changes.map((c) => String(c.meal || "").trim().toLowerCase()));
    const fresh = written.filter((r) => wanted.has(r.title.toLowerCase()) && !findRecipeByTitle(recipes, r.title))
      .map((r) => ({ ...normalizeRecipe(r), id: newId("r"), tint: "#FFE6D3" }));
    if (fresh.length && setRecipes) setRecipes((p) => [...fresh.filter((r) => !findRecipeByTitle(p, r.title)), ...p]);
    const { plan, done } = applyPlanChanges(mealPlan, changes, todayKey, [...fresh, ...recipes]);
    if (done.length) { setMealPlan(plan); notify(`On the plan: ${planLine(done)}`, C.mint); }
    return done;
  };
  const undoPlan = (m) => {
    setMealPlan((p) => undoPlanChanges(p, m.planned));
    setChat((c) => updateMessage(c, m.id, { undone: true }));
  };

  const planWeek = async () => {
    if (busy || planner.planning) return;
    const draft = await planner.planWeek();
    if (draft) say("assistant", "I've put a week together from what's in the pantry, your recipes and a few recipe sites. Check it over — swap anything you don't fancy, then tap “Use this plan”.");
  };
  const [sure, setSure] = useState(false); // "Clear chat" asks once more before wiping it on every device
  const clear = () => { if (!sure) { setSure(true); setTimeout(() => setSure(false), 5000); return; } setChat({ messages: [] }); setSure(false); };
  const dayOf = (m) => (m.at || "").slice(0, 10);
  const dayLabel = (d) => (d === todayKey ? "Today" : new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }));

  return (
    <div style={{ display: "grid", gridTemplateColumns: portrait ? "minmax(0, 1fr)" : "minmax(280px, 1fr) minmax(0, 1.7fr)", gap: 20, alignItems: "start" }}>
      <Card style={{ display: "flex", flexDirection: "column", height: portrait ? 420 : 640 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1 }}><SectionTitle tint={C.peach}>Meal planning assistant</SectionTitle></div>
          {msgs.length > 0 && <button onClick={clear} style={{ border: "none", background: sure ? C.blush : "transparent", color: sure ? C.blushDeep : C.sub, borderRadius: 999, padding: "6px 12px", fontFamily: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            {sure ? "Tap again to clear" : "Clear chat"}</button>}
        </div>
        <div style={{ flex: 1, minHeight: 0, position: "relative", display: "flex", flexDirection: "column" }}>
        <div ref={scrollRef} onScroll={onScroll} data-testid="chat-scroll" style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 10, paddingRight: 4 }}>
          {msgs.length === 0 && (
            <div style={{ color: C.sub, fontSize: 15, lineHeight: 1.6 }}>
              Ask me anything about meals. Try:
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                {["What can I make tonight from the pantry?", "What needs using up soon?", "A packable lunch the kids will eat"].map((q) => (
                  <BigButton key={q} tint="#FFF2E8" deep={C.peachDeep} style={{ textAlign: "left", fontWeight: 600, whiteSpace: "normal", overflowWrap: "anywhere" }} onClick={() => send(q)}>{q}</BigButton>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={m.id || i} style={{ display: "contents" }}>
              {dayOf(m) && dayOf(m) !== dayOf(msgs[i - 1] || {}) && <div style={{ alignSelf: "center", fontSize: 12, color: C.sub, fontWeight: 600, margin: "4px 0" }}>{dayLabel(dayOf(m))}</div>}
              <div data-msg="" data-testid={`chat-${m.role}`} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "88%", padding: "12px 16px", borderRadius: 18, fontSize: 15, lineHeight: 1.55, background: m.role === "user" ? C.peach : "#F6F9FD", color: C.ink, whiteSpace: m.role === "user" ? "pre-wrap" : "normal" }}>
                {m.role === "user" ? m.content : <Reply text={m.content} onCook={onCook} recipes={recipes} sites={siteInfo.sites} onSaveOption={saveOption} />}
                {m.planned && <div data-testid="chat-planned" style={{ marginTop: 8, fontSize: 13, color: m.undone ? C.sub : C.mintDeep, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ textDecoration: m.undone ? "line-through" : "none" }}>📅 On the plan: {planLine(m.planned)}</span>
                  {m.undone ? <span>· undone</span> : <button onClick={() => undoPlan(m)} style={{ border: "none", borderRadius: 999, padding: "6px 12px", minHeight: 32, background: "#FFFFFF", color: C.ink, fontFamily: "inherit", fontWeight: 600, fontSize: 13, cursor: "pointer" }}>Undo</button>}
                </div>}
                {m.learned && <div data-testid="chat-learned" style={{ marginTop: 8, fontSize: 12.5, color: C.mintDeep, fontWeight: 600 }}>✓ Noted for next time: {m.learned.join("; ")}</div>}
              </div>
            </div>
          ))}
          {busy && <div style={{ color: C.sub, fontSize: 14 }}>Thinking…</div>}
        </div>
        {unseen && <button data-testid="chat-new" onClick={() => toLatest()} style={{ position: "absolute", bottom: 8, left: "50%", transform: "translateX(-50%)", border: "none", borderRadius: 999, padding: "10px 18px", background: C.ink, color: "#fff", fontFamily: "inherit", fontWeight: 600, fontSize: 14, cursor: "pointer", boxShadow: "0 6px 18px rgba(29,36,51,0.25)" }}>New reply ↓</button>}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <input aria-label="Ask about meals" value={input} placeholder="Ask about meals…" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()}
            style={{ flex: 1, minWidth: 0, borderRadius: 14, border: `1.5px solid ${C.line}`, padding: "12px 14px", fontSize: 15, fontFamily: "inherit", outline: "none" }} />
          <BigButton tint={C.peach} deep={C.peachDeep} onClick={() => send()}>Send</BigButton>
        </div>
      </Card>

      <div style={{ minWidth: 0 }}>
      <ReplanBanner planner={planner} />
      <AllergyWarnings warnings={planner.draft ? [] : planner.warnings} />
      <WeekPlanner compact={portrait} recipes={recipes} mealPlan={mealPlan} setMealPlan={setMealPlan} servings={servings} setServings={setServings}
        onPlanWeek={planWeek} planning={busy || planner.planning} progress={planner.progress} onCloseProgress={planner.clearProgress} addItemsToShopping={addItemsToShopping} activeListName={activeListName} servingsFor={planner.servingsFor} pantry={pantry} setPantry={setPantry} todayKey={todayKey} planner={planner} setTastes={setTastes} notify={notify} settings={settings} setSettings={setSettings} />
      {fam && <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 14 }}><FirstFoodsCards fam={fam} portrait={portrait} /></div>}
      </div>
    </div>
  );
}
