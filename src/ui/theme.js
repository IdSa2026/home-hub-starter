// Home Hub — src/ui/theme.js
// Shared look ("Sky", since 1.12.0): airy blue background, floating white cards, blue + yellow highlights.

/* ---------------- design tokens ---------------- */
// Every "Deep" colour reads on its own tint and on white (4.5:1 or better — tested in regression).
export const C = {
  bg: "#EAF3FC", card: "#FFFFFF", ink: "#1D2433", sub: "#5F6B7E",
  line: "#E3ECF7", soft: "#F1F6FC",
  blue: "#1E74DA", blueDeep: "#155BB0", yellow: "#FFC21A", pink: "#C42E5E",
  lilac: "#DCEBFD", lilacDeep: "#1A63BF",
  blush: "#FFE2E9", blushDeep: "#B4264F",
  mint: "#D8F2E4", mintDeep: "#1A7046",
  butter: "#FFF0C2", butterDeep: "#7A5600",
  sky: "#E0EEFC", skyDeep: "#155BB0",
  peach: "#FFE6D3", peachDeep: "#9E4A12",
};
export const SHADOW = "0 12px 32px rgba(40,90,160,0.08)";
export const FONT = "'Poppins','Segoe UI',system-ui,sans-serif";

// Simple line icons (24×24, drawn with a stroke) — one per section.
export const ICONS = {
  chores: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  weather: "M7 18a4 4 0 0 1-.6-7.96A5.5 5.5 0 0 1 17 9a4.5 4.5 0 0 1 .5 9zM9 21l1-2M13 21l1-2",
  recipes: "M4 11h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4",
  shopping: "M3 5h2l2 11h11l2-8H6M9 20h.01M17 20h.01",
  pantry: "M8 3h8v3H8zM6 6h12v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM9 11h6M9 15h6",
  assistant: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6",
  timers: "M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 9v4l3 2M9 2h6",
  todos: "M10 6h10M10 12h10M10 18h10M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  photos: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4",
  smarthome: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z",
  solar: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  business: "M4 7h16v12H4zM9 7V5h6v2M4 12h16",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1",
  home: "M3 11l9-8 9 8M5 10v10h14V10M10 20v-5h4v5",
  plus: "M12 5v14M5 12h14",
};

export const MODULES = [
  { id: "home", label: "Home", tint: C.butter, deep: C.butterDeep },
  { id: "chores", label: "Tasks", tint: C.mint, deep: C.mintDeep },
  { id: "calendar", label: "Calendar", tint: C.lilac, deep: C.lilacDeep },
  { id: "weather", label: "Weather", tint: C.sky, deep: C.skyDeep },
  { id: "recipes", label: "Recipes", tint: C.blush, deep: C.blushDeep },
  { id: "shopping", label: "Shopping", tint: C.mint, deep: C.mintDeep },
  { id: "pantry", label: "Pantry", tint: C.butter, deep: C.butterDeep },
  { id: "assistant", label: "Assistant", tint: C.peach, deep: C.peachDeep },
  { id: "timers", label: "Timers", tint: C.butter, deep: C.butterDeep },
  { id: "todos", label: "To-dos", tint: C.sky, deep: C.skyDeep },
  { id: "photos", label: "Photos", tint: C.sky, deep: C.skyDeep },
  { id: "smarthome", label: "Smart home", tint: C.butter, deep: C.butterDeep },
  { id: "solar", label: "Solar", tint: C.butter, deep: C.butterDeep },
  { id: "business", label: "Business", tint: C.lilac, deep: C.lilacDeep, parentOnly: true },
];

// Each person's colour: a soft tint (backgrounds, avatar ring) and a deep shade (text on the tint).
export const MEMBER_COLORS = [
  { tint: "#FFD7DF", deep: "#A3224A" }, // pink
  { tint: "#E2DBFB", deep: "#5B43C2" }, // lilac
  { tint: "#CDEFDD", deep: "#1A7046" }, // mint
  { tint: "#CFE4FB", deep: "#155BB0" }, // blue
  { tint: "#FFDCC6", deep: "#9E4A12" }, // peach
  { tint: "#FFEDB3", deep: "#7A5600" }, // yellow
];
