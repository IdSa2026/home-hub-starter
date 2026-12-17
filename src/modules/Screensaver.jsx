// Home Hub — src/modules/Screensaver.jsx
// The resting screen: the family's photos in a fresh random order each time round, the time, date and
// weather, and every 10 photos the Home view for a minute (1.21.0). Tap anywhere to wake.
import { useState, useEffect } from "react";
import { HOME_SECONDS, advanceShow, current, homeDue, photoFit, startShow } from "../core/screensaver.js";

function Slide({ photo }) {
  const [fit, setFit] = useState("cover");
  const onLoad = (e) => setFit(photoFit(e.target.naturalWidth, e.target.naturalHeight, window.innerWidth, window.innerHeight));
  return (
    <div key={photo.id} style={{ position: "absolute", inset: 0, animation: "ssFade 1.2s ease-out" }}>
      {fit === "contain" && (
        <img src={photo.data} alt="" aria-hidden="true"
          style={{ position: "absolute", inset: "-5%", width: "110%", height: "110%", objectFit: "cover", filter: "blur(28px) brightness(0.55)" }} />
      )}
      <img src={photo.data} alt="" onLoad={onLoad} data-fit={fit}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: fit, animation: "ssDrift 18s ease-in-out infinite alternate" }} />
    </div>
  );
}

export function Screensaver({ photos, rotationSeconds, now, weather, onDismiss, homeView }) {
  const n = photos.length;
  const [show, setShow] = useState(() => startShow(n));
  const [home, setHome] = useState(false);
  const hasHome = !!homeView; // (the Home view itself is rebuilt every second with the clock — never a reason to restart the timer)

  useEffect(() => {
    if (!n) return undefined;
    const t = setTimeout(() => {
      if (home) { setHome(false); setShow((s) => advanceShow(s, n)); return; }
      if (hasHome && homeDue(show.count)) { setHome(true); return; }   // after every 10th photo: Home for a minute
      setShow((s) => advanceShow(s, n));
    }, (home ? HOME_SECONDS : Math.max(2, rotationSeconds)) * 1000);
    return () => clearTimeout(t);
  }, [show, home, n, rotationSeconds, hasHome]);

  // Try to go true full-screen (kiosk); harmless if the browser blocks it.
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    return () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };
  }, []);

  const photo = n ? photos[current(show) % n] || photos[0] : null;
  const shade = "0 2px 16px rgba(0,0,0,0.7)";
  return (
    <div onClick={onDismiss} data-testid="screensaver" data-mode={home ? "home" : "photo"} data-count={show.count}
      style={{ position: "fixed", inset: 0, zIndex: 200, background: home ? "#EAF3FC" : "#000", cursor: "pointer", overflow: "hidden" }}>
      <style>{`
        @keyframes ssFade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes ssDrift { from { transform: scale(1) } to { transform: scale(1.05) } }
      `}</style>
      {home ? (
        <div style={{ position: "absolute", inset: 0, overflow: "hidden", animation: "ssFade 1s ease-out", padding: "max(16px, env(safe-area-inset-top)) 20px 20px" }} data-testid="screensaver-home">
          <div style={{ display: "flex", alignItems: "baseline", gap: 14, margin: "0 4px 12px", color: "#1D2433" }}>
            <span style={{ fontSize: "clamp(36px, 6vw, 64px)", fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
            <span style={{ fontSize: "clamp(16px, 2.4vw, 24px)", color: "#5F6B7E" }}>{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</span>
          </div>
          <div style={{ pointerEvents: "none" }}>{homeView}</div>
          <div style={{ position: "absolute", bottom: 14, left: 0, right: 0, textAlign: "center", fontSize: 13, color: "#5F6B7E" }}>Tap anywhere to wake</div>
        </div>
      ) : (
        <>
          {photo && <Slide key={photo.id} photo={photo} />}
          <div style={{ position: "absolute", left: "5%", right: "5%", bottom: "7%", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20, flexWrap: "wrap", color: "#fff", textShadow: shade, pointerEvents: "none" }}>
            <div>
              <div style={{ fontSize: "clamp(56px, 11vw, 120px)", fontWeight: 800, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
                {now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
              </div>
              <div style={{ fontSize: "clamp(18px, 3vw, 30px)", opacity: 0.92, marginTop: 6 }}>
                {now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
              </div>
            </div>
            {weather && weather.ok && (
              <div style={{ textAlign: "right" }} data-testid="screensaver-weather">
                <div style={{ fontSize: "clamp(40px, 7vw, 76px)", fontWeight: 700, lineHeight: 1 }}><span aria-hidden="true">{weather.icon}</span> {weather.temp}°</div>
                <div style={{ fontSize: "clamp(15px, 2.2vw, 22px)", opacity: 0.92, marginTop: 6 }}>
                  {weather.label}{weather.days && weather.days[0] ? ` · ${weather.days[0].hi}° / ${weather.days[0].lo}°` : ""}
                  {weather.days && weather.days[0] && weather.days[0].rainPct != null ? ` · rain ${weather.days[0].rainPct}%` : ""}
                </div>
              </div>
            )}
          </div>
          <div style={{ position: "absolute", bottom: 14, left: 0, right: 0, textAlign: "center", color: "#fff", fontSize: 13, opacity: 0.65, textShadow: shade, pointerEvents: "none" }}>Tap anywhere to wake</div>
        </>
      )}
    </div>
  );
}
