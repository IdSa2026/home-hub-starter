// Home Hub — src/ui/Celebrate.jsx
// Confetti + message overlay for finished tasks, perfect days, level-ups and family goals.
// celebration: { id, size: "small" | "big", emoji, title, sub }
import { useEffect, useMemo } from "react";
import { C } from "./theme.js";
import { MemberAvatar } from "./atoms.jsx";

const COLOURS = [C.blue, C.yellow, "#F06D94", "#2FB57A", "#7DB8F5", "#FFD86B", C.lilacDeep, "#FF9FB8", "#7B5CE0"];

export function Celebration({ celebration, onDone }) {
  const big = celebration.size === "big";
  useEffect(() => {
    const t = setTimeout(onDone, big ? 2800 : 1300);
    return () => clearTimeout(t);
  }, [celebration.id, big, onDone]);

  const reduced = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pieces = useMemo(() => {
    if (reduced) return [];
    const n = big ? 70 : 22;
    return Array.from({ length: n }, (_, i) => ({
      left: big ? Math.random() * 100 : 40 + Math.random() * 20,
      delay: Math.random() * (big ? 0.5 : 0.15),
      dur: (big ? 2.0 : 1.0) + Math.random() * 0.8,
      size: 7 + Math.random() * 7,
      colour: COLOURS[i % COLOURS.length],
      drift: (Math.random() - 0.5) * (big ? 240 : 140),
      round: Math.random() > 0.5,
    }));
  }, [celebration.id, big, reduced]);

  return (
    <div onClick={onDone} style={{ position: "fixed", inset: 0, zIndex: 120, pointerEvents: big ? "auto" : "none", background: big ? "rgba(234,243,252,0.6)" : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <style>{`@keyframes hh-fall { 0% { transform: translate(0, -10vh) rotate(0deg); opacity: 1 } 100% { transform: translate(var(--drift), 100vh) rotate(540deg); opacity: 0.9 } }
        @keyframes hh-pop { 0% { transform: scale(0.6); opacity: 0 } 60% { transform: scale(1.06); opacity: 1 } 100% { transform: scale(1) } }`}</style>
      {pieces.map((p, i) => (
        <span key={i} style={{
          position: "absolute", top: big ? 0 : "30%", left: `${p.left}%`, width: p.size, height: p.round ? p.size : p.size * 0.5,
          borderRadius: p.round ? "50%" : 2, background: p.colour, "--drift": `${p.drift}px`,
          animation: `hh-fall ${p.dur}s ${p.delay}s ease-in forwards`,
        }} />
      ))}
      <div style={{
        animation: "hh-pop 0.35s ease-out", textAlign: "center", background: C.card, borderRadius: 28,
        padding: big ? "26px 34px" : "12px 22px 12px 12px", boxShadow: "0 16px 50px rgba(40,90,160,0.22)",
        maxWidth: "80vw", display: "flex", flexDirection: big ? "column" : "row", alignItems: "center", gap: big ? 6 : 12,
      }} data-testid="celebration">
        {celebration.member
          ? <MemberAvatar member={celebration.member} size={big ? 130 : 56} mood="happy" />
          : <div style={{ fontSize: big ? 54 : 26, lineHeight: 1.1 }}>{celebration.emoji}</div>}
        <div style={{ textAlign: big ? "center" : "left" }}>
          <div style={{ fontSize: big ? 26 : 17, fontWeight: 600, color: C.ink, marginTop: big ? 6 : 0 }}>{celebration.member && big ? `${celebration.emoji} ` : ""}{celebration.title}</div>
          {celebration.sub && <div style={{ fontSize: big ? 16 : 13.5, color: C.sub, fontWeight: 500, marginTop: 2 }}>{celebration.sub}</div>}
        </div>
      </div>
    </div>
  );
}
