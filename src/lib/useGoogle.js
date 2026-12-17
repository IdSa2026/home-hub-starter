// Home Hub — src/lib/useGoogle.js
// Google Calendar from the app's side: the connected accounts (no tokens — those stay on the server),
// connecting, choosing calendars, syncing now, and sending event changes to Google.
// Only online; the folder copy has no Google sign-in.
import { useCallback, useEffect, useState } from "react";

async function api(path, init = {}) {
  const res = await fetch(path, { cache: "no-store", ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) } });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) { const e = new Error((data && data.message) || `Request failed (${res.status})`); e.status = res.status; e.code = data && data.error; throw e; }
  return data;
}

export function useGoogle(online) {
  const [status, setStatus] = useState(null); // { configured, accounts, family } | { error }
  const refresh = useCallback(() => {
    if (!online) return Promise.resolve(null);
    return api("/api/google").then((s) => { setStatus(s); return s; }).catch(() => { setStatus({ error: true, accounts: [] }); return null; });
  }, [online]);
  useEffect(() => { refresh(); }, [refresh]);

  const connect = async (memberId) => { const { url } = await api("/api/google/connect", { method: "POST", body: JSON.stringify({ memberId }) }); location.href = url; };
  const choose = async (id, patch) => setStatus(await api(`/api/google/accounts/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(patch) }));
  const disconnect = async (id) => setStatus(await api(`/api/google/accounts/${encodeURIComponent(id)}`, { method: "DELETE" }));
  const syncNow = async () => { const r = await api("/api/google/sync", { method: "POST" }); setStatus(r); return r; };
  // op: "create" (with target { acc, cal }), "update" or "delete" → { events } as Home Hub events
  const eventOp = (op, event, target) => api("/api/google/events", { method: "POST", body: JSON.stringify({ op, event, target }) });

  const ready = !!(online && status && status.configured && !status.error);
  return { online, status, ready, accounts: (status && status.accounts) || [], family: (status && status.family) || null, refresh, connect, choose, disconnect, syncNow, eventOp };
}

// The calendar's name for an event's `google` note ("Nathan · Family").
export function googleCalName(google, accounts) {
  const a = (accounts || []).find((x) => x.id === google.acc);
  const c = a && a.calendars.find((x) => x.id === google.cal);
  return c ? c.name : "Google";
}

export const GOOGLE_REASONS = {
  declined: "Google Calendar access wasn't allowed — try Connect again and choose Allow",
  google_state: "That Google sign-in took too long — try Connect again",
  google_token: "Google sign-in didn't work — try Connect again",
  google_no_refresh: "Google didn't allow ongoing access — try Connect again and tick every box",
  google_unreachable: "Couldn't reach Google — check the internet and try again",
};

// Calendar links (published .ics addresses, e.g. a work Outlook calendar). Parents add them; the address
// stays on the server — devices only get its host.
export function useFeeds(online) {
  const [feeds, setFeeds] = useState(null);
  const refresh = useCallback(() => (online ? api("/api/feeds").then((r) => { setFeeds(r.feeds); return r; }).catch(() => setFeeds([])) : Promise.resolve(null)), [online]);
  useEffect(() => { refresh(); }, [refresh]);
  const add = async (feed) => { const r = await api("/api/feeds", { method: "POST", body: JSON.stringify({ ...feed, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }) }); setFeeds(r.feeds); };
  const change = async (id, patch) => { const r = await api(`/api/feeds/${id}`, { method: "PUT", body: JSON.stringify(patch) }); setFeeds(r.feeds); };
  const remove = async (id) => { const r = await api(`/api/feeds/${id}`, { method: "DELETE" }); setFeeds(r.feeds); };
  const syncNow = async () => { const r = await api("/api/feeds/sync", { method: "POST" }); setFeeds(r.feeds); };
  return { online, feeds: feeds || [], loaded: feeds !== null, refresh, add, change, remove, syncNow };
}

export const FEED_ERRORS = {
  feed_unreachable: "Couldn't reach the link — check it's still published",
  feed_denied: "The link asks for a sign-in — publish it again as a public (ICS) link",
  feed_missing: "The link doesn't exist any more — publish again and paste the new one",
  feed_not_calendar: "The link isn't a calendar file — use the ICS link",
  feed_too_big: "The calendar is too big to read",
};
