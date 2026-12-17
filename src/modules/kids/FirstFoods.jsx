// Home Hub — src/modules/kids/FirstFoods.jsx
// v1.28.0 — the baby's first-foods chart, like the one on the fridge: every food in its section with 5
// circles to tick off, the 11 common allergens at the top (counted from foods that contain them too),
// a filter, details for any food (dates, a reaction), foods of your own, and notes.
// `fam` = { members, presence, todayKey, kids, setKids }.
import { useState } from "react";
import { ALLERGENS, SECTIONS, TRIES, allergenStatus, chart, chartSummary, logFood, notesOf, setNotes, setReaction, trackedBabies, undoFood } from "../../core/kids.js";
import { BigButton } from "../../ui/atoms.jsx";
import { C, SHADOW } from "../../ui/theme.js";

const SECTION_TINT = { allergens: ["#FFE2E9", C.blushDeep], fruits: ["#E4EEFB", "#2A5DA8"], veggies: ["#FBE3E6", "#B0384E"], dairy: ["#FDE9DC", "#C0622A"],
  protein: ["#E4EEFB", "#2A5DA8"], grains: ["#FDE9DC", "#C0622A"], flavours: ["#FBE3E6", "#B0384E"], other: ["#EEF2F6", C.sub] };
const shortDate = (k) => new Date(k + "T12:00:00Z").toLocaleDateString("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const FILTERS = [["all", "All"], ["todo", "Not tried yet"], ["started", "Trying"], ["done", `${TRIES} tries ✓`], ["reaction", "Reactions"]];

// Five circles: tap the next empty one for a try today; tap the last ticked one to take it off.
function Tries({ tries, state, onAdd, onUndo, label, canUndo = true }) {
  return (
    <span style={{ display: "flex", gap: 5, flexShrink: 0 }}>
      {Array.from({ length: TRIES }, (_, i) => {
        const on = i < tries, next = i === tries, last = i === tries - 1;
        return (
          <button key={i} aria-label={on ? (last && canUndo ? `Take a try off ${label}` : `${label}: try ${i + 1}`) : next ? `${label}: tried it today` : `${label}: try ${i + 1}`}
            data-on={on ? "1" : "0"}
            onClick={() => (next ? onAdd() : last && canUndo ? onUndo() : null)}
            style={{ width: 28, height: 28, borderRadius: 14, padding: 0, cursor: next || (last && canUndo) ? "pointer" : "default", fontFamily: "inherit",
              border: `2px solid ${state === "reaction" ? C.blushDeep : on ? C.mintDeep : next ? "#9DB8DE" : C.line}`,
              background: on ? (state === "reaction" ? C.blushDeep : C.mintDeep) : "#fff", color: "#fff", fontSize: 14, fontWeight: 900, lineHeight: "24px" }}>
            {on ? "✓" : ""}
          </button>
        );
      })}
    </span>
  );
}

function Details({ row, fam, member, allergen, onClose }) {
  const [note, setNote] = useState(row.reaction || "");
  const { setKids } = fam;
  return (
    <div data-testid="food-panel" style={{ background: "#F7FAFE", borderRadius: 14, padding: 10, margin: "2px 0 8px", display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5, color: C.ink }}>
      {allergen && <div><b>A safe way:</b> {allergen.how}.{row.via && row.via.length ? <> Counted from: {row.via.join(", ")}.</> : null}</div>}
      <div style={{ color: C.sub }}>{row.dates.length ? `Tried ${row.dates.length}× — ${row.dates.slice(-6).map(shortDate).join(", ")}` : "Not tried yet."}</div>
      {row.dates.length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Any reaction? e.g. rash round the mouth" aria-label={`Reaction to ${row.name}`}
            style={{ flex: 1, minWidth: 160, borderRadius: 10, border: `1.5px solid ${C.line}`, padding: "8px 10px", fontFamily: "inherit", fontSize: 16 }} />
          <BigButton tint={C.blush} deep={C.blushDeep} style={{ minHeight: 40, padding: "0 14px" }} onClick={() => { setKids((k) => setReaction(k, member.id, row.id, note)); onClose(); }}>{note.trim() ? "Save reaction" : "No reaction"}</BigButton>
        </div>
      )}
      {row.reaction && <div style={{ color: C.blushDeep }}>Noted: {row.reaction}. The planner leaves it out — talk to your GP before trying it again.</div>}
    </div>
  );
}

