// Home Hub — src/modules/home/Tiles.jsx
// The Home dashboard's tiles: meals for the day (with snack options), everyone's jobs,
// shopping and power. Each tile opens its full page.
import { CookTimes } from "../meals/CookTimes.jsx";
import { cookingFor, overnightFor, readyBy, withReadyOn } from "../../core/mealTimes.js";
import { eventsForDate } from "../../core/calendar.js";
import React from "react";
import { C, MEMBER_COLORS, SHADOW } from "../../ui/theme.js";
import { MemberAvatar } from "../../ui/atoms.jsx";
import { snackOptions, todaysMeals, toggleSnack } from "../../core/home.js";
import { suggestions } from "../../core/pantry.js";
import { notesForMeal, weekAhead } from "../../core/family.js";
import { KidsNotes } from "../meals/PlanReview.jsx";
import { ReplanBanner, firstFoodsLine } from "../kids/KidsCards.jsx";
import { trackedBabies } from "../../core/kids.js";
import { findRecipeByTitle } from "../../core/meals.js";
import { normalizeMealPlan } from "../../core/recipes.js";
import { listSummary } from "../../core/stores.js";

export const tile = { background: C.card, borderRadius: 28, boxShadow: SHADOW, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 8, minWidth: 0, boxSizing: "border-box" };
export const kicker = (color) => ({ fontSize: 12, fontWeight: 600, color, letterSpacing: 0.6, textTransform: "uppercase" });
export const linkBtn = { border: "none", background: "none", color: C.blueDeep, fontWeight: 600, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", padding: "6px 2px", minHeight: 32 };

const SLOT_COLOURS = { Breakfast: "#7A5600", Lunch: "#1A7046", Dinner: "#B4264F", Snacks: "#155BB0" };

// Breakfast, lunch, dinner and snacks for today, from the week plan, plus snack options to tap.
export function MealsTile({ mealPlan, setMealPlan, recipes, pantry, todayKey, go, compact, mealNotes, fam, planner, onFoods, onCook, settings, setSettings, events, now }) {
  // 1.36.0 — when to start cooking, and ready by
  const cooking = settings && now ? cookingFor(normalizeMealPlan(mealPlan), recipes, settings, todayKey, findRecipeByTitle) : [];
  const overnight = now && now.getHours() >= 16 ? overnightFor(normalizeMealPlan(mealPlan), recipes, todayKey, findRecipeByTitle) : [];
  const meals = todaysMeals(mealPlan, todayKey);
  const day = weekAhead(todayKey)[0].day;
  const baby = (mealNotes && mealNotes.baby && mealNotes.baby[day]) || {};
  const options = snackOptions({ plan: mealPlan, dateKey: todayKey, recipes, pantry, max: compact ? 6 : 8 });
  const any = meals.some((m) => m.text);
  return (
    <section style={{ ...tile, gap: 10 }} data-testid="home-meals" aria-label="Today's meals">
      <div style={{ display: "flex", alignItems: "center" }}>
        <h2 style={{ margin: 0, flex: 1, fontSize: 18, fontWeight: 600, color: C.ink }}>Today's meals</h2>
        <button onClick={() => go("recipes")} style={linkBtn}>{any ? "Week plan →" : "Plan the week →"}</button>
      </div>
      <ReplanBanner planner={planner} compact />
      {meals.filter((m) => m.slot !== "Snacks").map((m) => (
        <div key={m.slot} data-testid="home-meal" style={{ display: "flex", alignItems: "baseline", gap: 10, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
          <span style={{ ...kicker(SLOT_COLOURS[m.slot]), width: 78, flexShrink: 0 }}>{m.slot}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: m.text ? 600 : 400, color: m.text ? C.ink : C.sub, lineHeight: 1.35 }}>{m.text || "Not planned yet"}</span>
            <KidsNotes kids={notesForMeal(mealNotes, mealPlan, day, m.slot)} style={{ marginTop: 4 }} />
            <CookTimes item={cooking.find((c) => c.slot === m.slot)} now={now || new Date()} usual={settings && readyBy({ mealTimes: settings.mealTimes }, todayKey, m.slot)} events={events} dateKey={todayKey} eventsForDate={eventsForDate}
              onReady={setSettings ? (t) => setSettings((x) => withReadyOn(x, todayKey, m.slot, t, todayKey)) : null} />
            {onCook && m.text && findRecipeByTitle(recipes, m.text) && (
              <button data-testid="home-cook" onClick={() => onCook(findRecipeByTitle(recipes, m.text))}
                style={{ ...linkBtn, display: "block", padding: "4px 0 0", fontSize: 14 }}>🍳 Cook it →</button>
            )}
          </span>
        </div>
      ))}
      {overnight.map((o) => (
        <div key={o.slot + o.what} data-testid="home-overnight" style={{ fontSize: 13.5, color: C.ink, background: "#F3F0FF", borderRadius: 12, padding: "8px 12px" }}>
          🌙 Tonight, for tomorrow's {o.slot.toLowerCase()} ({o.dish}): {o.what}
        </div>
      ))}
      {[...new Set([...Object.keys(baby), ...(fam ? trackedBabies(fam.members, todayKey).map((m) => m.name) : [])])].map((name) => {
        const m = fam && trackedBabies(fam.members, todayKey).find((x) => x.name === name);
        return (
          <div key={name} data-testid="home-baby" style={{ display: "flex", alignItems: "baseline", gap: 10, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
            <span style={{ ...kicker(SLOT_COLOURS.Snacks), width: 78, flexShrink: 0 }}>🍼 {name}</span>
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
              {baby[name] && <span style={{ fontSize: 14, color: C.ink, lineHeight: 1.35 }}>{baby[name]}</span>}
              {m && onFoods && (
                <button onClick={() => onFoods(m)} data-testid="home-first-foods"
                  style={{ alignSelf: "flex-start", border: "none", borderRadius: 999, background: "#FFF6E0", color: C.ink, padding: "7px 14px", minHeight: 38, fontFamily: "inherit", fontSize: 13.5, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>
                  🥚 {name}'s first foods — {firstFoodsLine(fam, m)} →
                </button>
              )}
            </span>
          </div>
        );
      })}
      <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
          <span style={{ ...kicker(SLOT_COLOURS.Snacks), width: 78, flexShrink: 0 }}>Snacks</span>
          <span style={{ fontSize: 13, color: C.sub }}>{options.length ? "Tap one to add it to today" : "Add snack recipes or stock the pantry to see ideas here"}</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }} data-testid="snack-options">
          {options.map((o) => (
            <button key={o.label} data-testid="snack-option" aria-pressed={o.chosen}
              onClick={() => setMealPlan((p) => toggleSnack(p, todayKey, o.label))}
              style={{ border: "none", borderRadius: 999, padding: "8px 14px", minHeight: 40, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5, fontWeight: 600,
                background: o.chosen ? C.ink : C.soft, color: o.chosen ? "#FFFFFF" : C.ink, display: "inline-flex", alignItems: "center", gap: 6 }}>
              {o.chosen ? "✓ " : "+ "}{o.label}
              {o.note && !o.chosen && <span style={{ fontWeight: 500, fontSize: 11.5, color: o.note === "use soon" ? C.blushDeep : C.sub }}>· {o.note}</span>}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// Everyone's jobs today as rings round their cartoon, plus the family goal.
export function JobsTile({ members, jobs, goal, go, portrait }) {
  return (
    <section style={{ ...tile, flexDirection: portrait ? "column" : "row", alignItems: portrait ? "stretch" : "center", gap: 16 }} data-testid="home-jobs" aria-label="Jobs today">
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: portrait ? "space-around" : "flex-start" }}>
        {members.map((m) => {
          const j = jobs.find((x) => x.memberId === m.id) || { done: 0, total: 0, pct: 0 };
          const col = MEMBER_COLORS[m.color % MEMBER_COLORS.length];
          const pct = Math.round(j.pct * 100);
          return (
            <button key={m.id} onClick={() => go("chores")} data-testid="home-job"
              aria-label={j.away ? `${m.name} is away today. Open Tasks` : `${m.name}: ${j.done} of ${j.total} jobs done. Open Tasks`}
              style={{ border: "none", background: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, width: 82 }}>
              <span style={{ width: 64, height: 64, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                background: `conic-gradient(${j.allDone ? C.yellow : col.deep} 0 ${pct}%, #E3ECF7 ${pct}% 100%)` }}>
                <span style={{ width: 54, height: 54, borderRadius: "50%", background: C.card, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  <MemberAvatar member={m} size={50} mood={j.allDone ? "happy" : "idle"} />
                </span>
              </span>
              <span style={{ fontSize: 13, fontWeight: 600, color: C.ink }}>{m.name}</span>
              <span style={{ fontSize: 12, color: C.sub }}>{j.away ? "Away today" : !j.total ? "No jobs today" : j.allDone ? "All done ★" : `${j.done} of ${j.total}`}</span>
            </button>
          );
        })}
      </div>
      <button onClick={() => go("chores")} style={{ flex: 1, minWidth: 0, border: "none", background: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit", padding: portrait ? 0 : "0 0 0 18px",
        borderLeft: portrait ? "none" : `1px solid ${C.line}` }} data-testid="home-goal">
        {goal ? (
          <>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: C.sub }}>Family goal · {goal.emoji ? `${goal.emoji} ` : ""}{goal.title}</div>
            <div style={{ fontWeight: 600, fontSize: 20, color: C.ink }}>{goal.current} / {goal.target} ★{goal.done ? " — reached!" : ""}</div>
            <div style={{ height: 10, borderRadius: 5, background: C.line, overflow: "hidden", marginTop: 6 }}>
              <div style={{ width: `${Math.round(goal.pct * 100)}%`, height: "100%", background: C.yellow, borderRadius: 5 }} />
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: C.sub }}>Family goal</div>
            <div style={{ fontSize: 14.5, color: C.ink }}>Set one on the Tasks page — everyone's stars count towards it.</div>
          </>
        )}
      </button>
    </section>
  );
}

// What's on the shopping list, and what the pantry says to buy again.
// Every list with something on it shows its count: "🛒 Groceries 12 · 🔨 Bunnings 3" (1.26.0).
export function ShoppingTile({ shopping, pantry, todayKey, go }) {
  const sum = listSummary(shopping);
  const withItems = sum.filter((l) => l.left);
  const left = (withItems.find((l) => l.store === "groceries") || withItems[0] || { items: [] }).items;
  const total = sum.reduce((n, l) => n + l.left, 0);
  const low = suggestions(pantry, todayKey)[0];
  return (
    <button onClick={() => go("shopping")} data-testid="home-shopping"
      style={{ ...tile, border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit", color: C.ink }}>
      <span style={{ display: "flex", alignItems: "baseline", width: "100%" }}>
        <span style={{ ...kicker(C.mintDeep), flex: 1 }}>Shopping</span>
        <span style={{ fontWeight: 600, fontSize: 24 }} data-testid="home-shopping-count">{total}</span>
      </span>
      {withItems.length > 1 && (
        <span data-testid="home-shopping-lists" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {withItems.map((l) => <span key={l.id} style={{ fontSize: 12.5, fontWeight: 600, background: "#EAF7F0", color: C.mintDeep, borderRadius: 999, padding: "3px 9px" }}>{l.emoji} {l.name} {l.left}</span>)}
        </span>
      )}
      <span style={{ fontSize: 14, lineHeight: 1.55 }}>
        {left.length ? left.slice(0, 4).map((i) => i.name).join(" · ") : "Nothing on the list"}
        {left.length > 4 && <span style={{ color: C.sub }}> +{left.length - 4}</span>}
      </span>
      {low && (
        <span style={{ fontSize: 12.5, background: C.butter, color: "#6B4B00", borderRadius: 12, padding: "6px 10px", alignSelf: "flex-start" }}>
          Pantry: {low.item.name} — {low.status.reason.toLowerCase()}
        </span>
      )}
    </button>
  );
}

// The house battery and solar, from the Solar page's live reading (or its sample figures).
// jobTime (v1.24.0): when to run the big jobs, from the battery (when connected) and the sun forecast.
function JobTimeLine({ jobTime }) {
  if (!jobTime || jobTime.level === "unknown") return null;
  const colour = { go: C.mintDeep, later: C.blueDeep, poor: C.butterDeep, wait: C.blushDeep }[jobTime.level] || C.sub;
  return <span data-testid="job-time" data-level={jobTime.level} style={{ display: "block", fontSize: 12.5, color: colour, fontWeight: 600, marginTop: 4, lineHeight: 1.35 }}>☀️ {jobTime.title}</span>;
}
export function PowerTile({ solar, go, jobTime }) {
  const live = solar && solar.live;
  const s = live && live.state;
  if (!s || s.soc === null || s.soc === undefined) {
    return (
      <button onClick={() => go("solar")} style={{ ...tile, border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit", color: C.ink }} data-testid="home-power">
        <span style={kicker(C.butterDeep)}>Power</span>
        <span style={{ fontSize: 14, color: C.sub }}>Battery and solar show here once Home Hub is online and connected to the Victron system.</span>
        <JobTimeLine jobTime={jobTime} />
      </button>
    );
  }
  const pct = Math.round(s.soc);
  const charging = (s.batteryW || 0) > 50;
  return (
    <button onClick={() => go("solar")} data-testid="home-power"
      style={{ ...tile, border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit", color: C.ink, flexDirection: "row", alignItems: "center", gap: 14 }}>
      <span style={{ width: 66, height: 66, borderRadius: "50%", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
        background: `conic-gradient(${pct < 30 ? C.pink : "#3DBDB0"} 0 ${pct}%, #E3ECF7 ${pct}% 100%)` }}>
        <span style={{ width: 52, height: 52, borderRadius: "50%", background: C.card, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: 15 }}>{pct}%</span>
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 600, fontSize: 14.5 }}>Battery · {s.genOn ? "generator on" : charging ? "charging" : "in use"}</span>
        <span style={{ display: "block", fontSize: 12.5, color: C.sub }}>
          {s.yieldTodayKWh != null ? `Solar ${s.yieldTodayKWh} kWh today` : "Solar"}{live.sample || live.notConnected ? " · sample figures" : ""}
        </span>
        <JobTimeLine jobTime={jobTime} />
      </span>
    </button>
  );
}
