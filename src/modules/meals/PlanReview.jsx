// Home Hub — src/modules/meals/PlanReview.jsx
// The week the planner suggests, to check over before anything changes (v1.19): each meal shows where
// it's from (your recipe, a recipe site, a new idea), what it uses from the pantry and what you'd need
// to buy; swap or take out any meal, then "Use this plan". After that: saving the new recipes, and the
// shopping list — only what's missing from the pantry, ticked to confirm.
import { PLAN_DAYS, PLAN_SLOTS, planSummary } from "../../core/planner.js";
import { friendlyAmount } from "../../core/meals.js";
import { BigButton } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { AllergyWarnings } from "./HomeCards.jsx";
import { ShopChecklist } from "./ShopChecklist.jsx";

const H = { margin: 0, fontSize: 21, fontWeight: 600, color: C.ink };
const FROM = {
  saved: ["📖 Your recipe", C.sky, C.skyDeep],
  web: ["🌐 Recipe site", C.mint, C.mintDeep],
  idea: ["✦ New idea", C.butter, C.butterDeep],
  simple: ["Simple", C.soft, C.sub],
};
const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "recipe site"; } };
const small = { minHeight: 38, padding: "6px 12px", fontSize: 13.5 };

function Shell({ label, children, portrait }) {
  return (
    <div role="dialog" aria-label={label} style={{ position: "fixed", inset: 0, zIndex: 150, background: "rgba(29,36,51,0.35)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: portrait ? 8 : 20 }}>
      <div style={{ background: C.bg, borderRadius: 24, width: "100%", maxWidth: 1180, maxHeight: "100%", overflowY: "auto", padding: portrait ? 14 : 22, boxShadow: "0 20px 60px rgba(20,40,80,0.25)" }}>{children}</div>
    </div>
  );
}

function MealCard({ day, slot, meal, planner }) {
  const busy = planner.swapping === `${day}|${slot}`;
  if (!meal) {
    return (
      <div data-testid="plan-meal" style={{ background: "#FFFFFF", border: `1.5px dashed ${C.line}`, borderRadius: 16, padding: 10, minWidth: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: C.sub, textTransform: "uppercase" }}>{slot}</div>
        <div style={{ color: C.sub, fontSize: 13.5, margin: "4px 0 8px" }}>Nothing planned</div>
        <BigButton tint={C.soft} style={small} label={`Suggest ${day} ${slot}`} onClick={() => planner.swap(day, slot)}>{busy ? "Thinking…" : "Suggest one"}</BigButton>
      </div>
    );
  }
  const [label, bg, fg] = FROM[meal.from] || FROM.idea;
  return (
    <div data-testid="plan-meal" style={{ background: "#FFFFFF", borderRadius: 16, padding: 10, minWidth: 0, display: "flex", flexDirection: "column", gap: 5, opacity: busy ? 0.55 : 1 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: C.sub, textTransform: "uppercase" }}>{slot}</div>
      <div style={{ fontWeight: 600, fontSize: 14.5, color: C.ink, lineHeight: 1.3, overflowWrap: "anywhere" }}>{meal.dish}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        <span style={{ background: bg, color: fg, borderRadius: 999, padding: "2px 9px", fontSize: 11.5, fontWeight: 600 }}>{meal.from === "web" ? `🌐 ${host(meal.url)}` : label}</span>
        {meal.url && <a href={meal.url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: C.blue }}>See it ↗</a>}
      </div>
      {meal.uses.length > 0 && <div style={{ fontSize: 12.5, color: C.mintDeep, lineHeight: 1.35 }}><b>From the pantry:</b> {meal.uses.join(", ")}</div>}
      {meal.needs.length > 0 && <div style={{ fontSize: 12.5, color: C.peachDeep, lineHeight: 1.35 }}><b>To buy:</b> {meal.needs.join(", ")}</div>}
      {meal.kids && <KidsNotes kids={meal.kids} />}
      <div style={{ display: "flex", gap: 6, marginTop: "auto", paddingTop: 4 }}>
        <BigButton tint={C.soft} style={small} label={`Swap ${day} ${slot}`} onClick={() => planner.swap(day, slot)}>{busy ? "Swapping…" : "Swap"}</BigButton>
        <button aria-label={`Take out ${day} ${slot}`} onClick={() => planner.remove(day, slot)}
          style={{ border: "none", background: "transparent", color: C.sub, fontSize: 16, cursor: "pointer", padding: "4px 10px", minHeight: 38 }}>✕</button>
      </div>
    </div>
  );
}

// How to serve a meal for each child ("Sam: set some aside before the salt and mash it").
export function KidsNotes({ kids, style }) {
  const list = Object.entries(kids || {});
  if (!list.length) return null;
  return (
    <div data-testid="kids-notes" style={{ background: "#FFF0F4", borderRadius: 10, padding: "5px 8px", fontSize: 12.5, color: C.ink, lineHeight: 1.35, ...style }}>
      {list.map(([name, tip]) => <div key={name}>🧒 <b>{name}:</b> {tip}</div>)}
    </div>
  );
}

function Draft({ planner, portrait }) {
  const { sugg, note, baby } = planner.draft;
  const s = planSummary(sugg);
  const perDay = planner.servingsFor ? planner.servingsFor() : null;
  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 320px" }}>
          <h2 style={H}>Check this week's meals</h2>
          <div style={{ fontSize: 14, color: C.sub, marginTop: 4, lineHeight: 1.45 }} data-testid="plan-summary">
            {s.meals} meals · uses {s.pantryUsed} thing{s.pantryUsed === 1 ? "" : "s"} from the pantry
            {s.sites.length ? ` · new ideas from ${s.sites.join(", ")}` : ""}.
            {s.toSave ? ` When you use this plan, ${s.toSave} new recipe${s.toSave === 1 ? "" : "s"} will be saved to the recipe box.` : ""}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <BigButton onClick={planner.approve} style={{ boxShadow: "0 10px 24px rgba(30,116,218,0.3)" }}>Use this plan</BigButton>
          <BigButton tint={C.soft} onClick={planner.planWeek}>{planner.planning ? "Planning…" : "Plan again"}</BigButton>
          <BigButton tint={C.soft} onClick={planner.discard}>Cancel</BigButton>
        </div>
      </div>
      {note && <div style={{ marginTop: 10, background: C.butter, color: C.butterDeep, borderRadius: 14, padding: "8px 12px", fontSize: 13.5 }}>{note}</div>}
      <AllergyWarnings warnings={planner.warnings} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
        {PLAN_DAYS.map((d) => (
          <div key={d} style={{ display: "grid", gridTemplateColumns: portrait ? "minmax(0,1fr)" : "56px repeat(4, minmax(0, 1fr))", gap: 8, alignItems: "stretch" }}>
            <div style={{ fontWeight: 700, color: C.blueDeep, fontSize: 15, paddingTop: portrait ? 0 : 10 }}>{d}{perDay ? <div style={{ fontWeight: 500, fontSize: 12, color: C.sub }}>for {perDay(d)}</div> : null}</div>
            {portrait
              ? <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>{PLAN_SLOTS.map((sl) => <MealCard key={sl} day={d} slot={sl} meal={sugg[d][sl]} planner={planner} />)}</div>
              : PLAN_SLOTS.map((sl) => <MealCard key={sl} day={d} slot={sl} meal={sugg[d][sl]} planner={planner} />)}
            {baby && baby[d] && (
              <div data-testid="baby-ideas" style={{ gridColumn: "1 / -1", background: "#FFF6E0", borderRadius: 12, padding: "6px 10px", fontSize: 13, color: C.ink, lineHeight: 1.4 }}>
                {Object.entries(baby[d]).map(([name, idea]) => <div key={name}>🍼 <b>{name}'s own:</b> {idea}</div>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function Saving({ stage }) {
  const pct = stage.total ? Math.round((stage.done / stage.total) * 100) : 100;
  return (
    <div style={{ padding: "30px 10px", textAlign: "center" }} data-testid="plan-saving">
      <h2 style={H}>Saving the new recipes…</h2>
      <div style={{ color: C.sub, fontSize: 14.5, margin: "8px 0 16px" }}>Reading the recipe sites and writing up the new ideas — {stage.done} of {stage.total} done. The week is already in the planner.</div>
      <div style={{ height: 10, borderRadius: 5, background: C.line, maxWidth: 420, margin: "0 auto" }}>
        <div style={{ height: 10, borderRadius: 5, width: `${pct}%`, background: C.blue, transition: "width .3s" }} />
      </div>
    </div>
  );
}

function Shop({ planner, stage, pantry, setPantry, todayKey }) {
  const keep = stage.items.filter((x) => x.keep).length;
  return (
    <div data-testid="plan-shopping">
      <h2 style={H}>{stage.extra ? "Extra shopping — more at home" : "Shopping — only what's missing"}</h2>
      <div style={{ fontSize: 14, color: C.sub, margin: "4px 0 12px", lineHeight: 1.45 }}>
        {stage.extra ? `${stage.extra}. These are the extra amounts for the planned recipes. ` : ""}
        {stage.saved ? `${stage.saved} new recipe${stage.saved === 1 ? "" : "s"} saved to the recipe box. ` : ""}
        {stage.failed ? `${stage.failed} couldn't be saved — they're still in the planner. ` : ""}
        {stage.covered ? `${stage.covered} thing${stage.covered === 1 ? " is" : "s are"} already in the pantry, so ${stage.covered === 1 ? "it's" : "they're"} not on this list. ` : ""}
        {stage.items.length ? "Untick anything you don't need, or tick In pantry and say how much you have." : ""}
      </div>
      {stage.items.length === 0 && <div style={{ fontSize: 15, color: C.mintDeep, fontWeight: 600, padding: "6px 0 14px" }}>Everything's in the pantry — nothing to buy.</div>}
      <ShopChecklist items={stage.items} setItems={planner.setShopItems} pantry={pantry} setPantry={setPantry} todayKey={todayKey} />
      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        {stage.items.length > 0 && <BigButton onClick={planner.addMissing}>Add {keep} to shopping</BigButton>}
        <BigButton tint={C.soft} onClick={planner.closeStage}>{stage.items.length ? "Not now" : "Done"}</BigButton>
      </div>
    </div>
  );
}

export function PlanReview({ planner, portrait, pantry, setPantry, todayKey }) {
  if (planner.stage && planner.stage.kind === "saving") return <Shell label="Saving the week's recipes" portrait={portrait}><Saving stage={planner.stage} /></Shell>;
  if (planner.stage && planner.stage.kind === "shop") return <Shell label="Shopping for the week" portrait={portrait}><Shop planner={planner} stage={planner.stage} pantry={pantry} setPantry={setPantry} todayKey={todayKey} /></Shell>;
  if (planner.draft) return <Shell label="Check this week's meals" portrait={portrait}><Draft planner={planner} portrait={portrait} /></Shell>;
  return null;
}
