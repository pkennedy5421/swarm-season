import { BUGS, CAMPAIGN_WAVES, LATE, LATE_AFTER, WAVES, type BugKind, type Spawn } from "./data";

export type PlayMode = "campaign" | "yearTwo" | "longNight";

export const CAMPAIGN_MAX = 50;
export const YEAR_TWO_MAX = 100;
export const LONG_NIGHT_UNLOCK_WAVE = 20;

/** Defense pieces that Live Yard can place / pull during a wave. */
export const LIVE_SLOT_KEYS = [
  "glue",
  "snap",
  "popPots",
  "thumper",
  "nail",
  "sprinkler",
  "zapPole",
  "lobPot",
  "yardLamp",
  "scarecrow",
  "beeBox",
  "burnerVent",
  "saltRing",
] as const;

export type LiveSlotKey = (typeof LIVE_SLOT_KEYS)[number];

export type LiveSlots = Record<LiveSlotKey, boolean>;

export function emptyLiveSlots(filled = false): LiveSlots {
  return {
    glue: filled,
    snap: filled,
    popPots: filled,
    thumper: filled,
    nail: filled,
    sprinkler: filled,
    zapPole: filled,
    lobPot: filled,
    yardLamp: filled,
    scarecrow: filled,
    beeBox: filled,
    burnerVent: filled,
    saltRing: filled,
  };
}

const GLOW_SWAP: Partial<Record<BugKind, BugKind>> = {
  dart: "glowDart",
  hornet: "glowHornet",
  shield: "glowShield",
  rammer: "glowRammer",
};

const LONG_NIGHT_POOL: BugKind[][] = [
  ["nibbler", "dart", "pill", "flea", "gnat"],
  ["spit", "stink", "hornet", "rammer", "sipper", "pop", "tunneler"],
  ["jumper", "termite", "moth", "netter", "chirp", "cicada", "roach", "airlift"],
  ["rhino", "slime", "nurse", "shard", "worm", "phase", "crystal", "pouncer"],
  ["magnet", "spore", "glowDart", "glowHornet", "glowShield", "glowRammer", "prism"],
];

const LONG_NIGHT_ELITES: BugKind[] = ["jumbo", "twins", "boots", "hive", "prism"];
const LONG_NIGHT_BOSSES: BugKind[] = ["queen", "pinch", "granny", "rumble", "lantern"];

/** Map any display wave onto the 1–50 chapter art cycle. */
export function chapterWave(wave: number, mode: PlayMode): number {
  if (mode === "longNight") {
    const n = ((wave - 1) % 50) + 1;
    return n;
  }
  if (wave > CAMPAIGN_MAX) return ((wave - 1) % CAMPAIGN_MAX) + 1;
  return Math.max(1, wave);
}

export function modeLabel(mode: PlayMode): string {
  if (mode === "yearTwo") return "Year Two";
  if (mode === "longNight") return "The Long Night";
  return "Campaign";
}

export function chapterTitle(wave: number, mode: PlayMode): string {
  const n = chapterWave(wave, mode);
  const chapter =
    n <= 10 ? "The Lawn" : n <= 20 ? "The Creek" : n <= 30 ? "The Orchard" : n <= 40 ? "Quarry Road" : "The Crater";
  if (mode === "longNight") return `Long Night · ${chapter}`;
  if (mode === "yearTwo" || wave > CAMPAIGN_MAX) return `Year Two · ${chapter}`;
  return `Quarry Road · ${chapter}`;
}

export function displayWave(state: { mode: PlayMode; wave: number; longNightWave: number }): number {
  return state.mode === "longNight" ? state.longNightWave : state.wave;
}

export function waveCapLabel(state: { mode: PlayMode; wave: number; longNightWave: number; longNightBest: number }): string {
  if (state.mode === "longNight") return `Night ${state.longNightWave} · best ${state.longNightBest}`;
  if (state.mode === "yearTwo" || state.wave > CAMPAIGN_MAX) return `${state.wave}/${YEAR_TWO_MAX}`;
  return `${state.wave}/${CAMPAIGN_MAX}`;
}

/** Hp multiplier. Campaign stays 1 through the teach waves, then ramps. */
export function threatScale(state: { mode: PlayMode; wave: number; longNightWave: number }): number {
  if (state.mode === "longNight") {
    return 1.15 + Math.min(1.6, (state.longNightWave - 1) * 0.04);
  }
  if (state.mode === "yearTwo" || state.wave > CAMPAIGN_MAX) {
    const yearIndex = state.wave - CAMPAIGN_MAX; // 1..50 for waves 51..100
    return 1.18 + Math.min(0.55, yearIndex * 0.008);
  }
  if (state.wave <= 4) return 1;
  return 1 + Math.min(0.22, (state.wave - 4) * 0.028) + Math.min(LATE.hpCap, lateDepth(state) * LATE.hpPerWave) + lanceDepth(state) * LATE.lanceHpPerWave;
}

export function lanceDepth(state: { mode: PlayMode; wave: number }): number {
  return lateDepth(state) ? Math.max(0, state.wave - LATE.lanceAfter) : 0;
}

