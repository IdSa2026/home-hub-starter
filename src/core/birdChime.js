// Home Hub — src/core/birdChime.js (1.37.0)
// The hourly bird chime: on the hour, from 6 am to 9 pm, a different Australian bird calls — like a clock.
// Pure: no browser APIs here. The recordings are real ones from Wikimedia Commons, free to use with credit
// (public domain, CC0, CC BY or CC BY-SA, as listed). Home Hub online fetches just the few seconds it plays
// (the byte range below) once, keeps it, and the device keeps its own copy too.

export const CHIME_DEFAULTS = { on: false, from: 6, to: 21, volume: 0.7 };
export const CLIP_SECONDS = 6.5; // how much of each clip plays (it fades in and out)
const COMMONS = "https://upload.wikimedia.org/wikipedia/commons/";

// hour → bird. `path` is under upload.wikimedia.org/wikipedia/commons/ (an MP3, a Wikimedia MP3 copy of an
// .ogg, or a short .wav played whole). `range` is the slice of the file to fetch; `gain` evens out how loud
// the recordings are. `file` is the Commons page, where the recording, its author and licence are listed.
export const BIRDS = [
  { hour: 6, id: "kookaburra", name: "Laughing Kookaburra", about: "Laughs the bush awake at dawn",
    file: "LaughingKookaburra.ogg", path: "transcoded/c/ca/LaughingKookaburra.ogg/LaughingKookaburra.ogg.mp3",
    range: [84502, 171919], gain: 1.3, author: "Kuco", licence: "Public domain" },
  { hour: 7, id: "magpie", name: "Australian Magpie", about: "Its warbling carol is one of the best-known sounds in Australia",
    file: "Magpiesong.ogg", path: "transcoded/1/19/Magpiesong.ogg/Magpiesong.ogg.mp3",
    range: [10546, 168736], gain: 0.35, author: "Meganesia", licence: "CC BY-SA 4.0" },
  { hour: 8, id: "whipbird", name: "Eastern Whipbird", about: "The male cracks a whip and his mate answers",
    file: "Eastern_Whipbird.ogg", path: "transcoded/e/ef/Eastern_Whipbird.ogg/Eastern_Whipbird.ogg.mp3",
    range: [848167, 1053368], gain: 0.9, author: "Wardie44", licence: "Public domain" },
  { hour: 9, id: "bellminer", name: "Bell Miner", about: "Also called the bellbird — it tinks like a tiny bell",
    file: "Manorina_melanophrys_-_Bell_Miner_XC459679.mp3", path: "e/e4/Manorina_melanophrys_-_Bell_Miner_XC459679.mp3",
    range: [468733, 649014], gain: 10, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 10, id: "butcherbird", name: "Grey Butcherbird", about: "One of the finest songbirds in the country",
    file: "Cracticus_torquatus_-_Grey_Butcherbird_XC446857.mp3", path: "9/9d/Cracticus_torquatus_-_Grey_Butcherbird_XC446857.mp3",
    range: [751233, 1051727], gain: 6.5, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 11, id: "whistler", name: "Golden Whistler", about: "A rich whistle that ends in a whip-crack",
    file: "Song_of_the_Australian_Golden_Whistler.ogg", path: "transcoded/8/86/Song_of_the_Australian_Golden_Whistler.ogg/Song_of_the_Australian_Golden_Whistler.ogg.mp3",
    range: [0, 118302], gain: 1.6, author: "Gregorystorer", licence: "CC BY-SA 4.0" },
  { hour: 12, id: "lyrebird", name: "Superb Lyrebird", about: "The great copycat — it mimics other birds (and chainsaws)",
    file: "Menura_novaehollandiae_-_Superb_Lyrebird_XC442769.mp3", path: "b/b7/Menura_novaehollandiae_-_Superb_Lyrebird_XC442769.mp3",
    range: [0, 305814], gain: 8.5, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 13, id: "galah", name: "Galah", about: "The pink and grey cockatoo, always chattering",
    file: "Eolophus_roseicapilla_-_Pink_and_grey_cockatoo_(galah)_call,_near_the_Swan_River_in_Perth,_Western_Australia.ogg",
    path: "transcoded/1/1a/Eolophus_roseicapilla_-_Pink_and_grey_cockatoo_%28galah%29_call%2C_near_the_Swan_River_in_Perth%2C_Western_Australia.ogg/Eolophus_roseicapilla_-_Pink_and_grey_cockatoo_%28galah%29_call%2C_near_the_Swan_River_in_Perth%2C_Western_Australia.ogg.mp3",
    range: [74563, 277919], gain: 0.9, author: "Ronnievonjohnson", licence: "CC BY-SA 4.0" },
  { hour: 14, id: "friarbird", name: "Noisy Friarbird", about: "A bald-headed honeyeater that never stops talking",
    file: "Philemon_corniculatus_-_Noisy_Friarbird_XC443088.mp3", path: "4/40/Philemon_corniculatus_-_Noisy_Friarbird_XC443088.mp3",
    range: [2103441, 2403933], gain: 16, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 15, id: "blackcockatoo", name: "Yellow-tailed Black Cockatoo", about: "Its wailing call carries a long way",
    file: "Yellow-tailed_Black_Cockatoos.ogg", path: "transcoded/4/40/Yellow-tailed_Black_Cockatoos.ogg/Yellow-tailed_Black_Cockatoos.ogg.mp3",
    range: [332392, 553986], gain: 0.65, author: "Wardie44", licence: "Public domain" },
  { hour: 16, id: "currawong", name: "Pied Currawong", about: "Named after its “curra-wong” call",
    file: "Strepera_graculina_-_Pied_Currawong_XC521188.mp3", path: "6/6f/Strepera_graculina_-_Pied_Currawong_XC521188.mp3",
    range: [2477547, 2779686], gain: 2.8, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 17, id: "wattlebird", name: "Red Wattlebird", about: "A big honeyeater with a loud, gruff cough",
    file: "Anthochaera_carunculata_-_Red_Wattlebird_XC446154.mp3", path: "e/e0/Anthochaera_carunculata_-_Red_Wattlebird_XC446154.mp3",
    range: [1251115, 1551382], gain: 1.35, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 18, id: "koel", name: "Pacific Koel", about: "The storm bird — it arrives with the summer",
    file: "Eudynamys_orientalis_-_Pacific_Koel_XC446858.mp3", path: "2/23/Eudynamys_orientalis_-_Pacific_Koel_XC446858.mp3",
    range: [140381, 441198], gain: 2.8, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 19, id: "shrikethrush", name: "Grey Shrike-thrush", about: "A clear, sweet evening song",
    file: "Grey_Shrike-Thrush.ogg", path: "transcoded/a/af/Grey_Shrike-Thrush.ogg/Grey_Shrike-Thrush.ogg.mp3",
    range: [632463, 826074], gain: 0.75, author: "Wardie44", licence: "Public domain" },
  { hour: 20, id: "boobook", name: "Southern Boobook", about: "A small owl that calls its own name: boo-book",
    file: "Ninox_boobook_-_Southern_Boobook_XC442607.mp3", path: "6/62/Ninox_boobook_-_Southern_Boobook_XC442607.mp3",
    range: [3122628, 3422880], gain: 1.1, author: "James Ray (xeno-canto)", licence: "CC BY-SA 4.0" },
  { hour: 21, id: "barkingowl", name: "Barking Owl", about: "Sounds just like a dog barking — time for bed",
    file: "Barking_owl_(Ninox_connivens)_calls_from_Marong,_Victoria.wav",
    path: "6/6d/Barking_owl_%28Ninox_connivens%29_calls_from_Marong%2C_Victoria.wav",
    range: null, gain: 2.4, author: "Ethmostigmus", licence: "CC BY-SA 4.0" },
];

