// Home Hub — src/lib/useGame.js
// Task gamification state: star bank, rewards shop, reward requests, family goal, celebrations.
// The rules live in core/gamification.js (tested); this hook wires them to React state.
import { newId } from "../core/ids.js";
import { useState, useCallback, useEffect } from "react";
import { choreKey } from "../core/chores.js";
import {
  applyToggle, bankFromCompletions, currentStreak, familyGoalProgress, isPerfectDay,
  levelInfo, newFamilyGoal, recordStreak, wallet,
} from "../core/gamification.js";
import { SEED_REWARDS } from "./seeds.js";

const uid = (p) => newId(p);

export function useGame({ members, chores, completions, setCompletions, todayKey, notify, presence }) {
  const [bank, setBank] = useState({});
  const [rewards, setRewards] = useState(SEED_REWARDS);
  const [redemptions, setRedemptions] = useState([]);
  const [familyGoal, setFamilyGoal] = useState(null);
  const [celebration, setCelebration] = useState(null);

  const celebrate = useCallback((c) => setCelebration({ id: uid("cel"), ...c }), []);

  // Load from a save (or build the bank from old completions when upgrading from pre-1.5).
  const hydrate = useCallback((s, loadedChores, loadedCompletions) => {
    setBank(s.bank || bankFromCompletions(loadedChores || [], loadedCompletions || {}));
    if (s.rewards) setRewards(s.rewards);
    if (s.redemptions) setRedemptions(s.redemptions);
    if (s.familyGoal !== undefined) setFamilyGoal(s.familyGoal);
  }, []);

  // Keep each member's best streak up to date.
  useEffect(() => {
    setBank((b) => {
      let next = b;
      for (const m of members) next = recordStreak(next, m.id, currentStreak(chores, completions, m.id, todayKey, 60, presence));
      return next;
    });
  }, [members, chores, completions, todayKey, presence]);

  // Tick / untick a task: completions store the stars earned, the bank tracks lifetime totals,
  // and the biggest thing that just happened gets celebrated.
  const toggleTask = useCallback((member, chore) => {
    const k = choreKey(todayKey, member.id, chore.id);
    const wasDone = !!completions[k];
    const stars = wasDone ? (typeof completions[k] === "number" ? completions[k] : chore.stars || 0) : chore.stars || 0;
    const nextCompletions = { ...completions };
    if (wasDone) delete nextCompletions[k]; else nextCompletions[k] = stars;
    const nextBank = applyToggle(bank, member.id, stars, !wasDone);
    setCompletions(nextCompletions);
    setBank(nextBank);
    if (wasDone) return;

    const before = levelInfo((bank[member.id] && bank[member.id].earned) || 0);
    const after = levelInfo(nextBank[member.id].earned);
    const goalBefore = familyGoalProgress(familyGoal, bank);
    const goalAfter = familyGoalProgress(familyGoal, nextBank);
    if (goalAfter && goalAfter.done && !(goalBefore && goalBefore.done)) {
      celebrate({ size: "big", emoji: familyGoal.emoji || "🎉", title: "Family goal reached!", sub: familyGoal.title });
    } else if (after.level > before.level) {
      celebrate({ size: "big", member, emoji: "🆙", title: `Level up, ${member.name}!`, sub: `Level ${after.level} · ${after.title}` });
    } else if (isPerfectDay(chores, nextCompletions, member.id, todayKey)) {
      celebrate({ size: "big", member, emoji: "🎉", title: `Perfect day, ${member.name}!`, sub: "Every task done" });
    } else {
      celebrate({ size: "small", member, emoji: chore.emoji || "⭐", title: `+${stars} ⭐`, sub: chore.title });
    }
  }, [todayKey, completions, setCompletions, bank, familyGoal, chores, celebrate]);

  // ---- rewards ----
  const requestReward = useCallback((member, reward) => {
    const w = wallet(bank, redemptions, member.id);
    if (w.available < reward.cost) { notify(`${member.name} needs ${reward.cost - w.available} more ⭐`, "#F7CBD2"); return false; }
    setRedemptions((p) => [...p, { id: uid("rd"), memberId: member.id, rewardId: reward.id, title: reward.title, emoji: reward.emoji, cost: reward.cost, status: "pending", at: Date.now() }]);
    notify(`${member.name} asked for “${reward.title}” — waiting for a parent`, "#F7E4AE");
    return true;
  }, [bank, redemptions, notify]);

  const decide = useCallback((id, approve) => {
    setRedemptions((p) => p.map((r) => (r.id === id ? { ...r, status: approve ? "approved" : "declined", decidedAt: Date.now() } : r)));
    const r = redemptions.find((x) => x.id === id);
    const m = r && members.find((x) => x.id === r.memberId);
    if (r && approve) celebrate({ size: "big", member: m, emoji: r.emoji || "🎁", title: `Enjoy, ${m ? m.name : ""}!`, sub: r.title });
  }, [redemptions, members, celebrate]);

  const saveReward = useCallback((rw) => {
    const clean = { ...rw, title: rw.title.trim(), cost: Math.max(1, parseInt(rw.cost, 10) || 0) };
    if (!clean.title) return;
    setRewards((p) => (clean.id ? p.map((x) => (x.id === clean.id ? clean : x)) : [...p, { ...clean, id: uid("rw") }]));
  }, []);
  const removeReward = useCallback((id) => setRewards((p) => p.filter((x) => x.id !== id)), []);

  // Parent "reset today's tasks": untick everything for today and take those stars back.
  const resetToday = useCallback(() => {
    let b = bank;
    const next = {};
    for (const [k, v] of Object.entries(completions)) {
      if (k.startsWith(todayKey + "|")) {
        const [, memberId, choreId] = k.split("|");
        const chore = chores.find((c) => c.id === choreId);
        b = applyToggle(b, memberId, typeof v === "number" ? v : (chore && chore.stars) || 0, false);
      } else next[k] = v;
    }
    setBank(b);
    setCompletions(next);
  }, [bank, completions, chores, todayKey, setCompletions]);

  const endCelebration = useCallback(() => setCelebration(null), []);
  const clearGoal = useCallback(() => setFamilyGoal(null), []);

  // ---- family goal ----
  const setGoal = useCallback((title, emoji, target) => {
    setFamilyGoal({ ...newFamilyGoal(bank, title.trim() || "Family treat", emoji || "🎉", target), setAt: Date.now() });
  }, [bank]);

  return {
    bank, rewards, redemptions, familyGoal, celebration,
    persisted: { bank, rewards, redemptions, familyGoal },
    setters: { bank: setBank, rewards: setRewards, redemptions: setRedemptions, familyGoal: setFamilyGoal },
    hydrate, toggleTask, requestReward, decide, saveReward, removeReward, setGoal, clearGoal,
    resetToday, endCelebration,
  };
}
