// Home Hub — src/core/hue.js
// Philips Hue (CLIP API v2), shared by the app and the backend.
//   buildHome(resources)  — everything the bridge knows (GET /clip/v2/resource) → rooms with lights and scenes
//   hueCommand(cmd, home) — a tap in Home Hub → the one Hue request that does it
//   xyToHex               — a light's colour, for the little dot beside it

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isHueId = (id) => typeof id === "string" && UUID.test(id);

const ARCHETYPE_ICON = {
  living_room: "🛋", kitchen: "🍳", dining: "🍽", bedroom: "🛏", kids_bedroom: "🧸", bathroom: "🛁",
  nursery: "🍼", office: "💻", garage: "🚗", garden: "🌿", terrace: "🌿", balcony: "🌿", front_door: "🚪",
  hallway: "🚪", laundry_room: "🧺", gym: "🏋", lounge: "🛋", tv: "📺", home: "🏠",
};
export const roomIcon = (archetype) => ARCHETYPE_ICON[archetype] || "💡";

// CIE 1931 xy (+ brightness) → sRGB hex, for display only.
export function xyToHex(xy, brightness = 100) {
  if (!xy || typeof xy.x !== "number" || typeof xy.y !== "number" || xy.y <= 0) return null;
  const Y = 1, X = (Y / xy.y) * xy.x, Z = (Y / xy.y) * (1 - xy.x - xy.y);
  let r = X * 1.656492 - Y * 0.354851 - Z * 0.255038;
  let g = -X * 0.707196 + Y * 1.655397 + Z * 0.036152;
  let b = X * 0.051713 - Y * 0.121364 + Z * 1.01153;
  const gamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  [r, g, b] = [r, g, b].map((c) => Math.max(0, c));
  const max = Math.max(r, g, b, 1e-9);
  const k = Math.max(0.75, Math.min(1, 0.6 + brightness / 250)); // dim lights still show their colour
  const to = (c) => Math.round(Math.max(0, Math.min(1, gamma(c / max) * k)) * 255).toString(16).padStart(2, "0");
  return "#" + to(r) + to(g) + to(b);
}

export function buildHome(resources) {
  const list = Array.isArray(resources) ? resources : (resources && resources.data) || [];
  const byType = (t) => list.filter((r) => r && r.type === t);
  const byId = new Map(list.map((r) => [r.id, r]));
  const grouped = (rid) => { const g = byId.get(rid); return g && g.type === "grouped_light" ? g : null; };
  const reach = new Map(byType("zigbee_connectivity").map((z) => [z.owner && z.owner.rid, z.status !== "connectivity_issue" && z.status !== "disconnected"]));

  const lightOf = (l) => {
    const owner = l.owner && byId.get(l.owner.rid);
    const brightness = l.dimming ? Math.round(l.dimming.brightness) : null;
    return {
      id: l.id,
      name: (l.metadata && l.metadata.name) || (owner && owner.metadata && owner.metadata.name) || "Light",
      on: !!(l.on && l.on.on),
      brightness,
      dimmable: !!l.dimming,
      color: l.color && l.color.xy ? xyToHex(l.color.xy, brightness ?? 100) : null,
      reachable: owner ? reach.get(owner.id) !== false : true,
    };
  };
  const lightsOfDevice = (deviceId) => {
    const d = byId.get(deviceId);
    if (!d || !Array.isArray(d.services)) return [];
    return d.services.filter((s) => s.rtype === "light").map((s) => byId.get(s.rid)).filter(Boolean);
  };

  const groupOf = (g, kind) => {
    const children = Array.isArray(g.children) ? g.children : [];
    // rooms hold devices; zones hold lights directly
    const lights = children.flatMap((c) => (c.rtype === "device" ? lightsOfDevice(c.rid) : c.rtype === "light" ? [byId.get(c.rid)].filter(Boolean) : []));
    const gl = (g.services || []).map((s) => grouped(s.rid)).find(Boolean);
    const shown = lights.map(lightOf).sort((a, b) => a.name.localeCompare(b.name));
    const onLights = shown.filter((l) => l.on);
    return {
      id: g.id,
      kind,
      name: (g.metadata && g.metadata.name) || (kind === "zone" ? "Zone" : "Room"),
      icon: roomIcon(g.metadata && g.metadata.archetype),
      groupId: gl ? gl.id : null,
      on: gl ? !!(gl.on && gl.on.on) : onLights.length > 0,
      brightness: gl && gl.dimming ? Math.round(gl.dimming.brightness)
        : onLights.length ? Math.round(onLights.reduce((a, l) => a + (l.brightness || 0), 0) / onLights.length) : 0,
      lights: shown,
      scenes: [],
    };
  };

  const rooms = byType("room").map((r) => groupOf(r, "room"));
  const zones = byType("zone").map((z) => groupOf(z, "zone"));
  const all = new Map([...rooms, ...zones].map((g) => [g.id, g]));
  for (const sc of byType("scene")) {
    const g = sc.group && all.get(sc.group.rid);
    if (!g) continue;
    g.scenes.push({ id: sc.id, name: (sc.metadata && sc.metadata.name) || "Scene", active: !!(sc.status && sc.status.active && sc.status.active !== "inactive") });
  }
  for (const g of all.values()) g.scenes.sort((a, b) => a.name.localeCompare(b.name));
  const home = byType("bridge_home")[0];
  const homeGroup = home && (home.services || []).map((s) => grouped(s.rid)).find(Boolean);
  const byName = (a, b) => a.name.localeCompare(b.name);
  const roomsOut = rooms.filter((r) => r.lights.length).sort(byName);
  return {
    rooms: roomsOut,
    zones: zones.filter((z) => z.lights.length).sort(byName),
    allGroupId: homeGroup ? homeGroup.id : null,
    anyOn: homeGroup ? !!(homeGroup.on && homeGroup.on.on) : roomsOut.some((r) => r.on),
    lightCount: roomsOut.reduce((a, r) => a + r.lights.length, 0),
  };
}

