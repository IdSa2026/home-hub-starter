// Home Hub — src/lib/shell.js
// App-shell helpers: default settings, orientation detection, weather.
import { useState, useEffect, useCallback } from "react";
import { forecastUrl, parseForecast } from "../core/weather.js";
import { GOOGLE_REASONS } from "./useGoogle.js";

export const DEFAULT_SETTINGS = {
  standbyMinutes: 5,
  rotationSeconds: 8,
  weatherLat: "-33.8688",
  weatherLon: "151.2093",
  weatherLabel: "Sydney",
  tempUnit: "celsius",
  orientation: "auto", // auto | landscape | portrait
  nightMode: true, nightFrom: "21:00", nightTo: "06:00", // night mode (1.31.0)
};

// Detect device orientation; respects a manual override from settings.
export function useOrientation(override) {
  const read = () => (typeof window !== "undefined" && window.innerHeight > window.innerWidth ? "portrait" : "landscape");
  const [auto, setAuto] = useState(read);
  useEffect(() => {
    const on = () => setAuto(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  return override && override !== "auto" ? override : auto;
}

// A phone-sized screen (either way round): the compact phone layout with a 5-button menu (1.20.0).
export function usePhone() {
  const read = () => typeof window !== "undefined" && Math.min(window.innerWidth, window.innerHeight) < 500;
  const [phone, setPhone] = useState(read);
  useEffect(() => {
    const on = () => setPhone(read());
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  return phone;
}

// Weather (Open-Meteo, no key): now, the next 24 hours and 7 days, in one request.
// Refreshes on load and every 30 minutes. Returns refresh().
export function useWeather(settings, loaded, setWeather) {
  const refreshWeather = useCallback(async () => {
    try {
      const r = await fetch(forecastUrl({ lat: settings.weatherLat, lon: settings.weatherLon, unit: settings.tempUnit }));
      const f = parseForecast(await r.json());
      if (!f.ok) throw new Error("no forecast");
      const fresh = { ...f, updated: Date.now() };
      setWeather(fresh);
      try { localStorage.setItem("homehub:last-weather", JSON.stringify(fresh)); } catch { /* storage full or blocked */ }
    } catch (e) {
      console.error("weather", e);
      // No internet: the last forecast this device got (up to two days old), marked as such (1.31.0).
      let last = null;
      try { last = JSON.parse(localStorage.getItem("homehub:last-weather") || "null"); } catch { last = null; }
      if (last && last.ok && Date.now() - last.updated < 48 * 3600_000) setWeather((w) => (w && w.ok && !w.stale ? { ...w, stale: true } : { ...last, stale: true }));
      else setWeather((w) => ({ ...w, ok: false }));
    }
  }, [settings.weatherLat, settings.weatherLon, settings.tempUnit]);

  useEffect(() => {
    if (!loaded) return;
    refreshWeather();
    const t = setInterval(refreshWeather, 30 * 60 * 1000);
    return () => clearInterval(t);
  }, [loaded, refreshWeather]);

  return refreshWeather;
}

// Links into the app: ?go=solar (tapping a generator alert), ?hue=connected / ?hue=error (back from the Hue sign-in).
const HUE_REASONS = {
  declined: "Philips Hue access wasn't allowed — try Connect again and choose Allow",
  hue_state: "That Hue sign-in took too long — try Connect again",
  hue_token: "Philips Hue sign-in didn't work — try Connect again",
  hue_link: "The Hue bridge didn't respond — check it's plugged in and online, then try again",
  parents_only: "Only a parent can connect Philips Hue",
};
const XERO_REASONS = {
  declined: "Xero wasn't connected — you can try again from the Business page",
  xero_state: "That Xero sign-in link expired — tap Connect Xero again",
  xero_no_org: "No Xero organisation was picked — try again and choose your business",
  xero_client: "Xero didn't accept Home Hub's app details — check the Xero client ID and secret (DEPLOY.md)",
  parents_only: "Only a parent can connect Xero",
};
export function useLinkActions({ setModule, notify }) {
  useEffect(() => {
    if (typeof location === "undefined" || !location.search || !/^https?:$/.test(location.protocol)) return;
    const q = new URLSearchParams(location.search);
    const go = q.get("go"), hue = q.get("hue"), google = q.get("google"), xero = q.get("xero");
    if (["home", "solar", "smarthome", "calendar", "chores", "weather"].includes(go)) setModule(go);
    if (hue === "connected") { setModule("smarthome"); notify("Philips Hue connected — your rooms are on the Smart home page", "#BFE8D3"); }
    if (hue === "error") { setModule("settings"); notify(HUE_REASONS[q.get("reason")] || "Connecting Philips Hue didn't work — try again", "#F7CBD2"); }
    if (google === "connected") { setModule("settings"); notify("Google Calendar connected — choose which calendars to show under Calendars", "#BFE8D3"); }
    if (google === "error") { setModule("settings"); notify(GOOGLE_REASONS[q.get("reason")] || "Connecting Google Calendar didn't work — try again", "#F7CBD2"); }
    if (xero === "connected") { setModule("business"); notify("Xero connected — unlock Business to see your real figures", "#BFE8D3"); }
    if (xero === "error") { setModule("business"); notify(XERO_REASONS[q.get("reason")] || "Connecting Xero didn't work — try again", "#F7CBD2"); }
    if (go || hue || google || xero) history.replaceState(null, "", location.pathname + location.hash);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