/** Waves into the campaign's late ramp; 0 before it and in other modes. */
export function lateDepth(state: { mode: PlayMode; wave: number }): number {
  if (state.mode !== "campaign" || state.wave > CAMPAIGN_MAX) return 0;
  return Math.max(0, state.wave - LATE_AFTER);
}

export function paceScale(state: { mode: PlayMode; wave: number }): number {
  const depth = lateDepth(state);
  return depth ? 1 + Math.min(LATE.speedCap, LATE.speed + depth * LATE.speedPerWave) : 1;
}

export function chewScale(state: { mode: PlayMode; wave: number }): number {
  return 1 + Math.min(LATE.chewCap, lateDepth(state) * LATE.chewPerWave);
}

export function getWavePlan(state: {
  mode: PlayMode;
  wave: number;
  longNightWave: number;
  rng: number;
}): Spawn[] {
  if (state.mode === "longNight") return longNightPlan(state.longNightWave, state.rng);
  if (state.wave > CAMPAIGN_MAX) return yearTwoPlan(state.wave);
  return (state.mode === "campaign" ? CAMPAIGN_WAVES : WAVES)[state.wave - 1] ?? [];
}

export function yearTwoPlan(waveNum: number): Spawn[] {
  const baseIndex = (waveNum - 1) % CAMPAIGN_MAX;
  const base = WAVES[baseIndex] ?? [];
  const yearDepth = Math.floor((waveNum - 1) / CAMPAIGN_MAX); // 1 for 51–100
  const glowBias = 0.35 + yearDepth * 0.12;
  const compress = 0.88 - Math.min(0.12, yearDepth * 0.04);

  const remixed = base.map((spawn, i) => {
    let kind = spawn.kind;
    const swap = GLOW_SWAP[kind];
    if (swap && hash01(waveNum * 97 + i * 13) < glowBias) kind = swap;
    else if (!BUGS[kind]?.boss && !BUGS[kind]?.queenCredits && hash01(waveNum * 31 + i * 17) < 0.12) {
      // Sprinkle crater glow threats into earlier remixed chapters.
      const extras: BugKind[] = ["glowDart", "spore", "magnet", "phase"];
      kind = extras[Math.floor(hash01(waveNum * 7 + i) * extras.length) % extras.length];
    }
    return {
      at: Number((spawn.at * compress).toFixed(2)),
      kind,
      x: clampX(spawn.x + (hash01(waveNum + i * 3) - 0.5) * 40),
    };
  });

  // Extra pressure packs between chapter beat.
  const lastAt = remixed.reduce((max, s) => Math.max(max, s.at), 0);
  const extra: Spawn[] = [];
  const fodder: BugKind[] = ["glowDart", "nibbler", "hornet", "spore", "dart"];
  for (let t = 8; t < lastAt - 3; t += 9) {
    for (let i = 0; i < 3 + yearDepth; i++) {
      extra.push({
        at: Number((t + i * 0.2).toFixed(2)),
        kind: fodder[(i + waveNum) % fodder.length],
        x: clampX(90 + ((i * 55 + waveNum * 11) % 210)),
      });
    }
  }
  return mergeSpawns(remixed, extra);
}

export function longNightPlan(nightWave: number, seed: number): Spawn[] {
  const tier = Math.min(4, Math.floor((nightWave - 1) / 5));
  const pool = LONG_NIGHT_POOL.slice(0, tier + 1).flat();
  const length = 28 + nightWave * 1.1;
  const count = Math.min(18 + nightWave * 2, 70);
  const plan: Spawn[] = [];

  for (let i = 0; i < count; i++) {
    const at = Number((0.6 + (i / count) * length + hash01(seed + nightWave * 19 + i) * 0.4).toFixed(2));
    const kind = pool[Math.floor(hash01(seed * 3 + nightWave * 11 + i * 5) * pool.length) % pool.length];
    plan.push({ at, kind, x: clampX(60 + hash01(seed + i * 9 + nightWave) * 270) });
  }

  if (nightWave % 5 === 0) {
    const elite = LONG_NIGHT_ELITES[Math.floor((nightWave / 5 - 1) % LONG_NIGHT_ELITES.length)];
    plan.push({ at: 4, kind: elite, x: 195 });
  }
  if (nightWave % 10 === 0) {
    const boss = LONG_NIGHT_BOSSES[Math.floor((nightWave / 10 - 1) % LONG_NIGHT_BOSSES.length)];
    plan.push({ at: 1, kind: boss, x: 195 });
  }

  // Closing swarm
  for (let i = 0; i < 4 + Math.floor(nightWave / 8); i++) {
    plan.push({
      at: Number((length + 1 + i * 0.25).toFixed(2)),
      kind: nightWave >= 8 ? "glowDart" : "dart",
      x: clampX(100 + i * 40),
    });
  }

  return mergeSpawns(plan);
}

function mergeSpawns(...parts: Spawn[][]): Spawn[] {
  return parts.flat().sort((a, b) => a.at - b.at || a.x - b.x);
}

function clampX(x: number): number {
  return Math.max(40, Math.min(350, Math.round(x)));
}

function hash01(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}