export const birdById = (id) => BIRDS.find((b) => b.id === id) || null;
export const birdForHour = (h) => BIRDS.find((b) => b.hour === Number(h)) || null;
export const sourceUrl = (bird) => COMMONS + bird.path;
export const pageUrl = (bird) => "https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(bird.file.replace(/ /g, "_"));
export const clipUrl = (bird) => `/api/birds/${bird.id}`;
export const clipType = (bird) => (/\.wav$/i.test(bird.path) ? "audio/wav" : "audio/mpeg");

const clampHour = (v, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= 23 ? n : d; };
// This device's chime settings, filled in with the defaults. Hours outside 6–21 have no bird, so they're clamped.
export function chimeSettings(settings = {}) {
  const s = { ...CHIME_DEFAULTS, ...((settings && settings.birdChime) || {}) };
  const from = Math.min(21, Math.max(6, clampHour(s.from, 6)));
  const to = Math.min(21, Math.max(from, clampHour(s.to, 21)));
  const v = Number(s.volume);
  return { on: !!s.on, from, to, volume: Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : CHIME_DEFAULTS.volume };
}

export function hourLabel(h) {
  h = Number(h);
  if (h === 0) return "midnight";
  if (h === 12) return "12 noon";
  return h < 12 ? `${h} am` : `${h - 12} pm`;
}
export const chimeText = (bird) => `🐦 ${bird.hour % 12 || 12} o'clock — ${bird.name}`;

// Is a chime due now? Due in the first 2 minutes of an hour between `from` and `to` (both included), once per hour —
// `fired` is the list of keys already played. Returns { key, bird } or null.
export function chimeDue(now, cfg, fired = []) {
  if (!cfg || !cfg.on) return null;
  const h = now.getHours();
  if (now.getMinutes() > 1 || h < cfg.from || h > cfg.to) return null;
  const bird = birdForHour(h);
  if (!bird) return null;
  const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}:${h}`;
  return fired.includes(key) ? null : { key, bird };
}

// The bird for the next chime after `now` (for "Coming up" in Settings), or null when the chime is off.
export function nextChime(now, cfg) {
  if (!cfg || !cfg.on) return null;
  for (let i = 1; i <= 24; i++) {
    const h = (now.getHours() + i) % 24;
    if (h >= cfg.from && h <= cfg.to) return birdForHour(h);
  }
  return null;
}
