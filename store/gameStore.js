'use client';
import { create } from 'zustand';

const STORAGE_CAREER = 'strikezone3d_next_career_v2';
const STORAGE_SETTINGS = 'strikezone3d_next_settings_v2';

const DEFAULT_CAREER = {
  playerName: 'OPERATOR',
  nameChanges: 0,
  xp: 0,
  level: 1,
  highScore: 0,
  kills: 0,
  deaths: 0,
  assists: 0,
  headshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  bestStreak: 0,
  matchesPlayed: 0,
  wins: 0,
  selectedSkin: 'default',
  selectedPrimary: 'assault',
};

const DEFAULT_SETTINGS = {
  sensitivity: 1.0,
  fov: 75,
  quality: 'high',
  sfxVolume: 75,
  musicVolume: 35,
  masterVolume: 80,
  ambientVolume: 40,
  muted: false,
  crosshairStyle: 'cross',
  crosshairColor: '#38bdf8',
  crosshairSize: 10,
  difficulty: 'normal',
  botAggression: 'normal', // defensive | normal | relentless
  teamSize: 5,
  matchDuration: 300,
  scoreLimit: 40,
  mapId: 'warehouse',
  mode: 'tdm', // tdm | ffa | practice
  friendlyFire: false,
};

function loadLS(key, fallback) {
  if (typeof window === 'undefined') return { ...fallback };
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}

function saveLS(key, data) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage quota
  }
}

export const useGameStore = create((set, get) => ({
  hydrated: false,
  career: { ...DEFAULT_CAREER },
  settings: { ...DEFAULT_SETTINGS },

  // Live Match State
  gameState: 'MENU', // MENU | PLAYING | PAUSED | DEAD | GAMEOVER
  matchActive: false,
  fps: 60,
  pointerLocked: false,
  showScoreboard: false,
  showFullMap: false,
  showCustomization: false,
  showSettings: false,
  showStats: false,
  showArmory: false,

  // HUD Snapshot (updated smoothly by GameEngine)
  hud: {
    hp: 100,
    stamina: 100,
    stance: 'STAND', // STAND | CROUCH | PRONE
    weaponId: 'assault',
    weaponName: 'M4A1 TACTICAL',
    weaponSlot: 1,
    slots: {
      1: { id: 'assault', name: 'M4A1 TACTICAL', mag: 30, reserve: 150 },
      2: { id: 'pistol', name: 'P226 TACTICAL', mag: 15, reserve: 90 },
      3: { id: 'knife', name: 'RECON KARAMBIT', mag: 0, reserve: 0 },
    },
    equipment: { frag: 2, smoke: 1, flash: 1 },
    fireMode: 'AUTO',
    isReloading: false,
    reloadProgress: 0,
    isAiming: false,
    isScopeActive: false,
    crosshairSpread: 0.015,
    pickupPrompt: null,
    blueScore: 0,
    redScore: 0,
    scoreLimit: 40,
    timerText: '05:00',
    playerKills: 0,
    playerDeaths: 0,
    playerScore: 0,
    streak: 0,
    bannerText: null,
    flashAlpha: 0,
    spawnProtected: false,
  },

  killFeed: [],
  scoreboard: [],
  streakPopup: null,
  deploy: { active: false, progress: 0, status: '', mapName: '', error: null },
  minimapData: {
    player: { x: 0, z: 0, yaw: 0 },
    allies: [],
    enemies: [],
    pickups: [],
    halfSize: 55,
  },
  // Static top-down obstacle footprints for radar/tactical map (set once per match)
  mapGeometry: [],
  deathInfo: { killer: 'RED-1', countdown: 3, phase: 'FALL', kills: 0, deaths: 0, score: 0 },
  gameOverInfo: null,

  hydrate: () => {
    const career = loadLS(STORAGE_CAREER, DEFAULT_CAREER);
    const settings = loadLS(STORAGE_SETTINGS, DEFAULT_SETTINGS);
    set({ career, settings, hydrated: true });
  },

  updateSettings: (partial) => {
    const next = { ...get().settings, ...partial };
    saveLS(STORAGE_SETTINGS, next);
    set({ settings: next });
  },

  updateCareer: (partial) => {
    const next = { ...get().career, ...partial };
    saveLS(STORAGE_CAREER, next);
    set({ career: next });
  },

  resetCareer: () => {
    const next = { ...DEFAULT_CAREER };
    saveLS(STORAGE_CAREER, next);
    set({ career: next });
  },

  recordMatchResults: ({ won, score, kills, deaths, assists, headshots, shotsFired, shotsHit, bestStreak }) => {
    const c = { ...get().career };
    const xpEarned = Math.max(40, kills * 55 + headshots * 35 + assists * 20 + (won ? 150 : 50));
    c.xp += xpEarned;
    while (c.xp >= c.level * 400) {
      c.xp -= c.level * 400;
      c.level += 1;
    }
    if (score > c.highScore) c.highScore = score;
    if (bestStreak > c.bestStreak) c.bestStreak = bestStreak;
    c.shotsFired += shotsFired;
    c.shotsHit += shotsHit;
    c.matchesPlayed += 1;
    if (won) c.wins += 1;

    saveLS(STORAGE_CAREER, c);
    set({ career: c });
    return xpEarned;
  },

  recordLiveEvent: ({ kills = 0, deaths = 0, assists = 0, headshots = 0, xp = 0, score = 0, streak = 0 }) => {
    const c = { ...get().career };
    c.kills += kills;
    c.deaths += deaths;
    c.assists += assists;
    c.headshots += headshots;
    c.xp += xp;
    while (c.xp >= c.level * 400) {
      c.xp -= c.level * 400;
      c.level += 1;
    }
    if (score > c.highScore) c.highScore = score;
    if (streak > c.bestStreak) c.bestStreak = streak;
    saveLS(STORAGE_CAREER, c);
    set({ career: c });
  },

  pushKillFeed: (entry) => {
    const list = [{ ...entry, id: `${Date.now()}-${Math.random()}` }, ...get().killFeed].slice(0, 6);
    set({ killFeed: list });
  },

  setUIState: (partial) => set(partial),
}));
