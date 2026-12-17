// Home Hub — worker/birds.js (1.37.0)
// GET /api/birds/<id>: the few seconds of a bird call the hourly chime plays. The first time, it's fetched from
// Wikimedia Commons (only the slice listed in src/core/birdChime.js) and kept in R2; after that it's served from R2.
import { birdById, clipType, sourceUrl } from "../src/core/birdChime.js";

const KEEP = "birds/v1/"; // change the version to fetch every clip again
const MAX_BYTES = 2 * 1024 * 1024;

export async function birdClip(env, id, fetcher = fetch) {
  const bird = birdById(id);
  if (!bird) return new Response(JSON.stringify({ error: "not_found" }), { status: 404, headers: { "content-type": "application/json" } });
  const type = clipType(bird);
  const headers = { "content-type": type, "cache-control": "private, max-age=31536000, immutable" };
  const kept = env.PHOTOS ? await env.PHOTOS.get(KEEP + bird.id) : null;
  if (kept) return new Response(kept.body, { headers });

  const req = { headers: { "user-agent": "HomeHub/1.37 (family home hub; bird chime)" } };
  if (bird.range) req.headers.range = `bytes=${bird.range[0]}-${bird.range[1]}`;
  let res;
  try { res = await fetcher(sourceUrl(bird), req); } catch { res = null; }
  if (!res || (res.status !== 200 && res.status !== 206)) {
    return new Response(JSON.stringify({ error: "source_unavailable" }), { status: 502, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  const data = await res.arrayBuffer();
  if (!data.byteLength || data.byteLength > MAX_BYTES) {
    return new Response(JSON.stringify({ error: "bad_source" }), { status: 502, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  }
  if (env.PHOTOS) await env.PHOTOS.put(KEEP + bird.id, data, { httpMetadata: { contentType: type }, customMetadata: { from: bird.file } });
  return new Response(data, { headers });
}
