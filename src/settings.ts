/**
 * Player settings, stored in the save as one versioned object so a later sync can carry it whole.
 * Nothing here touches the DOM: the simulations read difficulty through `difficultyHp`.
 */

/** Bump with a step in `migrateSettings` whenever the shape of `Settings` changes. */
export const SETTINGS_VERSION = 1;

export type Difficulty = "relaxed" | "normal" | "hard";
/** "system" follows the device's accessibility setting. */
export type DeviceChoice = "system" | "on" | "off";
export type TextSize = "default" | "large" | "larger";
export type AvatarId = (typeof AVATARS)[number]["id"];

export interface Settings {
  version: number;
  /** When the player last changed a setting (ms since epoch); 0 for untouched defaults. */
  updatedAt: number;
  profile: { name: string; avatar: AvatarId };
  audio: { sfx: boolean; sfxVolume: number; music: boolean; musicVolume: number; vibration: boolean };
  accessibility: { highContrast: DeviceChoice; textSize: TextSize; reducedMotion: DeviceChoice };
  gameplay: { difficulty: Difficulty; gameSpeed: number; hints: boolean };
}

export const NAME_MAX = 20;

/** Spring bugs every player meets early, plus the house, so no avatar spoils a later season. */
export const AVATARS = [
  { id: "house", label: "The house", sprite: "house1" },
  { id: "nibbler", label: "Lawn Nibbler", sprite: "nibbler" },
  { id: "dart", label: "Dart Ant", sprite: "dart" },
  { id: "pill", label: "Pill Roller", sprite: "pill" },
  { id: "flea", label: "Pogo Flea", sprite: "flea" },
  { id: "gnat", label: "Gnat Cloud", sprite: "gnat" },
  { id: "shield", label: "Shield Beetle", sprite: "shield" },
  { id: "hornet", label: "Dive Hornet", sprite: "hornet" },
  { id: "rammer", label: "Stag Rammer", sprite: "rammer" },
] as const;

/** Bug health is the only lever: damage, speed, wave plans and rewards stay on the tested balance. */
export const DIFFICULTIES: Record<Difficulty, { label: string; hp: number; detail: string }> = {
  relaxed: {
    label: "Relaxed",
    hp: 0.8,
    detail: "Bugs have 20% less health, so they fall sooner and reach the fence less often. Credits, unlocks and wave plans stay the same.",
  },
  normal: {
    label: "Normal",
    hp: 1,
    detail: "The standard balance every wave is tuned and tested for.",
  },
  hard: {
    label: "Hard",
    hp: 1.25,
    detail: "Bugs have 25% more health and push further before they fall. No extra Credits: it's for players who want a tougher fight. Switch back any time between waves.",
  },
};

/** Speed scales real time only: each step of the simulation is unchanged, so outcomes match at any speed. */
export const GAME_SPEEDS: readonly { value: number; label: string; detail: string }[] = [
  { value: 0.75, label: "Slower", detail: "Waves run at 3/4 speed, giving more time to aim and pick helpers." },
  { value: 1, label: "Normal", detail: "Waves run at their usual pace." },
  { value: 1.5, label: "Faster", detail: "Waves run 1.5× faster for quick replays. Bugs, guns and defenses all speed up together." },
];

export const TEXT_SIZES: Record<TextSize, { label: string; scale: number }> = {
  default: { label: "Default", scale: 1 },
  large: { label: "Large", scale: 1.15 },
  larger: { label: "Larger", scale: 1.3 },
};

export function defaultSettings(): Settings {
  return {
    version: SETTINGS_VERSION,
    updatedAt: 0,
    profile: { name: "", avatar: "house" },
    audio: { sfx: true, sfxVolume: 0.7, music: true, musicVolume: 0.4, vibration: true },
    accessibility: { highContrast: "system", textSize: "default", reducedMotion: "system" },
    gameplay: { difficulty: "normal", gameSpeed: 1, hints: true },
  };
}

/**
 * Brings any stored settings up to `SETTINGS_VERSION`, keeping every valid value and replacing the rest with defaults.
 * Safe to run on settings that are already current.
 */
export function migrateSettings(raw: unknown): Settings {
  const base = defaultSettings();
  if (!raw || typeof raw !== "object") return base;
  const old = raw as Partial<Record<keyof Settings, unknown>>;
  // Future shape changes go here as `if (version < N) { ... }` steps, each reading the previous shape.
  const profile = record(old.profile);
  const audio = record(old.audio);
  const access = record(old.accessibility);
  const play = record(old.gameplay);
  return {
    version: SETTINGS_VERSION,
    updatedAt: Number.isFinite(old.updatedAt) && (old.updatedAt as number) > 0 ? (old.updatedAt as number) : 0,
    profile: {
      name: cleanName(profile.name),
      avatar: AVATARS.some((avatar) => avatar.id === profile.avatar) ? (profile.avatar as AvatarId) : base.profile.avatar,
    },
    audio: {
      sfx: flag(audio.sfx, base.audio.sfx),
      sfxVolume: volume(audio.sfxVolume, base.audio.sfxVolume),
      music: flag(audio.music, base.audio.music),
      musicVolume: volume(audio.musicVolume, base.audio.musicVolume),
      vibration: flag(audio.vibration, base.audio.vibration),
    },
    accessibility: {
      highContrast: choice(access.highContrast, base.accessibility.highContrast),
      textSize: access.textSize === "large" || access.textSize === "larger" ? access.textSize : "default",
      reducedMotion: choice(access.reducedMotion, base.accessibility.reducedMotion),
    },
    gameplay: {
      difficulty: play.difficulty === "relaxed" || play.difficulty === "hard" ? play.difficulty : "normal",
      gameSpeed: GAME_SPEEDS.some((speed) => speed.value === play.gameSpeed) ? (play.gameSpeed as number) : 1,
      hints: flag(play.hints, base.gameplay.hints),
    },
  };
}

/** Collapses whitespace, drops control characters, trims, and caps the length. */
export function cleanName(name: unknown): string {
  if (typeof name !== "string") return "";
  return Array.from(name.replace(/\s+/g, " ").replace(/[\u0000-\u001f\u007f]/g, "").trim()).slice(0, NAME_MAX).join("");
}

/** Bug health multiplier for the chosen difficulty; 1 for saves and simulations without settings. */
export function difficultyHp(state: { settings?: Settings }): number {
  return DIFFICULTIES[state.settings?.gameplay.difficulty ?? "normal"]?.hp ?? 1;
}

/** Resolves a "system" choice against the device preference. */
export function resolveChoice(value: DeviceChoice, device: boolean): boolean {
  return value === "system" ? device : value === "on";
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function volume(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(Math.max(0, Math.min(1, value)) * 100) / 100 : fallback;
}

function choice(value: unknown, fallback: DeviceChoice): DeviceChoice {
  return value === "system" || value === "on" || value === "off" ? value : fallback;
}
