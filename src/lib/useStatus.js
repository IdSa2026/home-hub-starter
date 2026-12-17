// Home Hub — src/lib/useStatus.js
// v1.30.0 — the backend's status of every connection (checked every 10 minutes while online), and
// the automatic backups (list, back up now, download, restore with the parent PIN).
import { useCallback, useEffect, useState } from "react";
import { homeWarning, statusLines } from "../core/status.js";

export async function call(path, init = {}) {
  const res = await fetch(path, { cache: "no-store", ...init, headers: { ...(init.body ? { "content-type": "application/json" } : {}), ...(init.headers || {}) } });
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) { const e = new Error((data && data.message) || (data && data.error === "wrong_pin" ? "That PIN isn't right" : data && data.error === "too_many_attempts" ? "Too many tries — wait 5 minutes" : `Request failed (${res.status})`)); e.code = data && data.error; throw e; }
  return data;
}

export const backupsApi = {
  list: () => call("/api/backups"),
  now: () => call("/api/backups", { method: "POST" }),
  downloadUrl: (key) => `/api/backups/${encodeURIComponent(key)}`,
  restore: async (key, pin) => {
    const { token } = await call("/api/parent/verify", { method: "POST", body: JSON.stringify({ pin }) });
    return call(`/api/backups/${encodeURIComponent(key)}/restore`, { method: "POST", headers: { "X-Parent-Token": token } });
  },
};

export function useStatus(online) {
  const [facts, setFacts] = useState(null);
  const refresh = useCallback(() => (online ? call("/api/status").then(setFacts).catch(() => {}) : Promise.resolve()), [online]);
  useEffect(() => {
    if (!online) return undefined;
    refresh();
    const t = setInterval(refresh, 10 * 60_000);
    return () => clearInterval(t);
  }, [online, refresh]);
  const lines = facts ? statusLines({ ...facts, now: Date.now() }) : null;
  return { facts, lines, warning: lines ? homeWarning(lines) : null, refresh };
}
