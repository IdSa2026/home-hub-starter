// Home Hub — service worker (assets/sw.js → public/sw.js)
// 1. Alerts: shows a notification when Home Hub's backend sends one, and opens the right page when tapped.
// 2. Opening with no internet (1.31.0): the page and its icons are fetched fresh whenever there's a
//    connection (so updates still arrive straight away) and a copy is kept; with no connection the copy
//    opens instead. Photos are kept as they're seen (the screensaver works offline). The family's data
//    isn't cached here (photos and bird calls are) — the app keeps its own copy and syncs it when the connection is back.
const APP = "home-hub-app-v1", PHOTOS = "home-hub-photos-v1", MAX_PHOTOS = 400, BIRDS = "home-hub-birds-v1";
self.addEventListener("install", (e) => e.waitUntil((async () => {
  // Keep a copy of the page straight away (only a real page — never a sign-in page sent instead).
  try {
    const res = await fetch("/", { cache: "reload", credentials: "same-origin" });
    if (res.ok && !res.redirected && res.type === "basic") await (await caches.open(APP)).put("/", res);
  } catch { /* offline while installing: the next visit keeps it */ }
  await self.skipWaiting();
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (![APP, PHOTOS, BIRDS].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));

const sameOrigin = (url) => url.origin === self.location.origin;
const isAppFile = (url) => url.pathname === "/" || url.pathname === "/index.html" || /^\/(manifest\.webmanifest|icon-\d+\.png|apple-touch-icon\.png|privacy\.html)$/.test(url.pathname);

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (!sameOrigin(url)) return;
  // The page: fresh when online (and keep a copy), the copy when offline.
  if (req.mode === "navigate" || isAppFile(url)) {
    event.respondWith((async () => {
      const key = req.mode === "navigate" ? "/" : url.pathname;
      try {
        const res = await fetch(req);
        // Only a real page goes in the copy — not a sign-in page Cloudflare Access sends instead.
        if (res.ok && !res.redirected && res.type === "basic") { const c = await caches.open(APP); await c.put(key, res.clone()); }
        return res;
      } catch {
        const hit = await (await caches.open(APP)).match(key);
        return hit || new Response("<h1>Home Hub is offline</h1><p>Connect to the internet once to open it here.</p>", { status: 503, headers: { "content-type": "text/html" } });
      }
    })());
    return;
  }
  // The bird chime's recordings (1.37.0) never change either: kept once, so the chime works offline.
  if (/^\/api\/birds\/[a-z]+$/.test(url.pathname)) {
    event.respondWith((async () => {
      const c = await caches.open(BIRDS);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && /^audio\//.test(res.headers.get("content-type") || "")) await c.put(req, res.clone());
      return res;
    })());
    return;
  }
  // Photos never change once uploaded: the kept copy first.
  if (/^\/api\/photos\/[0-9a-f-]{36}$/.test(url.pathname)) {
    event.respondWith((async () => {
      const c = await caches.open(PHOTOS);
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) {
        await c.put(req, res.clone());
        const keys = await c.keys();
        for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS))) await c.delete(k);
      }
      return res;
    })());
  }
});

self.addEventListener("push", (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch { msg = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(msg.title || "Home Hub", {
    body: msg.body || "",
    tag: msg.tag || "home-hub",
    renotify: true,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: msg.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if ("focus" in w) { if ("navigate" in w) await w.navigate(url); return w.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
