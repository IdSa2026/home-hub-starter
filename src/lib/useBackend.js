// Home Hub — src/lib/useBackend.js
// Picks local or online storage at start-up (see backend.js) and tracks the sync status for the top bar.
import { useEffect, useState } from "react";
import { createBackend } from "./backend.js";

export function useBackend() {
  const [backend, setBackend] = useState(null);
  const [status, setStatus] = useState("");
  const [needsSetup, setNeedsSetup] = useState(false);
  useEffect(() => {
    let off = () => {};
    let alive = true;
    createBackend().then((b) => {
      if (!alive) return;
      setBackend(b);
      setNeedsSetup(!!b.info.needsSetup);
      off = b.onStatus(setStatus);
    });
    return () => { alive = false; off(); };
  }, []);
  const online = !!backend && backend.mode === "online";
  return {
    backend, status, online, needsSetup, setNeedsSetup,
    access: online ? backend.info.status : "ok", // ok | signed-out | not-locked | not-invited | unreachable | offline
    me: online ? backend.info.me : null,
  };
}
