// Home Hub — worker/db.js
// The household's data in Cloudflare D1 (a small SQLite database).
//   collections: one row per shared collection (events, recipes, shopping…) with a version number.
//                A save must name the version it started from; if someone saved in between, the save is
//                refused with the newer value so the device can merge and try again (no silent overwrites).
//   people:      who may sign in (email), which family member they are, parent or child.

let schemaReady = false;
export async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS collections (
      name TEXT PRIMARY KEY, version INTEGER NOT NULL, value TEXT NOT NULL,
      updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS people (
      email TEXT PRIMARY KEY, member_id TEXT, role TEXT NOT NULL CHECK (role IN ('parent','child')),
      added_at INTEGER NOT NULL, added_by TEXT)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS throttle (key TEXT PRIMARY KEY, fails INTEGER NOT NULL, until INTEGER NOT NULL)`),
    // small server-side values: VRM cache, generator alert state, Hue sign-in tokens, alert keys
    db.prepare(`CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`),
    // phones and tablets that asked for alerts
    db.prepare(`CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, email TEXT NOT NULL, p256dh TEXT NOT NULL,
      auth TEXT NOT NULL, topics TEXT NOT NULL, created_at INTEGER NOT NULL)`),
  ]);
  schemaReady = true;
}

export async function getVersions(db) {
  const { results } = await db.prepare("SELECT name, version FROM collections").all();
  return Object.fromEntries(results.map((r) => [r.name, r.version]));
}

export async function getCollections(db, names) {
  const q = names && names.length
    ? db.prepare(`SELECT name, version, value FROM collections WHERE name IN (${names.map(() => "?").join(",")})`).bind(...names)
    : db.prepare("SELECT name, version, value FROM collections");
  const { results } = await q.all();
  return Object.fromEntries(results.map((r) => [r.name, { version: r.version, value: JSON.parse(r.value) }]));
}

// Save if nobody else has since baseVersion. Returns { ok: true, version } or { ok: false, current }.
export async function putCollection(db, name, baseVersion, value, email) {
  const json = JSON.stringify(value === undefined ? null : value);
  const now = Date.now();
  let res;
  if (!baseVersion) {
    res = await db.prepare("INSERT INTO collections (name, version, value, updated_at, updated_by) VALUES (?, 1, ?, ?, ?) ON CONFLICT(name) DO NOTHING")
      .bind(name, json, now, email).run();
  } else {
    res = await db.prepare("UPDATE collections SET value = ?, version = version + 1, updated_at = ?, updated_by = ? WHERE name = ? AND version = ?")
      .bind(json, now, email, name, baseVersion).run();
  }
  if (res.meta.changes === 1) return { ok: true, version: (baseVersion || 0) + 1 };
  const current = (await getCollections(db, [name]))[name] || { version: 0, value: null };
  return { ok: false, current };
}

export async function isEmptyHousehold(db) {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM collections").first();
  return row.n === 0;
}

// ---- people ----
export async function countPeople(db) {
  return (await db.prepare("SELECT COUNT(*) AS n FROM people").first()).n;
}
export async function getPerson(db, email) {
  return db.prepare("SELECT email, member_id AS memberId, role FROM people WHERE email = ?").bind(email).first();
}
export async function listPeople(db) {
  return (await db.prepare("SELECT email, member_id AS memberId, role, added_at AS addedAt FROM people ORDER BY added_at").all()).results;
}
export async function upsertPerson(db, { email, memberId, role }, by) {
  await db.prepare(`INSERT INTO people (email, member_id, role, added_at, added_by) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET member_id = excluded.member_id, role = excluded.role`)
    .bind(email, memberId || null, role, Date.now(), by).run();
}
export async function removePerson(db, email) {
  await db.prepare("DELETE FROM people WHERE email = ?").bind(email).run();
}
export async function countParents(db) {
  return (await db.prepare("SELECT COUNT(*) AS n FROM people WHERE role = 'parent'").first()).n;
}

// ---- kv: small JSON values kept on the server ----
export async function getKv(db, key) {
  const row = await db.prepare("SELECT value, updated_at FROM kv WHERE key = ?").bind(key).first();
  if (!row) return null;
  try { return { value: JSON.parse(row.value), updatedAt: row.updated_at }; } catch { return null; }
}
export async function putKv(db, key, value, now = Date.now()) {
  await db.prepare("INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
    .bind(key, JSON.stringify(value), now).run();
}
export async function deleteKv(db, key) {
  await db.prepare("DELETE FROM kv WHERE key = ?").bind(key).run();
}

// ---- alert subscriptions ----
export async function savePushSub(db, email, sub, topics) {
  await db.prepare(`INSERT INTO push_subs (endpoint, email, p256dh, auth, topics, created_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth, topics = excluded.topics`)
    .bind(sub.endpoint, email, sub.keys.p256dh, sub.keys.auth, JSON.stringify(topics), Date.now()).run();
}
export async function removePushSub(db, endpoint) {
  await db.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(endpoint).run();
}
export async function getPushSub(db, endpoint) {
  const r = await db.prepare("SELECT endpoint, email, p256dh, auth, topics FROM push_subs WHERE endpoint = ?").bind(endpoint).first();
  return r ? { endpoint: r.endpoint, email: r.email, keys: { p256dh: r.p256dh, auth: r.auth }, topics: JSON.parse(r.topics) } : null;
}
export async function pushSubsFor(db, topic) {
  const { results } = await db.prepare("SELECT endpoint, email, p256dh, auth, topics FROM push_subs").all();
  return results.map((r) => ({ endpoint: r.endpoint, email: r.email, keys: { p256dh: r.p256dh, auth: r.auth }, topics: JSON.parse(r.topics) }))
    .filter((s) => s.topics.includes(topic));
}
