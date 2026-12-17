// Home Hub — src/modules/tasks/TaskBoard.jsx
// Today's tasks: one column per family member with level ring, streak, stars wallet and progress.
import { CHORE_SECTIONS, choreKey, choresInSection, memberChoreProgress, movedAwayFrom } from "../../core/chores.js";
import { dayLabel, timeLabel } from "./NotDone.jsx";
import { currentStreak, levelInfo, wallet } from "../../core/gamification.js";
import { MemberAvatar } from "../../ui/atoms.jsx";
import { ageLabel, stageOf } from "../../core/family.js";
import { isPowerJob } from "../../core/solar.js";
import { C, MEMBER_COLORS, SHADOW } from "../../ui/theme.js";

// Avatar wrapped in a ring that fills as the member works toward the next level.
export function LevelAvatar({ member, xp, size = 64, mood }) {
  const col = MEMBER_COLORS[member.color % MEMBER_COLORS.length];
  const lv = levelInfo(xp);
  const ring = size + 12;
  return (
    <div style={{ position: "relative", width: ring, height: ring }} title={`Level ${lv.level} · ${lv.toNext} ⭐ to next level`}>
      <div style={{
        position: "absolute", inset: 0, borderRadius: "50%",
        background: `conic-gradient(${C.blue} ${lv.progress * 360}deg, #E3ECF7 0deg)`,
      }} />
      <div style={{ position: "absolute", inset: 4, borderRadius: "50%", background: C.card }} />
      <div style={{ position: "absolute", inset: 6 }}><MemberAvatar member={member} size={size} mood={mood} /></div>
      <span style={{
        position: "absolute", right: -6, bottom: -2, background: C.ink, color: "#fff", borderRadius: 999,
        fontSize: 11.5, fontWeight: 600, padding: "2px 8px", border: `2px solid ${C.card}`,
      }}>Lv {lv.level}</span>
    </div>
  );
}

