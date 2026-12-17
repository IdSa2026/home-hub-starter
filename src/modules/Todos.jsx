// Home Hub — src/modules/Todos.jsx
// One screen of the app. The person buttons pick whose to-dos are shown (theirs and the whole family's),
// and who a new to-do is for (1.27.1 — before, they only set who a new one was for).
import { newId } from "../core/ids.js";
import { useState, useEffect } from "react";
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C, MEMBER_COLORS } from "../ui/theme.js";
import { HandoverCard } from "./kids/KidsCards.jsx";

/* ================= TO-DOS ================= */

export function TodosModule({ todos, setTodos, members, fam }) {
  const [draft, setDraft] = useState("");
  const [who, setWho] = useState("Everyone");

  // Assignee options: Everyone + each household member's name.
  const people = ["Everyone", ...members.map((m) => m.name)];

  // Keep the selected assignee valid if members change.
  useEffect(() => {
    if (who !== "Everyone" && !members.some((m) => m.name === who)) setWho("Everyone");
  }, [members, who]);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    const id = newId("td");
    setTodos((p) => [...p, { id, text, who, done: false }]);
    setDraft("");
  };

  // "Everyone" shows every to-do; a person shows theirs plus the whole family's. Open ones first.
  const shown = todos.filter((t) => who === "Everyone" || t.who === who || t.who === "Everyone")
    .slice().sort((a, b) => Number(!!a.done) - Number(!!b.done));

  const colorFor = (name) => {
    const m = members.find((x) => x.name === name);
    return m ? MEMBER_COLORS[m.color % MEMBER_COLORS.length] : { tint: "#EAF2FA", deep: C.skyDeep };
  };

  return (
    <>
    {fam && <div style={{ marginBottom: 14, display: "flex", flexDirection: "column", gap: 14 }}><HandoverCard fam={fam} /></div>}
    <Card>
      <SectionTitle tint={C.sky}>Household to-dos</SectionTitle>
      <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
        <input value={draft} placeholder={who === "Everyone" ? "Add a to-do for everyone…" : `Add a to-do for ${who}…`} aria-label="Add a to-do" onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          style={{ flex: 1, minWidth: 0, borderRadius: 14, border: `1.5px solid ${C.line}`, padding: "12px 14px", fontSize: 15, fontFamily: "inherit", outline: "none" }} />
        <BigButton tint={C.sky} deep={C.skyDeep} onClick={add}>Add</BigButton>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {people.map((p) => {
          const col = p === "Everyone" ? { tint: C.sky, deep: C.skyDeep } : colorFor(p);
          const on = who === p;
          const n = todos.filter((t) => !t.done && (p === "Everyone" || t.who === p)).length;
          return (
            <button key={p} onClick={() => setWho(p)} aria-pressed={on} data-who={p}
              style={{
                borderRadius: 999, border: "none", padding: "8px 16px", cursor: "pointer", fontFamily: "inherit",
                fontWeight: 700, fontSize: 13.5,
                background: on ? col.tint : "#F1F6FC", color: on ? col.deep : C.sub,
              }}>{p}{n ? <span style={{ opacity: 0.7, marginLeft: 6 }}>{n}</span> : null}</button>
          );
        })}
        {members.length === 0 && (
          <span style={{ fontSize: 13, color: C.sub, alignSelf: "center" }}>
            Add household members in Settings to assign to-dos to them.
          </span>
        )}
      </div>
      {who !== "Everyone" && <div style={{ fontSize: 13, color: C.sub, margin: "-6px 0 10px" }}>Showing {who}'s to-dos and the whole family's.</div>}
      {shown.length === 0 && <div style={{ color: C.sub }}>{who === "Everyone" ? "All clear. Enjoy the peace while it lasts." : `Nothing for ${who} right now.`}</div>}
      {shown.map((t) => {
        const col = t.who === "Everyone" ? { tint: "#EAF2FA", deep: C.skyDeep } : colorFor(t.who);
        return (
          <div key={t.id} style={{
            display: "flex", alignItems: "center", gap: 12, background: t.done ? "#F3F7FB" : "#F7FAFE",
            borderRadius: 14, padding: "12px 14px", marginBottom: 6,
          }}>
            <button onClick={() => setTodos((p) => p.map((x) => x.id === t.id ? { ...x, done: !x.done } : x))}
              style={{
                width: 26, height: 26, borderRadius: 13, border: `2px solid ${col.deep}`, cursor: "pointer",
                background: t.done ? col.deep : "transparent", color: "#fff", fontSize: 14, fontWeight: 900,
              }}>{t.done ? "✓" : ""}</button>
            <span style={{ flex: 1, fontSize: 15.5, fontWeight: 600, color: t.done ? C.sub : C.ink, textDecoration: t.done ? "line-through" : "none" }}>{t.text}</span>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: col.deep, background: col.tint + "66", borderRadius: 999, padding: "5px 12px" }}>{t.who}</span>
            <button onClick={() => setTodos((p) => p.filter((x) => x.id !== t.id))} aria-label={`Remove ${t.text}`}
              style={{ border: "none", background: "transparent", color: C.sub, fontSize: 18, cursor: "pointer", padding: 6 }}>✕</button>
          </div>
        );
      })}
    </Card>
    </>
  );
}
