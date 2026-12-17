// Home Hub — src/modules/tasks/Rewards.jsx
// Rewards shop: kids spend stars on rewards; a parent approves or declines each request.
import { useState } from "react";
import { canAfford, wallet } from "../../core/gamification.js";
import { BigButton, Card, MemberAvatar, SectionTitle, chipStyle } from "../../ui/atoms.jsx";
import { C } from "../../ui/theme.js";

const field = { borderRadius: 12, border: `1.5px solid ${C.line}`, padding: "10px 12px", fontFamily: "inherit", fontSize: 15 };

export function Rewards({ members, game, parent }) {
  const [shopperId, setShopperId] = useState(members[0] && members[0].id);
  const [editing, setEditing] = useState(null);
  const shopper = members.find((m) => m.id === shopperId) || members[0];
  if (!shopper) return null;
  const w = wallet(game.bank, game.redemptions, shopper.id);
  const pending = game.redemptions.filter((r) => r.status === "pending");
  const history = game.redemptions.filter((r) => r.status !== "pending").slice(-8).reverse();
  const nameOf = (id) => (members.find((m) => m.id === id) || { name: "?" }).name;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <SectionTitle tint={C.butter}>Rewards shop</SectionTitle>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {members.map((m) => (
              <button key={m.id} onClick={() => setShopperId(m.id)} style={{ ...chipStyle(m.id === shopper.id), display: "flex", alignItems: "center", gap: 6, padding: "5px 14px 5px 5px" }}>
                <MemberAvatar member={m} size={26} /> {m.name}
              </button>
            ))}
          </div>
        </div>
        <div style={{ fontSize: 15, color: C.ink, fontWeight: 700, margin: "2px 0 14px" }}>
          {shopper.name} has <span style={{ color: C.butterDeep, fontSize: 20 }}>⭐ {w.available}</span> to spend
          {w.pending > 0 && <span style={{ color: C.sub, fontWeight: 600 }}> · {w.pending} waiting for approval</span>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(190px,1fr))", gap: 12 }}>
          {game.rewards.map((rw) => {
            const ok = canAfford(w, rw.cost);
            return (
              <div key={rw.id} style={{ borderRadius: 20, padding: 16, background: ok ? "#FFF8E1" : "#F6F9FD", border: `1px solid ${C.line}`, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 34 }}>{rw.emoji}</div>
                <div style={{ fontWeight: 800, color: C.ink, fontSize: 15.5, flex: 1 }}>{rw.title}</div>
                <div style={{ fontWeight: 800, color: C.butterDeep }}>⭐ {rw.cost}</div>
                <BigButton tint={ok ? C.butter : "#E8EFF8"} deep={ok ? C.butterDeep : C.sub} style={{ minHeight: 44, padding: "8px 12px", fontSize: 14.5 }}
                  onClick={() => game.requestReward(shopper, rw)}>
                  {ok ? "Ask for it" : `Need ${rw.cost - w.available} more`}
                </BigButton>
                <button onClick={() => parent.require(() => setEditing({ ...rw, cost: String(rw.cost) }), "Enter the parent PIN to edit rewards")}
                  style={{ border: "none", background: "transparent", color: C.sub, fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Edit</button>
              </div>
            );
          })}
          <button onClick={() => parent.require(() => setEditing({ id: null, title: "", emoji: "🎁", cost: "50" }), "Enter the parent PIN to add rewards")}
            style={{ borderRadius: 20, border: `2px dashed ${C.line}`, background: "transparent", cursor: "pointer", color: C.sub, fontWeight: 800, fontFamily: "inherit", minHeight: 150, fontSize: 15 }}>
            ＋ Add a reward
          </button>
        </div>
        {editing && (
          <div style={{ marginTop: 14, background: "#FFF8E1", borderRadius: 16, padding: 14, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input aria-label="Reward emoji" value={editing.emoji} onChange={(e) => setEditing({ ...editing, emoji: e.target.value })} style={{ ...field, width: 60, textAlign: "center", fontSize: 22 }} />
            <input aria-label="Reward name" value={editing.title} placeholder="Reward" onChange={(e) => setEditing({ ...editing, title: e.target.value })} style={{ ...field, flex: 1, minWidth: 160 }} />
            <input aria-label="Cost in stars" value={editing.cost} inputMode="numeric" onChange={(e) => setEditing({ ...editing, cost: e.target.value.replace(/\D/g, "") })} style={{ ...field, width: 90, textAlign: "center" }} />
            <BigButton tint={C.butter} deep={C.butterDeep} style={{ minHeight: 44 }} onClick={() => { game.saveReward(editing); setEditing(null); }}>Save</BigButton>
            {editing.id && <BigButton tint={C.blush} deep={C.blushDeep} style={{ minHeight: 44 }} onClick={() => { game.removeReward(editing.id); setEditing(null); }}>Delete</BigButton>}
            <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={() => setEditing(null)}>Cancel</BigButton>
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle tint={C.lilac}>Waiting for a parent {pending.length > 0 && `(${pending.length})`}</SectionTitle>
        {pending.length === 0 && <div style={{ color: C.sub }}>No requests right now.</div>}
        {pending.map((r) => (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 12, background: "#EEF5FE", borderRadius: 16, padding: "10px 14px", marginBottom: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 26 }}>{r.emoji}</span>
            <div style={{ flex: 1, minWidth: 140 }}>
              <div style={{ fontWeight: 800, color: C.ink }}>{nameOf(r.memberId)} · {r.title}</div>
              <div style={{ fontSize: 13, color: C.sub }}>⭐ {r.cost} · {new Date(r.at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}</div>
            </div>
            <BigButton tint={C.mint} deep={C.mintDeep} style={{ minHeight: 44 }} onClick={() => parent.require(() => game.decide(r.id, true), "Enter the parent PIN to approve")}>Approve</BigButton>
            <BigButton tint="#F1F6FC" style={{ minHeight: 44 }} onClick={() => parent.require(() => game.decide(r.id, false), "Enter the parent PIN to decline")}>Decline</BigButton>
          </div>
        ))}
        {history.length > 0 && (
          <>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: C.sub, margin: "14px 0 6px", textTransform: "uppercase", letterSpacing: 0.5 }}>Recent</div>
            {history.map((r) => (
              <div key={r.id} style={{ fontSize: 14, color: C.ink, padding: "4px 0" }}>
                {r.status === "approved" ? "✅" : "✖️"} {nameOf(r.memberId)} · {r.emoji} {r.title} · ⭐ {r.cost}
              </div>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}
