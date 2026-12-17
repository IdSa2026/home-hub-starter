// Home Hub — src/modules/Chores.jsx
// The Tasks section: today's board, rewards shop, weekly leaderboard and badges.
import { useState } from "react";
import { Card, SectionTitle } from "../ui/atoms.jsx";
import { C, SHADOW } from "../ui/theme.js";
import { FamilyGoal } from "./tasks/FamilyGoal.jsx";
import { Badges, Leaderboard } from "./tasks/Progress.jsx";
import { Rewards } from "./tasks/Rewards.jsx";
import { TaskBoard } from "./tasks/TaskBoard.jsx";
import { NotDoneSheet, dayLabel, timeLabel } from "./tasks/NotDone.jsx";
import { moveChore, unmoveChore } from "../core/chores.js";
import { TaskEditor } from "./tasks/TaskEditor.jsx";

const TABS = [["today", "Today"], ["rewards", "Rewards"], ["leaderboard", "Leaderboard"], ["badges", "Badges"]];

export function TasksModule({ members, chores, setChores, completions, dateKey, notify, game, parent, presence, jobTime }) {
  const [tab, setTab] = useState("today");
  const [editing, setEditing] = useState(false);
  const [notDone, setNotDone] = useState(null);   // { m, c } — "Not done → when instead?" (1.35.0)
  const pendingCount = game.redemptions.filter((r) => r.status === "pending").length;

  if (!members.length) {
    return (
      <Card>
        <SectionTitle tint={C.mint}>Tasks</SectionTitle>
        <div style={{ color: C.sub, fontSize: 15, lineHeight: 1.6 }}>
          Add family members first — open <b>Settings</b> to add people and their photos. Their task boards will appear here.
        </div>
      </Card>
    );
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <div role="tablist" style={{ display: "flex", gap: 4, background: C.card, boxShadow: SHADOW, borderRadius: 999, padding: 4, maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none" }}>
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              style={{
                border: "none", borderRadius: 999, padding: "9px clamp(10px, 2.4vw, 18px)", cursor: "pointer", fontFamily: "inherit", fontWeight: tab === id ? 600 : 500, fontSize: 14.5, whiteSpace: "nowrap", flexShrink: 0, minHeight: 42,
                background: tab === id ? C.blue : "transparent", color: tab === id ? "#FFFFFF" : C.sub,
              }}>
              {label}{id === "rewards" && pendingCount > 0 ? ` (${pendingCount})` : ""}
            </button>
          ))}
        </div>
        {tab === "today" && !editing && (
          <button onClick={() => parent.require(() => setEditing(true), "Enter the parent PIN to edit tasks")}
            style={{ border: "none", borderRadius: 999, padding: "10px 18px", background: C.card, boxShadow: SHADOW, color: C.ink, fontWeight: 600, fontFamily: "inherit", fontSize: 14.5, cursor: "pointer" }}>
            ✎ Edit tasks
          </button>
        )}
      </div>

      {tab === "today" && (
        <>
          {editing && <TaskEditor members={members} chores={chores} setChores={setChores} notify={notify} dateKey={dateKey} onClose={() => setEditing(false)} />}
          <FamilyGoal game={game} parent={parent} />
          <TaskBoard members={members} chores={chores} completions={completions} dateKey={dateKey} game={game} presence={presence} jobTime={jobTime}
            onNotDone={(m, c) => setNotDone({ m, c })} onUndoMove={(m, c, move) => { setChores((list) => list.map((x) => (x.id === c.id ? unmoveChore(x, m.id, move.from) : x))); notify(`${c.title} is back on ${move.from === dateKey ? "today" : move.from}`, "#E3ECF7"); }} />
          {notDone && <NotDoneSheet task={notDone.c} member={notDone.m} todayKey={dateKey} onClose={() => setNotDone(null)}
            onMove={({ to, time }) => {
              const c = notDone.c, base = c.baseId || c.id, from = c.movedFrom || dateKey;
              setChores((list) => list.map((x) => (x.id === base ? moveChore(x, { member: notDone.m.id, from, to, time }, dateKey) : x)));
              notify(`${c.title} moved to ${dayLabel(to, dateKey)}${time ? ` by ${timeLabel(time)}` : ""}`, "#E3ECF7");
              setNotDone(null);
            }} />}
        </>
      )}
      {tab === "rewards" && <Rewards members={members} game={game} parent={parent} />}
      {tab === "leaderboard" && <Leaderboard members={members} chores={chores} completions={completions} dateKey={dateKey} game={game} presence={presence} />}
      {tab === "badges" && <Badges members={members} game={game} />}
    </div>
  );
}
