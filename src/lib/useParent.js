// Home Hub — src/lib/useParent.js
// Parent lock: who may open Settings, edit tasks, approve rewards and see the business dashboard.
//
// parent.require(action, why) runs `action` straight away if unlocked; otherwise it opens the
// PIN pad (or the "choose a PIN" pad if none is set yet) and runs it after a correct PIN.
import { useState, useCallback, useEffect } from "react";
import { checkPin, hashPin, isUnlocked, unlockUntil } from "../core/pin.js";

export function useParent(settings, setSettings, nowMs) {
  const [until, setUntil] = useState(0);
  const [prompt, setPrompt] = useState(null); // { why, action }
  const hasPin = !!settings.parentPinHash;
  const unlocked = isUnlocked(until, nowMs);

  // Relock as soon as the window expires.
  useEffect(() => { if (until && !unlocked) setUntil(0); }, [until, unlocked]);

  const require = useCallback((action, why) => {
    if (isUnlocked(until, Date.now())) { action && action(); return; }
    setPrompt({ id: Date.now(), why: why || "", action });
  }, [until]);

  // Always ask for the PIN, even if parent mode is already unlocked (used for the business dashboard).
  const requireFresh = useCallback((action, why) => {
    setPrompt({ id: Date.now(), why: why || "", action });
  }, []);

  const submit = useCallback((pin) => {
    if (!hasPin) {
      setSettings((s) => ({ ...s, parentPinHash: hashPin(pin) }));
    } else if (!checkPin(pin, settings.parentPinHash)) {
      return false;
    }
    setUntil(unlockUntil(Date.now()));
    const act = prompt && prompt.action;
    setPrompt(null);
    if (act) setTimeout(() => act(pin), 0);   // the PIN goes to the action (the Business page proves it to the server)
    return true;
  }, [hasPin, settings.parentPinHash, setSettings, prompt]);

  const changePin = useCallback(() => {
    // Must already be unlocked; then choose a new PIN.
    const doChange = () => setPrompt({ id: Date.now() + 1, why: "Choose a new PIN", action: null, forceSet: true });
    require(doChange, "Enter your current PIN to change it");
  }, [require]);

  const submitNew = useCallback((pin) => {
    setSettings((s) => ({ ...s, parentPinHash: hashPin(pin) }));
    setUntil(unlockUntil(Date.now()));
    setPrompt(null);
    return true;
  }, [setSettings]);

  return {
    hasPin, unlocked,
    secondsLeft: unlocked ? Math.ceil((until - nowMs) / 1000) : 0,
    require, requireFresh,
    lock: () => setUntil(0),
    changePin,
    prompt,                       // shown by App as a PinModal
    promptMode: prompt && (prompt.forceSet || !hasPin) ? "set" : "enter",
    submit: prompt && prompt.forceSet ? submitNew : submit,
    cancel: () => setPrompt(null),
  };
}
