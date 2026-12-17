// Home Hub — src/modules/Shopping.jsx
// Shopping lists by store (v1.26.0): the supermarket, Bunnings, Kmart / Big W, the chemist, or anywhere.
// Each list's store decides its sections, its "search the shop" link, and whether ticked items go into the
// pantry. Typing something that belongs elsewhere ("sandpaper" on Groceries) offers to put it on that
// store's list; any item can be moved. "Finish shop" files the ticked items as a past trip (History).
import { newId } from "../core/ids.js";
import { useState, useMemo } from "react";
import { shoppingLabel } from "../core/meals.js";
import { mergeIntoList, mergeStandardItems } from "../core/shopping.js";
import { finishShop, groupForStore, guessStore, listForStore, moveItem, normalizeShopping, sectionFor, storeById, STORES } from "../core/stores.js";
import { SnapView } from "./meals/SnapView.jsx";
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";

export { AISLE_ORDER as CATEGORY_ORDER } from "../core/shopping.js";

export const DEFAULT_SHOPPING = normalizeShopping({
  activeId: "list-groceries", lists: [],
  standard: ["Milk", "Bread", "Eggs", "Butter", "Bananas", "Coffee", "Dish soap", "Chicken", "Rice", "Pasta"],
});
export const shopId = (p) => newId(p);
const field = { flex: 1, minWidth: 160, borderRadius: 14, border: `1.5px solid ${C.line}`, padding: "12px 14px", fontSize: 15, fontFamily: "inherit", outline: "none" };

