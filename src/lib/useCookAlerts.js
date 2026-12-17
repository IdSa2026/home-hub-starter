// Home Hub — src/lib/useCookAlerts.js (1.36.0)
// On the hub: a chime and a message when it's time to start cooking (and when an early step like marinating is
// due), each once. Checked every 30 seconds, like the calendar's alerts.
import { useEffect, useRef } from "react";
import { cookAlerts, cookingFor } from "../core/mealTimes.js";
import { findRecipeByTitle } from "../core/meals.js";
import { normalizeMealPlan } from "../core/recipes.js";
import { beep } from "./audio.js";

export function useCookAlerts({ mealPlan, recipes, settings, todayKey, notify, loaded = true }) {
  const fired = useRef([]);
  useEffect(() => {
    if (!loaded || !todayKey) return undefined;
    const check = () => {
      const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
      const items = cookingFor(normalizeMealPlan(mealPlan), recipes, settings || {}, todayKey, findRecipeByTitle);
      for (const a of cookAlerts(items, todayKey, nowMin, fired.current)) {
        fired.current = [...fired.current, a.id].slice(-40);
        beep();
        notify(a.text, "#FFE6D3");
      }
    };
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, [mealPlan, recipes, settings, todayKey, notify, loaded]);
}
