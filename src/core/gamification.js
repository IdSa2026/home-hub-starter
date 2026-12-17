// Home Hub — src/core/gamification.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
//
// Stars are earned by ticking tasks. Each member has a "bank":
//   { earned, tasksDone, bestStreak }  — lifetime totals (never pruned)
// Spending happens through reward redemptions:
//   { id, memberId, rewardId, title, cost, status: "pending" | "approved" | "declined", at }
// Level/XP is lifetime stars earned (spending never lowers your level).
import { addDaysKey, weekStartKey } from "./dates.js";
import { choreKey, choresDueFor, completionStars } from "./chores.js";

// ---- levels ----
// Level n starts at 25·n·(n−1) XP: 0, 50, 150, 300, 500, 750, 1050, 1400, 1800, 2250 …
export const LEVEL_TITLES = ["Sprout", "Helper", "Go-getter", "Star", "Super Star", "Champion", "Hero", "Legend", "Mega Legend", "Home Hub Master"];

export function levelStart(level) {
  return 25 * level * (level - 1);
}
export function levelInfo(xp) {
  const x = Math.max(0, Math.floor(xp || 0));
  let level = 1;
  while (levelStart(level + 1) <= x) level++;
  const floor = levelStart(level), ceil = levelStart(level + 1);
  const title = level <= LEVEL_TITLES.length ? LEVEL_TITLES[level - 1] : `${LEVEL_TITLES[LEVEL_TITLES.length - 1]} ${level - LEVEL_TITLES.length + 1}`;
  return { level, title, floor, ceil, toNext: ceil - x, progress: (x - floor) / (ceil - floor) };
}

// ---- the star bank ----
export function emptyBank() {
  return { earned: 0, tasksDone: 0, bestStreak: 0 };
}
// Ticking adds the task's stars; unticking takes them back (never below zero).
export function applyToggle(bank, memberId, stars, nowDone) {
  const cur = { ...emptyBank(), ...(bank[memberId] || {}) };
  const sign = nowDone ? 1 : -1;
  const next = {
    ...cur,
    earned: Math.max(0, cur.earned + sign * (stars || 0)),
    tasksDone: Math.max(0, cur.tasksDone + sign),
  };
  return { ...bank, [memberId]: next };
}
export function recordStreak(bank, memberId, streak) {
  const cur = { ...emptyBank(), ...(bank[memberId] || {}) };
  if (streak <= cur.bestStreak) return bank;
  return { ...bank, [memberId]: { ...cur, bestStreak: streak } };
}
// Rebuild banks from stored completions (used once when upgrading from a pre-1.5 save).
export function bankFromCompletions(chores, completions) {
  const byId = Object.fromEntries(chores.map((c) => [c.id, c]));
  const bank = {};
  for (const [k, v] of Object.entries(completions)) {
    if (!v) continue;
    const [, memberId, choreId] = k.split("|");
    bank[memberId] = bank[memberId] || emptyBank();
    bank[memberId].earned += completionStars(v, byId[choreId]);
    bank[memberId].tasksDone += 1;
  }
  return bank;
}

// ---- wallet: what a member can spend ----
export function wallet(bank, redemptions, memberId) {
  const earned = (bank[memberId] && bank[memberId].earned) || 0;
  let spent = 0, pending = 0;
  for (const r of redemptions) {
    if (r.memberId !== memberId) continue;
    if (r.status === "approved") spent += r.cost;
    else if (r.status === "pending") pending += r.cost;
  }
  return { earned, spent, pending, available: Math.max(0, earned - spent - pending) };
}
export function canAfford(w, cost) {
  return w.available >= cost;
}

