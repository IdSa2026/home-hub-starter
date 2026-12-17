// Home Hub — src/modules/Business.jsx
// Parents-only business dashboard: money owed to you and bills to pay (from Xero).
// Shown only while parent mode is unlocked; locks with the screensaver.
import { useState, useEffect, useCallback } from "react";
import { dueLabel, formatMoney, summarisePayables, summariseReceivables } from "../core/xero.js";
import { loadBusiness, xeroApi } from "../lib/xero.js";
import { BigButton, Card, SectionTitle } from "../ui/atoms.jsx";
import { C } from "../ui/theme.js";

const OWED = { tint: "#D9EFE6", deep: "#2F7D62" };
const BILLS = { tint: "#E3E7F6", deep: "#4A5A9C" };
const WARN = C.blushDeep;

function Big({ label, value, colour, sub }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: C.sub, textTransform: "uppercase", letterSpacing: 0.6 }}>{label}</div>
      <div style={{ fontSize: 30, fontWeight: 900, color: colour, fontVariantNumeric: "tabular-nums", lineHeight: 1.15 }}>{value}</div>
      {sub && <div style={{ fontSize: 13, color: C.sub, fontWeight: 700 }}>{sub}</div>}
    </div>
  );
}

function Row({ who, what, amount, badge, badgeColour }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 4px", borderBottom: `1px dashed ${C.line}` }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, color: C.ink, fontSize: 15, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{who}</div>
        <div style={{ fontSize: 12.5, color: C.sub }}>{what}</div>
      </div>
      <span style={{ fontSize: 12, fontWeight: 800, color: badgeColour, background: badgeColour + "1A", borderRadius: 999, padding: "4px 10px", whiteSpace: "nowrap" }}>{badge}</span>
      <div style={{ fontWeight: 900, fontSize: 16, color: C.ink, minWidth: 92, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{formatMoney(amount, { cents: true })}</div>
    </div>
  );
}

// Where the figures come from, and connecting / disconnecting Xero (1.33.0).
function XeroBar({ data, onConnect, onDisconnect, busy }) {
  const [confirm, setConfirm] = useState(false);
  const note = (text, extra) => (
    <div role="note" data-testid="xero-note" style={{ background: "#FFF8E1", color: C.butterDeep, borderRadius: 14, padding: "10px 14px", fontWeight: 700, fontSize: 14, flex: 1, minWidth: 260, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 200 }}>{text}</span>{extra}
    </div>
  );
  const x = data.xero || {};
  const connectBtn = (label) => <BigButton tint={OWED.deep} style={{ minHeight: 40, padding: "8px 14px", color: "#fff" }} onClick={onConnect}>{busy ? "Opening Xero…" : label}</BigButton>;
  if (data.source === "sample") {
    if (!x.online) return note("Sample figures. Your real invoices and bills show here when Home Hub is online and connected to Xero.");
    if (!x.configured) return note("Sample figures. Xero isn't set up on Home Hub yet — it's a 5-minute job (DEPLOY.md, Xero step).");
    return note("Sample figures. Connect Xero to see your real invoices and bills — read-only: Home Hub can look, never change anything.", connectBtn("Connect Xero"));
  }
  if (data.needsConnect) return note(`${data.error} `, connectBtn("Connect Xero again"));
  return (
    <div style={{ flex: 1, minWidth: 260, display: "flex", flexDirection: "column", gap: 4 }}>
      <div data-testid="xero-live" style={{ fontSize: 13.5, color: C.sub, fontWeight: 700, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span>{data.organisation} · from Xero{data.asOf ? ` · updated ${new Date(data.asOf).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}` : ""}</span>
        <button onClick={() => (confirm ? onDisconnect() : setConfirm(true))} onBlur={() => setConfirm(false)}
          style={{ border: "none", background: confirm ? "#FFE2E9" : "transparent", color: confirm ? WARN : C.sub, borderRadius: 999, padding: "4px 10px", fontFamily: "inherit", fontWeight: 700, fontSize: 12.5, cursor: "pointer", textDecoration: confirm ? "none" : "underline" }}>
          {confirm ? "Tap again to disconnect Xero" : "Disconnect"}
        </button>
      </div>
      {data.error && <div data-testid="xero-stale" style={{ color: WARN, fontSize: 13, fontWeight: 700 }}>Couldn't refresh just now — {data.error.replace(/^./, (c) => c.toLowerCase())}{data.asOf ? " Showing the last figures." : ""}</div>}
    </div>
  );
}

export function BusinessModule({ todayKey, parent, portrait, online, pin, notify }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState({ owed: false, bills: false });
  const load = useCallback(async (refresh = false) => {
    setError("");
    try { setData(await loadBusiness(todayKey, { online, pin, refresh })); }
    catch (e) { setError(e.code === "wrong_pin" ? "The server didn't accept the PIN — lock and try again" : e.message || "Couldn't load the figures"); }
  }, [todayKey, online, pin]);
  useEffect(() => { load(); }, [load]);
  const connect = async () => { setBusy(true); try { await xeroApi.connect(); } catch (e) { setBusy(false); notify && notify(e.code === "xero_not_configured" ? "Xero isn't set up on Home Hub yet (DEPLOY.md, Xero step)" : e.message, "#F7CBD2"); } };
  const disconnect = async () => { try { await xeroApi.disconnect(); notify && notify("Xero disconnected — Home Hub no longer has access", "#BFE8D3"); load(); } catch (e) { notify && notify(e.message, "#F7CBD2"); } };

  if (error) return <Card><div style={{ color: WARN, fontWeight: 700 }}>{error}</div><BigButton tint="#F1F6FC" onClick={() => load()}>Try again</BigButton></Card>;
  if (!data) return <Card><div style={{ color: C.sub }}>Loading…</div></Card>;

  const owed = summariseReceivables(data.receivables, todayKey);
  const bills = summarisePayables(data.payables, todayKey);
  const ageing = [["Not yet due", owed.buckets.current, OWED.deep], ["1–30 days", owed.buckets.d1_30, C.butterDeep], ["31–60 days", owed.buckets.d31_60, C.peachDeep], ["60+ days", owed.buckets.d60plus, WARN]];
  const owedList = showAll.owed ? owed.list : owed.list.slice(0, 6);
  const billList = showAll.bills ? bills.list : bills.list.slice(0, 6);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <XeroBar data={data} onConnect={connect} onDisconnect={disconnect} busy={busy} />
        <div style={{ display: "flex", gap: 8 }}>
          <BigButton tint="#F1F6FC" style={{ minHeight: 42, padding: "8px 14px" }} onClick={() => load(true)}>↻ Refresh</BigButton>
          <BigButton tint={C.lilac} deep={C.lilacDeep} style={{ minHeight: 42, padding: "8px 14px" }} onClick={parent.lock}>🔒 Lock</BigButton>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: portrait ? "1fr" : "1fr 1fr", gap: 16, alignItems: "start" }}>
        <Card>
          <SectionTitle tint={OWED.tint}>Money owed to you</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
            <Big label="Outstanding" value={formatMoney(owed.total)} colour={OWED.deep} sub={`${owed.count} invoice${owed.count === 1 ? "" : "s"}`} />
            <Big label="Overdue" value={formatMoney(owed.overdue)} colour={owed.overdue ? WARN : C.sub} sub={`${owed.overdueCount} overdue`} />
          </div>
          <div aria-label="Ageing" style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", background: "#EEF3FA" }}>
            {ageing.map(([l, v, col]) => v > 0 && <div key={l} title={`${l}: ${formatMoney(v)}`} style={{ width: `${(v / (owed.total || 1)) * 100}%`, background: col }} />)}
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "8px 0 10px" }}>
            {ageing.map(([l, v, col]) => (
              <span key={l} style={{ fontSize: 12.5, color: C.sub, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 5, background: col }} />{l} <b style={{ color: C.ink }}>{formatMoney(v, { whole: true })}</b>
              </span>
            ))}
          </div>
          {owedList.map((inv) => (
            <Row key={inv.id} who={inv.contact} what={`${inv.number} · due ${new Date(inv.due + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
              amount={inv.amountDue} badge={dueLabel(-inv.daysOverdue)} badgeColour={inv.daysOverdue > 30 ? WARN : inv.daysOverdue > 0 ? C.peachDeep : OWED.deep} />
          ))}
          {owed.list.length === 0 && <div style={{ color: C.sub, padding: "8px 0" }}>Nothing owed — all paid up.</div>}
          {owed.list.length > 6 && <button onClick={() => setShowAll((s) => ({ ...s, owed: !s.owed }))} style={{ marginTop: 8, border: "none", background: "none", color: OWED.deep, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>{showAll.owed ? "Show fewer" : `Show all ${owed.list.length}`}</button>}
        </Card>

        <Card>
          <SectionTitle tint={BILLS.tint}>Bills to pay</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 14 }}>
            <Big label="Overdue" value={formatMoney(bills.overdue)} colour={bills.overdue ? WARN : C.sub} sub={`${bills.overdueCount} bill${bills.overdueCount === 1 ? "" : "s"}`} />
            <Big label="Next 7 days" value={formatMoney(bills.thisWeek)} colour={BILLS.deep} sub={`${bills.thisWeekCount} bill${bills.thisWeekCount === 1 ? "" : "s"}`} />
            <Big label="Later" value={formatMoney(bills.later)} colour={C.sub} />
          </div>
          {billList.map((b) => (
            <Row key={b.id} who={b.contact} what={`${b.number} · due ${new Date(b.due + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
              amount={b.amountDue} badge={dueLabel(b.daysUntil)} badgeColour={b.daysUntil < 0 ? WARN : b.daysUntil <= 7 ? BILLS.deep : C.sub} />
          ))}
          {bills.list.length === 0 && <div style={{ color: C.sub, padding: "8px 0" }}>No bills waiting.</div>}
          {bills.list.length > 6 && <button onClick={() => setShowAll((s) => ({ ...s, bills: !s.bills }))} style={{ marginTop: 8, border: "none", background: "none", color: BILLS.deep, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" }}>{showAll.bills ? "Show fewer" : `Show all ${bills.list.length}`}</button>}
          <div style={{ fontSize: 13, color: C.sub, marginTop: 12 }}>Total to pay: <b style={{ color: C.ink }}>{formatMoney(bills.total)}</b></div>
        </Card>
      </div>
    </div>
  );
}
