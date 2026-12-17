// Home Hub — src/modules/Home.jsx
// The Home dashboard (the start page): weather, today's plans, today's meals with snack options,
// everyone's jobs, shopping and power — one tap from each to its full page.
import React, { useState } from "react";
import { handoversOn, weekAheadDue } from "../core/kids.js";
import { FirstFoodsOverlay, HandoverCard } from "./kids/KidsCards.jsx";
import { WeekAhead } from "./kids/WeekAhead.jsx";
import { StatusWarning } from "./settings/StatusCard.jsx";
import { BigButton } from "../ui/atoms.jsx";
import { C, MEMBER_COLORS } from "../ui/theme.js";
import { familyGoalProgress } from "../core/gamification.js";
import { taskMembersOf } from "../core/family.js";
import { jobsToday, niceTime, todaysAgenda, agendaTime } from "../core/home.js";
import { weatherAlerts } from "../core/weather.js";
import { JobsTile, MealsTile, PowerTile, ShoppingTile, linkBtn, tile } from "./home/Tiles.jsx";

function WeatherTile({ weather, place, unit, go }) {
  if (!weather || !weather.ok) {
    return (
      <button onClick={() => go("weather")} data-testid="home-weather"
        style={{ ...tile, border: "none", background: C.blue, color: "#FFFFFF", textAlign: "left", cursor: "pointer", fontFamily: "inherit", fontSize: 14.5 }}>
        Weather isn't available right now. Tap to open the Weather page.
      </button>
    );
  }
  const today = weather.days[0] || {};
  const tomorrow = weather.days[1];
  const alerts = weatherAlerts(today, unit);
  const ahead = weather.days.slice(1, 4).find((d) => (d.rainPct || 0) >= 60);
  const pill = { background: "rgba(255,255,255,.16)", borderRadius: 14, padding: "5px 11px", fontSize: 13, fontWeight: 500 };
  return (
    <button onClick={() => go("weather")} data-testid="home-weather" aria-label={`Weather: ${weather.temp}° ${weather.label}. Open the forecast`}
      style={{ ...tile, border: "none", background: C.blue, color: "#FFFFFF", textAlign: "left", cursor: "pointer", fontFamily: "inherit", gap: 10, boxShadow: "0 14px 30px rgba(30,116,218,.25)" }}>
      <span style={{ fontSize: 13.5, fontWeight: 500, opacity: 0.92 }} data-testid="home-weather-when">📍 {place} · {weather.stale && weather.updated ? `offline — forecast from ${new Date(weather.updated).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" })}` : "now"}</span>
      <span style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ fontSize: 54, lineHeight: 1 }} aria-hidden="true">{weather.icon}</span>
        <span>
          <span style={{ display: "block", fontWeight: 600, fontSize: 52, lineHeight: 1 }} data-testid="home-weather-temp">{weather.temp}°</span>
          <span style={{ display: "block", fontSize: 14.5, opacity: 0.92 }}>{weather.label} · feels like {weather.feels}°</span>
        </span>
      </span>
      <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <span style={pill}>High {today.hi}° · Low {today.lo}°</span>
        <span style={pill}>Rain {today.rainPct ?? 0}%</span>
        {alerts.map((a) => <span key={a.kind} style={{ ...pill, background: C.yellow, color: C.ink }}>{a.text.split(" — ")[0]}</span>)}
      </span>
      <span style={{ flex: 1 }} />
      <span style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }} data-testid="home-weather-hours">
        {weather.hours.slice(1, 6).map((h) => (
          <span key={h.time} data-testid="weather-hour" style={{ background: "rgba(255,255,255,.12)", borderRadius: 16, padding: "8px 4px", textAlign: "center" }}>
            <span style={{ display: "block", fontSize: 12, opacity: 0.88 }}>{h.label}</span>
            <span style={{ display: "block", fontWeight: 600, fontSize: 16 }}>{h.temp}°</span>
            <span style={{ display: "block", fontSize: 11.5, opacity: 0.88 }}>💧{h.rainPct ?? 0}%</span>
          </span>
        ))}
      </span>
      <span style={{ fontSize: 13, background: "rgba(0,0,0,.14)", borderRadius: 14, padding: "8px 12px" }}>
        {ahead ? `${ahead.label === "Tomorrow" ? "Tomorrow" : ahead.label}: ${ahead.desc.toLowerCase()} likely (${ahead.rainPct}%)` : tomorrow ? `Tomorrow: ${tomorrow.desc.toLowerCase()}, ${tomorrow.hi}°` : ""}
        {today.solar ? ` · solar ${today.solar.toLowerCase()} today` : ""}
      </span>
    </button>
  );
}

