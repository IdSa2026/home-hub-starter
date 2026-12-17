// Home Hub — src/modules/tasks/FamilyGoal.jsx
// Everyone's stars fill one shared goal (e.g. movie night). Parents set and reset it.
import { useState } from "react";
import { familyGoalProgress } from "../../core/gamification.js";
import { BigButton } from "../../ui/atoms.jsx";
import { C, SHADOW } from "../../ui/theme.js";

const IDEAS = [["🎬", "Family movie night", 300], ["🍦", "Ice-cream outing", 200], ["🏖️", "Beach day", 500], ["🍕", "Pizza night", 250]];
const field = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 15 };

export function FamilyGoal({ game, parent }) {
  const [form, setForm] = useState(null);
  const p = familyGoalProgress(game.familyGoal, game.bank);
  const open = () => parent.require(() => setForm({ emoji: "🎬", title: "Family movie night", target: "300" }), "Enter the parent PIN to set the family goal");

  return (
    <div style={{ background: form ? C.card : C.blue, color: form ? C.ink : "#FFFFFF", borderRadius: 26, padding: "16px 20px", marginBottom: 16, boxShadow: form ? SHADOW : "0 12px 28px rgba(30,116,218,0.28)" }} data-testid="family-goal">
      {!form && !game.familyGoal && (
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <span style={{ width: 52, height: 52, borderRadius: 26, background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26 }}>🎯</span>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ fontWeight: 600, fontSize: 17 }}>Family goal</div>
            <div style={{ fontSize: 14, opacity: 0.92 }}>Pool everyone's stars toward a treat you all enjoy.</div>
          </div>
          <BigButton tint={C.yellow} deep={C.ink} style={{ minHeight: 44 }} onClick={open}>Set a goal</BigButton>
        </div>
      )}
      {!form && game.familyGoal && p && (
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <span style={{ width: 56, height: 56, borderRadius: 28, background: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 30 }}>{game.familyGoal.emoji}</span>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <div style={{ fontWeight: 600, fontSize: 17 }}>{p.done ? "Goal reached! " : "Family goal: "}{game.familyGoal.title}</div>
              <div style={{ fontWeight: 600 }}>⭐ {p.current} / {p.target}</div>
            </div>
            <div style={{ height: 12, borderRadius: 6, background: "rgba(255,255,255,0.25)", marginTop: 8, overflow: "hidden" }}>
              <div style={{ height: 12, width: `${p.pct * 100}%`, background: C.yellow, borderRadius: 6, transition: "width 0.4s" }} />
            </div>
          </div>
          <BigButton tint={C.yellow} deep={C.ink} style={{ minHeight: 42, padding: "8px 14px", fontSize: 14 }} onClick={open}>{p.done ? "New goal" : "Change"}</BigButton>
        </div>
      )}
      {form && (
        <div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            {IDEAS.map(([e, t, n]) => (
              <button key={t} onClick={() => setForm({ emoji: e, title: t, target: String(n) })} style={{ ...field, cursor: "pointer", background: "#FFFFFFCC", fontWeight: 700, fontSize: 14 }}>{e} {t}</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input aria-label="Goal emoji" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} style={{ ...field, width: 60, textAlign: "center", fontSize: 22 }} />
            <input aria-label="Goal" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} style={{ ...field, flex: 1, minWidth: 180 }} />
            <input aria-label="Stars needed" value={form.target} inputMode="numeric" onChange={(e) => setForm({ ...form, target: e.target.value.replace(/\D/g, "") })} style={{ ...field, width: 100, textAlign: "center" }} />
            <BigButton tint={C.butter} deep={C.butterDeep} style={{ minHeight: 44 }} onClick={() => { game.setGoal(form.title, form.emoji, parseInt(form.target, 10) || 100); setForm(null); }}>Start goal</BigButton>
            {game.familyGoal && <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={() => { game.clearGoal(); setForm(null); }}>Remove goal</BigButton>}
            <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={() => setForm(null)}>Cancel</BigButton>
          </div>
          <div style={{ fontSize: 13, color: C.sub, marginTop: 8 }}>Counts stars everyone earns from now on.</div>
        </div>
      )}
    </div>
  );
}
