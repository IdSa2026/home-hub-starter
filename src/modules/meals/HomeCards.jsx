// Home Hub — src/modules/meals/HomeCards.jsx
// The Recipes page's cards ("Kitchen Table" layout in Sky colours): this week's dinners, Plan my week
// with notes, tonight's thumbs, a peek at the shopping list, and each person's tastes.
import { useState } from "react";
import { toDateKey } from "../../core/dates.js";
import { dishStats, logMeal, mealOn, normalizeTastes, plannedDinner, rateMeal, setProfile } from "../../core/tastes.js";
import { BigButton, Card, MemberAvatar } from "../../ui/atoms.jsx";
import { C, SHADOW } from "../../ui/theme.js";
import { field } from "./bits.jsx";
import { Learned } from "./Learned.jsx";
import { groceryList } from "../../core/stores.js";

const H2 = { margin: 0, fontSize: 19, fontWeight: 600, color: C.ink };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/* ---- this week's dinners ---- */
export function WeekStrip({ mealPlan, now, onPickDay, narrow }) {
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const today = toDateKey(now);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 8, alignItems: "end" }} data-testid="week-strip">
      {Array.from({ length: 7 }, (_, i) => {
        const d = addDays(monday, i), key = toDateKey(d), on = key === today;
        const dinner = plannedDinner(mealPlan, key);
        return (
          <button key={key} onClick={() => onPickDay(key, dinner)} aria-label={`${d.toLocaleDateString(undefined, { weekday: "long" })}: ${dinner || "nothing planned"}`}
            style={{ border: "none", cursor: "pointer", fontFamily: "inherit", borderRadius: 22, padding: on ? "16px 4px 14px" : "11px 4px", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0,
              background: on ? C.blue : C.card, color: on ? "#FFFFFF" : C.ink, boxShadow: on ? "0 10px 24px rgba(30,116,218,0.3)" : SHADOW }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, opacity: on ? 0.95 : 1, color: on ? "#FFFFFF" : C.sub }}>{d.toLocaleDateString(undefined, { weekday: "short" })}</span>
            <span style={{ fontSize: 19, fontWeight: 600 }}>{d.getDate()}</span>
            {narrow ? <span style={{ width: 7, height: 7, borderRadius: 4, background: dinner ? (on ? "#FFFFFF" : C.blue) : "transparent", marginTop: 2 }} aria-hidden="true" /> : <span style={{ fontSize: 11.5, fontWeight: 500, lineHeight: 1.2, minHeight: 28, padding: "0 4px", textAlign: "center", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", color: on ? "#FFFFFF" : dinner ? C.ink : C.sub }}>
              {dinner || "＋ Plan"}
            </span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---- Plan my week, with this week's notes ---- */
export function PlanCard({ tastes, setTastes, planner, onOpenPlanner, narrow }) {
  const notes = normalizeTastes(tastes).notes;
  return (
    <Card style={{ position: "relative", overflow: "hidden", padding: "20px 22px" }}>
      {!narrow && <svg style={{ position: "absolute", right: 10, top: 0, opacity: 0.95 }} width="210" height="150" viewBox="0 0 210 150" aria-hidden="true">
        <ellipse cx="120" cy="118" rx="88" ry="22" fill="#DCEBFD" />
        <path d="M58 82h124c0 30-28 48-62 48S58 112 58 82z" fill="#FFFFFF" stroke="#CFE4FB" strokeWidth="3" />
        <ellipse cx="120" cy="82" rx="62" ry="13" fill="#FFF0C2" />
        <circle cx="98" cy="79" r="8" fill="#F06D94" /><circle cx="122" cy="76" r="7" fill="#2FB57A" /><circle cx="143" cy="81" r="7" fill="#FFC21A" />
        <path d="M150 20l-28 52" stroke="#1E74DA" strokeWidth="6" strokeLinecap="round" />
        <path d="M30 40c1 7 5 11 12 12-7 1-11 5-12 12-1-7-5-11-12-12 7-1 11-5 12-12z" fill="#7DB8F5" />
      </svg>}
      <div style={{ maxWidth: narrow ? "none" : 420, position: "relative" }}>
        <h2 style={{ ...H2, fontSize: 21 }}>Plan the week's meals</h2>
        <p style={{ margin: "4px 0 12px", fontSize: 14, color: C.sub, lineHeight: 1.45 }}>It cooks from what's in the pantry first, mixes your recipes with ideas from recipe sites, and follows what the family likes and anything you note here. You check the week before it's used.</p>
        <label htmlFor="week-notes" style={{ fontSize: 12.5, fontWeight: 600, color: C.sub }}>Notes for this week</label>
        <textarea id="week-notes" value={notes} rows={2} placeholder="e.g. Tuesday is footy — 20 minutes max. Use up the mince."
          onChange={(e) => setTastes((t) => ({ ...normalizeTastes(t), notes: e.target.value.slice(0, 500) }))}
          style={{ ...field, width: "100%", resize: "vertical", marginTop: 4, background: C.soft, border: "none" }} />
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <BigButton onClick={planner.planWeek} style={{ boxShadow: "0 10px 24px rgba(30,116,218,0.3)" }}>{planner.planning ? "Planning…" : "Plan my week"}</BigButton>
          <BigButton tint={C.soft} onClick={onOpenPlanner}>Open the week planner</BigButton>
          {notes && <BigButton tint={C.soft} onClick={() => setTastes((t) => ({ ...normalizeTastes(t), notes: "" }))}>Clear notes</BigButton>}
        </div>
        <AllergyWarnings warnings={planner.draft ? [] : planner.warnings} />
      </div>
    </Card>
  );
}

export function AllergyWarnings({ warnings }) {
  const list = (warnings || []).map((w) => ({ kind: "never", ...w }));
  const nevers = list.filter((w) => w.kind === "never"), dislikes = list.filter((w) => w.kind === "dislike");
  const line = (w) => `${w.day} ${w.slot.toLowerCase()} "${w.dish}" (${w.member}: ${w.word})`;
  return (
    <>
      {nevers.length > 0 && (
        <div role="alert" style={{ marginTop: 12, background: C.blush, color: C.blushDeep, borderRadius: 16, padding: "10px 14px", fontSize: 14, fontWeight: 500 }} data-testid="allergy-warnings">
          Check before cooking: {nevers.map(line).join("; ")}.
        </div>
      )}
      {dislikes.length > 0 && (
        <div style={{ marginTop: 10, background: C.butter, color: C.butterDeep, borderRadius: 16, padding: "10px 14px", fontSize: 14, fontWeight: 500 }} data-testid="dislike-notes">
          Heads up — someone doesn't like: {dislikes.map(line).join("; ")}. Swap it in the planner, or leave it out of their plate.
        </div>
      )}
    </>
  );
}

/* ---- tonight's dinner: did we have it, and thumbs from each person ---- */
export function TonightCard({ tastes, setTastes, members, mealPlan, now }) {
  const today = toDateKey(now), yesterday = toDateKey(addDays(now, -1));
  const lastNight = mealOn(tastes, yesterday);
  const useYesterday = now.getHours() < 15 && (plannedDinner(mealPlan, yesterday) || lastNight) && !(lastNight && Object.keys(lastNight.ratings).length);
  const date = useYesterday ? yesterday : today;
  const logged = mealOn(tastes, date);
  const dish = (logged && logged.dish) || plannedDinner(mealPlan, date);
  const [other, setOther] = useState(null);
  const label = useYesterday ? "Last night's dinner" : "Tonight's dinner";

  const saveOther = () => { if (other && other.trim()) setTastes((t) => logMeal(t, date, other)); setOther(null); };
  return (
    <Card style={{ padding: 18 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: C.sub, letterSpacing: 0.4 }}>{label.toUpperCase()}</div>
      {other !== null || !dish ? (
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <input aria-label="What we had" value={other || ""} placeholder={dish ? "What did you have?" : "What's for dinner?"} onChange={(e) => setOther(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && saveOther()} style={{ ...field, flex: 1, minWidth: 0 }} />
          <BigButton style={{ minHeight: 44, padding: "8px 16px" }} onClick={saveOther}>Save</BigButton>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 20, fontWeight: 600, color: C.ink, margin: "2px 0 10px" }} data-testid="tonight-dish">{dish}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {members.map((m) => {
              const vote = logged && logged.ratings[m.id];
              const btn = (v, on) => ({ width: 46, height: 42, borderRadius: 21, border: "none", cursor: "pointer", fontSize: 19,
                background: on ? (v === 1 ? C.mint : C.blush) : C.soft, boxShadow: on ? `inset 0 0 0 2px ${v === 1 ? C.mintDeep : C.blushDeep}` : "none" });
              return (
                <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <MemberAvatar member={m} size={40} mood={vote === 1 ? "happy" : "idle"} />
                  <span style={{ flex: 1, fontWeight: 500, fontSize: 15, color: C.ink }}>{m.name}</span>
                  <button aria-label={`${m.name} liked it`} aria-pressed={vote === 1} style={btn(1, vote === 1)} onClick={() => setTastes((t) => rateMeal(t, date, dish, m.id, 1))}>👍</button>
                  <button aria-label={`${m.name} didn't like it`} aria-pressed={vote === -1} style={btn(-1, vote === -1)} onClick={() => setTastes((t) => rateMeal(t, date, dish, m.id, -1))}>👎</button>
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
            {!logged && <BigButton tint={C.soft} style={{ minHeight: 40, padding: "6px 14px", fontSize: 14 }} onClick={() => setTastes((t) => logMeal(t, date, dish))}>✓ We had this</BigButton>}
            {logged && <span style={{ fontSize: 13, color: C.mintDeep, fontWeight: 600, alignSelf: "center" }}>✓ Saved — the planner will remember</span>}
            <button onClick={() => setOther("")} style={{ border: "none", background: "none", color: C.blueDeep, fontWeight: 600, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", padding: "8px 4px" }}>We had something else</button>
          </div>
        </>
      )}
    </Card>
  );
}

/* ---- the shopping list, at a glance ---- */
export function ShoppingPeek({ shopping, setShopping, onBought, onOpen }) {
  const active = groceryList(shopping); // the supermarket list, beside the meals
  const items = active ? active.items.filter((i) => !i.done) : [];
  const toggle = (id) => { const it = active.items.find((x) => x.id === id); if (it && onBought) onBought(it, !it.done); setShopping((s) => ({ ...s, lists: s.lists.map((l) => (l.id === active.id ? { ...l, items: l.items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)) } : l)) })); };
  return (
    <Card style={{ padding: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
        <h2 style={{ ...H2, flex: 1 }}>{active ? active.name : "Shopping"}</h2>
        <span style={{ fontSize: 13, fontWeight: 600, color: C.sub }}>{items.length} to get</span>
      </div>
      {items.length === 0 && <div style={{ color: C.sub, fontSize: 14, padding: "6px 0" }}>All done — nothing to buy.</div>}
      {items.slice(0, 7).map((it) => (
        <button key={it.id} onClick={() => toggle(it.id)} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 42, border: "none", borderBottom: `1.5px solid ${C.line}`, background: "none", padding: "0 2px", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
          <span style={{ width: 22, height: 22, borderRadius: 7, border: `2px solid ${C.blue}`, flexShrink: 0 }} />
          <span style={{ flex: 1, fontSize: 14.5, color: C.ink }}>{it.name}</span>
        </button>
      ))}
      {items.length > 7 && <div style={{ fontSize: 13, color: C.sub, marginTop: 6 }}>+ {items.length - 7} more</div>}
      <BigButton tint={C.soft} style={{ width: "100%", marginTop: 12, minHeight: 44 }} onClick={onOpen}>Open the list</BigButton>
    </Card>
  );
}

/* ---- what each person likes (parents edit) ---- */
export function TastesCard({ tastes, setTastes, members, parent, todayKey, title = "Our tastes", hint }) {
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({ likes: "", dislikes: "", never: "" });
  const t = normalizeTastes(tastes);
  const favs = dishStats(t, todayKey).filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
  const start = (m) => parent.require(() => { setDraft({ likes: "", dislikes: "", never: "", ...(t.profiles[m.id] || {}) }); setEditing(m.id); }, "Enter the parent PIN to edit food preferences");
  const save = () => { setTastes((x) => setProfile(x, editing, draft)); setEditing(null); };
  return (
    <div data-testid="tastes-card"><Card style={{ padding: 18 }}>
      <h2 style={{ ...H2, marginBottom: 4 }}>{title}</h2>
      <div style={{ fontSize: 13, color: C.sub, marginBottom: 10 }}>{hint || (favs.length ? `Favourites so far: ${favs.map((f) => f.dish).join(", ")}` : "Thumbs after dinner teach the planner what you love.")}</div>
      {members.map((m) => {
        const p = t.profiles[m.id] || {};
        if (editing === m.id) {
          return (
            <div key={m.id} style={{ background: C.soft, borderRadius: 18, padding: 12, display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}><MemberAvatar member={m} size={36} still /><b style={{ fontWeight: 600 }}>{m.name}</b></div>
              {[["likes", "Likes", "e.g. pasta, tacos, mild curries"], ["dislikes", "Doesn't like", "e.g. mushrooms, spicy food"], ["never", "Never (allergies / won't eat)", "e.g. peanuts, prawns"]].map(([k, lab, ph]) => (
                <label key={k} style={{ fontSize: 12.5, fontWeight: 600, color: k === "never" ? C.blushDeep : C.sub }}>{lab}
                  <input aria-label={`${m.name} ${lab}`} value={draft[k]} placeholder={ph} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} style={{ ...field, width: "100%", marginTop: 3, background: C.card }} />
                </label>
              ))}
              <div style={{ display: "flex", gap: 8 }}>
                <BigButton style={{ minHeight: 42, padding: "8px 16px" }} onClick={save}>Save</BigButton>
                <BigButton tint={C.card} style={{ minHeight: 42, padding: "8px 16px" }} onClick={() => setEditing(null)}>Cancel</BigButton>
              </div>
            </div>
          );
        }
        const bits = [p.likes && `Likes ${p.likes}`, p.dislikes && `not ${p.dislikes}`].filter(Boolean).join(" · ");
        return (
          <button key={m.id} onClick={() => start(m)} aria-label={`Edit ${m.name}'s food preferences`}
            style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", border: "none", background: "none", padding: "6px 0", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
            <MemberAvatar member={m} size={38} still />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontWeight: 600, fontSize: 14.5, color: C.ink }}>{m.name}</span>
              <span style={{ display: "block", fontSize: 12.5, color: C.sub, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{bits || "Tap to add likes and dislikes"}</span>
              {p.never && <span style={{ display: "block", fontSize: 12.5, color: C.blushDeep, fontWeight: 600 }}>Never: {p.never}</span>}
            </span>
            <span style={{ color: C.sub, fontSize: 18 }} aria-hidden="true">›</span>
          </button>
        );
      })}
      <Learned tastes={tastes} setTastes={setTastes} members={members} parent={parent} />
    </Card></div>
  );
}
