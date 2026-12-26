import {
  BUGS,
  CAMPAIGN_WAVES,
  LATE,
  LATE_AFTER,
  WAVES,
  finalSwarmSize,
  withFinalSwarm,
  withLateRamp,
  type BugKind,
  type Spawn,
} from "./data";
import { SUMMER_LAST, summerPlan, summerYard } from "./summer";
import { AUTUMN_LAST, autumnPlan, autumnYard } from "./autumn";
import { WINTER_LAST, winterPlan, winterYard } from "./winter";

export type PlayMode = "campaign" | "rematch" | "longNight";

/** Spring's last wave. Spring Rematch runs its plans as waves CAMPAIGN_MAX + 1 to REMATCH_MAX. */
export const CAMPAIGN_MAX = 50;
/** The campaign's last wave: Winter's finale. */
export const CAMPAIGN_LAST = WINTER_LAST;
export const REMATCH_MAX = 100;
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

/** The mode as players see it; the campaign reads as its season. */
export function modeLabel(mode: PlayMode, wave = 1): string {
  if (mode === "rematch") return "Spring Rematch";
  if (mode === "longNight") return "The Long Night";
  return wave > AUTUMN_LAST ? "Winter" : wave > SUMMER_LAST ? "Autumn" : wave > CAMPAIGN_MAX ? "Summer" : "Spring";
}

export function chapterTitle(wave: number, mode: PlayMode): string {
  const n = chapterWave(wave, mode);
  const chapter =
    n <= 10 ? "The Lawn" : n <= 20 ? "The Creek" : n <= 30 ? "The Orchard" : n <= 40 ? "Quarry Road" : "The Crater";
  if (mode === "longNight") return `Long Night · ${chapter}`;
  if (mode === "rematch") return `Spring Rematch · ${chapter}`;
  if (wave > AUTUMN_LAST) return `Winter · ${winterYard(wave).name}`;
  if (wave > SUMMER_LAST) return `Autumn · ${autumnYard(wave).name}`;
  if (wave > CAMPAIGN_MAX) return `Summer · ${summerYard(wave).name}`;
  return `Spring · ${chapter}`;
}

/** The wave number players see: Spring Rematch counts its own 1-50, though its plans run as waves 51-100. */
export function displayWave(state: { mode: PlayMode; wave: number; longNightWave: number }): number {
  if (state.mode === "longNight") return state.longNightWave;
  return state.mode === "rematch" ? state.wave - CAMPAIGN_MAX : state.wave;
}

export function waveCapLabel(state: { mode: PlayMode; wave: number; longNightWave: number; longNightBest: number }): string {
  if (state.mode === "longNight") return `Night ${state.longNightWave} · best ${state.longNightBest}`;
  if (state.mode === "rematch") return `${state.wave - CAMPAIGN_MAX}/${REMATCH_MAX - CAMPAIGN_MAX}`;
  return `${state.wave}/${state.wave > AUTUMN_LAST ? WINTER_LAST : state.wave > SUMMER_LAST ? AUTUMN_LAST : state.wave > CAMPAIGN_MAX ? SUMMER_LAST : CAMPAIGN_MAX}`;
}

/** Hp multiplier. Campaign stays 1 through the teach waves, then ramps. */
export function threatScale(state: { mode: PlayMode; wave: number; longNightWave: number }): number {
  if (state.mode === "longNight") {
    return LONG_NIGHT.hp + Math.min(LONG_NIGHT.hpCap, (state.longNightWave - 1) * LONG_NIGHT.hpPerNight);
  }
  if (state.mode === "rematch") {
    const yearIndex = state.wave - CAMPAIGN_MAX; // 1..50 for waves 51..100
    return REMATCH.hp + yearIndex * REMATCH.hpPerWave;
  }
  if (state.wave > AUTUMN_LAST) return WINTER.hp + (state.wave - AUTUMN_LAST) * WINTER.hpPerWave + (state.wave % 5 && state.wave > WINTER.markFrom ? WINTER.markHp + (state.wave - WINTER.markFrom) * WINTER.markHpPerWave : 0);
  if (state.wave > SUMMER_LAST) return AUTUMN.hp + (state.wave - SUMMER_LAST) * AUTUMN.hpPerWave + (state.wave % 5 && state.wave > AUTUMN.markFrom ? AUTUMN.markHp + (state.wave - AUTUMN.markFrom) * AUTUMN.markHpPerWave : 0);
  if (state.wave > CAMPAIGN_MAX) return SUMMER.hp + (state.wave - CAMPAIGN_MAX) * SUMMER.hpPerWave;
  if (state.wave <= 4) return 1;
  return 1 + Math.min(EARLY.hpCap, (state.wave - 4) * EARLY.hpPerWave) + Math.min(LATE.hpCap, lateDepth(state) * LATE.hpPerWave) + lanceDepth(state) * LATE.lanceHpPerWave;
}

/** Spring Rematch starts a little under wave 50's skins, since its remixed waves are denser, and climbs past them. */
export const REMATCH = { hp: 3, hpPerWave: 0.03, lanceDepth: 9 };
/** Summer opens on skins a little tougher than Spring's wave 50 (Tier II is open by then) and climbs to about 5.5x. */
export const SUMMER = { hp: 3.3, hpPerWave: 0.03, lanceDepth: 9 };
/** Autumn opens a little past Summer's close (Tier III is coming) and climbs, faster once Mk III guns open after
 * wave 110. Elite and boss waves (every fifth) keep the plain climb: their bosses are tuned on it. */
