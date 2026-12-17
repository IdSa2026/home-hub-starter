// Home Hub — src/modules/meals/SnapView.jsx
// A full-screen, high-contrast copy of the shopping list made for the Woolworths app's
// "Snap & Shop" feature: open the Woolworths app, choose Snap & Shop, photograph this screen.
import { shoppingLabel } from "../../core/meals.js";
import { C } from "../../ui/theme.js";

const CATS = ["Produce", "Meat", "Dairy", "Bakery", "Frozen", "Pantry", "Other"];

export function SnapView({ listName, items, onClose }) {
  const open = items.filter((i) => !i.done);
  return (
    <div role="dialog" aria-label="Snap & Shop view" style={{ position: "fixed", inset: 0, zIndex: 160, background: "#FFFFFF", color: "#111", overflowY: "auto", fontFamily: "system-ui, 'Segoe UI', sans-serif" }}>
      <div style={{ position: "sticky", top: 0, background: "#FFFFFF", borderBottom: "2px solid #111", padding: "14px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 26, fontWeight: 800 }}>Shopping list — {listName}</div>
          <div style={{ fontSize: 14, color: "#444" }}>In the Woolworths app: <b>Snap &amp; Shop</b> → photograph this screen. Scroll and snap again if the list is long.</div>
        </div>
        <button onClick={onClose} style={{ border: "2px solid #111", background: "#fff", borderRadius: 14, padding: "10px 20px", fontSize: 17, fontWeight: 800, cursor: "pointer" }}>Close</button>
      </div>
      {open.length === 0 && <div style={{ padding: 30, fontSize: 20 }}>Nothing left to buy on this list.</div>}
      <div style={{ columnWidth: 320, columnGap: 40, padding: "20px 28px" }}>
        {CATS.map((cat) => {
          const list = open.filter((i) => (i.category || "Other") === cat);
          if (!list.length) return null;
          return (
            <div key={cat} style={{ breakInside: "avoid", marginBottom: 18 }}>
              <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase", color: "#555", borderBottom: "1px solid #ccc", paddingBottom: 4, marginBottom: 6 }}>{cat}</div>
              {list.map((i) => (
                <div key={i.id} style={{ fontSize: 26, lineHeight: 1.45, fontWeight: 600 }}>
                  {i.name}{shoppingLabel(i) ? <span style={{ color: "#444", fontWeight: 500 }}> — {shoppingLabel(i)}</span> : null}
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <div style={{ padding: "0 28px 24px", fontSize: 13, color: C.sub }}>{open.length} items</div>
    </div>
  );
}
