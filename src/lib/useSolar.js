// Home Hub — src/lib/useSolar.js
// Keeps the latest solar reading for the whole app (the Solar page, and the generator banner on every page).
// Online: asks the backend every 30 s while the screen is on (the backend asks VRM at most every 25 s).
// Folder copy, or VRM not connected yet: sample data, clearly labelled.
import { useCallback, useEffect, useRef, useState } from "react";
import { solarSettings } from "../core/solar.js";
import { sampleSolar, sampleSolarHistory, solarApi } from "./integrations.js";

export function useSolar(hub, settings) {
  const [live, setLive] = useState(null);
  const [history, setHistory] = useState(null);
  const cfgRef = useRef(solarSettings(settings));
  cfgRef.current = solarSettings(settings);
  const online = hub.online;

  const refresh = useCallback(async () => {
    if (!online) { setLive(sampleSolar(new Date(), cfgRef.current)); return; }
    try {
      const r = await solarApi.live();
      setLive(r.configured ? r : { ...sampleSolar(new Date(), cfgRef.current), notConnected: true });
    } catch (e) {
      setLive((prev) => ({ ...(prev || {}), configured: true, ok: false, message: e.message }));
    }
  }, [online]);

  const loadHistory = useCallback(async () => {
    if (!online) { setHistory(sampleSolarHistory()); return; }
    try {
      const r = await solarApi.history();
      setHistory(r.configured ? r : { ...sampleSolarHistory(), notConnected: true });
    } catch (e) { setHistory({ ok: false, message: e.message }); }
  }, [online]);

  useEffect(() => {
    if (!hub.backend) return undefined;
    refresh();
    const t = setInterval(() => { if (document.visibilityState !== "hidden") refresh(); }, online ? 30_000 : 60_000);
    const wake = () => { if (document.visibilityState !== "hidden") refresh(); }; // screen woken / app switched back to
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => { clearInterval(t); window.removeEventListener("focus", wake); document.removeEventListener("visibilitychange", wake); };
  }, [hub.backend, online, refresh]);

  return { live, history, refresh, loadHistory };
}

export { generatorBanner } from "../core/solar.js"; // the banner rule lives in core so it's tested
