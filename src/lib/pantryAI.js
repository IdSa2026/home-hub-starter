// Home Hub — src/lib/pantryAI.js
// Reading a receipt or a photo of the shelves into pantry items (the photo is sent once, never kept).
import { cleanFoundItems, pantryPhotoPrompt } from "../core/pantry.js";
import { aisleChanges, pantrySortPrompt } from "../core/planner.js";
import { extractJson } from "../core/meals.js";
import { askClaude } from "./ai.js";
import { shrinkPhoto } from "./photos.js";

const readAsBase64 = (blob) => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(",")[1]);
  r.onerror = () => fail(new Error("Couldn't read that photo"));
  r.readAsDataURL(blob);
});

export async function pantryFromPhoto(file, kind) {
  const small = await shrinkPhoto(file, 1600, 0.85); // receipts need the detail
  const data = await readAsBase64(small);
  const text = await askClaude({ maxTokens: 8000, effort: "low", messages: [{ role: "user", content: [
    { type: "image", source: { type: "base64", media_type: small.type || "image/jpeg", data } },
    { type: "text", text: pantryPhotoPrompt(kind) },
  ] }] });
  const m = String(text || "").match(/\[[\s\S]*\]/);
  let list = [];
  try { list = m ? JSON.parse(m[0]) : []; } catch { list = []; }
  const items = cleanFoundItems(list);
  if (!items.length) throw new Error(kind === "receipt" ? "Couldn't read any items on that receipt — try a sharper photo in good light" : "Couldn't make out any food in that photo — try closer, in good light");
  return items;
}

// "Sort the pantry": the AI puts each item in the right aisle; returns the changes to check first.
export async function sortPantryAisles(pantry) {
  const text = await askClaude({ maxTokens: 10000, effort: "low", messages: [{ role: "user", content: pantrySortPrompt(pantry) }] });
  let json = null;
  try { json = extractJson(text); } catch { json = null; }
  if (!json) throw new Error("The AI's answer didn't come through properly — try again");
  return aisleChanges(pantry, json);
}
