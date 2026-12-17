// Home Hub — src/modules/Pantry.jsx
// What's in the cupboard and fridge. Things come in from the shopping list (ticked as bought), a receipt
// photo, a shelf photo or a typed list; dinners made from saved recipes take their ingredients off.
// Running low, used up and use-soon items are offered back onto the shopping list (never added by themselves).
import { useRef, useState } from "react";
import { newId } from "../core/ids.js";
import { friendlyAmount, parseIngredientLine } from "../core/meals.js";
import { addStock, itemStatus, normalizePantry, setUseBy, suggestions } from "../core/pantry.js";
import { applyAisles } from "../core/planner.js";
import { pantryFromPhoto, sortPantryAisles } from "../lib/pantryAI.js";
import { BigButton, Card } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";
import { field, pill } from "./meals/bits.jsx";

const AISLES = ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"];
const H2 = { margin: 0, fontSize: 19, fontWeight: 600, color: C.ink };
const LEVEL = { out: [C.blush, C.blushDeep], low: [C.butter, C.butterDeep], expiring: [C.peach, C.peachDeep] };
const amountText = (it) => (it.amount === null ? "some" : `${it.about ? "about " : ""}${friendlyAmount(it.amount, it.unit) || "0"}${it.unit ? " " + it.unit : ""}`);
const shortDate = (d) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const longDate = (d) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

// Set the exact use-by / best-before date off the pack, or go back to Home Hub's estimate.
function UseByEditor({ item, todayKey, onSave }) {
  const [d, setD] = useState(item.useByExact ? item.useBy : "");
  return (
    <div data-testid="use-by-editor" style={{ flexBasis: "100%", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: "#FFFFFF", borderRadius: 12, padding: "8px 10px" }}>
      <span style={{ fontSize: 13, color: C.sub }}>Use-by / best-before</span>
      <input type="date" aria-label={`Exact use-by for ${item.name}`} value={d} onChange={(e) => setD(e.target.value)}
        style={{ ...field, padding: "6px 8px", width: 160, background: C.soft, border: "none" }} />
      <BigButton style={{ minHeight: 38, padding: "6px 14px", fontSize: 14 }} onClick={() => onSave(d)}>Save</BigButton>
      {item.useByExact && <BigButton tint={C.soft} style={{ minHeight: 38, padding: "6px 14px", fontSize: 14 }} onClick={() => onSave("")}>Use the estimate</BigButton>}
    </div>
  );
}

function AddToPantry({ setPantry, todayKey, notify }) {
  const [mode, setMode] = useState("text");
  const [text, setText] = useState("");
  const [found, setFound] = useState(null); // preview: [{ name, amount, unit, keep }]
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef(null);

  const preview = (items) => setFound(items.map((x) => ({ ...x, keep: true })));
  const readText = () => {
    const items = text.split(/\n|,(?![^()]*\))/).map((l) => parseIngredientLine(l.trim())).filter(Boolean).map((i) => ({ name: i.name, amount: i.amount || null, unit: i.unit }));
    if (!items.length) { setError("Type what you have, one per line or separated by commas"); return; }
    setError(""); preview(items);
  };
  const readPhoto = async (file) => {
    setBusy(true); setError(""); setFound(null);
    try { preview(await pantryFromPhoto(file, mode)); } catch (e) { setError(e.message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const save = () => {
    const keep = found.filter((x) => x.keep);
    setPantry((p) => addStock(p, keep, todayKey, () => newId("pan")));
    notify(`Added ${keep.length} item${keep.length === 1 ? "" : "s"} to the pantry`, C.mint);
    setFound(null); setText("");
  };

  return (
    <Card style={{ padding: 18 }}>
      <h2 style={{ ...H2, marginBottom: 10 }}>Add to the pantry</h2>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {[["text", "Type a list"], ["receipt", "Photo of a receipt"], ["shelf", "Photo of the shelves"]].map(([id, label]) => (
          <button key={id} onClick={() => { setMode(id); setFound(null); setError(""); }} style={pill(mode === id)}>{label}</button>
        ))}
      </div>
      {mode === "text" ? (
        <>
          <textarea aria-label="Pantry items" value={text} onChange={(e) => setText(e.target.value)} rows={3}
            placeholder={"e.g. 2 kg rice, 1 l milk, olive oil\n6 eggs"} style={{ ...field, width: "100%", resize: "vertical", background: C.soft, border: "none" }} />
          <BigButton style={{ marginTop: 10 }} onClick={readText}>Check the list</BigButton>
        </>
      ) : (
        <>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} data-testid="pantry-photo"
            onChange={(e) => e.target.files[0] && readPhoto(e.target.files[0])} />
          <BigButton onClick={() => !busy && fileRef.current.click()}>{busy ? "Reading…" : mode === "receipt" ? "Take or choose a receipt photo" : "Take or choose a photo"}</BigButton>
          <div style={{ fontSize: 13, color: C.sub, marginTop: 8 }}>The AI reads the photo once and lists what it finds for you to check. The photo isn't saved.</div>
        </>
      )}
      {error && <div role="alert" style={{ color: C.blushDeep, fontWeight: 500, fontSize: 14, marginTop: 10 }}>{error}</div>}
      {found && (
        <div style={{ marginTop: 12 }} data-testid="pantry-preview">
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 6 }}>Untick anything that's wrong. Add the use-by or best-before date off the pack if you like — otherwise Home Hub estimates it.</div>
          {found.map((x, i) => (
            <label key={i} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 40, fontSize: 14.5, color: C.ink, cursor: "pointer", flexWrap: "wrap" }}>
              <input type="checkbox" checked={x.keep} onChange={() => setFound((f) => f.map((y, j) => (j === i ? { ...y, keep: !y.keep } : y)))} style={{ width: 20, height: 20, accentColor: C.blue }} />
              <span style={{ flex: 1, minWidth: 0 }}>{x.name}</span>
              <span style={{ color: C.sub, fontSize: 13 }}>{x.amount ? `${friendlyAmount(x.amount, x.unit)}${x.unit ? " " + x.unit : ""}` : ""}</span>
              <input type="date" aria-label={`Use-by date for ${x.name}`} title="Use-by / best-before (optional)" value={x.useBy || ""}
                onClick={(e) => e.stopPropagation()} onChange={(e) => setFound((f) => f.map((y, j) => (j === i ? { ...y, useBy: e.target.value } : y)))}
                style={{ ...field, width: 150, padding: "6px 8px", fontSize: 13, background: x.useBy ? "#FFFFFF" : C.soft, border: "none" }} />
            </label>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <BigButton onClick={save}>Add {found.filter((x) => x.keep).length} to the pantry</BigButton>
            <BigButton tint={C.soft} onClick={() => setFound(null)}>Cancel</BigButton>
          </div>
        </div>
      )}
    </Card>
  );
}

