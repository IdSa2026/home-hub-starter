// Home Hub — src/lib/useBirdChime.js (1.37.0)
// On the hour, a different Australian bird calls (6 am to 9 pm by default) — on the devices it's switched on for.
// Checked every 20 seconds; each hour plays once. Not while a timer is ringing.
import { useEffect, useRef } from "react";
import { chimeDue, chimeSettings, chimeText } from "../core/birdChime.js";
import { playBird } from "./birdSound.js";

export function useBirdChime({ settings, notify, alarming = false, loaded = true }) {
  const fired = useRef([]);
  const live = useRef({ alarming, notify });
  live.current = { alarming, notify };
  const cfg = chimeSettings(settings);
  const key = JSON.stringify(cfg);
  useEffect(() => {
    if (!loaded || !cfg.on) return undefined;
    const check = () => {
      const due = chimeDue(new Date(), cfg, fired.current);
      if (!due) return;
      fired.current = [...fired.current, due.key].slice(-30);
      if (live.current.alarming) return; // a timer is ringing: let it ring
      playBird(due.bird, cfg.volume);
      live.current.notify(chimeText(due.bird), "#E3F1DF");
    };
    check();
    const t = setInterval(check, 20000);
    return () => clearInterval(t);
  }, [key, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
}