// presence(memberId, dateKey): a child in shared care who's away today shows "Away today" — jobs paused, streak kept.
// Toddlers get big picture tiles they can tap themselves.
// "↷" beside a task that isn't done: Not done → pick when instead (1.35.0). Moved-away ones show faded with Undo.
function NotDoneButton({ c, m, onNotDone, size = 40 }) {
  if (!onNotDone) return null;
  return <button aria-label={`Not done: ${c.title}`} title="Not done — do it another time" onClick={(e) => { e.stopPropagation(); onNotDone(m, c); }}
    style={{ width: size, height: size, borderRadius: size / 2, border: "none", background: "#EEF2F8", color: C.sub, fontSize: 18, cursor: "pointer", flexShrink: 0, fontFamily: "inherit" }}>↷</button>;
}
function MovedNotes({ chores, m, dateKey, onUndoMove }) {
  const away = movedAwayFrom(chores, m.id, dateKey);
  if (!away.length) return null;
  return (
    <div data-testid={`moved-${m.name}`} style={{ marginTop: 10 }}>
      {away.map(({ chore, move }) => (
        <div key={chore.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: C.sub, padding: "4px 6px" }}>
          <span style={{ flex: 1 }}>↷ {chore.title} — moved to {dayLabel(move.to, dateKey)}{move.time ? ` by ${timeLabel(move.time)}` : ""}</span>
          {onUndoMove && <button onClick={() => onUndoMove(m, chore, move)} style={{ border: "none", background: "transparent", color: C.blueDeep, fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit", minHeight: 36 }}>Undo</button>}
        </div>
      ))}
    </div>
  );
}
const movedTag = (c, dateKey) => (c.movedFrom ? <span style={{ color: C.blueDeep, fontWeight: 600 }}> · moved from {c.movedFrom === dateKey ? "earlier" : dayLabel(c.movedFrom, dateKey)}{c.dueTime ? `, by ${timeLabel(c.dueTime)}` : ""}</span> : null);

export function TaskBoard({ members, chores, completions, dateKey, game, presence, jobTime, onNotDone, onUndoMove }) {
  const sunny = jobTime && jobTime.window && jobTime.level !== "wait" ? `☀️ best ${jobTime.window.tomorrow ? "tomorrow " : ""}${jobTime.window.startLabel}–${jobTime.window.endLabel}` : "";
  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(240px, 1fr))`, gap: 16, alignItems: "start" }}>
      {members.map((m) => {
        const col = MEMBER_COLORS[m.color % MEMBER_COLORS.length];
        const prog = memberChoreProgress(chores, completions, m.id, dateKey);
        const xp = (game.bank[m.id] && game.bank[m.id].earned) || 0;
        const lv = levelInfo(xp);
        const streak = currentStreak(chores, completions, m.id, dateKey, 60, presence);
        const away = !!presence && !presence(m.id, dateKey);
        const toddler = stageOf(m, dateKey) === "toddler";
        const w = wallet(game.bank, game.redemptions, m.id);
        const pct = prog.total ? (prog.done / prog.total) * 100 : 0;
        return (
          <div key={m.id} data-member={m.name} style={{ background: C.card, borderRadius: 28, overflow: "hidden", boxShadow: SHADOW }}>
            <div style={{ padding: "18px 18px 10px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <LevelAvatar member={m} xp={xp} size={58} mood={prog.total && prog.done === prog.total ? "happy" : "idle"} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 20, color: C.ink, lineHeight: 1.2 }}>{m.name}</div>
                  <div style={{ fontSize: 12.5, color: C.sub }}>{toddler ? `${ageLabel(m, dateKey)} · ` : ""}{lv.title} · {lv.toNext} ⭐ to Lv {lv.level + 1}</div>
                </div>
                <span title="Stars to spend" style={{ display: "flex", alignItems: "center", gap: 4, background: "#FFF4D1", color: C.butterDeep, borderRadius: 18, padding: "6px 12px", fontWeight: 600, fontSize: 15 }}>⭐ {w.available}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
                <div style={{ flex: 1, height: 8, borderRadius: 4, background: "#E3ECF7" }}>
                  <div style={{ height: 8, borderRadius: 4, width: `${pct}%`, background: C.blue, transition: "width 0.3s ease" }} />
                </div>
                <Chip colour={C.ink}>✓ {prog.done}/{prog.total}</Chip>
                <Chip colour={streak ? C.peachDeep : C.sub} title="Perfect days in a row">🔥 {streak}</Chip>
              </div>
            </div>
            {away ? (
              <div data-testid={`away-${m.name}`} style={{ margin: "4px 14px 16px", background: "#F7FAFE", borderRadius: 20, padding: "16px 14px", color: C.sub, fontSize: 15, textAlign: "center" }}>
                🏡 <b style={{ color: C.ink }}>Away today</b><br />Jobs are paused — the 🔥 streak is kept.
              </div>
            ) : toddler ? (
              <div data-testid={`toddler-${m.name}`} style={{ padding: "4px 14px 16px", display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                {CHORE_SECTIONS.flatMap((section) => choresInSection(chores, m.id, section, dateKey)).map((c) => {
                  const done = !!completions[choreKey(dateKey, m.id, c.id)];
                  return (
                    <div key={c.id} style={{ position: "relative" }}>
                    <button onClick={() => game.toggleTask(m, c)} aria-pressed={done} aria-label={c.title}
                      style={{ width: "100%", border: `3px solid ${done ? C.blue : col.tint}`, background: done ? "#EEF5FE" : col.tint, borderRadius: 24, padding: "14px 8px 10px", cursor: "pointer", fontFamily: "inherit",
                        display: "flex", flexDirection: "column", alignItems: "center", gap: 6, minHeight: 130, position: "relative" }}>
                      <span style={{ fontSize: 54, lineHeight: 1, opacity: done ? 0.55 : 1 }}>{c.emoji}</span>
                      <span style={{ fontWeight: 600, fontSize: 13.5, color: done ? C.sub : C.ink, lineHeight: 1.2, textAlign: "center" }}>{c.title}{movedTag(c, dateKey)}</span>
                      {done && <span style={{ position: "absolute", top: 6, right: 8, fontSize: 26 }}>✅</span>}
                    </button>
                    {!done && <span style={{ position: "absolute", top: 6, left: 6 }}><NotDoneButton c={c} m={m} onNotDone={onNotDone} size={34} /></span>}
                    </div>
                  );
                })}
                {prog.total === 0 && <div style={{ color: C.sub, fontSize: 14, padding: "12px 4px", gridColumn: "1 / -1" }}>Nothing due today 🎈</div>}
                <div style={{ gridColumn: "1 / -1" }}><MovedNotes chores={chores} m={m} dateKey={dateKey} onUndoMove={onUndoMove} /></div>
              </div>
            ) : (
            <div style={{ padding: "4px 14px 16px" }}>
              {CHORE_SECTIONS.map((section) => {
                const list = choresInSection(chores, m.id, section, dateKey);
                if (!list.length) return null;
                return (
                  <div key={section} style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1, color: C.sub, textTransform: "uppercase", margin: "4px 4px 8px" }}>{section}</div>
                    {list.map((c) => {
                      const done = !!completions[choreKey(dateKey, m.id, c.id)];
                      return (
                        <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
                        <button onClick={() => game.toggleTask(m, c)} aria-pressed={done}
                          style={{
                            display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0, textAlign: "left", cursor: "pointer",
                            background: done ? "#EEF5FE" : "#F7FAFE", border: "none",
                            borderRadius: 20, padding: "9px 12px 9px 9px", fontFamily: "inherit", transition: "background 0.2s",
                          }}>
                          <span style={{ width: 44, height: 44, borderRadius: 22, background: done ? C.card : col.tint, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 23, flexShrink: 0, opacity: done ? 0.7 : 1 }}>{c.emoji}</span>
                          <span style={{ flex: 1 }}>
                            <div style={{ fontWeight: 600, fontSize: 15, color: done ? C.sub : C.ink, textDecoration: done ? "line-through" : "none" }}>{c.title}</div>
                            <div style={{ fontSize: 12.5, color: C.pink, fontWeight: 500 }}>+{c.stars} stars{movedTag(c, dateKey)}{sunny && isPowerJob(c.title) ? <span data-testid="sun-tip" style={{ color: C.butterDeep }}> · {sunny}</span> : null}</div>
                          </span>
                          <span style={{
                            width: 36, height: 36, borderRadius: 18, flexShrink: 0,
                            border: `2px solid ${done ? C.blue : "#D5DEEA"}`, background: done ? C.blue : C.card,
                            color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: 17,
                          }}>{done ? "✓" : ""}</span>
                        </button>
                        {!done && <NotDoneButton c={c} m={m} onNotDone={onNotDone} />}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
              {prog.total === 0 && <div style={{ color: C.sub, fontSize: 14, padding: "12px 4px" }}>Nothing due today 🎈</div>}
              <MovedNotes chores={chores} m={m} dateKey={dateKey} onUndoMove={onUndoMove} />
            </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Chip({ children, colour, title }) {
  return <span title={title} style={{ background: C.soft, borderRadius: 999, padding: "4px 11px", fontSize: 13, fontWeight: 600, color: colour, whiteSpace: "nowrap" }}>{children}</span>;
}