// "Sort into aisles": the AI suggests the right aisle for anything filed wrongly (or under Other); check, then move.
function SortAisles({ pantry, setPantry, notify }) {
  const [busy, setBusy] = useState(false);
  const [changes, setChanges] = useState(null); // [{ id, name, from, to, keep }]
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const list = await sortPantryAisles(pantry);
      if (!list.length) { notify("Everything's already in the right aisle", C.mint); setChanges(null); }
      else setChanges(list.map((c) => ({ ...c, keep: true })));
    } catch (e) { notify(e.message || "Couldn't sort the pantry just now — try again", C.blush); } finally { setBusy(false); }
  };
  const apply = () => {
    const keep = changes.filter((c) => c.keep);
    setPantry((p) => applyAisles(p, keep));
    notify(`Moved ${keep.length} item${keep.length === 1 ? "" : "s"} to the right aisle`, C.mint);
    setChanges(null);
  };
  return (
    <>
      <BigButton tint={C.soft} style={{ minHeight: 42, padding: "8px 16px" }} onClick={run}>{busy ? "Sorting…" : "✦ Sort into aisles"}</BigButton>
      {changes && (
        <div data-testid="aisle-changes" style={{ flexBasis: "100%", background: C.soft, borderRadius: 16, padding: 12, marginTop: 6 }}>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 6 }}>The AI suggests moving these — untick any that are wrong:</div>
          {changes.map((c, i) => (
            <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 38, fontSize: 14.5, color: C.ink, cursor: "pointer" }}>
              <input type="checkbox" checked={c.keep} onChange={() => setChanges((l) => l.map((x, j) => (j === i ? { ...x, keep: !x.keep } : x)))} style={{ width: 20, height: 20, accentColor: C.blue }} />
              <span style={{ flex: 1 }}>{c.name}</span>
              <span style={{ color: C.sub, fontSize: 13 }}>{c.from} → <b style={{ color: C.ink }}>{c.to}</b></span>
            </label>
          ))}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <BigButton style={{ minHeight: 42, padding: "8px 16px" }} onClick={apply}>Move {changes.filter((c) => c.keep).length}</BigButton>
            <BigButton tint="#FFFFFF" style={{ minHeight: 42, padding: "8px 16px" }} onClick={() => setChanges(null)}>Cancel</BigButton>
          </div>
        </div>
      )}
    </>
  );
}

