// Home Hub — worker/auth.js
// Who is calling?
//  • Online: Cloudflare Access sits in front of Home Hub and only lets in the family's email
//    addresses (one-time code by email). With Access switched on for the Worker itself (the Worker's
//    "Access" tab, the recommended set-up), Cloudflare tells us the signed-in email via ctx.access.
//    Fallback for an Access app set up by web address instead: verify the signed token (JWT) in the
//    Cf-Access-Jwt-Assertion header — signature, issuer, audience and expiry (needs ACCESS_TEAM_DOMAIN + ACCESS_AUD).
//  • Local testing only: when DEV_AUTH_EMAIL is set AND the request is to localhost, the caller's email
//    comes from the X-Dev-Email header (or DEV_AUTH_EMAIL). Never configured in production.
//  • Parent token: a short-lived signed token proving the parent PIN was entered (for business data).

import { getKv } from "./db.js";

const enc = new TextEncoder();
const b64urlToBytes = (s) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const bytesToB64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jsonPart = (s) => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

// Verify an RS256 JWT. getKeys() returns an array of public JWKs (with kid).
export async function verifyAccessJwt(token, { audience, issuer, getKeys, nowSec = Math.floor(Date.now() / 1000) }) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new Error("malformed token");
  const header = jsonPart(parts[0]), payload = jsonPart(parts[1]);
  if (header.alg !== "RS256") throw new Error("unexpected algorithm");
  const keys = await getKeys();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("unknown signing key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!ok) throw new Error("bad signature");
  const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audience || !auds.includes(audience)) throw new Error("wrong audience");
  if (issuer && payload.iss !== issuer) throw new Error("wrong issuer");
  if (typeof payload.exp !== "number" || payload.exp < nowSec) throw new Error("expired");
  if (payload.nbf && payload.nbf > nowSec + 60) throw new Error("not yet valid");
  if (!payload.email) throw new Error("no email in token");
  return { email: String(payload.email).toLowerCase() };
}

let certCache = { at: 0, keys: null };
async function accessKeys(teamDomain) {
  if (certCache.keys && Date.now() - certCache.at < 3600_000) return certCache.keys;
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("couldn't fetch Access keys");
  const { keys } = await res.json();
  certCache = { at: Date.now(), keys };
  return keys;
}

export async function identify(request, env, ctx) {
  const url = new URL(request.url);
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (env.DEV_AUTH_EMAIL && local) {
    return { email: (request.headers.get("X-Dev-Email") || env.DEV_AUTH_EMAIL).toLowerCase(), dev: true };
  }
  if (ctx && ctx.access && typeof ctx.access.getIdentity === "function") {
    try {
      const id = await ctx.access.getIdentity();
      if (id && typeof id.email === "string" && id.email.includes("@")) return { email: id.email.trim().toLowerCase() };
    } catch { /* fall through to the token check */ }
  }
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  try {
    return await verifyAccessJwt(token, {
      audience: env.ACCESS_AUD,
      issuer: `https://${env.ACCESS_TEAM_DOMAIN}`,
      getKeys: () => accessKeys(env.ACCESS_TEAM_DOMAIN),
    });
  } catch {
    return null;
  }
}

// ---- parent token (HMAC-signed, 5 minutes) ----
async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
// Signed, short-lived tokens. Each has a purpose, so one kind can never be used as another
// (e.g. the Hue sign-in "state" can't unlock business figures).
export async function makeSigned(secret, purpose, email, ttlMs, nowMs = Date.now()) {
  const body = bytesToB64url(enc.encode(JSON.stringify({ purpose, email, exp: nowMs + ttlMs })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body));
  return body + "." + bytesToB64url(sig);
}
export async function checkSigned(secret, purpose, token, email, nowMs = Date.now()) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig || !secret) return false;
  let ok = false;
  try { ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), b64urlToBytes(sig), enc.encode(body)); } catch { return false; }
  if (!ok) return false;
  const p = jsonPart(body);
  return !!p && p.purpose === purpose && p.email === email && p.exp > nowMs;
}
export const makeParentToken = (secret, email, nowMs = Date.now()) => makeSigned(secret, "parent", email, 5 * 60_000, nowMs);
export const checkParentToken = (secret, token, email, nowMs = Date.now()) => checkSigned(secret, "parent", token, email, nowMs);
export { b64urlToBytes, bytesToB64url };

// The secret that signs parent tokens and sign-in links. A SESSION_SECRET set in Cloudflare wins; otherwise
// (a new household set up with the Deploy button) one is made the first time and kept in the database. (1.38.0)
let madeSecret = null;
export async function sessionSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (madeSecret) return madeSecret;
  const got = await getKv(env.DB, "secret:session");
  if (got && typeof got.value === "string" && got.value.length >= 32) return (madeSecret = got.value);
  const fresh = bytesToB64url(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.prepare("INSERT OR IGNORE INTO kv (key, value, updated_at) VALUES (?, ?, ?)").bind("secret:session", JSON.stringify(fresh), Date.now()).run();
  const kept = await getKv(env.DB, "secret:session"); // whichever was saved first, if two requests raced
  return (madeSecret = kept.value);
}
