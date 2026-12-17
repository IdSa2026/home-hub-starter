// Home Hub — worker/xero.js
// Xero, read-only, for the parents' Business page (1.33.0).
//   • A parent taps "Connect Xero" on the Business page, signs in to Xero and picks the organisation.
//     Xero sends them back to /api/xero/callback; the sign-in tokens stay here on the server (kv "xero:conn"),
//     never on a device.
//   • Home Hub asks only to READ invoices and bills (scope accounting.invoices.read). It can't change anything.
//   • The 5-minute job refreshes the figures every 30 minutes (kv "xero:data"), which also keeps the sign-in
//     alive (Xero's sign-in runs out after 60 days unused). Opening the Business page refreshes them if older.
// Needs XERO_CLIENT_ID (var) and XERO_CLIENT_SECRET (secret) from Xero's developer site (DEPLOY.md, Xero step).
import { fromXeroInvoices } from "../src/core/xero.js";
import { checkSigned, makeSigned } from "./auth.js";
import { getKv, putKv } from "./db.js";

const AUTH_URL = (env) => env.XERO_AUTH_URL || "https://login.xero.com/identity/connect/authorize";
const TOKEN_URL = (env) => env.XERO_TOKEN_URL || "https://identity.xero.com/connect/token";
const REVOKE_URL = (env) => env.XERO_REVOKE_URL || "https://identity.xero.com/connect/revocation";
const API = (env) => (env.XERO_API_BASE || "https://api.xero.com").replace(/\/$/, "");
// Xero's newer "granular" permissions (all apps made since March 2026): read invoices and bills, and stay
// signed in. Nothing that can change, send or pay.
export const XERO_SCOPES = ["offline_access", "accounting.invoices.read"];
const CONN = "xero:conn", DATA = "xero:data";
export const XERO_SYNC_EVERY_MS = 30 * 60_000;
const PAGE_SIZE = 500, MAX_PAGES = 10;

export const xeroConfigured = (env) => !!(env.XERO_CLIENT_ID && env.XERO_CLIENT_SECRET);
export class XeroError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const redirectUri = (env, url) => env.XERO_REDIRECT_URI || `${url.origin}/api/xero/callback`;
const load = async (db) => { const r = await getKv(db, CONN); return (r && r.value) || null; };
const save = (db, conn) => putKv(db, CONN, conn);
const basic = (env) => "Basic " + btoa(`${env.XERO_CLIENT_ID}:${env.XERO_CLIENT_SECRET}`);

// What devices see: no tokens, ever.
export async function xeroStatus(env, db) {
  const c = await load(db);
  return {
    configured: xeroConfigured(env), connected: !!(c && c.refresh),
    organisation: (c && c.tenantName) || null, connectedBy: (c && c.connectedBy) || null,
    lastSync: (c && c.lastSync) || null, error: (c && c.error) || null,
  };
}

// ---- signing in ----
export async function xeroConnectUrl(env, url, email) {
  const q = new URLSearchParams({
    response_type: "code", client_id: env.XERO_CLIENT_ID, redirect_uri: redirectUri(env, url),
    scope: XERO_SCOPES.join(" "), state: await makeSigned(env.SESSION_SECRET, "xero", email, 15 * 60_000),
  });
  return `${AUTH_URL(env)}?${q}`;
}