const clampBri = (b) => Math.max(1, Math.min(100, Math.round(Number(b))));

// cmd: { kind: "group" | "light", id, on?, brightness? } | { kind: "scene", id } | { kind: "all-off" }
// → { path, body } for PUT /clip/v2{path}, or throws a plain-words error.
export function hueCommand(cmd, home) {
  if (!cmd || typeof cmd !== "object") throw new Error("bad command");
  if (cmd.kind === "all-off") {
    if (!home || !isHueId(home.allGroupId)) throw new Error("no whole-home group");
    return { path: `/resource/grouped_light/${home.allGroupId}`, body: { on: { on: false } } };
  }
  if (!isHueId(cmd.id)) throw new Error("bad id");
  if (cmd.kind === "scene") return { path: `/resource/scene/${cmd.id}`, body: { recall: { action: "active" } } };
  if (cmd.kind !== "group" && cmd.kind !== "light") throw new Error("bad command");
  const body = {};
  if (cmd.brightness !== undefined && cmd.brightness !== null) {
    const b = Number(cmd.brightness);
    if (!Number.isFinite(b)) throw new Error("bad brightness");
    if (b <= 0) body.on = { on: false };
    else { body.on = { on: true }; body.dimming = { brightness: clampBri(b) }; }
  }
  if (typeof cmd.on === "boolean") body.on = { on: cmd.on };
  if (!Object.keys(body).length) throw new Error("nothing to change");
  return { path: `/resource/${cmd.kind === "group" ? "grouped_light" : "light"}/${cmd.id}`, body };
}

// Show a tap straight away, before the bridge confirms it.
export function applyLocally(home, cmd) {
  if (!home) return home;
  const next = JSON.parse(JSON.stringify(home));
  const setLight = (l, on, bri) => { if (typeof on === "boolean") l.on = on; if (bri !== undefined && bri !== null) { if (bri <= 0) l.on = false; else { l.on = true; l.brightness = clampBri(bri); } } };
  const groups = [...next.rooms, ...next.zones];
  if (cmd.kind === "all-off") { for (const g of groups) { g.on = false; for (const l of g.lights) l.on = false; } next.anyOn = false; return next; }
  if (cmd.kind === "group") {
    const g = groups.find((x) => x.groupId === cmd.id);
    if (g) { setLight(g, cmd.on, cmd.brightness); for (const l of g.lights) setLight(l, cmd.on, cmd.brightness); }
  }
  if (cmd.kind === "light") {
    for (const g of groups) { const l = g.lights.find((x) => x.id === cmd.id); if (l) { setLight(l, cmd.on, cmd.brightness); g.on = g.lights.some((x) => x.on); } }
  }
  if (cmd.kind === "scene") {
    for (const g of groups) for (const sc of g.scenes) if (sc.id === cmd.id) { sc.active = true; g.on = true; for (const l of g.lights) l.on = true; } else if (g.scenes.some((x) => x.id === cmd.id)) sc.active = false;
  }
  next.anyOn = next.rooms.some((r) => r.on);
  return next;
}