export function ShoppingModule({ shopping, setShopping, onBought, phone }) {
  const [snap, setSnap] = useState(false);
  const [draft, setDraft] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [adding, setAdding] = useState(false);       // the "new list" picker
  const [newName, setNewName] = useState("");
  const [sureDelete, setSureDelete] = useState(false);
  const [editStd, setEditStd] = useState(false);
  const [stdDraft, setStdDraft] = useState("");

  const s = normalizeShopping(shopping);
  const update = (fn) => setShopping((prev) => fn(normalizeShopping(prev)));
  const live = s.lists.filter((l) => !l.archived);
  const trips = s.lists.filter((l) => l.archived);
  const active = live.find((l) => l.id === s.activeId) || live[0];
  const store = storeById(active.store);
  const patch = (id, fn) => update((st) => ({ ...st, lists: st.lists.map((l) => (l.id === id ? fn(l) : l)) }));

  // Something typed that belongs to another store's list: offer to put it there.
  const elsewhereStore = draft.trim() ? guessStore(draft) : null;
  const elsewhere = elsewhereStore && elsewhereStore !== active.store ? listForStore(s, elsewhereStore) : null;
  const addTo = (list) => {
    const name = draft.trim();
    if (!name) return;
    patch(list.id, (l) => ({ ...l, items: [...l.items, { id: shopId("s"), name, amount: 0, unit: "", category: sectionFor(name, l.store), done: false, sources: [] }] }));
    setDraft("");
  };
  const toggle = (id) => {
    const it = active.items.find((x) => x.id === id);
    if (it && onBought && store.pantry) onBought(it, !it.done); // only the supermarket stocks the pantry
    patch(active.id, (l) => ({ ...l, items: l.items.map((x) => (x.id === id ? { ...x, done: !x.done } : x)) }));
  };
  const removeItem = (id) => patch(active.id, (l) => ({ ...l, items: l.items.filter((it) => it.id !== id) }));
  const addStaples = () => patch(active.id, (l) => ({ ...l, items: mergeStandardItems(l.items, s.standard, () => shopId("std")) }));
  const switchTo = (id) => { update((st) => ({ ...st, activeId: id })); setShowHistory(false); setSureDelete(false); };
  const createList = (storeId) => {
    const st = storeById(storeId), id = shopId("list");
    const name = newName.trim() || (live.some((l) => l.name === st.name) ? `${st.name} ${live.filter((l) => l.store === storeId).length + 1}` : st.name);
    update((x) => ({ ...x, activeId: id, lists: [...x.lists, { id, name, store: storeId, items: [], archived: false }] }));
    setAdding(false); setNewName("");
  };
  const deleteList = () => {
    if (!sureDelete && active.items.length) { setSureDelete(true); setTimeout(() => setSureDelete(false), 5000); return; }
    update((st) => ({ ...st, lists: st.lists.filter((l) => l.id !== active.id) }));
    setSureDelete(false);
  };
  const reuse = (trip) => {
    const target = listForStore(s, trip.store) || active;
    patch(target.id, (l) => ({ ...l, items: mergeIntoList(l.items, trip.items.map((it) => ({ name: it.name, amount: it.amount, unit: it.unit, category: it.category })), () => shopId("s")) }));
    switchTo(target.id);
  };
  const deleteTrip = (id) => update((st) => ({ ...st, lists: st.lists.filter((l) => l.id !== id) }));
  const addStd = () => {
    const v = stdDraft.trim();
    if (v) update((st) => (st.standard.some((x) => x.toLowerCase() === v.toLowerCase()) ? st : { ...st, standard: [...st.standard, v] }));
    setStdDraft("");
  };
  const removeStd = (name) => update((st) => ({ ...st, standard: st.standard.filter((x) => x !== name) }));

  const grouped = useMemo(() => groupForStore(active.items, active.store), [active]);
  const ticked = active.items.filter((i) => i.done).length;
  const left = active.items.length - ticked;
  const pill = (on, color = C.mint, deep = C.mintDeep) => ({
    borderRadius: 999, border: "none", padding: "9px 16px", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap", flexShrink: 0,
    fontWeight: 700, fontSize: 14, background: on ? color : "#F1F6FC", color: on ? deep : C.sub,
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* one pill per list, with what's left on it */}
      <div data-testid="shop-lists" style={{ display: "flex", gap: 8, flexWrap: phone ? "nowrap" : "wrap", overflowX: phone ? "auto" : "visible", alignItems: "center", paddingBottom: phone ? 4 : 0 }}>
        {live.map((l) => {
          const n = l.items.filter((i) => !i.done).length;
          return (
            <button key={l.id} data-list={l.name} onClick={() => switchTo(l.id)} style={pill(!showHistory && l.id === active.id)}>
              {storeById(l.store).emoji} {l.name}<span style={{ opacity: 0.7, marginLeft: 6 }}>{n}</span>
            </button>
          );
        })}
        <button onClick={() => setAdding((a) => !a)} style={pill(adding)}>＋ New list</button>
        <div style={{ flex: 1 }} />
        {trips.length > 0 && <button onClick={() => setShowHistory((h) => !h)} style={pill(showHistory, C.lilac, C.lilacDeep)}>🕘 Past shops ({trips.length})</button>}
      </div>

      {adding && (
        <Card data-testid="new-list">
          <SectionTitle tint={C.mint}>A new list for…</SectionTitle>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            {STORES.map((st) => <BigButton key={st.id} tint="#F1F6FC" onClick={() => createList(st.id)}>{st.emoji} {st.label}</BigButton>)}
          </div>
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name it (optional) — e.g. Party, Camping, Chemist" aria-label="New list name" style={{ ...field, width: "100%" }} />
        </Card>
      )}

      {showHistory ? (
        <Card>
          <SectionTitle tint={C.lilac}>Past shops</SectionTitle>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 10 }}>“Again” puts those items back on that store's list.</div>
          {trips.slice().reverse().map((l) => (
            <div key={l.id} style={{ display: "flex", alignItems: "center", gap: 12, background: "#F7FAFE", borderRadius: 14, padding: "12px 14px", marginBottom: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, color: C.ink }}>{storeById(l.store).emoji} {l.name}{l.archivedAt ? ` · ${new Date(l.archivedAt).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" })}` : ""}</div>
                <div style={{ fontSize: 13, color: C.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.items.length} items · {l.items.map((i) => i.name).join(", ")}</div>
              </div>
              <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 42 }} onClick={() => reuse(l)}>Again</BigButton>
              <button onClick={() => deleteTrip(l.id)} aria-label="Delete this past shop" style={{ border: "none", background: "transparent", color: C.sub, fontSize: 18, cursor: "pointer", padding: 6 }}>✕</button>
            </div>
          ))}
        </Card>
      ) : (
        <Card data-testid="shop-list" data-store={active.store}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <span style={{ fontSize: 24 }} aria-hidden="true">{store.emoji}</span>
            <input value={active.name} aria-label="List name" onChange={(e) => patch(active.id, (l) => ({ ...l, name: e.target.value }))}
              style={{ fontSize: 20, fontWeight: 700, color: C.ink, border: "none", borderBottom: `2px solid ${C.line}`, fontFamily: "inherit", padding: "2px 2px", background: "transparent", outline: "none", maxWidth: 260, minWidth: phone ? "calc(100% - 44px)" : 160, flex: 1 }} />
            <select aria-label="What kind of shop" value={active.store} onChange={(e) => patch(active.id, (l) => ({ ...l, store: e.target.value, items: l.items.map((i) => ({ ...i, category: sectionFor(i.name, e.target.value) })) }))}
              style={{ borderRadius: 999, border: `1.5px solid ${C.line}`, padding: "6px 10px", fontFamily: "inherit", fontSize: 13.5, background: "#fff", color: C.sub }}>
              {STORES.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
            </select>
            <span style={{ fontSize: 14, fontWeight: 700, color: C.mintDeep }}>{left} to get</span>
          </div>

          <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
            <input value={draft} placeholder={`Add to ${active.name}…`} aria-label="Add an item" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addTo(active)} style={field} />
            <BigButton tint={C.mint} deep={C.mintDeep} onClick={() => addTo(active)}>Add</BigButton>
          </div>
          {elsewhere && (
            <button data-testid="add-elsewhere" onClick={() => addTo(elsewhere)}
              style={{ display: "block", border: "none", background: "#FFF4D1", borderRadius: 12, padding: "9px 14px", margin: "0 0 10px", fontFamily: "inherit", fontSize: 14, cursor: "pointer", color: C.ink, textAlign: "left" }}>
              {storeById(elsewhere.store).emoji} Sounds like <b>{elsewhere.name}</b> — add “{draft.trim()}” there instead
            </button>
          )}
          <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            {store.staples && <BigButton tint="#EAF7F0" deep={C.mintDeep} onClick={addStaples}>＋ Weekly staples</BigButton>}
            {ticked > 0 && <BigButton tint="#F1F6FC" onClick={() => update((st) => finishShop(st, active.id, Date.now()))}>✓ Finish shop ({ticked} bought)</BigButton>}
            {active.store === "groceries" && <BigButton tint="#E9F3EA" deep="#2E7D32" onClick={() => setSnap(true)}>📸 Snap &amp; Shop view</BigButton>}
          </div>
          <div style={{ fontSize: 12.5, color: C.sub, margin: "0 0 10px" }}>
            {store.search ? <>Tap 🔎 beside an item to look it up at {store.searchName}. </> : null}
            {store.pantry ? "Ticking an item adds it to the pantry; Finish shop files the ticked items under Past shops." : "Finish shop files the ticked items under Past shops."}
          </div>

          {active.items.length === 0 && <div style={{ color: C.sub, padding: "14px 0" }}>Nothing on this list yet.{store.staples ? " Tap “Weekly staples” to pull in your regulars, or add ingredients from a recipe." : ""}</div>}
          {grouped.map(([sec, list]) => (
            <div key={sec || "all"} style={{ marginBottom: 12 }}>
              {sec && <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: 1, color: C.mintDeep, textTransform: "uppercase", margin: "8px 0" }}>{sec}</div>}
              {list.map((it) => (
                <div key={it.id} data-testid="shop-item" style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <button onClick={() => toggle(it.id)} aria-pressed={!!it.done}
                    style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, textAlign: "left", background: it.done ? "#F4FAF6" : "#F7FAFE", border: "none", borderRadius: 14, padding: "12px 14px", marginBottom: 6, cursor: "pointer", fontFamily: "inherit", minWidth: 0 }}>
                    <span style={{ width: 26, height: 26, borderRadius: 13, border: `2px solid ${C.mintDeep}`, background: it.done ? C.mintDeep : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900, flexShrink: 0 }}>{it.done ? "✓" : ""}</span>
                    <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                      <span style={{ fontSize: 15.5, color: it.done ? C.sub : C.ink, textDecoration: it.done ? "line-through" : "none", fontWeight: 600, overflowWrap: "anywhere" }}>{shoppingLabel(it) ? shoppingLabel(it) + " " : ""}{it.name}</span>
                      {it.sources && it.sources.length > 0 && <span style={{ fontSize: 12, color: C.sub, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>for {it.sources.join(", ")}</span>}
                    </span>
                  </button>
                  {!it.done && store.search && <a href={store.search(it.name)} target="_blank" rel="noreferrer" aria-label={`Look up ${it.name} at ${store.searchName}`} style={{ textDecoration: "none", fontSize: 16, padding: 6, borderRadius: 10 }}>🔎</a>}
                  {!it.done && live.length > 1 && (
                    <select aria-label={`Move ${it.name} to another list`} value="" onChange={(e) => e.target.value && update((st) => moveItem(st, active.id, it.id, e.target.value))}
                      style={{ width: 34, border: "none", background: "transparent", fontSize: 16, cursor: "pointer", color: C.sub, appearance: "none", textAlign: "center", padding: 6 }} title="Move to another list">
                      <option value="">⇄</option>
                      {live.filter((l) => l.id !== active.id).map((l) => <option key={l.id} value={l.id}>Move to {l.name}</option>)}
                    </select>
                  )}
                  <button onClick={() => removeItem(it.id)} aria-label={`Remove ${it.name}`} style={{ border: "none", background: "transparent", color: C.sub, fontSize: 16, cursor: "pointer", padding: 6 }}>✕</button>
                </div>
              ))}
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
            <button onClick={deleteList} style={{ border: "none", background: sureDelete ? C.blush : "transparent", color: sureDelete ? C.blushDeep : C.sub, borderRadius: 999, padding: "8px 14px", fontFamily: "inherit", fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
              {sureDelete ? `Tap again to delete “${active.name}”` : "Delete this list"}
            </button>
          </div>
        </Card>
      )}

      {/* the supermarket's weekly staples */}
      {store.staples && !showHistory && (
        <Card>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <SectionTitle tint={C.mint}>Standard weekly items</SectionTitle>
            <BigButton tint="#F1F6FC" style={{ minHeight: 40, padding: "6px 14px" }} onClick={() => setEditStd((e) => !e)}>{editStd ? "Done" : "Edit"}</BigButton>
          </div>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 12 }}>Tap “Weekly staples” above to add any of these that aren't already on the list.</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {s.standard.map((name) => (
              <span key={name} style={{ display: "inline-flex", alignItems: "center", gap: 8, background: "#EAF7F0", color: C.mintDeep, borderRadius: 999, padding: "8px 14px", fontWeight: 700, fontSize: 14 }}>
                {name}
                {editStd && <button onClick={() => removeStd(name)} aria-label={`Remove ${name} from staples`} style={{ border: "none", background: "transparent", color: C.mintDeep, cursor: "pointer", fontSize: 14 }}>✕</button>}
              </span>
            ))}
            {s.standard.length === 0 && <span style={{ color: C.sub }}>No staples yet.</span>}
          </div>
          {editStd && (
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <input value={stdDraft} placeholder="Add a staple…" onChange={(e) => setStdDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addStd()} style={field} />
              <BigButton tint={C.mint} deep={C.mintDeep} onClick={addStd}>Add</BigButton>
            </div>
          )}
        </Card>
      )}
      {snap && <SnapView listName={active.name} items={active.items} onClose={() => setSnap(false)} />}
    </div>
  );
}
