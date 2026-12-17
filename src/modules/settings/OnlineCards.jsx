// Home Hub — src/modules/settings/OnlineCards.jsx
// Settings cards: Backup (always), and Home Hub online (signed-in email, family logins) when online.
import { useEffect, useState } from "react";
import { backupFileName, makeBackup } from "../../core/backup.js";
import { APP_VERSION } from "../../core/version.js";
import { BigButton, Card, SectionTitle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

export function BackupCard({ snapshot, online, notify }) {
  const save = () => {
    const blob = new Blob([JSON.stringify(makeBackup(snapshot(), APP_VERSION), null, 1)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = backupFileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    notify("Backup saved to this device's Downloads", C.mint);
  };
  return (
    <Card>
      <SectionTitle tint={C.mint}>Backup</SectionTitle>
      <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 12 }}>
        Saves everything — calendar, tasks and stars, recipes, lists{online ? "" : ", photos"} — as one file.
        {online ? " Photos stay safely online." : " Use it to keep a safe copy, or to move this tablet's data into Home Hub online."}
      </div>
      <BigButton tint={C.mint} deep={C.mintDeep} onClick={save}>Save a backup file</BigButton>
    </Card>
  );
}

export function OnlineCard({ hub, members, notify, inputS }) {
  const me = hub.me || {};
  const isParent = me.role === "parent";
  const [people, setPeople] = useState(null);
  const [draft, setDraft] = useState({ email: "", memberId: "", role: "child" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isParent) hub.backend.people.list().then(setPeople).catch(() => setPeople([]));
  }, [isParent, hub.backend]);

  const run = async (fn, ok) => {
    setBusy(true);
    try { setPeople(await fn()); if (ok) notify(ok, C.mint); } catch (e) { notify(e.message, C.blush); }
    setBusy(false);
  };
  const add = () => {
    const email = draft.email.trim().toLowerCase();
    if (!email) return;
    run(() => hub.backend.people.save({ ...draft, email }), `${email} can now sign in`);
    setDraft({ email: "", memberId: "", role: "child" });
  };
  const memberName = (id) => (members.find((m) => m.id === id) || {}).name;

  return (
    <Card>
      <SectionTitle tint={C.sky}>Home Hub online</SectionTitle>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ fontSize: 14.5, color: C.ink }}>
          Signed in as <b>{me.email}</b> {me.role && <span style={{ color: C.sub }}>({me.role})</span>}
        </div>
        <BigButton tint="#F1F6FC" style={{ minHeight: 42 }} onClick={() => { location.href = "/cdn-cgi/access/logout"; }}>Sign out</BigButton>
      </div>

      {isParent && (
        <>
          <div style={{ fontWeight: 800, fontSize: 15.5, margin: "14px 0 6px" }}>Family logins</div>
          <div style={{ fontSize: 13.5, color: C.sub, marginBottom: 10 }}>
            Who can open Home Hub on their phone. They sign in with their email and a one-time code — no passwords.
            Children can tick tasks, ask for rewards and use the lists, but can't change settings, tasks or rewards.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }} data-testid="people">
            {(people || []).map((p) => (
              <div key={p.email} style={{ display: "flex", alignItems: "center", gap: 10, background: "#F7FAFE", borderRadius: 14, padding: "8px 12px", flexWrap: "wrap" }}>
                <span style={{ flex: 1, minWidth: 160, fontWeight: 700 }}>{p.email}</span>
                <span style={{ color: C.sub, fontSize: 13.5 }}>{memberName(p.memberId) || "—"} · {p.role}</span>
                {p.email !== me.email && (
                  <button disabled={busy} onClick={() => run(() => hub.backend.people.remove(p.email), `${p.email} removed`)}
                    style={{ border: "none", background: "transparent", color: C.sub, fontSize: 18, cursor: "pointer", padding: 6 }} aria-label={`Remove ${p.email}`}>✕</button>
                )}
              </div>
            ))}
            {people === null && <div style={{ color: C.sub }}>Loading…</div>}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input value={draft.email} placeholder="their email address" type="email" onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              style={{ ...inputS, flex: 1, minWidth: 200 }} />
            <select value={draft.memberId} onChange={(e) => setDraft({ ...draft, memberId: e.target.value })} style={inputS} aria-label="Which family member">
              <option value="">Which member?</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} style={inputS} aria-label="Parent or child">
              <option value="child">Child</option>
              <option value="parent">Parent</option>
            </select>
            <BigButton tint={C.sky} deep={C.skyDeep} onClick={add}>Add login</BigButton>
          </div>
          <div style={{ fontSize: 12.5, color: C.sub, marginTop: 8 }}>
            New email? Also add it to the Access list in Cloudflare (DEPLOY.md, step 8c) so they're sent a sign-in code.
          </div>
        </>
      )}
    </Card>
  );
}
