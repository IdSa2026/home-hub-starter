// Home Hub — src/modules/tasks/Progress.jsx
// Weekly leaderboard and badge collections.
import { weekStartKey } from "../../core/dates.js";
import { BADGES, badgesEarned, currentStreak, leaderboard, levelInfo, memberStats } from "../../core/gamification.js";
import { Card, MemberAvatar, SectionTitle } from "../../ui/atoms.jsx";
import { C, MEMBER_COLORS } from "../../ui/theme.js";

const MEDALS = { 1: "🥇", 2: "🥈", 3: "🥉" };

export function Leaderboard({ members, chores, completions, dateKey, game, presence }) {
  const rows = leaderboard(members, chores, completions, dateKey);
  const top = rows.length && rows[0].stars > 0 ? rows[0].stars : 1;
  const weekOf = new Date(weekStartKey(dateKey) + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <Card>
      <SectionTitle tint={C.butter}>This week's stars <span style={{ fontSize: 14, color: C.sub, fontWeight: 700 }}>· week of {weekOf}</span></SectionTitle>
      {rows.map((r) => {
        const m = members.find((x) => x.id === r.memberId);
        const col = MEMBER_COLORS[m.color % MEMBER_COLORS.length];
        const lv = levelInfo((game.bank[m.id] && game.bank[m.id].earned) || 0);
        const streak = currentStreak(chores, completions, m.id, dateKey, 60, presence);
        return (
          <div key={r.memberId} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 4px", borderBottom: `1px dashed ${C.line}` }}>
            <span style={{ width: 36, fontSize: 24, textAlign: "center", fontWeight: 800, color: C.sub }}>{r.stars > 0 && MEDALS[r.rank] ? MEDALS[r.rank] : r.rank}</span>
            <MemberAvatar member={m} size={46} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, color: C.ink, fontSize: 16 }}>{m.name} <span style={{ fontSize: 12.5, color: col.deep }}>Lv {lv.level} {lv.title}</span></div>
              <div style={{ height: 10, borderRadius: 5, background: "#EEF3FA", marginTop: 6 }}>
                <div style={{ height: 10, borderRadius: 5, width: `${(r.stars / top) * 100}%`, background: col.deep }} />
              </div>
            </div>
            <div style={{ textAlign: "right", minWidth: 80 }}>
              <div style={{ fontWeight: 900, fontSize: 20, color: C.butterDeep }}>⭐ {r.stars}</div>
              <div style={{ fontSize: 12.5, color: C.sub, fontWeight: 700 }}>🔥 {streak} day{streak === 1 ? "" : "s"}</div>
            </div>
          </div>
        );
      })}
      <div style={{ fontSize: 13, color: C.sub, marginTop: 12 }}>Resets every Monday. Every star still counts toward levels and the rewards shop.</div>
    </Card>
  );
}

export function Badges({ members, game }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {members.map((m) => {
        const stats = memberStats(game.bank, game.redemptions, m.id);
        const earned = new Set(badgesEarned(stats));
        const col = MEMBER_COLORS[m.color % MEMBER_COLORS.length];
        return (
          <Card key={m.id}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
              <MemberAvatar member={m} size={42} />
              <div style={{ fontWeight: 800, fontSize: 18, color: C.ink }}>{m.name}</div>
              <span style={{ fontSize: 13, fontWeight: 800, color: col.deep }}>{earned.size} of {BADGES.length} badges</span>
              <span style={{ marginLeft: "auto", fontSize: 13, color: C.sub, fontWeight: 700 }}>{stats.tasksDone} tasks · best streak {stats.bestStreak}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(130px,1fr))", gap: 10 }}>
              {BADGES.map((b) => {
                const on = earned.has(b.id);
                return (
                  <div key={b.id} title={b.desc} style={{ borderRadius: 18, padding: "12px 10px", textAlign: "center", background: on ? col.tint + "77" : "#F6F9FD", border: `1px solid ${on ? col.tint : C.line}` }}>
                    <div style={{ fontSize: 30, filter: on ? "none" : "grayscale(1)", opacity: on ? 1 : 0.35 }}>{b.emoji}</div>
                    <div style={{ fontWeight: 800, fontSize: 13.5, color: on ? C.ink : C.sub, marginTop: 4 }}>{b.title}</div>
                    <div style={{ fontSize: 11.5, color: C.sub, marginTop: 2 }}>{b.desc}</div>
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