export const AUTUMN = { hp: 5, hpPerWave: 0.045, markFrom: 110, markHp: 0.8, markHpPerWave: 0.05, lanceDepth: 9 };
/** Winter opens a little past Autumn's close and climbs the same way, faster once Tier IV and Mk IV open after wave 160. */
export const WINTER = { hp: 8, hpPerWave: 0.06, markFrom: 160, markHp: 1.2, markHpPerWave: 0.07, lanceDepth: 9 };
/** Waves 5 and up get tougher skins before the late ramp joins in. */
export const EARLY = { hpPerWave: 0.07, hpCap: 0.5, speedPerWave: 0.012, speedCap: 0.12, chewPerWave: 0.06, chewCap: 0.6 };

export function lanceDepth(state: { mode: PlayMode; wave: number }): number {
  if (state.mode === "rematch") return REMATCH.lanceDepth;
  if (state.mode === "campaign" && state.wave > CAMPAIGN_MAX) return SUMMER.lanceDepth;
  return lateDepth(state) ? Math.max(0, state.wave - LATE.lanceAfter) : 0;
}

/** Waves into the late ramp: campaign past wave 15, and all of Spring Rematch. 0 in The Long Night. */
export function lateDepth(state: { mode: PlayMode; wave: number }): number {
  if (state.mode === "longNight") return 0;
  return Math.max(0, state.wave - LATE_AFTER);
}

export function paceScale(state: { mode: PlayMode; wave: number }): number {
  const depth = lateDepth(state);
  if (depth) return 1 + Math.min(LATE.speedCap, LATE.speed + depth * LATE.speedPerWave);
  return state.mode === "longNight" || state.wave <= 4 ? 1 : 1 + Math.min(EARLY.speedCap, (state.wave - 4) * EARLY.speedPerWave);
}

export function chewScale(state: { mode: PlayMode; wave: number }): number {
  const early = state.mode === "longNight" ? 0 : Math.min(EARLY.chewCap, Math.max(0, state.wave - 6) * EARLY.chewPerWave);
  return 1 + early + Math.min(LATE.chewCap, lateDepth(state) * LATE.chewPerWave);
}

export function getWavePlan(state: {
  mode: PlayMode;
  wave: number;
  longNightWave: number;
  rng: number;
}): Spawn[] {
  if (state.mode === "longNight") return longNightPlan(state.longNightWave, state.rng);
  if (state.mode === "rematch") return rematchPlan(Math.max(CAMPAIGN_MAX + 1, state.wave));
  if (state.wave > AUTUMN_LAST) return winterPlan(state.wave);
  if (state.wave > SUMMER_LAST) return autumnPlan(state.wave);
  if (state.wave > CAMPAIGN_MAX) return summerPlan(state.wave);
  return (state.mode === "campaign" ? CAMPAIGN_WAVES : WAVES)[state.wave - 1] ?? [];
}

function buildRematchPlan(waveNum: number): Spawn[] {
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
  const yearIndex = waveNum - CAMPAIGN_MAX;
  const ramped = withLateRamp(mergeSpawns(remixed, extra), waveNum, REMATCH_RAMP.depth + Math.floor(yearIndex * REMATCH_RAMP.depthPerWave));
  return withFinalSwarm(ramped, waveNum, finalSwarmSize(waveNum));
}

/** Spring Rematch plans get the late ramp's swarm and Ironbacks as if they were this many waves past wave 15. */
const REMATCH_RAMP = { depth: 33, depthPerWave: 0.2 };

function buildLongNightPlan(nightWave: number, seed: number): Spawn[] {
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

  // Nights 1-3 can't hurt the house, so an unshot Ironback there would never end the night.
  const ironbacks = nightWave <= 3 ? 0 : Math.min(LONG_NIGHT.ironbackCap, LONG_NIGHT.ironbacks + Math.floor(nightWave * LONG_NIGHT.ironbacksPerNight));
  for (let i = 0; i < ironbacks; i++) {
    plan.push({
      at: Number((3 + ((i + 0.5) / ironbacks) * (length - 4)).toFixed(2)),
      kind: nightWave >= 12 && i % 3 === 2 ? "hornet" : "nibbler",
      x: clampX(80 + ((i * 71 + nightWave * 13) % 230)),
      bonus: true,
      ironback: true,
    });
  }

  const rush = Math.min(LONG_NIGHT.swarmCap, LONG_NIGHT.swarm + Math.floor(nightWave * LONG_NIGHT.swarmPerNight));
  for (let i = 0; i < rush; i++) {
    plan.push({
      at: Number((length + 2 + (i / rush) * 3).toFixed(2)),
      kind: nightWave >= 8 ? "glowDart" : "dart",
      x: clampX(70 + ((i * 47) % 250)),
      swarm: true,
    });
  }

  return mergeSpawns(plan);
}

const LONG_NIGHT = { hp: 1.3, hpPerNight: 0.08, hpCap: 2.6, swarm: 6, swarmPerNight: 0.5, swarmCap: 30, ironbacks: 3, ironbacksPerNight: 0.8, ironbackCap: 24 };

/** Plans are read every tick, so each Spring Rematch wave and night is built once. */
function cached<T extends unknown[]>(build: (...args: T) => Spawn[]): (...args: T) => Spawn[] {
  const plans = new Map<string, Spawn[]>();
  return (...args: T) => {
    const key = args.join(":");
    let plan = plans.get(key);
    if (!plan) {
      plan = build(...args);
      plans.set(key, plan);
    }
    return plan;
  };
}

export const rematchPlan = cached(buildRematchPlan);
export const longNightPlan = cached(buildLongNightPlan);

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