export function PantryModule({ pantry, setPantry, addItemsToShopping, notify, todayKey, portrait }) {
  const p = normalizePantry(pantry);
  const [q, setQ] = useState("");
  const [dating, setDating] = useState(null); // the item whose use-by date is being set
  const sugg = suggestions(p, todayKey);
  const patch = (id, fn) => setPantry((x) => { const n = normalizePantry(x); return { ...n, items: n.items.map((it) => (it.id === id ? fn(it) : it)) }; });
  const toShopping = (list) => {
    addItemsToShopping(list.map(({ item }) => ({ name: item.name, amount: item.start && !item.about ? item.start : 0, unit: item.start && !item.about ? item.unit : "", category: item.category, recipe: "Pantry" })),
      list.length === 1 ? `Added ${list[0].item.name} to the shopping list` : `Added ${list.length} things to the shopping list`);
  };
  const shown = p.items.filter((it) => !q || it.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div style={{ display: "grid", gridTemplateColumns: portrait ? "minmax(0, 1fr)" : "minmax(0, 1fr) minmax(0, 1fr)", gap: 20, alignItems: "start" }}>
      <div data-testid="pantry-suggestions"><Card style={{ padding: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
          <h2 style={{ ...H2, flex: 1 }}>Running low or use soon</h2>
          {sugg.length > 1 && <BigButton style={{ minHeight: 42, padding: "8px 16px" }} onClick={() => toShopping(sugg)}>Add all to shopping</BigButton>}
        </div>
        {sugg.length === 0 && <div style={{ color: C.sub, fontSize: 14.5, padding: "6px 0" }}>{p.items.length ? "All good — nothing running low." : "Add what's in the pantry and fridge to get started."}</div>}
        {sugg.map((s) => (
          <div key={s.item.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: `1.5px solid ${C.line}` }}>
            <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
              <span style={{ fontSize: 15, color: C.ink, overflowWrap: "anywhere" }}>{s.item.name}</span>
              <span style={{ background: LEVEL[s.status.level][0], color: LEVEL[s.status.level][1], borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>{s.status.reason}</span>
            </span>
            <BigButton tint={C.soft} style={{ minHeight: 40, padding: "6px 14px", fontSize: 14 }} onClick={() => toShopping([s])}>Add to shopping</BigButton>
          </div>
        ))}
      </Card></div>

      <AddToPantry setPantry={setPantry} todayKey={todayKey} notify={notify} />

      <div style={{ gridColumn: "1 / -1" }}><Card style={{ padding: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
          <h2 style={{ ...H2, flex: 1 }}>In the pantry <span style={{ fontSize: 14, color: C.sub, fontWeight: 500 }}>{p.items.length}</span></h2>
          <input aria-label="Search the pantry" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" style={{ ...field, width: 200, background: C.soft, border: "none" }} />
          {p.items.length > 0 && <SortAisles pantry={pantry} setPantry={setPantry} notify={notify} />}
        </div>
        <div style={{ fontSize: 13, color: C.sub, marginBottom: 8 }}>Ticking things off the shopping list adds them here. Dinners made from your recipes take their ingredients off. The week planner cooks from what's here first.</div>
        {AISLES.map((aisle) => {
          const list = shown.filter((it) => it.category === aisle).sort((a, b) => a.name.localeCompare(b.name));
          if (!list.length) return null;
          return (
            <div key={aisle} style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1, color: C.sub, textTransform: "uppercase", margin: "6px 2px" }}>{aisle}</div>
              {list.map((it) => {
                const st = itemStatus(it, todayKey);
                const fresh = it.useBy && it.category !== "Pantry" && st.daysToUseBy !== null && st.daysToUseBy <= 10;
                return (
                  <div key={it.id} data-testid="pantry-item" style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 10px", background: "#F7FAFE", borderRadius: 16, marginBottom: 6, flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 15, color: it.amount === 0 ? C.sub : C.ink }}>{it.name}</div>
                      <div style={{ fontSize: 12.5, color: C.sub }}>
                        {amountText(it)}
                        {it.useByExact ? ` · use by ${longDate(it.useBy)}` : fresh ? ` · use by about ${shortDate(it.useBy)}` : ""}
                        {st.runsOutDays !== null && st.level === "ok" ? ` · runs out in about ${st.runsOutDays} days` : ""}
                      </div>
                      {st.fraction !== null && (
                        <div style={{ height: 6, borderRadius: 3, background: "#E3ECF7", marginTop: 5, maxWidth: 220 }}>
                          <div style={{ height: 6, borderRadius: 3, width: `${Math.min(100, Math.round(st.fraction * 100))}%`, background: st.level === "ok" ? C.blue : LEVEL[st.level][1] }} />
                        </div>
                      )}
                    </div>
                    {st.level !== "ok" && <span style={{ background: LEVEL[st.level][0], color: LEVEL[st.level][1], borderRadius: 999, padding: "3px 9px", fontSize: 12, fontWeight: 600 }}>{st.reason}</span>}
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => setDating(dating === it.id ? null : it.id)} aria-label={`Use-by date for ${it.name}`} aria-pressed={dating === it.id}
                        style={{ ...pill(dating === it.id), padding: "6px 10px" }} title="Set the use-by / best-before date">📅</button>
                      <button onClick={() => patch(it.id, (x) => ({ ...x, low: !x.low }))} aria-pressed={it.low} style={pill(it.low)}>Low</button>
                      <button onClick={() => patch(it.id, (x) => ({ ...x, amount: 0 }))} style={pill(false)}>Used up</button>
                      <button aria-label={`Remove ${it.name}`} onClick={() => setPantry((x) => { const n = normalizePantry(x); return { ...n, items: n.items.filter((y) => y.id !== it.id) }; })}
                        style={{ ...pill(false), background: "transparent", color: C.sub, fontSize: 17, padding: "6px 10px" }}>✕</button>
                    </div>
                    {dating === it.id && <UseByEditor item={it} todayKey={todayKey} onSave={(d) => { setPantry((x) => setUseBy(x, it.id, d, todayKey)); setDating(null); }} />}
                  </div>
                );
              })}
            </div>
          );
        })}
      </Card></div>
    </div>
  );
}
