// Game state, settings persistence, difficulty, save slots.

export const DIFFICULTIES = {
  casual: {
    label: 'Casual',
    manifestStamina: 70,        // ported: flat 70 (CLAUDE rules)        // IT needs the player's stamina to be HIGH
    manifestCooldown: [55, 90], // seconds between manifestations
    manifestChance: 0.10,       // per 8s check while eligible
    flashDrain: 0.28,           // battery % per second (CLAUDE pacing)
    hungerDrain: 0.10,          // hunger % per second
    foodValue: 45,
    staminaDrain: 18,           // per second sprinting
    staminaRegen: 15,
    captureHungerLoss: 25,
    captureStamina: 28,         // stamina after waking
    itRoamSpeed: 1.5,
    itPursueSpeed: 2.9,
    itPursueTime: 8,
    itHearing: 10,              // door noise radius
    vanishDist: 20
  },
  standard: {
    label: 'Standard',
    manifestStamina: 70,        // ported: flat 70 (CLAUDE rules)
    manifestCooldown: [40, 70],
    manifestChance: 0.16,
    flashDrain: 0.4,            // battery % per second (CLAUDE pacing)
    hungerDrain: 0.13,
    foodValue: 40,
    staminaDrain: 22,
    staminaRegen: 13,
    captureHungerLoss: 35,
    captureStamina: 18,
    itRoamSpeed: 1.7,
    itPursueSpeed: 3.35,
    itPursueTime: 12,
    itHearing: 14,
    vanishDist: 20
  },
  nightmare: {
    label: 'Nightmare',
    manifestStamina: 70,        // ported: flat 70 (CLAUDE rules)
    manifestCooldown: [22, 45],
    manifestChance: 0.26,
    flashDrain: 0.55,           // battery % per second (CLAUDE pacing)
    hungerDrain: 0.17,
    foodValue: 34,
    staminaDrain: 26,
    staminaRegen: 11,
    captureHungerLoss: 45,
    captureStamina: 10,
    itRoamSpeed: 1.9,
    itPursueSpeed: 3.9,
    itPursueTime: 16,
    itHearing: 18,
    vanishDist: 20
  }
};

// In-game clock: 00:00 -> 06:00. One in-game minute = 30 real seconds.
export const GAME_MINUTES = 360;
export const SECONDS_PER_GAME_MINUTE = 30;
export const TRACK_EVENT_INTERVAL = 10;   // every 10 in-game minutes
export const TRACK_EVENT_SECONDS = 5;     // real seconds
export const DAWN_START = 295;            // 04:55ish light begins shifting
export const NIGHT_END = GAME_MINUTES;

const SETTINGS_KEY = 'facility.settings.v1';
const SAVE_KEY = 'facility.save.v1';

export const DEFAULT_SETTINGS = {
  brightness: 1.2,      // 0.6 .. 1.6
  sensitivity: 0.6,     // 0.3 .. 2.2
  fov: 72,              // 55 .. 100
  quality: 'high',    // low | medium | high
  cameraEffects: false,  // bodycam distortion/grain
  minimap: 'always'     // always | event | off
};  

export function loadSettings() {
  const out = { ...DEFAULT_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      for (const k of Object.keys(DEFAULT_SETTINGS)) {
        if (saved[k] !== undefined) out[k] = saved[k];
      }
    }
  } catch { /* ignore */ }
  return out;
}

export function saveSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export function readSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 1) return null;
    return data;
  } catch { return null; }
}

export function writeSave(data) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* ignore */ }
}

export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}