export function FirstFoodsChart({ fam, member }) {
  const { kids, setKids, todayKey } = fam;
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);
  const [newFood, setNewFood] = useState("");
  const [newCat, setNewCat] = useState("fruits");
  const sum = chartSummary(kids, member.id, todayKey);
  const secs = chart(kids, member.id);
  const al = allergenStatus(kids, member.id, todayKey);
  const keep = (r) => filter === "all" || r.state === filter || (filter === "started" && r.state === "lapsed");
  const add = (id) => setKids((k) => logFood(k, member.id, id, todayKey));
  const undo = (id) => setKids((k) => undoFood(k, member.id, id));
  const row = (r, sec, allergen) => (
    <div key={r.id} data-testid={`food-${r.id}`} data-state={r.state} data-tries={r.tries}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, borderBottom: `1px solid ${C.line}` }}>
        <button onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}
          style={{ flex: 1, minWidth: 0, textAlign: "left", border: "none", background: "transparent", fontFamily: "inherit", fontSize: 15, color: r.state === "reaction" ? C.blushDeep : C.ink, cursor: "pointer", padding: "6px 2px", fontWeight: r.tries ? 600 : 400 }}>
          {allergen ? `${allergen.emoji} ` : ""}{r.name}{r.state === "reaction" ? " ⚠" : ""}
          {allergen && r.via && r.via.length > 0 && !r.own ? <span style={{ fontSize: 11.5, color: C.sub, fontWeight: 400 }}> · via {r.via[0]}</span> : null}
        </button>
        <Tries tries={r.tries} state={r.state} label={r.name} onAdd={() => add(r.id)} onUndo={() => undo(r.id)} canUndo={!allergen || r.own} />
      </div>
      {open === r.id && <Details row={r} fam={fam} member={member} allergen={allergen} onClose={() => setOpen(null)} />}
    </div>
  );
  const card = (id, label, emoji, rows, body) => {
    const [bg, fg] = SECTION_TINT[id] || SECTION_TINT.other;
    return (
      <section key={id} data-testid={`section-${id}`} style={{ background: "#fff", borderRadius: 20, boxShadow: SHADOW, padding: "12px 14px", breakInside: "avoid", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, background: bg, color: fg, borderRadius: 999, padding: "6px 14px", fontWeight: 700, fontSize: 15, letterSpacing: 0.5, textTransform: "uppercase", marginBottom: 6 }}>
          <span>{emoji} {label}</span><span style={{ flex: 1 }} /><span style={{ fontSize: 12.5, fontWeight: 600, textTransform: "none" }}>{rows.filter((r) => r.tries).length}/{rows.length}</span>
        </div>
        {body}
      </section>
    );
  };

  const alRows = al.map((a) => ({ ...a, name: a.label })).filter(keep);
  return (
    <div data-testid={`first-foods-${member.name}`} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: C.ink, flex: 1 }}>🍼 {member.name}'s first foods</h2>
        <span data-testid="ff-summary" style={{ fontSize: 14.5, color: C.sub }}><b style={{ color: C.ink }}>{sum.tried}</b> of {sum.total} foods tried · <b style={{ color: C.ink }}>{sum.allergens}</b> of {sum.allergenTotal} allergens</span>
      </div>
      <div style={{ fontSize: 13.5, color: C.sub, lineHeight: 1.45 }}>
        Tap the next circle each time {member.name} has a food ({TRIES} tries each). Tap the last tick to take it off. Tap a food's name for its dates, or to note a reaction.
        Allergy experts (ASCIA) advise the allergy foods by 12 months and then keeping them going — the meal planner brings in the ones still to try, one at a time.
      </div>
      <div role="tablist" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {FILTERS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}
            style={{ border: "none", borderRadius: 999, padding: "8px 14px", fontFamily: "inherit", fontSize: 14, fontWeight: 600, cursor: "pointer", background: filter === id ? C.blue : C.soft, color: filter === id ? "#fff" : C.ink }}>{label}</button>
        ))}
      </div>
      <div style={{ columnWidth: 300, columnGap: 14 }}>
        {alRows.length > 0 && card("allergens", "Common allergens", "⚠️", alRows, alRows.map((a) => row(a, "allergens", ALLERGENS.find((x) => x.id === a.id))))}
        {secs.map((s) => { const rows = s.foods.filter(keep); return rows.length ? card(s.id, s.label, s.emoji, s.foods, rows.map((r) => row(r, s.id))) : null; })}
        {card("notes", "Notes", "📝", [], (
          <textarea aria-label={`Notes on ${member.name}'s first foods`} defaultValue={notesOf(kids, member.id)} rows={4} placeholder="Likes, dislikes, what the GP said…"
            onBlur={(e) => setKids((k) => setNotes(k, member.id, e.target.value))}
            style={{ width: "100%", boxSizing: "border-box", borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 16, resize: "vertical" }} />
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input value={newFood} onChange={(e) => setNewFood(e.target.value)} placeholder="A food that's not on the chart…" aria-label="Add a food"
          style={{ flex: 1, minWidth: 180, borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 16 }} />
        <select value={newCat} onChange={(e) => setNewCat(e.target.value)} aria-label="Which section" style={{ borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px", fontFamily: "inherit", fontSize: 15, background: "#fff" }}>
          {SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <BigButton tint={C.mint} deep={C.mintDeep} onClick={() => { if (newFood.trim()) { setKids((k) => logFood(k, member.id, newFood.trim(), todayKey, newCat)); setNewFood(""); } }}>Add — tried today</BigButton>
      </div>
      <div style={{ fontSize: 12.5, color: C.sub, lineHeight: 1.45, borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>
        Trouble breathing, a swollen tongue or throat, or going pale and floppy is an emergency — call 000. For a milder reaction (hives, vomiting), stop that food and see your GP.
      </div>
    </div>
  );
}

// The chart, full screen, over whatever page opened it.
export function FirstFoodsOverlay({ fam, member, onClose, portrait }) {
  return (
    <div role="dialog" aria-label={`${member.name}'s first foods`} style={{ position: "fixed", inset: 0, zIndex: 145, background: "rgba(29,36,51,0.35)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: portrait ? 6 : 18 }}>
      <div style={{ width: "100%", maxWidth: 1280, maxHeight: "100%", overflowY: "auto", background: C.bg, borderRadius: 24, padding: portrait ? 12 : 20, boxShadow: "0 20px 60px rgba(20,40,80,0.25)", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "flex-end", position: "sticky", top: portrait ? -12 : -20, zIndex: 2, background: C.bg, margin: portrait ? "-12px -12px 0" : "-20px -20px 0", padding: portrait ? "10px 12px" : "12px 20px", borderBottom: `1px solid ${C.line}` }}>
          <BigButton tint="#FFFFFF" label="Close first foods" onClick={onClose} style={{ minHeight: 44, boxShadow: SHADOW }}>✕ Close</BigButton>
        </div>
        <FirstFoodsChart fam={fam} member={member} />
      </div>
    </div>
  );
}

// A small card (Assistant page, week ahead): how far along, the next allergen, and the button to the chart.
export function FirstFoodsSummary({ fam, member, portrait }) {
  const [open, setOpen] = useState(false);
  const s = chartSummary(fam.kids, member.id, fam.todayKey);
  const bar = (n, of, col) => (
    <span style={{ display: "block", height: 8, borderRadius: 4, background: C.soft, overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${Math.round((100 * n) / of)}%`, background: col }} /></span>
  );
  return (
    <section data-testid={`first-foods-card-${member.name}`} style={{ background: C.card, borderRadius: 24, boxShadow: SHADOW, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ fontSize: 18, fontWeight: 600, color: C.ink }}>🍼 {member.name}'s first foods</div>
      <div style={{ fontSize: 13.5, color: C.sub }}>{s.tried} of {s.total} foods tried · {s.done} with all {TRIES} tries</div>
      {bar(s.tried, s.total, C.mintDeep)}
      <div style={{ fontSize: 13.5, color: C.sub }}>{s.allergens} of {s.allergenTotal} allergy foods{s.nextAllergen ? ` · next: ${s.nextAllergen.label.toLowerCase()}` : " — all had ✓"}</div>
      {bar(s.allergens, s.allergenTotal, C.blushDeep)}
      <BigButton tint={C.peach} deep={C.peachDeep} style={{ alignSelf: "flex-start", marginTop: 4 }} onClick={() => setOpen(true)}>Open the chart</BigButton>
      {open && <FirstFoodsOverlay fam={fam} member={member} portrait={portrait} onClose={() => setOpen(false)} />}
    </section>
  );
}
export function FirstFoodsCards({ fam, portrait }) {
  return trackedBabies(fam.members, fam.todayKey).map((m) => <FirstFoodsSummary key={m.id} fam={fam} member={m} portrait={portrait} />);
}
// One line for the Home meals tile: "12 of 117 foods · 3 of 11 allergens"
export function firstFoodsLine(fam, member) {
  const s = chartSummary(fam.kids, member.id, fam.todayKey);
  return `${s.tried} of ${s.total} foods · ${s.allergens} of ${s.allergenTotal} allergens`;
}
