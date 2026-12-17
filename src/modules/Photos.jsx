// Home Hub — src/modules/Photos.jsx
// The family's photos for the screensaver. Up to 100 can be added at a time (1.21.0), three uploading at once.
import { newId } from "../core/ids.js";
import { useRef, useState } from "react";

export const MAX_AT_ONCE = 100;
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";

/* ================= PHOTOS ================= */
export function PhotosModule({ photos, setPhotos, notify, uploadPhoto, deletePhoto }) {
  const fileRef = useRef(null);

  const [progress, setProgress] = useState(null); // { done, total }
  const add = async (files) => {
    const all = Array.from(files).filter((f) => !f.type || f.type.startsWith("image/"));
    const list = all.slice(0, MAX_AT_ONCE);
    if (all.length > MAX_AT_ONCE) notify(`Adding the first ${MAX_AT_ONCE} of ${all.length} — add the rest in another go`, C.butter);
    let added = 0, failed = 0, next = 0, done = 0;
    setProgress({ done: 0, total: list.length });
    const worker = async () => {
      while (next < list.length) {
        const file = list[next++];
        try {
          const data = await uploadPhoto(file);
          setPhotos((p) => [{ id: newId("p"), data, added: Date.now() }, ...p]);
          added++;
        } catch (e) { failed++; if (failed <= 3) notify(e.message, C.blush); }
        setProgress({ done: ++done, total: list.length });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setProgress(null);
    if (added) notify(`Added ${added} photo${added === 1 ? "" : "s"}${failed ? ` (${failed} couldn't be added)` : ""}`, C.sky);
  };
  const remove = (ph) => { setPhotos((p) => p.filter((x) => x.id !== ph.id)); if (deletePhoto) deletePhoto(ph.data); };

  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <SectionTitle tint={C.sky}>Photos</SectionTitle>
        <div style={{ display: "flex", gap: 8 }}>
          <input ref={fileRef} type="file" accept="image/*" multiple style={{ display: "none" }}
            onChange={(e) => e.target.files.length && add(e.target.files)} />
          <BigButton tint={C.sky} deep={C.skyDeep} style={{ minHeight: 44 }} onClick={() => !progress && fileRef.current.click()}>{progress ? `Adding ${progress.done} of ${progress.total}…` : "＋ Add photos"}</BigButton>
        </div>
      </div>
      {progress && <div data-testid="photo-progress" style={{ height: 8, borderRadius: 4, background: C.line, margin: "6px 0 10px" }}><div style={{ height: 8, borderRadius: 4, width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`, background: C.skyDeep, transition: "width .3s" }} /></div>}
      <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 14 }}>
        These rotate as the screensaver when the tablet is idle, in a fresh random order each time round. Add up to {MAX_AT_ONCE} at a time. Set the timing in Settings.
      </div>
      {photos.length === 0 && <div style={{ color: C.sub, padding: "18px 0" }}>No photos yet. Add some family favourites to show when the screen is resting.</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 12 }}>
        {photos.map((ph) => (
          <div key={ph.id} style={{ position: "relative", borderRadius: 18, overflow: "hidden", aspectRatio: "4/3", background: "#eee" }}>
            <img src={ph.data} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            <button onClick={() => remove(ph)}
              style={{
                position: "absolute", top: 8, right: 8, border: "none", cursor: "pointer",
                width: 32, height: 32, borderRadius: 16, background: "#00000066", color: "#fff", fontSize: 16,
              }}>✕</button>
          </div>
        ))}
      </div>
    </Card>
  );
}