async function tokenRequest(env, params) {
  let res;
  try {
    res = await fetch(TOKEN_URL(env), { method: "POST", headers: { authorization: basic(env), "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params).toString() });
  } catch { throw new XeroError("xero_unreachable", "Couldn't reach Xero"); }
  const t = await res.json().catch(() => ({}));
  if (!res.ok || !t.access_token) {
    if (t.error === "invalid_grant") throw new XeroError("xero_expired", "The Xero sign-in has run out — tap Connect Xero again");
    if (t.error === "invalid_client" || res.status === 401) throw new XeroError("xero_client", "Xero didn't accept Home Hub's app details — check the Xero client ID and secret (DEPLOY.md)");
    throw new XeroError("xero_token", `Xero sign-in failed (${t.error || res.status})`);
  }
  return t;
}

export async function xeroCallback(env, db, url, person) {
  const code = url.searchParams.get("code"), state = String(url.searchParams.get("state") || "");
  if (!code || !(await checkSigned(env.SESSION_SECRET, "xero", state, person.email))) {
    throw new XeroError("xero_state", "That Xero sign-in link has expired — tap Connect Xero again");
  }
  const t = await tokenRequest(env, { grant_type: "authorization_code", code, redirect_uri: redirectUri(env, url) });
  if (!t.refresh_token) throw new XeroError("xero_no_refresh", "Xero didn't allow ongoing access — try Connect Xero again");
  // Which organisation: the one just approved (Xero lists the newest connection; we take the first organisation).
  let tenants = [];
  try {
    const res = await fetch(`${API(env)}/connections`, { headers: { authorization: `Bearer ${t.access_token}`, accept: "application/json" } });
    tenants = res.ok ? await res.json() : [];
  } catch { throw new XeroError("xero_unreachable", "Couldn't reach Xero"); }
  const orgs = (Array.isArray(tenants) ? tenants : []).filter((x) => x && x.tenantId && (!x.tenantType || x.tenantType === "ORGANISATION"));
  orgs.sort((a, b) => String(b.createdDateUtc || "").localeCompare(String(a.createdDateUtc || "")));
  const org = orgs[0];
  if (!org) throw new XeroError("xero_no_org", "No Xero organisation was chosen — try Connect Xero again and pick your business");
  const conn = {
    tenantId: org.tenantId, tenantName: org.tenantName || "Your business", connectionId: org.id || null,
    refresh: t.refresh_token, access: t.access_token, expiresAt: Date.now() + (Number(t.expires_in) || 1800) * 1000,
    connectedBy: person.email, connectedAt: Date.now(), lastSync: null, error: null,
  };
  await save(db, conn);
  try { await xeroSync(env, db); } catch { /* shows as an error on the Business page; Refresh retries */ }
  return conn;
}

// A current access token. Xero gives a NEW refresh token each time — it must be saved straight away.
async function freshAccess(env, db, force = false) {
  const c = await load(db);
  if (!c || !c.refresh) throw new XeroError("xero_not_connected", "Xero isn't connected");
  if (!force && c.access && c.expiresAt - Date.now() > 2 * 60_000) return c;
  try {
    const t = await tokenRequest(env, { grant_type: "refresh_token", refresh_token: c.refresh });
    c.access = t.access_token; c.expiresAt = Date.now() + (Number(t.expires_in) || 1800) * 1000;
    if (t.refresh_token) c.refresh = t.refresh_token;
    c.error = null;
  } catch (e) {
    c.error = e.code === "xero_expired" ? "expired" : e.code === "xero_client" ? "client" : "token";
    await save(db, c);
    throw e;
  }
  await save(db, c);
  return c;
}

async function xFetch(env, db, path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = await freshAccess(env, db, attempt === 1);
    let res;
    try {
      res = await fetch(`${API(env)}${path}`, { headers: { authorization: `Bearer ${c.access}`, "xero-tenant-id": c.tenantId, accept: "application/json" } });
    } catch { throw new XeroError("xero_unreachable", "Couldn't reach Xero"); }
    if (res.status === 401 && attempt === 0) continue;
    if (res.status === 403) throw new XeroError("xero_forbidden", "Xero said no — the connection may have been removed in Xero. Connect Xero again.");
    if (res.status === 429) throw new XeroError("xero_busy", "Xero asked us to slow down — the figures will refresh shortly");
    if (!res.ok) throw new XeroError("xero_error", `Xero answered ${res.status}`);
    return res.json();
  }
  throw new XeroError("xero_expired", "The Xero sign-in has run out — tap Connect Xero again");
}

// Fetch every open sales invoice and bill (summaries only, no line items — quick and light).
export async function xeroSync(env, db) {
  const all = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const size = Number(env.XERO_PAGE_SIZE) || PAGE_SIZE;   // smaller only in tests
    const data = await xFetch(env, db, `/api.xro/2.0/Invoices?Statuses=AUTHORISED,SUBMITTED&summaryOnly=true&pageSize=${size}&page=${page}`);
    const list = (data && data.Invoices) || [];
    all.push(...list);
    if (list.length < size) break;
  }
  const c = await load(db);
  const { receivables, payables } = fromXeroInvoices(all);
  const out = { source: "live", organisation: c.tenantName, asOf: Date.now(), receivables, payables };
  await putKv(db, DATA, out);
  c.lastSync = out.asOf; c.error = null;
  await save(db, c);
  return out;
}

// The Business page: the latest figures, refreshed first if they're old (or asked for).
export async function xeroBusiness(env, db, refresh = false) {
  const st = await xeroStatus(env, db);
  if (!st.connected) return { connected: false, configured: st.configured };
  const cached = await getKv(db, DATA);
  let data = cached && cached.value, error = null, errorCode = null;
  if (refresh || !data || Date.now() - (data.asOf || 0) > XERO_SYNC_EVERY_MS) {
    try { data = await xeroSync(env, db); }
    catch (e) {
      error = e.message; errorCode = e.code || "error";
      if (!data) return { connected: true, configured: st.configured, organisation: st.organisation, error, errorCode };
    }
  }
  return { connected: true, configured: st.configured, ...data, ...(error ? { error, errorCode, stale: true } : {}) };
}

// From the 5-minute job: refresh every 30 minutes (keeps the sign-in alive too). Not if it needs reconnecting.
export async function xeroCron(env, db) {
  if (!xeroConfigured(env)) return { configured: false };
  const c = await load(db);
  if (!c || !c.refresh) return { configured: true, connected: false };
  if (c.error === "expired" || c.error === "client") return { configured: true, connected: true, skipped: c.error };
  if (c.lastSync && Date.now() - c.lastSync < XERO_SYNC_EVERY_MS) return { configured: true, connected: true, fresh: true };
  try { const d = await xeroSync(env, db); return { configured: true, connected: true, synced: d.receivables.length + d.payables.length }; }
  catch (e) {
    const now = await load(db);
    if (now && !now.error) { now.error = e.code || "error"; await save(db, now); }
    return { configured: true, connected: true, error: e.code || String(e) };
  }
}

// Disconnect: tell Xero (best effort) and forget the tokens and figures here.
export async function xeroDisconnect(env, db) {
  const c = await load(db);
  if (c && c.refresh) {
    try { await fetch(REVOKE_URL(env), { method: "POST", headers: { authorization: basic(env), "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: c.refresh }).toString() }); } catch { /* best effort */ }
  }
  await putKv(db, CONN, null);
  await putKv(db, DATA, null);
  return xeroStatus(env, db);
}