// ---- days, streaks, weeks ----
// A "perfect day": the member had at least one task due and finished every one.
export function isPerfectDay(chores, completions, memberId, dateKey) {
  const due = choresDueFor(chores, memberId, dateKey);
  if (!due.length) return false;
  return due.every((c) => completions[choreKey(dateKey, memberId, c.id)]);
}
// Consecutive perfect days ending today (or yesterday, if today isn't finished yet).
// Days with nothing due neither break nor extend a streak.
// isHome(memberId, dateKey): days a child is away (shared care) are skipped like days with nothing due.
export function currentStreak(chores, completions, memberId, todayKey, maxDays = 60, isHome = null) {
  let streak = 0;
  for (let i = 0; i <= maxDays; i++) {
    const day = addDaysKey(todayKey, -i);
    const due = choresDueFor(chores, memberId, day);
    if (!due.length || (isHome && !isHome(memberId, day))) continue;
    if (isPerfectDay(chores, completions, memberId, day)) streak++;
    else if (i === 0) continue; // today still in progress
    else break;
  }
  return streak;
}
// Stars earned between Monday of this week and today.
export function weekStars(chores, completions, memberId, todayKey) {
  const byId = Object.fromEntries(chores.map((c) => [c.id, c]));
  const start = weekStartKey(todayKey);
  let total = 0;
  for (const [k, v] of Object.entries(completions)) {
    const [day, mid, cid] = k.split("|");
    if (mid === memberId && day >= start && day <= todayKey) total += completionStars(v, byId[cid]);
  }
  return total;
}
// This week's standings, most stars first; ties share a rank.
export function leaderboard(members, chores, completions, todayKey) {
  const rows = members
    .map((m) => ({ memberId: m.id, name: m.name, stars: weekStars(chores, completions, m.id, todayKey) }))
    .sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name));
  let rank = 0, prev = null;
  rows.forEach((r, i) => { if (r.stars !== prev) { rank = i + 1; prev = r.stars; } r.rank = rank; });
  return rows;
}

// ---- badges ----
// stats: { tasksDone, bestStreak, level, rewardsRedeemed }
export const BADGES = [
  { id: "first", emoji: "🌱", title: "First step", desc: "Finish your first task", test: (s) => s.tasksDone >= 1 },
  { id: "ten", emoji: "🔟", title: "Ten done", desc: "Finish 10 tasks", test: (s) => s.tasksDone >= 10 },
  { id: "fifty", emoji: "💪", title: "Fifty strong", desc: "Finish 50 tasks", test: (s) => s.tasksDone >= 50 },
  { id: "hundred", emoji: "💯", title: "Century", desc: "Finish 100 tasks", test: (s) => s.tasksDone >= 100 },
  { id: "streak3", emoji: "🔥", title: "On fire", desc: "3 perfect days in a row", test: (s) => s.bestStreak >= 3 },
  { id: "streak7", emoji: "🗓️", title: "Perfect week", desc: "7 perfect days in a row", test: (s) => s.bestStreak >= 7 },
  { id: "streak30", emoji: "🏆", title: "Unstoppable", desc: "30 perfect days in a row", test: (s) => s.bestStreak >= 30 },
  { id: "level3", emoji: "⭐", title: "Rising star", desc: "Reach level 3", test: (s) => s.level >= 3 },
  { id: "level5", emoji: "🌟", title: "Super star", desc: "Reach level 5", test: (s) => s.level >= 5 },
  { id: "level10", emoji: "👑", title: "Master", desc: "Reach level 10", test: (s) => s.level >= 10 },
  { id: "reward1", emoji: "🎁", title: "Treat yourself", desc: "Redeem your first reward", test: (s) => s.rewardsRedeemed >= 1 },
];
export function memberStats(bank, redemptions, memberId) {
  const b = { ...emptyBank(), ...(bank[memberId] || {}) };
  return {
    tasksDone: b.tasksDone,
    bestStreak: b.bestStreak,
    level: levelInfo(b.earned).level,
    rewardsRedeemed: redemptions.filter((r) => r.memberId === memberId && r.status === "approved").length,
  };
}
export function badgesEarned(stats) {
  return BADGES.filter((b) => b.test(stats)).map((b) => b.id);
}

// ---- family goal ----
// goal: { title, emoji, target, baseline }  — baseline = family's total earned when the goal was set.
export function familyEarned(bank) {
  return Object.values(bank).reduce((t, b) => t + ((b && b.earned) || 0), 0);
}
export function newFamilyGoal(bank, title, emoji, target) {
  return { title, emoji, target: Math.max(1, Math.round(target)), baseline: familyEarned(bank), setAt: null };
}
export function familyGoalProgress(goal, bank) {
  if (!goal) return null;
  const current = Math.max(0, familyEarned(bank) - (goal.baseline || 0));
  return { current: Math.min(current, goal.target), target: goal.target, pct: Math.min(1, current / goal.target), done: current >= goal.target };
}
