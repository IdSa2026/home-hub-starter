// Home Hub — src/ui/NavBar.jsx
// The section buttons: a floating white menu down the left in landscape, a bar along the bottom in portrait,
// and on phones (1.20.0) four main sections plus "More", which opens every other section as a grid.
import { useState } from "react";
import { C, ICONS, MODULES, SHADOW } from "./theme.js";

// The phone's bottom bar: the sections used most on the go. Everything else is under More.
export const PHONE_TABS = ["home", "calendar", "recipes", "shopping"];
const MORE_ICON = "M5 12h.01M12 12h.01M19 12h.01";

function Item({ id, label, icon, locked, active, onClick, portrait }) {
  return (
    <button onClick={onClick} aria-current={active ? "page" : undefined}
      style={{
        border: "none", background: "none", cursor: "pointer", fontFamily: "inherit", padding: "1px 0",
        display: "flex", flexDirection: "column", alignItems: "center", gap: 2, flexShrink: 0,
        minWidth: portrait ? 64 : 76, minHeight: 48,
      }} data-nav={id} data-locked={locked ? "yes" : undefined}>
      <span style={{
        width: 46, height: 32, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center",
        background: active ? C.blue : "transparent", boxShadow: active ? "0 6px 14px rgba(30,116,218,0.3)" : "none",
      }}>
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke={active ? "#FFFFFF" : "#6E788A"} strokeWidth="1.9"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
      </span>
      <span style={{ fontSize: 10.5, lineHeight: 1.3, fontWeight: active ? 600 : 500, color: active ? C.blueDeep : C.sub, whiteSpace: "nowrap" }}>{label}</span>
    </button>
  );
}

function PhoneNav({ items, module, setModule }) {
  const [more, setMore] = useState(false);
  const tabs = PHONE_TABS.map((id) => items.find((it) => it.id === id)).filter(Boolean);
  const rest = items.filter((it) => !PHONE_TABS.includes(it.id));
  const inMore = rest.some((it) => it.id === module);
  const go = (id) => { setMore(false); setModule(id); };
  return (
    <>
      {more && (
        <div role="dialog" aria-label="More sections" onClick={() => setMore(false)}
          style={{ position: "fixed", inset: 0, zIndex: 120, background: "rgba(29,36,51,0.3)", display: "flex", alignItems: "flex-end" }}>
          <div onClick={(e) => e.stopPropagation()} data-testid="more-sheet"
            style={{ width: "100%", background: C.card, borderRadius: "24px 24px 0 0", padding: "14px 12px calc(14px + env(safe-area-inset-bottom))", boxShadow: "0 -10px 30px rgba(20,40,80,0.18)" }}>
            <div style={{ width: 40, height: 5, borderRadius: 3, background: C.line, margin: "0 auto 12px" }} aria-hidden="true" />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
              {rest.map((it) => <Item key={it.id} {...it} portrait active={module === it.id} onClick={() => go(it.id)} />)}
            </div>
          </div>
        </div>
      )}
      <nav aria-label="Sections" style={{
        order: 2, display: "flex", flexDirection: "row", justifyContent: "space-around", padding: "6px 4px calc(6px + env(safe-area-inset-bottom))",
        background: C.card, boxShadow: "0 -6px 24px rgba(40,90,160,0.08)", flexShrink: 0,
      }}>
        {tabs.map((it) => <Item key={it.id} {...it} portrait active={module === it.id} onClick={() => go(it.id)} />)}
        <Item id="more" label={inMore ? (rest.find((it) => it.id === module) || {}).label : "More"} icon={inMore ? (rest.find((it) => it.id === module) || {}).icon : MORE_ICON}
          portrait active={inMore || more} onClick={() => setMore((m) => !m)} />
      </nav>
    </>
  );
}

export function NavBar({ portrait, phone, module, setModule, bizUnlocked }) {
  const items = [
    ...MODULES.map((m) => ({ id: m.id, label: m.label, locked: m.parentOnly && !bizUnlocked, icon: m.parentOnly && !bizUnlocked ? ICONS.lock : ICONS[m.id] })),
    { id: "settings", label: "Settings", icon: ICONS.settings },
  ];
  if (phone) return <PhoneNav items={items} module={module} setModule={setModule} />;
  return (
    <nav aria-label="Sections" style={portrait ? {
      order: 2, display: "flex", flexDirection: "row", gap: 2, padding: "6px 8px calc(8px + env(safe-area-inset-bottom))", background: C.card,
      boxShadow: "0 -6px 24px rgba(40,90,160,0.08)", overflowX: "auto", flexShrink: 0,
    } : {
      width: 92, margin: "14px 0 14px 14px", padding: "12px 0", display: "flex", flexDirection: "column", alignItems: "center",
      gap: 2, background: C.card, borderRadius: 30, boxShadow: SHADOW, flexShrink: 0, overflowY: "auto",
    }}>
      {!portrait && (
        <div style={{ width: 42, height: 42, borderRadius: 21, background: C.yellow, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 6, flexShrink: 0 }}
          title="Home Hub" aria-label="Home Hub" role="img">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={C.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS.home} /></svg>
        </div>
      )}
      {items.map((it) => (
        <Item key={it.id} {...it} portrait={portrait} active={module === it.id} onClick={() => setModule(it.id)} />
      ))}
    </nav>
  );
}