function AgendaTile({ events, members, todayKey, now, go, onWeek }) {
  const list = todaysAgenda(events, todayKey, now.getHours() * 60 + now.getMinutes());
  const left = list.filter((e) => !e.done).length;
  const who = (e) => {
    const ids = e.memberIds || [];
    if (!ids.length) return { name: "Everyone", colour: C.ink };
    const m = members.find((x) => x.id === ids[0]);
    return m ? { name: ids.length > 1 ? `${m.name} +${ids.length - 1}` : m.name, colour: MEMBER_COLORS[m.color % MEMBER_COLORS.length].deep } : { name: "", colour: C.sub };
  };
  return (
    <section style={{ ...tile, minHeight: 0 }} data-testid="home-agenda" aria-label="Today">
      <div style={{ display: "flex", alignItems: "center" }}>
        <h2 style={{ margin: 0, flex: 1, fontSize: 18, fontWeight: 600, color: C.ink }}>Today</h2>
        {onWeek && <button onClick={onWeek} style={{ ...linkBtn, marginRight: 10 }} data-testid="open-week-ahead">Week ahead</button>}
        <button onClick={() => go("calendar")} style={linkBtn}>Calendar →</button>
      </div>
      {list.length === 0 && <div style={{ fontSize: 14.5, color: C.sub, padding: "6px 0" }}>Nothing on the calendar today.</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 4, overflowY: "auto", minHeight: 0 }}>
        {list.map((e) => {
          const w = who(e);
          return (
            <button key={e.id} onClick={() => go("calendar")} data-testid="home-event"
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 16, border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                background: e.soon && e.soon !== "" ? C.soft : "transparent", opacity: e.done ? 0.5 : 1, color: C.ink }}>
              <span style={{ width: 70, flexShrink: 0, fontWeight: 600, fontSize: 13.5 }}>{agendaTime(e)}</span>
              <span style={{ width: 5, height: 34, borderRadius: 3, background: w.colour, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 500, fontSize: 14.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.title}</span>
                <span style={{ display: "block", fontSize: 12.5, color: C.sub }}>{w.name}</span>
              </span>
              {(e.soon || e.done) && (
                <span style={{ fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 12, background: e.done ? C.line : C.yellow, color: C.ink, whiteSpace: "nowrap" }}>
                  {e.done ? "Done" : e.soon}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div style={{ flex: 1 }} />
      <div style={{ fontSize: 13, color: C.sub, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
        {list.length ? `${left} still to come today` : "Add something on the Calendar page"}
      </div>
    </section>
  );
}

export function HomeModule(props) {
  const { weather, settings, setSettings, now, todayKey, events, members, presence, mealNotes, chores, completions, game, mealPlan, setMealPlan, recipes, pantry, shopping, solar, go, portrait, fam, planner, onCook } = props;
  const [week, setWeek] = useState(false);       // the week-ahead steps (v1.24.0)
  const [foodsFor, setFoodsFor] = useState(null); // the baby whose first foods are open
  const workers = taskMembersOf(members, todayKey); // babies don't get jobs
  const jobs = jobsToday(workers, chores, completions, todayKey, presence);
  const goal = game && game.familyGoal ? { ...familyGoalProgress(game.familyGoal, game.bank), title: game.familyGoal.title, emoji: game.familyGoal.emoji } : null;
  const weatherT = <WeatherTile weather={weather} place={settings.weatherLabel} unit={settings.tempUnit} go={go} />;
  const agenda = <AgendaTile events={events} members={members} todayKey={todayKey} now={now} go={go} onWeek={planner ? () => setWeek(true) : null} />;
  const meals = <MealsTile mealPlan={mealPlan} setMealPlan={setMealPlan} recipes={recipes} pantry={pantry} todayKey={todayKey} go={go} compact={portrait} mealNotes={mealNotes} fam={fam} planner={planner} onFoods={planner ? setFoodsFor : null} onCook={onCook} settings={settings} setSettings={setSettings} events={events} now={now} />;
  const jobsT = <JobsTile members={workers} jobs={jobs} goal={goal} go={go} portrait={portrait} />;
  const shop = <ShoppingTile shopping={shopping} pantry={pantry} todayKey={todayKey} go={go} />;
  const power = <PowerTile solar={solar} go={go} jobTime={fam && fam.jobTime} />;
  // On top: today's changeover checklist, the weekend "week ahead" nudge, and the open overlays.
  const top = fam && planner ? (
    <>
      <StatusWarning warning={fam.status && fam.status.warning} go={go} />
      <HandoverCard fam={fam} />
      {weekAheadDue(todayKey, now.getHours(), fam.kids) && (
        <div data-testid="week-ahead-nudge" style={{ ...tile, flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", background: "#EAF3FE" }}>
          <span style={{ flex: 1, minWidth: 200, fontSize: 15, color: C.ink }}>📅 <b>Sort out the week ahead?</b> Who's home, meals, shopping and the kids — about 2 minutes.</span>
          <BigButton onClick={() => setWeek(true)}>Start</BigButton>
        </div>
      )}
      {week && <WeekAhead fam={fam} events={events} planner={planner} mealPlan={mealPlan} shopping={shopping} servings={settings.mealServings || 4} go={go} portrait={portrait} onClose={() => setWeek(false)} />}
      {foodsFor && <FirstFoodsOverlay fam={fam} member={foodsFor} portrait={portrait} onClose={() => setFoodsFor(null)} />}
    </>
  ) : null;

  if (portrait) {
    return <div style={{ display: "flex", flexDirection: "column", gap: 14 }} data-testid="home">{top}{weatherT}{meals}{agenda}{jobsT}{shop}{power}</div>;
  }
  return (
    <>
    {top && <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: (fam.status && fam.status.warning) || handoversOn(members, presence, todayKey, fam.kids).length || weekAheadDue(todayKey, now.getHours(), fam.kids) ? 14 : 0 }}>{top}</div>}
    <div data-testid="home" style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.05fr) minmax(0, 1.1fr)",
      gridTemplateRows: "minmax(330px, auto) auto", alignItems: "stretch" }}>
      {weatherT}
      {agenda}
      {meals}
      <div style={{ gridColumn: "1 / span 2", display: "flex" }}><div style={{ flex: 1, display: "flex", flexDirection: "column" }}>{jobsT}</div></div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>{shop}{power}</div>
    </div>
    </>
  );
}

