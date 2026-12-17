// Home Hub — src/ui/OnlineScreens.jsx
// What Home Hub online shows before the household is ready: sign-in problems, and first-time set-up.
// Plus the small sync pill in the top bar.
import { useRef, useState } from "react";
import { readBackup } from "../core/backup.js";
import { BigButton, Card } from "./atoms.jsx";
import { C } from "./theme.js";

const LOGOUT = "/cdn-cgi/access/logout";

function FullPage({ children }) {
  return (
    <div style={{ minHeight: "100vh", background: C.bg, display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
      fontFamily: "'Poppins','Segoe UI',system-ui,sans-serif", color: C.ink }}>
      <Card style={{ maxWidth: 560, width: "100%" }}>
        <div style={{ fontWeight: 600, fontSize: 28, marginBottom: 6 }}>🏠 Home Hub</div>
        {children}
      </Card>
    </div>
  );
}
const P = ({ children }) => <p style={{ fontSize: 16, lineHeight: 1.5, color: C.ink, margin: "10px 0" }}>{children}</p>;

export function AccessScreen({ access, email }) {
  if (access === "not-invited") return (
    <FullPage>
      <P><b>{email || "This email"}</b> hasn't been added to this family's Home Hub yet.</P>
      <P>Ask a parent to add it in <b>Settings → Family logins</b>, then come back here.</P>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
        <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => location.reload()}>Try again</BigButton>
        <BigButton tint="#F1F6FC" onClick={() => { location.href = LOGOUT; }}>Use a different email</BigButton>
      </div>
    </FullPage>
  );
  // A brand-new Home Hub (set up with the Deploy button) that isn't locked yet: nobody can use it until it is. (1.38.0)
  if (access === "not-locked") return (
    <FullPage>
      <P>Your Home Hub is online, but it isn't <b>locked</b> yet — until it is, it won't open, so no one else can see your family's things.</P>
      <ol style={{ fontSize: 15.5, lineHeight: 1.6, paddingLeft: 22, margin: "8px 0" }} data-testid="lock-steps">
        <li>In Cloudflare, open <b>Workers &amp; Pages</b> and click your Home Hub.</li>
        <li>Go to <b>Settings → Domains &amp; Routes</b>. Next to the <b>workers.dev</b> address, choose <b>Enable Cloudflare Access</b>.</li>
        <li>Open <b>Manage Cloudflare Access</b> and add the email address of everyone in the family who'll use Home Hub (yours first).</li>
        <li>Come back here and tap <b>Try again</b>. You'll be asked for your email and sent a code.</li>
      </ol>
      <P>The setup guide that came with Home Hub has pictures of each step.</P>
      <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => location.reload()}>Try again</BigButton>
    </FullPage>
  );
  if (access === "unreachable") return (
    <FullPage>
      <P>Home Hub can't be reached right now. Check this device is connected to the internet.</P>
      <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => location.reload()}>Try again</BigButton>
    </FullPage>
  );
  return (
    <FullPage>
      <P>Please sign in to see your family's Home Hub.</P>
      <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => location.reload()}>Sign in</BigButton>
    </FullPage>
  );
}

// First visit to a brand-new online household (the first person to sign in is a parent).
export function SetupScreen({ isParent, onSetUp }) {
  const fileRef = useRef(null);
  const [backup, setBackup] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!isParent) return (
    <FullPage>
      <P>Home Hub is almost ready — a parent just needs to finish setting it up. Check back soon.</P>
      <BigButton tint={C.lilac} deep={C.lilacDeep} onClick={() => location.reload()}>Check again</BigButton>
    </FullPage>
  );

  const pick = async (file) => {
    setError("");
    try { setBackup(readBackup(await file.text())); } catch (e) { setError(e.message); setBackup(null); }
  };
  const go = async (household) => {
    setBusy(true); setError("");
    try { await onSetUp(household); } catch (e) { setError(e.message); setBusy(false); }
  };
  const c = backup && backup.counts;

  return (
    <FullPage>
      <P>Welcome! This is your family's own Home Hub, shared by every phone and tablet you add.</P>
      <P>Would you like to bring in what's on your kitchen tablet, or start fresh?</P>
      <div style={{ background: "#F7FAFE", borderRadius: 16, padding: 14, margin: "14px 0", fontSize: 14.5, color: C.sub, lineHeight: 1.5 }}>
        To bring it in: on the tablet, open Home Hub from its folder → <b>Settings → Backup → Save a backup file</b>. Then choose that file here.
      </div>
      <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: "none" }} data-testid="backup-file"
        onChange={(e) => e.target.files[0] && pick(e.target.files[0])} />
      {c ? (
        <div style={{ marginBottom: 12 }}>
          <P>Backup found: {c.events} events, {c.recipes} recipes, {c.members} family members, {c.todos} to-dos, {c.photos} photos.</P>
          <BigButton tint={C.mint} deep={C.mintDeep} onClick={() => !busy && go(backup.household)}>{busy ? "Setting up…" : "Use this backup"}</BigButton>
        </div>
      ) : (
        <BigButton tint={C.mint} deep={C.mintDeep} onClick={() => fileRef.current.click()}>Choose a backup file</BigButton>
      )}
      <div style={{ marginTop: 12 }}>
        <BigButton tint="#F1F6FC" onClick={() => !busy && go(null)}>{busy && !c ? "Setting up…" : "Start fresh"}</BigButton>
      </div>
      {error && <P><span style={{ color: C.blushDeep, fontWeight: 700 }}>{error}</span></P>}
    </FullPage>
  );
}

const PILL = {
  synced: { text: "✓ Synced", bg: C.mint, fg: C.mintDeep },
  saving: { text: "⟳ Saving…", bg: C.butter, fg: C.butterDeep },
  offline: { text: "○ Offline — will sync", bg: "#E8EFF8", fg: C.sub },
};
// Offline (1.31.0): says when this device last synced — everything still works, and catches up later.
export function SyncPill({ status, syncedAt }) {
  const p = PILL[status];
  if (!p) return null;
  const at = syncedAt ? new Date(syncedAt) : null;
  const when = at ? (Date.now() - syncedAt < 20 * 3600_000 ? at.toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit" }) : at.toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" })) : "";
  const text = status === "offline" && when ? `○ Offline · synced ${when}` : p.text;
  return (
    <span data-testid="sync-pill" title={status === "offline" ? "No internet right now. Everything still works here; changes go up when the connection is back." : "Home Hub online"}
      style={{ background: p.bg, color: p.fg, borderRadius: 999, padding: "8px 14px", fontWeight: 800, fontSize: 13, whiteSpace: "nowrap" }}>
      {text}
    </span>
  );
}
