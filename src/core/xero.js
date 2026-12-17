// Home Hub — src/core/xero.js
// Pure logic — no React, no browser APIs. Imported directly by tests/regression.test.mjs.
//
// Business dashboard maths: money owed to you (sales invoices) and bills to pay.
// Input can be Xero Accounting API invoices (Type ACCREC = sales, ACCPAY = bills) — so when
// Home Hub goes online (v2.0) the live feed drops straight in — or the simpler normalised shape:
//   { id, number, contact, due: "YYYY-MM-DD", total, amountDue }
import { addDaysKey } from "./dates.js";

// Xero dates come as "/Date(1764547200000+0000)/" or "2026-12-01T00:00:00". → "YYYY-MM-DD" (UTC date).
export function xeroDateKey(v) {
  if (!v) return null;
  const s = String(v);
  const ms = s.match(/\/Date\((-?\d+)([+-]\d{4})?\)\//);
  if (ms) return new Date(Number(ms[1])).toISOString().slice(0, 10);
  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : null;
}

const OPEN_STATUSES = ["AUTHORISED", "SUBMITTED"];
// Split Xero API invoices into open sales invoices and open bills, in the normalised shape.
export function fromXeroInvoices(xeroInvoices) {
  const receivables = [], payables = [];
  for (const x of xeroInvoices || []) {
    const amountDue = Number(x.AmountDue) || 0;
    if (!OPEN_STATUSES.includes(x.Status) || amountDue <= 0) continue;
    const row = {
      id: x.InvoiceID,
      number: x.InvoiceNumber || x.Reference || "",
      contact: (x.Contact && x.Contact.Name) || "Unknown",
      due: xeroDateKey(x.DueDateString || x.DueDate) || xeroDateKey(x.DateString || x.Date),
      total: Number(x.Total) || amountDue,
      amountDue,
    };
    if (x.Type === "ACCREC") receivables.push(row);
    else if (x.Type === "ACCPAY") payables.push(row);
  }
  return { receivables, payables };
}

// Whole days from a to b (positive when b is later).
export function daysBetween(aKey, bKey) {
  const [ay, am, ad] = aKey.split("-").map(Number), [by, bm, bd] = bKey.split("-").map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}
const cents = (n) => Math.round(n * 100) / 100;

// Money owed to you, with ageing: not yet due, 1–30, 31–60 and 60+ days overdue.
export function summariseReceivables(invoices, todayKey) {
  const buckets = { current: 0, d1_30: 0, d31_60: 0, d60plus: 0 };
  let total = 0, overdue = 0, overdueCount = 0;
  const list = invoices.map((inv) => {
    const daysOverdue = inv.due ? daysBetween(inv.due, todayKey) : 0;
    total += inv.amountDue;
    if (daysOverdue > 0) { overdue += inv.amountDue; overdueCount++; }
    if (daysOverdue <= 0) buckets.current += inv.amountDue;
    else if (daysOverdue <= 30) buckets.d1_30 += inv.amountDue;
    else if (daysOverdue <= 60) buckets.d31_60 += inv.amountDue;
    else buckets.d60plus += inv.amountDue;
    return { ...inv, daysOverdue };
  }).sort((a, b) => b.daysOverdue - a.daysOverdue || b.amountDue - a.amountDue);
  for (const k of Object.keys(buckets)) buckets[k] = cents(buckets[k]);
  return { total: cents(total), overdue: cents(overdue), count: list.length, overdueCount, buckets, list };
}

// Bills to pay: overdue, due in the next 7 days, and later — soonest first.
export function summarisePayables(bills, todayKey) {
  const weekEnd = addDaysKey(todayKey, 7);
  let total = 0, overdue = 0, thisWeek = 0, later = 0, overdueCount = 0, thisWeekCount = 0;
  const list = bills.map((b) => {
    const daysUntil = b.due ? daysBetween(todayKey, b.due) : 0;
    total += b.amountDue;
    if (daysUntil < 0) { overdue += b.amountDue; overdueCount++; }
    else if (b.due <= weekEnd) { thisWeek += b.amountDue; thisWeekCount++; }
    else later += b.amountDue;
    return { ...b, daysUntil };
  }).sort((a, b) => a.daysUntil - b.daysUntil || b.amountDue - a.amountDue);
  return { total: cents(total), overdue: cents(overdue), thisWeek: cents(thisWeek), later: cents(later), count: list.length, overdueCount, thisWeekCount, list };
}

export function formatMoney(n, opts = {}) {
  const v = Number(n) || 0;
  // Headline totals drop cents from $10,000 up; opts.cents forces cents (list rows), opts.whole forces none.
  const whole = !opts.cents && (opts.whole || Math.abs(v) >= 10000);
  return "$" + v.toLocaleString("en-AU", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

export function dueLabel(days) {
  if (days === 0) return "Due today";
  if (days > 0) return days === 1 ? "Due tomorrow" : `Due in ${days} days`;
  return days === -1 ? "1 day overdue" : `${-days} days overdue`;
}
