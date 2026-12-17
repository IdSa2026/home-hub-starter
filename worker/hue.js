// Home Hub — worker/hue.js
// Philips Hue through the Hue Remote API (works from anywhere, not just home Wi-Fi).
// One-time set-up by a parent (Settings → Smart home → Connect Philips Hue):
//   1. Home Hub sends them to Philips to sign in and allow access (OAuth).
//   2. Philips sends them back to /api/hue/callback with a code; we swap it for tokens,
//      then ask the bridge for an app key (remote "link button").
//   3. Tokens are kept on the server (kv "hue:auth") and refreshed before they expire.
// Needs HUE_CLIENT_ID (var) and HUE_CLIENT_SECRET (secret) from the Hue developer site (DEPLOY.md).
import { buildHome, hueCommand } from "../src/core/hue.js";
import { checkSigned, makeSigned } from "./auth.js";
import { deleteKv, getKv, putKv } from "./db.js";

const base = (env) => (env.HUE_API_BASE || "https://api.meethue.com").replace(/\/$/, "");
export const hueConfigured = (env) => !!(env.HUE_CLIENT_ID && env.HUE_CLIENT_SECRET);

class HueError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

export async function hueConnectUrl(env, email) {
  const state = await makeSigned(env.SESSION_SECRET, "hue", email, 15 * 60_000);
  const q = new URLSearchParams({ client_id: env.HUE_CLIENT_ID, response_type: "code", state });
  return `${base(env)}/v2/oauth2/authorize?${q}`;
}

async function tokenRequest(env, params) {
  const res = await fetch(`${base(env)}/v2/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", authorization: "Basic " + btoa(`${env.HUE_CLIENT_ID}:${env.HUE_CLIENT_SECRET}`) },
    body: new URLSearchParams(params).toString(),
  });
  if (!res.ok) throw new HueError("hue_token", `Philips Hue sign-in failed (${res.status})`);
  const t = await res.json();
  if (!t.access_token) throw new HueError("hue_token", "Philips Hue didn't return a sign-in token");
  return { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + (Number(t.expires_in) || 3600) * 1000 };
}

// Philips sends the parent back here after they allow Home Hub.
export async function hueCallback(env, db, email, url) {
  const code = url.searchParams.get("code"), state = url.searchParams.get("state");
  if (!code || !(await checkSigned(env.SESSION_SECRET, "hue", state, email))) throw new HueError("hue_state", "That Hue sign-in link has expired — try Connect again");
  const tokens = await tokenRequest(env, { grant_type: "authorization_code", code });
  const auth = { Authorization: `Bearer ${tokens.access}`, "content-type": "application/json" };
  // the remote "link button", then an app key for Home Hub
  await fetch(`${base(env)}/route/api/0/config`, { method: "PUT", headers: auth, body: JSON.stringify({ linkbutton: true }) });
  const reg = await fetch(`${base(env)}/route/api`, { method: "POST", headers: auth, body: JSON.stringify({ devicetype: "home_hub#homehub" }) });
  const r = await reg.json().catch(() => null);
  const appKey = Array.isArray(r) && r[0] && r[0].success && r[0].success.username;
  if (!appKey) throw new HueError("hue_link", "The Hue bridge didn't give Home Hub access — is the bridge online?");
  await putKv(db, "hue:auth", { ...tokens, appKey, connectedBy: email, connectedAt: Date.now() });
}

async function freshAuth(env, db, force = false) {
  const saved = await getKv(db, "hue:auth");
  if (!saved) return null;
  let a = saved.value;
  if (force || a.expiresAt - Date.now() < 10 * 60_000) {
    if (!a.refresh) throw new HueError("hue_expired", "The Hue sign-in has expired — connect again in Settings");
    try { a = { ...a, ...(await tokenRequest(env, { grant_type: "refresh_token", refresh_token: a.refresh })) }; }
    catch { throw new HueError("hue_expired", "The Hue sign-in has expired — connect again in Settings"); }
    await putKv(db, "hue:auth", a);
  }
  return a;
}

async function hueFetch(env, db, path, init = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const a = await freshAuth(env, db, attempt === 1);
    if (!a) throw new HueError("hue_not_connected", "Philips Hue isn't connected yet");
    let res;
    try {
      res = await fetch(`${base(env)}/route/clip/v2${path}`, {
        ...init,
        headers: { Authorization: `Bearer ${a.access}`, "hue-application-key": a.appKey, "content-type": "application/json", ...(init.headers || {}) },
      });
    } catch { throw new HueError("hue_unreachable", "Couldn't reach Philips Hue"); }
    if (res.status === 401 && attempt === 0) continue; // token went stale early: refresh once and retry
    if (res.status === 429) throw new HueError("hue_busy", "Philips Hue asked us to slow down — try again shortly");
    if (res.status === 503 || res.status === 502) throw new HueError("hue_bridge_offline", "The Hue bridge seems to be offline");
    if (!res.ok) throw new HueError("hue_error", `Philips Hue answered ${res.status}`);
    return res.json();
  }
  throw new HueError("hue_expired", "The Hue sign-in has expired — connect again in Settings");
}

export async function hueStatus(env, db) {
  const a = await getKv(db, "hue:auth");
  return { configured: hueConfigured(env), connected: !!a, connectedBy: a ? a.value.connectedBy : null };
}

export async function hueHome(env, db) {
  if (!(await getKv(db, "hue:auth"))) return { configured: hueConfigured(env), connected: false };
  try {
    const home = buildHome(await hueFetch(env, db, "/resource"));
    if (home.allGroupId) await putKv(db, "hue:allGroup", home.allGroupId);
    return { configured: true, connected: true, ok: true, home };
  } catch (e) {
    return { configured: true, connected: true, ok: false, error: e.code || "error", message: e.message };
  }
}

export async function hueSend(env, db, cmd) {
  let all = await getKv(db, "hue:allGroup");
  if (cmd && cmd.kind === "all-off" && !all) { await hueHome(env, db); all = await getKv(db, "hue:allGroup"); }
  const { path, body } = hueCommand(cmd, { allGroupId: all ? all.value : null }); // throws on anything not allowed
  await hueFetch(env, db, path, { method: "PUT", body: JSON.stringify(body) });
  return { ok: true };
}

export async function hueDisconnect(db) {
  await deleteKv(db, "hue:auth");
  await deleteKv(db, "hue:allGroup");
}
