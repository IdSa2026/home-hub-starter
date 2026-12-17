// Home Hub — src/modules/meals/ShopChecklist.jsx (1.34.0)
// The rows of a shopping review (the week's list, and "only what's missing" after planning): one line per thing
// (duplicates already merged), a tick to buy it, and an "In pantry" tick. "In pantry" asks how much is on hand,
// puts that in the pantry straight away, and the line drops off — or shrinks to what's still needed.
// Unticking "In pantry" takes it back out of the pantry and puts the line back as it was.
import { useEffect, useRef, useState } from "react";
import { C } from "../../ui/theme.js";
import { amountLabel, listAdditions } from "../../core/consolidate.js";
import { setOnHand, stillToBuy, undoOnHand } from "../../core/pantry.js";
import { newId } from "../../core/ids.js";

export const toAdd = listAdditions;

function AskAmount({ item, onSave, onCancel }) {
  const [amount, setAmount] = useState(item.amount ? String(item.amount) : "");
  const [unit, setUnit] = useState(item.unit || "");
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.focus(); }, []);
  const ok = amount.trim() !== "" && isFinite(Number(amount)) && Number(amount) >= 0;
  const field = { border: `1.5px solid ${C.line}`, borderRadius: 10, padding: "8px 10px", fontSize: 15, fontFamily: "inherit", color: C.ink, background: "#FFFFFF", minHeight: 40 };
  return (
    <form data-testid="on-hand-ask" onSubmit={(e) => { e.preventDefault(); if (ok) onSave(Number(amount), unit.trim()); }}
      style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "6px 10px 10px 40px" }}>
      <span style={{ fontSize: 14, color: C.ink, fontWeight: 600 }}>How much do you have?</span>
      <input ref={ref} aria-label={`Amount of ${item.name} on hand`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ ...field, width: 90 }} />
      <input aria-label={`Unit for ${item.name}`} placeholder="unit" value={unit} onChange={(e) => setUnit(e.target.value)} style={{ ...field, width: 80 }} />
      <button type="submit" disabled={!ok} style={{ border: "none", borderRadius: 999, padding: "8px 16px", minHeight: 40, background: ok ? C.mintDeep : C.line, color: "#fff", fontWeight: 700, fontFamily: "inherit", cursor: ok ? "pointer" : "default" }}>Add to pantry</button>
      <button type="button" onClick={onCancel} style={{ border: "none", background: "transparent", color: C.sub, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", minHeight: 40 }}>Cancel</button>
    </form>
  );
}

function Row({ x, onBuy, onPantry, onSave, onCancel }) {
  const shown = amountLabel(x);
  const have = x.onHand;
  return (
    <div data-testid="shop-row" data-name={x.name} style={{ background: "#FFFFFF", borderRadius: 12, marginBottom: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "4px 10px", fontSize: 15 }}>
        <input type="checkbox" aria-label={`Buy ${x.name}`} checked={!!x.keep} onChange={onBuy} style={{ width: 20, height: 20, accentColor: C.mintDeep, flexShrink: 0 }} />
        <span style={{ fontWeight: 800, minWidth: 64, color: x.keep ? C.ink : C.sub }}>{shown}</span>
        <span style={{ flex: 1, minWidth: 0, color: x.keep ? C.ink : C.sub, textDecoration: x.keep ? "none" : "line-through" }}>
          {x.name}{x.topUp ? <span style={{ color: C.sub, fontSize: 12 }}> (top-up)</span> : null}
          {x.merged > 1 && <span data-testid="merged" style={{ color: C.sub, fontSize: 12 }}> · {x.merged} combined</span>}
          {x.sources && x.sources.length > 0 && <span style={{ display: "block", fontSize: 12, color: C.sub, textDecoration: "none" }}>{x.sources.join(", ")}</span>}
        </span>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 700, color: have ? C.mintDeep : C.sub, cursor: "pointer", whiteSpace: "nowrap", minHeight: 40 }}>
          <input type="checkbox" aria-label={`In pantry: ${x.name}`} checked={!!(have || x.asking)} onChange={onPantry} style={{ width: 18, height: 18, accentColor: C.mintDeep }} />
          In pantry
        </label>
      </div>
      {x.asking && <AskAmount item={x} onSave={onSave} onCancel={onCancel} />}
      {have && (
        <div data-testid="on-hand" style={{ padding: "0 10px 8px 40px", fontSize: 13, color: C.mintDeep, fontWeight: 600 }}>
          🏠 {amountLabel({ amount: have.amount, unit: have.unit }) || "Some"} in the pantry now.{" "}
          {have.left === null ? "Tick Buy if you still need more." : have.left > 0 ? `Buy ${amountLabel({ amount: have.left, unit: x.unit })} more.` : "Nothing to buy."}
        </div>
      )}
    </div>
  );
}

// items: [{ name, amount, unit, also?, category, sources, keep, … }]; setItems(updater).
// groups: optional aisle order — rows are shown under aisle headings.
export function ShopChecklist({ items, setItems, pantry, setPantry, todayKey, groups }) {
  const patch = (i, p) => setItems((list) => list.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const onPantry = (i) => {
    const x = items[i];
    if (x.asking) return patch(i, { asking: false });
    if (!x.onHand) return patch(i, { asking: true });
    // taken back: the pantry as it was, the line as it was
    if (setPantry) setPantry(undoOnHand(pantry, x.onHand.undo));
    const { onHand, ...rest } = x;
    setItems((list) => list.map((y, j) => (j === i ? { ...rest, amount: onHand.need.amount, unit: onHand.need.unit, keep: true } : y)));
  };
  const onSave = (i, amount, unit) => {
    const x = items[i];
    const r = setOnHand(pantry, { name: x.name, amount, unit, category: x.category }, todayKey, () => newId("pan"));
    if (setPantry && r.undo) setPantry(r.pantry);
    const left = stillToBuy({ amount: x.amount, unit: x.unit }, { amount, unit });
    patch(i, { asking: false, onHand: { amount, unit, left, undo: r.undo, need: { amount: x.amount, unit: x.unit } },
      keep: left === null ? false : left > 0, amount: left === null || left === 0 ? x.amount : left });
  };
  const row = (x, i) => <Row key={x.name + "|" + i} x={x} onBuy={() => patch(i, { keep: !x.keep })} onPantry={() => onPantry(i)}
    onSave={(a, u) => onSave(i, a, u)} onCancel={() => patch(i, { asking: false })} />;
  if (!groups) return <div data-testid="shop-checklist">{items.map(row)}</div>;
  return (
    <div data-testid="shop-checklist">
      {groups.map((cat) => {
        const here = items.map((x, i) => [x, i]).filter(([x]) => (groups.includes(x.category) ? x.category : groups[groups.length - 1]) === cat);
        if (!here.length) return null;
        return (
          <div key={cat} style={{ marginBottom: 8 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: C.mintDeep, letterSpacing: 1, textTransform: "uppercase", margin: "6px 0" }}>{cat}</div>
            {here.map(([x, i]) => row(x, i))}
          </div>
        );
      })}
    </div>
  );
}
