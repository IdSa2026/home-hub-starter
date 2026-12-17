// Home Hub — src/lib/photos.js
// Phone photos are often 3–8 MB and 4000+ pixels wide; the screensaver and avatars need far less.
// Shrinking before saving keeps the online photo store well inside Cloudflare's free 10 GB, and keeps
// the folder copy inside the browser's storage limit. Anything we can't read (e.g. HEIC) is left as is.
import { fitWithin } from "../core/photoSize.js";

export async function shrinkPhoto(file, maxSide = 2048, quality = 0.85) {
  if (!file || !/^image\/(jpeg|png|webp)$/.test(file.type || "") || typeof createImageBitmap !== "function") return file;
  try {
    const bmp = await createImageBitmap(file);
    const { width, height, scaled } = fitWithin(bmp.width, bmp.height, maxSide);
    if (!scaled && file.size <= 1_500_000) { if (bmp.close) bmp.close(); return file; }
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, width, height); // transparent PNGs get a white background, not black
    g.drawImage(bmp, 0, 0, width, height);
    if (bmp.close) bmp.close();
    const blob = await new Promise((ok) => canvas.toBlob(ok, "image/jpeg", quality));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
