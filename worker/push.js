// Home Hub — worker/push.js
// Phone and tablet alerts (Web Push), sent straight from the backend — no extra service or account.
//   • Each device that turns alerts on gives us a "subscription" (an address at Google/Apple/Mozilla's
//     push service plus two keys). We encrypt every message for that device (RFC 8291, aes128gcm)
//     so the push service can't read it, and sign who we are (VAPID, RFC 8292).
//   • Our VAPID key pair is made automatically the first time and kept in the database
//     (or set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY yourself).
import { b64urlToBytes, bytesToB64url } from "./auth.js";
import { getKv, pushSubsFor, putKv, removePushSub } from "./db.js";

const enc = new TextEncoder();
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};

// Only real push services (and localhost in the local test set-up) — never an arbitrary address.
const PUSH_HOSTS = [/\.googleapis\.com$/, /\.push\.apple\.com$/, /\.mozilla\.com$/, /\.mozaws\.net$/, /\.notify\.windows\.com$/];
export function isPushEndpoint(endpoint, allowLocal = false) {
  let u;
  try { u = new URL(endpoint); } catch { return false; }
  if (allowLocal && u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1")) return true;
  return u.protocol === "https:" && PUSH_HOSTS.some((re) => re.test(u.hostname));
}
export function validSubscription(sub, allowLocal = false) {
  if (!sub || typeof sub !== "object" || !sub.keys) return false;
  if (!isPushEndpoint(sub.endpoint, allowLocal)) return false;
  try {
    return b64urlToBytes(sub.keys.p256dh).length === 65 && b64urlToBytes(sub.keys.auth).length === 16;
  } catch { return false; }
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}

// RFC 8291 + RFC 8188 (one record). `fixed` lets tests supply the server key pair and salt.
export async function encryptPayload(sub, plaintext, fixed = {}) {
  const uaPublic = b64urlToBytes(sub.keys.p256dh);
  const authSecret = b64urlToBytes(sub.keys.auth);
  const asKeys = fixed.keyPair || await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", asKeys.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = fixed.salt || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const data = typeof plaintext === "string" ? enc.encode(plaintext) : plaintext;
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(data, new Uint8Array([2]))));
  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

// ---- VAPID: who is sending ----
export async function getVapid(env, db) {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    return { publicKey: env.VAPID_PUBLIC_KEY, privateJwk: JSON.parse(env.VAPID_PRIVATE_KEY) };
  }
  const saved = await getKv(db, "vapid");
  if (saved) return saved.value;
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const v = {
    publicKey: bytesToB64url(await crypto.subtle.exportKey("raw", kp.publicKey)),
    privateJwk: await crypto.subtle.exportKey("jwk", kp.privateKey),
  };
  await putKv(db, "vapid", v);
  return v;
}

export async function vapidHeader(vapid, endpoint, subject, nowSec = Math.floor(Date.now() / 1000)) {
  const head = bytesToB64url(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = bytesToB64url(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: nowSec + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey("jwk", vapid.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + claims));
  return `vapid t=${head}.${claims}.${bytesToB64url(sig)}, k=${vapid.publicKey}`;
}

// message: { title, body, tag?, url? } → { status } (404/410 means the device unsubscribed)
export async function sendPush(env, db, sub, message, subject) {
  const vapid = await getVapid(env, db);
  const body = await encryptPayload(sub, JSON.stringify(message));
  const res = await fetch(sub.endpoint, {
    method: "POST",
    headers: {
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
      TTL: "86400", Urgency: "high",
      Authorization: await vapidHeader(vapid, sub.endpoint, subject),
    },
    body,
  });
  if (res.status === 404 || res.status === 410) await removePushSub(db, sub.endpoint);
  return { status: res.status };
}

export async function sendToTopic(env, db, topic, message) {
  const subject = env.OWNER_EMAIL ? `mailto:${env.OWNER_EMAIL}` : "mailto:homehub@example.com";
  const subs = await pushSubsFor(db, topic);
  const results = await Promise.allSettled(subs.map((s) => sendPush(env, db, s, message, subject)));
  return { sent: results.filter((r) => r.status === "fulfilled" && r.value.status < 300).length, total: subs.length };
}
