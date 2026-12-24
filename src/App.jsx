// Home Hub — src/App.jsx
// App shell: state, navigation, top bar, timers/alerts engines, screensaver.
import { newId } from "./core/ids.js";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { emptyMealNotes, makePresence, normalizeMealNotes, taskMembersOf } from "./core/family.js";
import { emptyKids, normalizeKids } from "./core/kids.js";
import { jobTiming } from "./core/solar.js";
import { alertId, dueAlerts, eventsForDate } from "./core/calendar.js";
import { pruneCompletions } from "./core/chores.js";
import { toDateKey } from "./core/dates.js";
import { scaleAmount } from "./core/recipes.js";
import { isIdle, isNight, nightNext, restMinutes } from "./core/screensaver.js";
import { mergeIntoList } from "./core/shopping.js";
import { APP_VERSION } from "./core/version.js";
import { beep, startAlarm } from "./lib/audio.js";
import { useCookAlerts } from "./lib/useCookAlerts.js";
import { useBirdChime } from "./lib/useBirdChime.js";
import { SEED_CHORES, SEED_MEMBERS, SEED_RECIPES } from "./lib/seeds.js";
import { rebaseValue } from "./core/sync.js";
import { useBackend } from "./lib/useBackend.js";
import { AccessScreen, SetupScreen, SyncPill } from "./ui/OnlineScreens.jsx";
import { AssistantModule } from "./modules/Assistant.jsx";
import { CalendarModule } from "./modules/Calendar.jsx";
import { TasksModule } from "./modules/Chores.jsx";
import { BusinessModule } from "./modules/Business.jsx";
import { useGame } from "./lib/useGame.js";
import { useParent } from "./lib/useParent.js";
import { PinModal } from "./ui/PinPad.jsx";
import { Celebration } from "./ui/Celebrate.jsx";
import { PhotosModule } from "./modules/Photos.jsx";
import { RecipesModule } from "./modules/Recipes.jsx";
import { Screensaver } from "./modules/Screensaver.jsx";
import { NightClock } from "./modules/NightClock.jsx";
import { SettingsModule } from "./modules/Settings.jsx";
import { DEFAULT_SHOPPING, ShoppingModule } from "./modules/Shopping.jsx";
import { TimersModule } from "./modules/Timers.jsx";
import { TodosModule } from "./modules/Todos.jsx";
import { useNow } from "./ui/atoms.jsx";
import { LockedCard } from "./ui/LockedCard.jsx";
import { NavBar } from "./ui/NavBar.jsx";
import { SolarModule } from "./modules/Solar.jsx";
import { SmartHomeModule } from "./modules/SmartHome.jsx";
import { generatorBanner, useSolar } from "./lib/useSolar.js";
import { registerWorker } from "./lib/alerts.js";
import { useLinkActions, usePhone } from "./lib/shell.js";
import { DEFAULT_SETTINGS, useOrientation, useWeather } from "./lib/shell.js";
import { WeatherModule } from "./modules/Weather.jsx";
import { HomeModule } from "./modules/Home.jsx";
import { useFeeds, useGoogle } from "./lib/useGoogle.js";
import { C, FONT, MODULES } from "./ui/theme.js";
import { TopBar } from "./ui/TopBar.jsx";
import { emptyTastes, normalizeTastes } from "./core/tastes.js";
import { emptyChat, normalizeChat } from "./core/assistant.js";
import { addStock, emptyPantry, normalizePantry, syncCooked, undoStock } from "./core/pantry.js";
import { PantryModule } from "./modules/Pantry.jsx";
import { useMealPlanner } from "./lib/useMealPlanner.js";
import { PlanReview } from "./modules/meals/PlanReview.jsx";
import { useCook } from "./modules/meals/CookMode.jsx";
import { groceryList, normalizeShopping } from "./core/stores.js";
import { useStatus } from "./lib/useStatus.js";
import { AVATAR_CSS } from "./ui/Avatar.jsx";

