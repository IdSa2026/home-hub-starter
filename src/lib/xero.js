// Home Hub — src/lib/xero.js
// Where the business dashboard's numbers come from.
//
// Live (1.33.0): the Home Hub backend reads the Xero Accounting API (Invoices, Type ACCREC + ACCPAY, read-only)
// and core/xero.fromXeroInvoices turns it into the shape below — so the screen and the maths are the same.
// Until Xero is connected (or offline): clearly-labelled SAMPLE figures, dated relative to today.
import { addDaysKey } from "../core/dates.js";

import { call } from "./useStatus.js";

export const XERO_SOURCE = "sample"; // what's shown until Xero is connected

// 1.33.0: when Home Hub is online the figures come from the backend's read-only Xero connection.
// The server wants its own proof of the parent PIN (a 5-minute token) before it hands them over.
// → live data, or the sample figures plus { xero: { configured, connected:false } } so the page can offer "Connect Xero".
export async function loadBusiness(todayKey, { online, pin, refresh = false } = {}) {
  if (!online || !pin) return { ...(await loadBusinessData(todayKey)), xero: { online: !!online } };
  const { token } = await call("/api/parent/verify", { method: "POST", body: JSON.stringify({ pin }) });
  const b = await call(`/api/business${refresh ? "?refresh=1" : ""}`, { headers: { "X-Parent-Token": token } });
  if (!b || !b.connected) return { ...(await loadBusinessData(todayKey)), xero: { online: true, configured: !!(b && b.configured), connected: false } };
  const needsConnect = ["xero_expired", "xero_forbidden", "xero_client"].includes(b.errorCode);   // only a new sign-in fixes these
  return { source: "live", organisation: b.organisation, asOf: b.asOf || null, receivables: b.receivables || [], payables: b.payables || [],
    error: b.error || null, stale: !!b.stale, needsConnect, xero: { online: true, configured: true, connected: true } };
}
export const xeroApi = {
  connect: async () => { const { url } = await call("/api/xero/connect", { method: "POST" }); location.assign(url); },
  disconnect: () => call("/api/xero", { method: "DELETE" }),
};

export async function loadBusinessData(todayKey) {
  const d = (n) => addDaysKey(todayKey, n);
  return {
    source: XERO_SOURCE,
    organisation: "Sample business",
    asOf: Date.now(),
    receivables: [
      { id: "s1", number: "INV-0412", contact: "Example Grid Services", due: d(-47), total: 6820, amountDue: 6820 },
      { id: "s2", number: "INV-0419", contact: "Example Solar Farm", due: d(-12), total: 14300, amountDue: 9300 },
      { id: "s3", number: "INV-0423", contact: "Sample Energy Co", due: d(-3), total: 2475, amountDue: 2475 },
      { id: "s4", number: "INV-0426", contact: "Example Solar Farm", due: d(6), total: 11880, amountDue: 11880 },
      { id: "s5", number: "INV-0427", contact: "Example Council", due: d(14), total: 1650, amountDue: 1650 },
      { id: "s6", number: "INV-0428", contact: "Sample Energy Co", due: d(28), total: 4400, amountDue: 4400 },
    ],
    payables: [
      { id: "b1", number: "Pilot day (sample)", contact: "Contractor A (sample)", due: d(-5), total: 880, amountDue: 880 },
      { id: "b2", number: "Spotter day (sample)", contact: "Contractor B (sample)", due: d(2), total: 520, amountDue: 520 },
      { id: "b3", number: "Fuel (sample)", contact: "Fuel card (sample)", due: d(4), total: 386.4, amountDue: 386.4 },
      { id: "b4", number: "Storage (sample)", contact: "Storage unit (sample)", due: d(11), total: 349, amountDue: 349 },
      { id: "b5", number: "Insurance (sample)", contact: "Insurer (sample)", due: d(23), total: 2140, amountDue: 2140 },
    ],
  };
}
