// Home Hub — src/modules/settings/StatusCard.jsx
// v1.30.0 — Settings → "Is everything working?": each connection's last sync in plain words, and (parents)
// the automatic backups: back up now, download one, or restore one (parent PIN; a safety copy is taken first).
import { useEffect, useState } from "react";
import { backupsApi } from "../../lib/useStatus.js";
import { BigButton, Card, SectionTitle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

const DOT = { ok: C.mintDeep, warn: C.butterDeep, error: C.blushDeep, off: "#B8C4D3" };
const WORD = { ok: "OK", warn: "Check", error: "Needs attention", off: "Not set up" };
const REASON = { nightly: "Nightly", manual: "Backed up by hand", "before-restore": "Safety copy (before a restore)" };
const when = (ms) => new Date(ms).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function StatusCard({ status, isParent, notify }) {
  const [backups, setBackups] = useState(null);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(null);   // the backup being restored
  const [pin, setPin] = useState("");
  const [showAll, setShowAll] = useState(false);
  const load = () => backupsApi.list().then((r) => setBackups(r.backups)).catch(() => setBackups([]));
  useEffect(() => { if (isParent) load(); }, [isParent]);

  const backUp = async () => {
    setBusy(true);
    try { const r = await backupsApi.now(); setBackups(r.backups); notify("Backed up ✓", C.mint); status.refresh(); }
    catch (e) { notify(`Couldn't back up — ${e.message}`, C.blush); }
    setBusy(false);
  };
  const restore = async () => {
    setBusy(true);
    try {
      const r = await backupsApi.restore(restoring.key, pin);
      notify(`Restored the backup from ${when(restoring.at)} — the screens update in a moment. A safety copy of before was kept.`, C.mint);
      setRestoring(null); setPin(""); load();
    } catch (e) { notify(e.message, C.blush); }
    setBusy(false);
  };
  const lines = status.lines || [];
  const bad = lines.filter((l) => l.level === "error").length;
  const shown = showAll ? backups || [] : (backups || []).slice(0, 6);

  return (
    <Card data-testid="status-card">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
        <SectionTitle tint={bad ? C.blush : C.mint}>Is everything working?</SectionTitle>
        <span style={{ flex: 1 }} />
        <BigButton tint="#F1F6FC" style={{ minHeight: 40, padding: "6px 14px" }} onClick={() => status.refresh()}>Check again</BigButton>
      </div>
      {!status.lines && <div style={{ color: C.sub, fontSize: 14 }}>Checking…</div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {lines.map((l) => (
          <div key={l.id} data-testid={`status-${l.id}`} data-level={l.level} style={{ display: "flex", gap: 10, alignItems: "flex-start", background: l.level === "error" ? "#FFF0F3" : "#F7FAFE", borderRadius: 14, padding: "9px 12px" }}>
            <span style={{ width: 12, height: 12, borderRadius: 6, background: DOT[l.level], marginTop: 4, flexShrink: 0 }} aria-label={WORD[l.level]} />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontWeight: 600, fontSize: 14.5, color: C.ink }}>{l.label}</span>
              <span style={{ display: "block", fontSize: 13, color: C.sub }}>{l.detail}{l.fix ? <b style={{ color: C.ink, fontWeight: 600 }}> {l.fix}</b> : null}</span>
            </span>
          </div>
        ))}
      </div>

      {isParent && (
        <div data-testid="backups" style={{ marginTop: 16, borderTop: `1px solid ${C.line}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 700, fontSize: 15.5, color: C.ink, flex: 1 }}>Automatic backups</span>
            <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 42 }} onClick={backUp}>{busy && !restoring ? "Backing up…" : "Back up now"}</BigButton>
          </div>
          <div style={{ fontSize: 13, color: C.sub }}>Every night after 2 am, everything (calendar, recipes, tasks, lists, the first-foods chart…) is saved online and kept for 30 days. Sign-ins and keys are never in a backup; photos are already stored safely online.</div>
          {backups && backups.length === 0 && <div style={{ fontSize: 13.5, color: C.sub }}>No backups yet.</div>}
          {shown.map((b) => (
            <div key={b.key} data-testid="backup-row" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", background: "#F7FAFE", borderRadius: 12, padding: "8px 12px" }}>
              <span style={{ flex: 1, minWidth: 180, fontSize: 14, color: C.ink }}><b>{when(b.at)}</b> <span style={{ color: C.sub }}>· {REASON[b.reason] || b.reason} · {Math.max(1, Math.round(b.size / 1024))} KB</span></span>
              <a href={backupsApi.downloadUrl(b.key)} download style={{ fontSize: 13.5, fontWeight: 600, color: C.blueDeep, textDecoration: "none", padding: "6px 8px" }}>Download</a>
              <button onClick={() => { setRestoring(b); setPin(""); }} style={{ border: "none", background: "transparent", color: C.blushDeep, fontWeight: 600, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit", padding: "6px 8px" }}>Restore…</button>
            </div>
          ))}
          {backups && backups.length > 6 && <button onClick={() => setShowAll((s) => !s)} style={{ border: "none", background: "transparent", color: C.blueDeep, fontWeight: 600, cursor: "pointer", alignSelf: "flex-start", fontFamily: "inherit" }}>{showAll ? "Show fewer" : `Show all ${backups.length}`}</button>}
          {restoring && (
            <div data-testid="restore-confirm" style={{ background: "#FFF0F3", borderRadius: 14, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ fontSize: 14, color: C.ink }}><b>Put everything back to {when(restoring.at)}?</b> Changes since then (events, lists, ticks…) will be replaced on every device. A safety copy of how things are now is saved first, so this can be undone.</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="Parent PIN" aria-label="Parent PIN to restore"
                  style={{ width: 130, borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 16, letterSpacing: 4 }} />
                <BigButton tint={C.blush} deep={C.blushDeep} onClick={restore}>{busy ? "Restoring…" : "Restore"}</BigButton>
                <BigButton tint="#FFFFFF" onClick={() => setRestoring(null)}>Cancel</BigButton>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// Home: one line when something needs attention (tap → Settings).
export function StatusWarning({ warning, go }) {
  if (!warning) return null;
  return (
    <button data-testid="status-warning" onClick={() => go("settings")}
      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", border: "none", borderRadius: 18, background: warning.level === "error" ? "#FFE8EE" : "#FFF4D1", padding: "10px 14px", cursor: "pointer", fontFamily: "inherit" }}>
      <span style={{ fontSize: 18 }}>⚠️</span>
      <span style={{ flex: 1, fontSize: 14, color: C.ink }}><b>{warning.label}:</b> {warning.detail}{warning.fix ? ` ${warning.fix}` : ""}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: C.blueDeep }}>Settings →</span>
    </button>
  );
}