/* ================= APP SHELL ================= */
export { DEFAULT_SETTINGS };
export function HomeHubApp() {
  const now = useNow(1000);
  const [module, setModule] = useState("home");
  const [loaded, setLoaded] = useState(false);

  const [events, setEvents] = useState([]);
  const [recipes, setRecipes] = useState(SEED_RECIPES);
  const [shopping, setShopping] = useState(DEFAULT_SHOPPING);
  const [todos, setTodos] = useState([]);
  const [mealPlan, setMealPlan] = useState({});
  const [tastes, setTastes] = useState(() => emptyTastes());
  const [chat, setChat] = useState(() => emptyChat()); // the meal assistant's conversation (1.21.0)
  const [mealNotes, setMealNotes] = useState(() => emptyMealNotes()); // how to serve the week's meals for the little ones (1.23.0)
  const [kids, setKids] = useState(() => emptyKids()); // first foods, changeover ticks, week-ahead done (1.24.0)
  const [pantry, setPantry] = useState(() => emptyPantry());
  const [timers, setTimers] = useState([]);
  const [timerPresets, setTimerPresets] = useState([]);
  const [members, setMembers] = useState(SEED_MEMBERS);
  const [chores, setChores] = useState(SEED_CHORES);
  const [completions, setCompletions] = useState({});
  const [photos, setPhotos] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [weather, setWeather] = useState({ ok: false, temp: null, label: "", icon: "" });
  const [toasts, setToasts] = useState([]);
  const [asleep, setAsleep] = useState(false);
  const [alarmingId, setAlarmingId] = useState(null);
  const firedRef = useRef([]);
  const lastActivityRef = useRef(Date.now());
  const alarmStopRef = useRef(null);
  const todayKey = toDateKey(now);
  const orientation = useOrientation(settings.orientation);
  const phone = usePhone();
  const portrait = orientation === "portrait" || phone; // a phone always gets the one-column layout

  const notify = useCallback((text, tint = C.lilac) => {
    const id = "n" + Date.now() + Math.random().toString(36).slice(2, 5);
    setToasts((p) => [...p, { id, text, tint }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 6000);
  }, []);

  const parent = useParent(settings, setSettings, now.getTime());
  // Who's home each day (a child in shared care, from the calendar), and who gets jobs (not babies).
  const presence = useMemo(() => makePresence(members, events), [members, events]);
  const taskMembers = useMemo(() => taskMembersOf(members, todayKey), [members, todayKey]);
  const game = useGame({ members: taskMembers, chores, completions, setCompletions, todayKey, notify, presence });

  /* where the household lives: this browser (folder copy) or Home Hub online (see lib/backend.js) */
  const hub = useBackend();
  const backend = hub.backend;
  const solar = useSolar(hub, settings);
  // The kids' extras and the big-jobs timing, handed to Home, Tasks, To-dos and the Assistant together (1.24.0).
  const status = useStatus(!!hub.online); // is every connection working? (1.30.0)
  const fam = { members, presence, todayKey, kids, setKids, status, jobTime: jobTiming({ weather, live: solar.live, settings: settings.solar, hour: now.getHours() }) };
  const google = useGoogle(hub.online);
  const feeds = useFeeds(hub.online);
  useLinkActions({ setModule, notify }); // ?go=solar from an alert, ?hue=connected after the Hue sign-in
  useEffect(() => { if (hub.online) registerWorker(); }, [hub.online]);
  const applyFull = (s) => {
    if (s) {
      if (s.events) setEvents(s.events);
      if (s.recipes && s.recipes.length) setRecipes(s.recipes);
      if (s.shopping && s.shopping.lists) setShopping(s.shopping);
      if (s.todos) setTodos(s.todos);
      if (s.mealPlan) setMealPlan(s.mealPlan);
      if (s.tastes) setTastes(normalizeTastes(s.tastes));
      if (s.pantry) setPantry(normalizePantry(s.pantry));
      if (s.chat) setChat(normalizeChat(s.chat));
      if (s.mealNotes) setMealNotes(normalizeMealNotes(s.mealNotes));
      if (s.kids) setKids(normalizeKids(s.kids));
      if (s.timerPresets) setTimerPresets(s.timerPresets);
      if (s.members) setMembers(s.members);
      if (s.chores) setChores(s.chores);
      if (s.completions) setCompletions(s.completions);
      game.hydrate(s, s.chores || SEED_CHORES, s.completions || {});
      if (s.photos) setPhotos(s.photos);
      if (s.settings) setSettings({ ...DEFAULT_SETTINGS, ...s.settings });
      if (s.firedAlerts) firedRef.current = s.firedAlerts;
    }
    setLoaded(true);
  };
  useEffect(() => {
    if (!backend || hub.needsSetup || !["ok", "offline"].includes(hub.access)) return;
    backend.load().then(applyFull);
  }, [backend]); // eslint-disable-line react-hooks/exhaustive-deps

  /* updates from the family's other devices: put each on top of whatever is on screen now */
  const setters = { events: setEvents, recipes: setRecipes, shopping: setShopping, todos: setTodos, mealPlan: setMealPlan, tastes: setTastes, pantry: setPantry, chat: setChat, mealNotes: setMealNotes, kids: setKids,
    timerPresets: setTimerPresets, members: setMembers, chores: setChores, completions: setCompletions, photos: setPhotos,
    settings: setSettings, ...game.setters };
  const appliedRef = useRef([]);
  useEffect(() => {
    if (!backend || !loaded) return undefined;
    return backend.subscribe((patches, message) => {
      for (const [c, { from, to }] of Object.entries(patches)) {
        const set = setters[c];
        if (set) set((prev) => rebaseValue(c, prev, from, to ?? (c === "familyGoal" ? null : prev)));
        appliedRef.current.push(c);
      }
      if (message) notify(message, C.blush);
    });
  }, [backend, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  /* save: debounced 800 ms after the last change, plus an immediate flush whenever the
     page is hidden or closed, so a change made just before a reload/close is never lost */
  const pendingSaveRef = useRef(null);
  const snapshot = () => ({
    events, recipes, shopping, todos, mealPlan, tastes, pantry, chat, mealNotes, kids, timerPresets, members, chores,
    completions: pruneCompletions(completions, todayKey),
    photos, settings, ...game.persisted, firedAlerts: firedRef.current.slice(-200), version: APP_VERSION,
  });
  useEffect(() => {
    if (!loaded) return;
    if (appliedRef.current.length) { backend.applied(appliedRef.current); appliedRef.current = []; }
    pendingSaveRef.current = snapshot;
    const t = setTimeout(() => { backend.save(snapshot()); pendingSaveRef.current = null; }, 800);
    return () => clearTimeout(t);
  }, [loaded, events, recipes, shopping, todos, mealPlan, tastes, pantry, chat, mealNotes, kids, timerPresets, members, chores, completions, photos, settings, todayKey,
      game.bank, game.rewards, game.redemptions, game.familyGoal]);

  const backendRef = useRef(null);
  backendRef.current = backend;
  useEffect(() => {
    const flush = () => {
      if (pendingSaveRef.current && backendRef.current) { backendRef.current.save(pendingSaveRef.current()); pendingSaveRef.current = null; }
    };
    const onVis = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  /* timer engine: single 1s tick; fires a looping alarm on completion */
  useEffect(() => {
    const t = setInterval(() => {
      setTimers((prev) => {
        let finished = null;
        const next = prev.map((tm) => {
          if (!tm.running || tm.remaining <= 0) return tm;
          const remaining = tm.remaining - 1;
          if (remaining <= 0) { finished = tm; return { ...tm, remaining: 0, running: false }; }
          return { ...tm, remaining };
        });
        if (finished) {
          notify(`⏰ ${finished.label} — time's up!`, C.butter);
          setAlarmingId((cur) => cur || finished.id);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [notify]);

  /* keep the looping alarm running while a timer is alarming */
  useEffect(() => {
    if (alarmingId && !alarmStopRef.current) {
      alarmStopRef.current = startAlarm();
    }
    if (!alarmingId && alarmStopRef.current) {
      alarmStopRef.current(); alarmStopRef.current = null;
    }
    return () => { if (alarmStopRef.current) { alarmStopRef.current(); alarmStopRef.current = null; } };
  }, [alarmingId]);

  const dismissAlarm = useCallback((id) => {
    setTimers((p) => p.filter((t) => t.id !== id));
    setAlarmingId((cur) => (cur === id ? null : cur));
  }, []);

  /* calendar alerts: check every 30s, warn 10 minutes ahead */
  useEffect(() => {
    const check = () => {
      const due = dueAlerts(events, Date.now(), 10 * 60 * 1000, firedRef.current);
      for (const ev of due) {
        firedRef.current = [...firedRef.current, alertId(ev)];
        beep();
        notify(`🔔 Coming up${ev.time ? " at " + ev.time : ""}: ${ev.title}`, C.lilac);
      }
    };
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, [events, notify]);

  useCookAlerts({ mealPlan, recipes, settings, todayKey, notify, loaded });   // time to start cooking (1.36.0)
  useBirdChime({ settings, notify, alarming: !!alarmingId, loaded });        // a bird call on the hour (1.37.0)
  const refreshWeather = useWeather(settings, loaded, setWeather);

  /* idle detection → screensaver, or the dim night clock at night (1.31.0), which wakes by itself in the morning */
  const night = isNight(now, settings), nightRef = useRef(night);
  useEffect(() => {
    if (nightRef.current && !night && asleep) { lastActivityRef.current = Date.now(); setAsleep(false); setModule("home"); }
    nightRef.current = night;
  }, [night]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const wake = () => { lastActivityRef.current = Date.now(); if (asleep) setAsleep(false); };
    const evs = ["pointerdown", "keydown", "mousemove", "touchstart", "wheel"];
    evs.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    const check = setInterval(() => {
      if (!asleep && !alarmingId && !document.documentElement.dataset.cooking && (photos.length > 0 || night) && isIdle(lastActivityRef.current, Date.now(), restMinutes(settings, night))) {
        setAsleep(true);
      }
    }, 5000);
    return () => { evs.forEach((e) => window.removeEventListener(e, wake)); clearInterval(check); };
  }, [asleep, alarmingId, photos.length, settings.standbyMinutes, night]);

  /* recipes, the week plan and the pantry add to the supermarket list, whichever list is open (1.26.0) */
  const addItemsToShopping = useCallback((additions, message) => {
    setShopping((prev) => {
      const st = normalizeShopping(prev && prev.lists ? prev : DEFAULT_SHOPPING);
      const active = groceryList(st);
      if (!active) return st;
      const items = mergeIntoList(active.items, additions, () => newId("s"));
      return { ...st, lists: st.lists.map((l) => (l.id === active.id ? { ...l, items } : l)) };
    });
    if (message) notify(message, C.mint);
  }, [notify]);
  const addToShopping = useCallback((recipe, servings) => {
    addItemsToShopping(recipe.ingredients.map((ing) => ({
      name: ing.name, unit: ing.unit, category: ing.category || "Other", recipe: recipe.title,
      amount: ing.amount ? scaleAmount(ing.amount, recipe.servings, servings) : 0,
    })));
  }, [addItemsToShopping]);
  // Dinners logged on this device come off the pantry here (not on every device that later syncs them).
  const tastesRef = useRef(tastes);
  tastesRef.current = tastes;
  const updateTastes = (fn) => {
    const next = typeof fn === "function" ? fn(tastesRef.current) : fn;
    tastesRef.current = next;
    setTastes(next);
    setPantry((p) => syncCooked(p, next.meals, recipes, settings.mealServings || 4));
  };
  // A shopping item ticked as bought goes into the pantry; unticking takes it back out.
  const onBought = (item, bought) => setPantry((p) => (bought
    ? addStock(p, [{ name: item.name, amount: item.amount, unit: item.unit, category: item.category, ref: item.id }], todayKey, () => newId("pan"))
    : undoStock(p, item.id)));
  const activeList = groceryList(shopping);
  const planner = useMealPlanner({ recipeSiteList: settings.recipeSites, recipes, setRecipes, servings: settings.mealServings || 4, tastes, setTastes: (fn) => updateTastes(fn), members, todayKey, now, setMealPlan, notify, pantry, presence, setMealNotes, mealNotes, mealPlan, kids,
    addItemsToShopping, activeListName: activeList ? activeList.name : "the shopping list" });
  // Cook mode (1.25.0): any recipe, full screen, from the recipe page, the assistant's chat or Home.
  const { cook, element: cookView } = useCook({ recipes, setRecipes, mealPlan, mealNotes, todayKey, servings: settings.mealServings || 4, notify, portrait,
    kitchen: { timers, setTimers, alarmingId, dismissAlarm } });

  const resetTodayChores = useCallback(() => {
    game.resetToday();
    notify("Today's tasks reset", C.blush);
  }, [game, notify]);

  // The business dashboard needs its own PIN entry each time it's opened, and closes when you leave it.
  const [bizOpen, setBizOpen] = useState(false), [bizPin, setBizPin] = useState(""); // the PIN, kept only while Business is open
  useEffect(() => { if (module !== "business" || !parent.unlocked) { setBizOpen(false); setBizPin(""); } }, [module, parent.unlocked]);

  // Starting the screensaver always locks parent mode.
  useEffect(() => { if (asleep) parent.lock(); }, [asleep]); // eslint-disable-line react-hooks/exhaustive-deps

  // Home Hub online, before the household is ready: sign-in problems, or first-time set-up.
  if (hub.online && !["ok", "offline"].includes(hub.access)) return <AccessScreen access={hub.access} email={backend.info.email} />;
  if (hub.online && hub.needsSetup) {
    return <SetupScreen isParent={hub.me && hub.me.role === "parent"}
      onSetUp={async (household) => { const s = await backend.setUp(household || snapshot()); hub.setNeedsSetup(false); applyFull(s); }} />;
  }
  if (!loaded) return <div style={{ fontFamily: "system-ui,sans-serif", color: C.sub, padding: 40, fontSize: 15 }}>Starting Home Hub…</div>;

  const genBanner = generatorBanner(solar.live, settings.solar);
  const runningTimer = timers.find((t) => t.id === alarmingId) || timers.find((t) => t.running);
  const active = MODULES.find((m) => m.id === module) || { label: "Settings", deep: C.ink };

  return (
    <div className="hh-app" style={{
      background: C.bg, color: C.ink, overflow: "hidden",
      fontFamily: FONT, fontSynthesis: "none",
      display: "flex", flexDirection: portrait ? "column" : "row",
    }}>
      <style>{`
        * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
        html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
        html, body { overscroll-behavior: none; }
        /* the visible screen height: on iPhone Safari 100vh runs under the toolbar, 100dvh doesn't (1.20.0) */
        .hh-app { height: 100vh; height: 100dvh; padding-left: env(safe-area-inset-left); padding-right: env(safe-area-inset-right); }
        /* iPhones zoom in on any text box under 16px and stay zoomed; phones get 16px boxes */
        @media (max-width: 599px), (max-height: 499px) { input, textarea, select { font-size: 16px !important; } }
        @supports (-webkit-touch-callout: none) { input, textarea, select { font-size: max(16px, 1em) !important; } }
        button:active { transform: scale(0.97); }
        input:focus, textarea:focus, select:focus { border-color: ${C.blue} !important; }
        ::-webkit-scrollbar { width: 10px; height: 10px; }
        ::-webkit-scrollbar-thumb { background: #C9D8EA; border-radius: 5px; }
        ${AVATAR_CSS}
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
        @keyframes toastIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
        @keyframes kenburns { from { transform: scale(1); } to { transform: scale(1.1); } }
      `}</style>

      {/* navigation: side drawer (landscape) or bottom bar (portrait) */}
      <NavBar portrait={portrait} phone={phone} module={module} setModule={setModule} bizUnlocked={bizOpen && parent.unlocked} />

      {/* main column */}
      <div style={{ order: portrait ? 1 : 2, flex: 1, display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0 }}>
        <TopBar now={now} portrait={portrait} phone={phone} weather={weather} weatherLabel={settings.weatherLabel} genBanner={genBanner}
          syncPill={hub.online ? <SyncPill status={hub.status} syncedAt={hub.backend.info && hub.backend.info.syncedAt} /> : null} runningTimer={runningTimer} alarming={!!alarmingId}
          parent={parent} canScreensaver={photos.length > 0} members={members} onGo={setModule}
          onScreensaver={() => { lastActivityRef.current = 0; setAsleep(true); }} />

        {/* module title */}
        <div style={{ padding: phone ? "6px 14px 0" : portrait ? "12px 16px 0" : "16px 26px 0" }}>
          <h1 style={{ margin: 0, fontSize: phone ? 22 : portrait ? 24 : 30, fontWeight: 600, color: C.ink }}>
            {active.label}
          </h1>
        </div>

        {/* scrollable content */}
        <main style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: phone ? "10px 12px 20px" : portrait ? "12px 16px 24px" : "14px 26px 28px" }}>
          {module === "chores" && <TasksModule members={taskMembers} chores={chores} setChores={setChores} completions={completions} dateKey={todayKey} notify={notify} game={game} parent={parent} presence={presence} jobTime={fam.jobTime} />}
          {module === "home" && <HomeModule weather={weather} settings={settings} setSettings={setSettings} now={now} todayKey={todayKey} events={events} members={members} presence={presence} mealNotes={mealNotes} chores={chores} completions={completions}
            game={game} mealPlan={mealPlan} setMealPlan={setMealPlan} recipes={recipes} pantry={pantry} shopping={shopping} solar={solar} go={setModule} portrait={portrait} fam={fam} planner={planner} onCook={cook} />}
          {module === "calendar" && <CalendarModule events={events} setEvents={setEvents} notify={notify} now={now} portrait={portrait} phone={phone} members={members} google={google} feeds={feeds} />}
          {module === "weather" && <WeatherModule weather={weather} settings={settings} refreshWeather={refreshWeather} portrait={portrait} goSettings={() => setModule("settings")} notify={notify}
            onPickLocation={hub.online && hub.me && hub.me.role === "child" ? null : (patch) => setSettings((s) => ({ ...s, ...patch }))} />}
          {module === "recipes" && <RecipesModule settings={settings} recipes={recipes} setRecipes={setRecipes} addToShopping={addToShopping} notify={notify}
            mealPlan={mealPlan} tastes={tastes} setTastes={updateTastes} members={members} shopping={shopping} setShopping={setShopping} onBought={onBought}
            planner={planner} parent={parent} now={now} todayKey={todayKey} go={setModule} portrait={portrait} onCook={cook} />}
          {module === "shopping" && <ShoppingModule shopping={shopping} setShopping={setShopping} onBought={onBought} phone={phone} />}
          {module === "pantry" && <PantryModule pantry={pantry} setPantry={setPantry} addItemsToShopping={addItemsToShopping} notify={notify} todayKey={todayKey} portrait={portrait} />}
          {module === "assistant" && <AssistantModule recipes={recipes} setRecipes={setRecipes} setPantry={setPantry} mealPlan={mealPlan} setMealPlan={setMealPlan} notify={notify} portrait={portrait}
            planner={planner} tastes={tastes} setTastes={updateTastes} chat={chat} setChat={setChat} members={members} todayKey={todayKey} pantry={pantry} now={now} presence={presence} fam={fam} onCook={cook}
            servings={settings.mealServings || 4} setServings={(n) => setSettings((x) => ({ ...x, mealServings: n }))} settings={settings} setSettings={setSettings}
            addItemsToShopping={addItemsToShopping} activeListName={activeList ? activeList.name : "the shopping list"} />}
          {module === "timers" && <TimersModule timers={timers} setTimers={setTimers} presets={timerPresets} setPresets={setTimerPresets} alarmingId={alarmingId} onDismissAlarm={dismissAlarm} />}
          {module === "todos" && <TodosModule todos={todos} setTodos={setTodos} members={members} fam={fam} />}
          {module === "business" && (bizOpen && parent.unlocked
            ? <BusinessModule todayKey={todayKey} parent={{ ...parent, lock: () => { setBizOpen(false); parent.lock(); } }} portrait={portrait} online={hub.online} pin={bizPin} notify={notify} />
            : <LockedCard what="The business dashboard" onUnlock={() => parent.requireFresh((pin) => { setBizPin(pin || ""); setBizOpen(true); }, "Enter the parent PIN to see the business dashboard")} />)}
          {module === "solar" && <SolarModule solar={solar} settings={settings.solar} portrait={portrait} online={hub.online}
            canSettings goSettings={() => setModule("settings")} />}
          {module === "smarthome" && <SmartHomeModule online={hub.online} notify={notify} portrait={portrait}
            canSettings goSettings={() => setModule("settings")} />}
          {module === "photos" && <PhotosModule photos={photos} setPhotos={setPhotos} notify={notify} uploadPhoto={backend.uploadPhoto} deletePhoto={backend.deletePhoto} />}
          {module === "settings" && (parent.hasPin && !parent.unlocked
            ? <LockedCard what="Settings" onUnlock={() => parent.require(null, "Enter the parent PIN to open Settings")} />
            : <SettingsModule members={members} setMembers={setMembers} settings={settings} setSettings={setSettings} photos={photos} weather={weather} refreshWeather={refreshWeather} notify={notify} onResetChores={resetTodayChores} orientation={orientation} parent={parent}
              hub={hub} snapshot={snapshot} uploadPhoto={backend.uploadPhoto} tastes={tastes} setTastes={updateTastes} todayKey={todayKey}  google={google} feeds={feeds} status={status} />)}
        </main>
        <PlanReview planner={planner} portrait={portrait} pantry={pantry} setPantry={setPantry} todayKey={todayKey} />
      </div>

      {/* screensaver */}
      {cookView}
      {asleep && night && <NightClock now={now} weather={weather} next={nightNext(events, now, eventsForDate, toDateKey)}
        onDismiss={() => { lastActivityRef.current = Date.now(); setAsleep(false); }} />}
      {asleep && !night && photos.length > 0 && (
        <Screensaver photos={photos} rotationSeconds={settings.rotationSeconds} now={now} weather={weather}
          onDismiss={() => { lastActivityRef.current = Date.now(); setAsleep(false); }}
          homeView={<HomeModule weather={weather} settings={settings} setSettings={setSettings} now={now} todayKey={todayKey} events={events} members={members} presence={presence} mealNotes={mealNotes} chores={chores} completions={completions}
            game={game} mealPlan={mealPlan} setMealPlan={() => {}} recipes={recipes} pantry={pantry} shopping={shopping} solar={solar} go={() => {}} portrait={portrait} fam={{ ...fam, setKids: () => {} }} />} />
      )}

      {/* parent PIN pad */}
      {parent.prompt && (
        <PinModal key={parent.prompt.id} mode={parent.promptMode} subtitle={parent.prompt.why} onSubmit={parent.submit} onCancel={parent.cancel} />
      )}

      {/* celebrations */}
      {game.celebration && <Celebration celebration={game.celebration} onDone={game.endCelebration} />}

      {/* toasts */}
      <div style={{ position: "fixed", bottom: 58, right: 18, display: "flex", flexDirection: "column", gap: 10, zIndex: 50 }}>
        {toasts.map((t) => (
          <div key={t.id} style={{
            background: C.ink, borderRadius: 18,
            padding: "14px 20px", boxShadow: "0 12px 32px rgba(29,36,51,0.25)",
            fontWeight: 500, fontSize: 15, color: "#FFFFFF", maxWidth: 360, animation: "toastIn 0.25s ease",
          }}>{t.text}</div>
        ))}
      </div>
    </div>
  );
}

