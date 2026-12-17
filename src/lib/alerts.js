// Home Hub — src/lib/alerts.js
// Alerts on this phone/tablet (Web Push). Only online: the folder copy can't receive pushes.
// iPhone/iPad: Home Hub must first be added to the Home Screen (Share → Add to Home Screen) and opened from there.

export const alertsSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && /^https?:$/.test(location.protocol);

export const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent || "");
export const isStandalone = () =>
  typeof window !== "undefined" && ((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true);

export async function registerWorker() {
  if (!alertsSupported()) return null;
  try { return await navigator.serviceWorker.register("/sw.js"); } catch { return null; }
}

const b64ToBytes = (s) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Couldn't reach Home Hub");
  return r.json();
}

async function currentSub() {
  const reg = await registerWorker();
  return reg ? reg.pushManager.getSubscription() : null;
}

// → topics this device receives ([] when off)
export async function alertStatus() {
  if (!alertsSupported()) return [];
  const sub = await currentSub();
  if (!sub) return [];
  return (await post("/api/push/status", { endpoint: sub.endpoint })).topics;
}

export async function setAlerts(topics) {
  if (!alertsSupported()) throw new Error("This browser can't receive alerts");
  if (isIOS() && !isStandalone()) throw new Error("On iPhone, first add Home Hub to the Home Screen (Share → Add to Home Screen), open it from there, then turn alerts on");
  const reg = await registerWorker();
  if (!reg) throw new Error("This browser can't receive alerts");
  let sub = await reg.pushManager.getSubscription();
  if (!topics.length) {
    if (sub) { await post("/api/push/subscribe", { subscription: sub.toJSON(), topics: [] }); await sub.unsubscribe(); }
    return [];
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Alerts are blocked for Home Hub in this browser's settings");
  if (!sub) {
    const { publicKey } = await (await fetch("/api/push/key", { cache: "no-store" })).json();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
  }
  return (await post("/api/push/subscribe", { subscription: sub.toJSON(), topics })).topics;
}

export async function testAlert() {
  const sub = await currentSub();
  if (!sub) throw new Error("Alerts aren't on for this device");
  await post("/api/push/test", { endpoint: sub.endpoint });
}
