// Home Hub — src/modules/tasks/TaskEditor.jsx
// Parent-only: add, edit and delete tasks — emoji, section, stars, who, and how often it repeats.
import { newId } from "../../core/ids.js";
import { useState } from "react";
import { CHORE_SECTIONS, REPEAT_PRESETS, repeatLabel } from "../../core/chores.js";
import { CHORE_LIBRARY } from "../../lib/seeds.js";
import { BigButton, Card, SectionTitle, chipStyle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";
import { stageOf } from "../../core/family.js";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const field = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 15 };

function presetFor(repeat) {
  if (!repeat || repeat.type === "daily") return "daily";
  if (repeat.type === "once") return "once";
  const d = [...(repeat.days || [])].sort().join();
  if (d === "0,1,2,3,4") return "weekdays";
  if (d === "5,6") return "weekends";
  return "custom";
}

export function TaskEditor({ members, chores, setChores, notify, dateKey, onClose }) {
  const [form, setForm] = useState(null);

  // An idea for toddlers or kids starts assigned to the children of that age.
  const forAge = (age) => members.filter((m) => stageOf(m, dateKey) === age).map((m) => m.id);
  const startAdd = (from) => setForm({ id: null, title: from ? from.title : "", emoji: from ? from.emoji : "⭐", section: from ? from.section : "Morning", stars: "10",
    assignedTo: from && from.age && forAge(from.age).length ? forAge(from.age) : "all", repeat: { type: "daily" } });
  const save = () => {
    if (!form.title.trim()) return;
    const clean = { ...form, title: form.title.trim(), stars: Number(form.stars) || 0 };
    if (clean.repeat.type === "once" && !clean.repeat.date) clean.repeat = { type: "once", date: dateKey };
    if (clean.id) setChores((p) => p.map((c) => (c.id === clean.id ? clean : c)));
    else {
      const order = chores.filter((c) => c.section === clean.section).length;
      setChores((p) => [...p, { ...clean, id: newId("c"), order }]);
      notify(`Added task “${clean.title}”`, C.mint);
    }
    setForm(null);
  };
  const remove = (id) => { setChores((p) => p.filter((c) => c.id !== id)); setForm(null); };
  const setPreset = (id) => {
    const preset = REPEAT_PRESETS.find((r) => r.id === id);
    setForm((f) => ({ ...f, repeat: JSON.parse(JSON.stringify(preset.repeat)) }));
  };
  const toggleDay = (d) => setForm((f) => {
    const days = f.repeat.days || [];
    return { ...f, repeat: { type: "weekly", days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort() } };
  });

  return (
    <Card style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
        <SectionTitle tint={C.mint}>Edit tasks</SectionTitle>
        <div style={{ display: "flex", gap: 8 }}>
          <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 44, padding: "8px 18px" }} onClick={() => startAdd()}>＋ New task</BigButton>
          <BigButton tint="#F1F6FC" style={{ minHeight: 44, padding: "8px 18px" }} onClick={onClose}>Done</BigButton>
        </div>
      </div>

      {form && (
        <div style={{ background: "#F4FAF6", borderRadius: 16, padding: 16, marginBottom: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "64px 1fr 130px 80px", gap: 10, alignItems: "center" }}>
            <input aria-label="Emoji" value={form.emoji} onChange={(e) => setForm({ ...form, emoji: e.target.value })} style={{ ...field, fontSize: 22, textAlign: "center", padding: "8px 4px" }} />
            <input aria-label="Task name" value={form.title} placeholder="Task name" onChange={(e) => setForm({ ...form, title: e.target.value })} style={field} />
            <select aria-label="Time of day" value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} style={field}>
              {CHORE_SECTIONS.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input aria-label="Stars" value={form.stars} inputMode="numeric" onChange={(e) => setForm({ ...form, stars: e.target.value.replace(/[^\d]/g, "") })} style={{ ...field, textAlign: "center" }} />
          </div>

          <Label>Repeats</Label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {REPEAT_PRESETS.map((r) => (
              <button key={r.id} onClick={() => setPreset(r.id)} style={chipStyle(presetFor(form.repeat) === r.id)}>{r.label}</button>
            ))}
          </div>
          {form.repeat.type === "weekly" && presetFor(form.repeat) === "custom" && (
            <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              {DAY_NAMES.map((n, d) => (
                <button key={n} onClick={() => toggleDay(d)} style={{ ...chipStyle((form.repeat.days || []).includes(d)), minWidth: 52 }}>{n}</button>
              ))}
            </div>
          )}
          {form.repeat.type === "once" && (
            <input type="date" aria-label="Date" value={form.repeat.date || dateKey} onChange={(e) => setForm({ ...form, repeat: { type: "once", date: e.target.value } })} style={{ ...field, marginTop: 8 }} />
          )}

          <Label>Assigned to</Label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={() => setForm({ ...form, assignedTo: "all" })} style={chipStyle(form.assignedTo === "all")}>Everyone</button>
            {members.map((m) => {
              const on = Array.isArray(form.assignedTo) && form.assignedTo.includes(m.id);
              return (
                <button key={m.id} style={chipStyle(on)} onClick={() => {
                  const cur = Array.isArray(form.assignedTo) ? form.assignedTo : [];
                  const next = on ? cur.filter((x) => x !== m.id) : [...cur, m.id];
                  setForm({ ...form, assignedTo: next.length ? next : "all" });
                }}>{m.name}</button>
              );
            })}
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
            <BigButton tint={C.mint} deep={C.mintDeep} onClick={save}>Save task</BigButton>
            {form.id && <BigButton tint={C.blush} deep={C.blushDeep} onClick={() => remove(form.id)}>Delete</BigButton>}
            <BigButton tint="#F1F6FC" onClick={() => setForm(null)}>Cancel</BigButton>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 8 }}>
        {chores.map((c) => (
          <button key={c.id} onClick={() => setForm({ ...c, stars: String(c.stars), repeat: c.repeat || { type: "daily" } })}
            style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", cursor: "pointer", background: "#F7FAFE", border: `1px solid ${C.line}`, borderRadius: 14, padding: "10px 12px", fontFamily: "inherit" }}>
            <span style={{ fontSize: 22 }}>{c.emoji}</span>
            <span style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, color: C.ink, fontSize: 14.5 }}>{c.title}</div>
              <div style={{ fontSize: 12, color: C.sub }}>{c.section} · {repeatLabel(c.repeat)} · ⭐{c.stars}</div>
            </span>
          </button>
        ))}
      </div>

      {[["toddler", "Ideas for toddlers"], ["child", "Ideas for kids"], [undefined, "More ideas"]].map(([age, label]) => {
        const ideas = CHORE_LIBRARY.filter((l) => l.age === age && !chores.some((c) => c.title === l.title));
        if (!ideas.length || (age && !forAge(age).length)) return null;
        const who = age ? members.filter((m) => stageOf(m, dateKey) === age).map((m) => m.name).join(" & ") : "";
        return (
          <div key={label} data-testid={`ideas-${age || "all"}`}>
            <Label>{label}{who ? ` — ${who}` : ""}</Label>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {ideas.map((l) => <button key={l.title} onClick={() => startAdd(l)} style={chipStyle(false)}>{l.emoji} {l.title}</button>)}
            </div>
          </div>
        );
      })}
    </Card>
  );
}

function Label({ children }) {
  return <div style={{ fontSize: 12.5, fontWeight: 800, color: C.sub, margin: "14px 0 6px", letterSpacing: 0.5, textTransform: "uppercase" }}>{children}</div>;
}
