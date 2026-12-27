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
import { SUMMER_LAST, SUMMER_YARDS, summerPlan, summerYard, type Yard } from "./summer";
import { AUTUMN_LAST, AUTUMN_YARDS, autumnPlan, autumnYard } from "./autumn";
import { WINTER_LAST, WINTER_YARDS, winterPlan, winterYard } from "./winter";
import { SEASONS, seasonName } from "./seasons";

/** weekly: the week's featured boss, fought away from the campaign like The Long Night. */
export type PlayMode = "campaign" | "rematch" | "longNight" | "weekly";

/** Spring's last wave. Spring Rematch runs its plans as waves CAMPAIGN_MAX + 1 to REMATCH_MAX. */
export const CAMPAIGN_MAX = 50;
/** The campaign's last wave: Winter's finale. */
export const CAMPAIGN_LAST = WINTER_LAST;
/** Spring Rematch's last wave. */
export const REMATCH_MAX = 100;
/**
 * Each season's Rematch runs as the 50 waves after the season it replays, as Spring Rematch always has (51-100):
 * Summer Rematch is 101-150, Autumn Rematch 151-200 and Winter Rematch 201-250. Its stars keep `rematchStars[wave - 51]`.
 */
export const REMATCH_LAST = 250;

/** The season a Rematch wave replays, 1-4. */
export function rematchSeason(wave: number): number {
  return Math.max(1, Math.min(SEASONS.length, Math.floor((wave - 1) / CAMPAIGN_MAX)));
}

export function rematchFirst(season: number): number {
  return season * CAMPAIGN_MAX + 1;
}

export function rematchLast(season: number): number {
  return season * CAMPAIGN_MAX + CAMPAIGN_MAX;
}

/** A Rematch wave's own number, 1-50. */
export function rematchIndex(wave: number): number {
  return wave - rematchSeason(wave) * CAMPAIGN_MAX;
}

/** The campaign wave a Rematch wave replays. */
export function rematchSource(wave: number): number {
  return wave - CAMPAIGN_MAX;
}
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
  if (mode === "rematch") return `${seasonName(rematchSeason(wave))} Rematch`;
  if (mode === "longNight") return "The Long Night";
  if (mode === "weekly") return "Weekly Boss";
  return wave > AUTUMN_LAST ? "Winter" : wave > SUMMER_LAST ? "Autumn" : wave > CAMPAIGN_MAX ? "Summer" : "Spring";
}

export function chapterTitle(wave: number, mode: PlayMode): string {
  const n = chapterWave(wave, mode);
  const chapter =
    n <= 10 ? "The Lawn" : n <= 20 ? "The Creek" : n <= 30 ? "The Orchard" : n <= 40 ? "Quarry Road" : "The Crater";
  if (mode === "longNight") return `Long Night · ${chapter}`;
  if (mode === "weekly") return `Weekly Boss · ${BUGS[bossOfWave(wave)]?.name ?? chapter}`;
  if (mode === "rematch") return rematchSeason(wave) === 1 ? `Spring Rematch · ${chapter}` : `${modeLabel(mode, wave)} · ${campaignYard(rematchSource(wave)).name}`;
  if (wave > CAMPAIGN_MAX) return `${modeLabel(mode, wave)} · ${campaignYard(wave).name}`;
  return `Spring · ${chapter}`;
}

/** The yard of campaign wave 51-200. */
function campaignYard(wave: number): Yard {
  return wave > AUTUMN_LAST ? winterYard(wave) : wave > SUMMER_LAST ? autumnYard(wave) : summerYard(wave);
}

const SPRING_BOSSES: BugKind[] = ["queen", "pinch", "granny", "rumble", "lantern"];

/** The elite and fodder of the yard a campaign boss wave closes. */
function bossYard(wave: number): { elite: BugKind; fodder: BugKind } {
  const yard = Math.max(0, Math.floor((wave - 1) / 10) % 5);
  if (wave <= CAMPAIGN_MAX) return { elite: LONG_NIGHT_ELITES[yard], fodder: (["nibbler", "dart", "hornet", "glowDart", "glowDart"] as BugKind[])[yard] };
  return campaignYard(wave);
}

/** The boss a campaign boss wave (10, 20, ... 200) fields. */
export function bossOfWave(wave: number): BugKind {
  const yard = Math.max(0, Math.floor((wave - 1) / 10) % 5);
  if (wave <= CAMPAIGN_MAX) return SPRING_BOSSES[yard];
  if (wave >= WINTER_LAST) return "hiveMother";
  return (wave > AUTUMN_LAST ? WINTER_YARDS : wave > SUMMER_LAST ? AUTUMN_YARDS : SUMMER_YARDS)[yard].boss;
}

/** The wave number players see: Spring Rematch counts its own 1-50, though its plans run as waves 51-100. */
export function displayWave(state: { mode: PlayMode; wave: number; longNightWave: number }): number {
  if (state.mode === "longNight") return state.longNightWave;
  return state.mode === "rematch" ? rematchIndex(state.wave) : state.wave;
}

export function waveCapLabel(state: { mode: PlayMode; wave: number; longNightWave: number; longNightBest: number }): string {
  if (state.mode === "longNight") return `Night ${state.longNightWave} · best ${state.longNightBest}`;
  if (state.mode === "rematch") return `${rematchIndex(state.wave)}/${CAMPAIGN_MAX}`;
  if (state.mode === "weekly") return BUGS[bossOfWave(state.wave)].name;
  return `${state.wave}/${state.wave > AUTUMN_LAST ? WINTER_LAST : state.wave > SUMMER_LAST ? AUTUMN_LAST : state.wave > CAMPAIGN_MAX ? SUMMER_LAST : CAMPAIGN_MAX}`;
}

/** Hp multiplier. Campaign stays 1 through the teach waves, then ramps. */
export function threatScale(state: { mode: PlayMode; wave: number; longNightWave: number; weeklyLevel?: number }): number {
  if (state.mode === "longNight") {
    return LONG_NIGHT.hp + Math.min(LONG_NIGHT.hpCap, (state.longNightWave - 1) * LONG_NIGHT.hpPerNight);
  }
  if (state.mode === "weekly") {
    return WEEKLY.hp * threatScale({ mode: "campaign", wave: Math.max(state.wave, state.weeklyLevel ?? state.wave), longNightWave: 1 });
  }
  if (state.mode === "rematch") {
    const index = rematchIndex(state.wave);
    if (rematchSeason(state.wave) === 1) return REMATCH.hp + index * REMATCH.hpPerWave;
    const source = threatScale({ mode: "campaign", wave: rematchSource(state.wave), longNightWave: 1 });
    return source * (SEASON_REMATCH.hp + index * SEASON_REMATCH.hpPerWave) * (SEASON_REMATCH_EASE[state.wave] ?? 1);
  }
  if (state.wave > AUTUMN_LAST) return WINTER.hp + (state.wave - AUTUMN_LAST) * WINTER.hpPerWave + (state.wave % 5 && state.wave > WINTER.markFrom ? WINTER.markHp + (state.wave - WINTER.markFrom) * WINTER.markHpPerWave : 0);
  if (state.wave > SUMMER_LAST) return AUTUMN.hp + (state.wave - SUMMER_LAST) * AUTUMN.hpPerWave + (state.wave % 5 && state.wave > AUTUMN.markFrom ? AUTUMN.markHp + (state.wave - AUTUMN.markFrom) * AUTUMN.markHpPerWave : 0);
  if (state.wave > CAMPAIGN_MAX) return SUMMER.hp + (state.wave - CAMPAIGN_MAX) * SUMMER.hpPerWave;
  if (state.wave <= 4) return 1;
  return 1 + Math.min(EARLY.hpCap, (state.wave - 4) * EARLY.hpPerWave) + Math.min(LATE.hpCap, lateDepth(state) * LATE.hpPerWave) + lanceDepth(state) * LATE.lanceHpPerWave;
}

/** Spring Rematch starts a little under wave 50's skins, since its remixed waves are denser, and climbs past them. */
export const REMATCH = { hp: 3, hpPerWave: 0.03, lanceDepth: 9 };
/** Summer, Autumn and Winter Rematch: the campaign wave's own skins, climbing by this share per wave (1.1× by wave 50). */
export const SEASON_REMATCH = { hp: 1, hpPerWave: 0.002 };
/** Rematch waves whose campaign wave was already a wall, eased on the Rematch's own skins. */
export const SEASON_REMATCH_EASE: Record<number, number> = {
  139: 0.85, 141: 0.85, 144: 0.8, 150: 0.75,
  170: 0.8, 182: 0.85, 184: 0.8, 188: 0.8, 189: 0.85, 192: 0.85, 193: 0.85, 194: 0.8, 195: 0.85, 197: 0.85, 198: 0.8, 199: 0.8,
  243: 0.85, 250: 0.8,
};
/**
 * The weekly boss: the skins of the furthest season cleared's last wave, times `hp`. The boss's own health share
 * (below) and its elite's come on top, so the fight is theirs rather than the packs'.
 */
export const WEEKLY = { hp: 1.3, bossHp: 1, eliteHp: 2 };
/**
 * Each weekly boss's health share, tuned in `sim-difficulty` so sharp aim wins and an idle yard doesn't. Spring's
 * bosses never threatened a late yard and need many times their health; several later ones were walls already.
 */
export const WEEKLY_BOSS_HP: Partial<Record<BugKind, number>> = {
  queen: 32, pinch: 12, granny: 32, rumble: 32, lantern: 2,
  sandQueen: 8, thunderCicada: 0.85, matriarch: 1.5, ringmaster: 3, locustKing: 0.85,
  gourdGolem: 6, scarecrowMantis: 0.6, batwing: 0.8, headlessStag: 0.8, frostWidow: 3,
  yetiWeevil: 6, pondSkater: 1, orchidMantis: 1, dustQueen: 1.5, hiveMother: 4,
};
/** Summer opens on skins a little tougher than Spring's wave 50 (Tier II is open by then) and climbs to about 5.5x. */
export const SUMMER = { hp: 3.3, hpPerWave: 0.03, lanceDepth: 9 };
/** Autumn opens a little past Summer's close (Tier III is coming) and climbs, faster once Mk III guns open after
 * wave 110. Elite and boss waves (every fifth) keep the plain climb: their bosses are tuned on it. */
export const AUTUMN = { hp: 5, hpPerWave: 0.045, markFrom: 110, markHp: 0.8, markHpPerWave: 0.05, lanceDepth: 9 };
/** Winter opens a little past Autumn's close and climbs the same way, faster once Tier IV and Mk IV open after wave 160. */
export const WINTER = { hp: 7, hpPerWave: 0.05, markFrom: 160, markHp: 1, markHpPerWave: 0.06, lanceDepth: 9 };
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
  /** Long Night pools: the furthest season reached, and the stars that say which seasons are cleared. Spring alone when left out. */
  season?: number;
  stars?: number[];
}): Spawn[] {
  if (state.mode === "longNight") {
    const cleared = SEASONS.filter((season) => (state.stars?.[season.last - 1] ?? 0) > 0).length;
    return longNightPlan(state.longNightWave, state.rng, Math.max(1, Math.min(SEASONS.length, Math.round(state.season ?? 1) || 1)), cleared);
  }
  if (state.mode === "weekly") return weeklyPlan(state.wave, WEEKLY_BOSS_HP[bossOfWave(state.wave)] ?? WEEKLY.bossHp);
  if (state.mode === "rematch") {
    const wave = Math.max(CAMPAIGN_MAX + 1, Math.min(REMATCH_LAST, state.wave));
    return rematchSeason(wave) === 1 ? rematchPlan(wave) : seasonRematchPlan(wave);
  }
  return campaignPlan(state.wave);
}

function campaignPlan(wave: number): Spawn[] {
  const state = { mode: "campaign" as PlayMode, wave };
  if (state.wave > AUTUMN_LAST) return winterPlan(state.wave);
  if (state.wave > SUMMER_LAST) return autumnPlan(state.wave);
  if (state.wave > CAMPAIGN_MAX) return summerPlan(state.wave);
  return CAMPAIGN_WAVES[state.wave - 1] ?? [];
}

/**
 * The weekly fight: the boss of campaign wave `wave` from the start and its yard's elite at 15 seconds, and a pack of
 * the yard's fodder with a glow dart every 8 seconds for a minute, then the closing rush.
 */
function buildWeeklyPlan(wave: number, bossHp: number): Spawn[] {
  const { elite, fodder } = bossYard(wave);
  const spawns: Spawn[] = [
    { at: 0.8, kind: bossOfWave(wave), x: 195, hpScale: bossHp },
    { at: 15, kind: elite, x: 195, hpScale: WEEKLY.eliteHp },
  ];
  for (let t = 6; t <= 66; t += 8) {
    for (let i = 0; i < 3; i++) spawns.push({ at: Number((t + i * 0.3).toFixed(2)), kind: i === 2 ? "glowDart" : fodder, x: clampX(80 + ((i * 83 + t * 13 + wave * 7) % 230)) });
  }
  return withFinalSwarm(mergeSpawns(spawns), wave, finalSwarmSize(wave));
}

/**
 * Summer, Autumn and Winter Rematch: the season's own wave with a pressure pack of its yard's fodder and a glow dart
 * every 12 seconds. Bosses and elites keep their places.
 */
function buildSeasonRematchPlan(wave: number): Spawn[] {
  const source = rematchSource(wave);
  const yard = campaignYard(source);
  const base = campaignPlan(source);
  const lastAt = base.reduce((max, spawn) => Math.max(max, spawn.at), 0);
  const packs: Spawn[] = [];
  for (let t = 6; t < lastAt - 3; t += 12) {
    for (let i = 0; i < 2; i++) {
      packs.push({ at: Number((t + i * 0.25).toFixed(2)), kind: i === 1 ? "glowDart" : yard.fodder, x: clampX(90 + ((i * 61 + wave * 17 + t * 7) % 210)) });
    }
  }
  return mergeSpawns(base.map((spawn) => ({ ...spawn })), packs);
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

/** Regular bugs of each later season's yards, which join The Long Night's pool once that season is reached. */
const SEASON_YARDS: Yard[][] = [SUMMER_YARDS, AUTUMN_YARDS, WINTER_YARDS];

/** The night a later season's bugs join, counting Summer from 0: 26, 31, 36. */
export const LONG_NIGHT_SEASON_NIGHTS = [26, 31, 36];

/** Long Night elites and bosses: Spring's, then each cleared season's in turn. */
export function longNightRoster(seasonsCleared: number): { elites: BugKind[]; bosses: BugKind[] } {
  const later = SEASON_YARDS.slice(0, Math.max(0, Math.min(SEASON_YARDS.length, seasonsCleared - 1)));
  return {
    elites: [...LONG_NIGHT_ELITES, ...later.flatMap((yards) => yards.map((yard) => yard.elite))],
    bosses: [...LONG_NIGHT_BOSSES, ...later.flatMap((yards) => yards.map((yard) => yard.boss))],
  };
}

/** The Long Night's pool on `nightWave`: Spring's tiers by night, then each reached season's bugs from its night. */
export function longNightPool(nightWave: number, season = 1): BugKind[] {
  const tier = Math.min(4, Math.floor((nightWave - 1) / 5));
  const pool = LONG_NIGHT_POOL.slice(0, tier + 1).flat();
  SEASON_YARDS.forEach((yards, i) => {
    if (season >= i + 2 && nightWave >= LONG_NIGHT_SEASON_NIGHTS[i]) pool.push(...yards.flatMap((yard) => yard.intros));
  });
  return pool;
}

function buildLongNightPlan(nightWave: number, seed: number, season: number, seasonsCleared: number): Spawn[] {
  const pool = longNightPool(nightWave, season);
  const roster = longNightRoster(seasonsCleared);
  const length = 28 + nightWave * 1.1;
  const count = Math.min(18 + nightWave * 2, 70);
  const plan: Spawn[] = [];

  for (let i = 0; i < count; i++) {
    const at = Number((0.6 + (i / count) * length + hash01(seed + nightWave * 19 + i) * 0.4).toFixed(2));
    const kind = pool[Math.floor(hash01(seed * 3 + nightWave * 11 + i * 5) * pool.length) % pool.length];
    plan.push({ at, kind, x: clampX(60 + hash01(seed + i * 9 + nightWave) * 270) });
  }

  if (nightWave % 5 === 0) {
    const elite = roster.elites[Math.floor((nightWave / 5 - 1) % roster.elites.length)];
    plan.push({ at: 4, kind: elite, x: 195 });
  }
  if (nightWave % 10 === 0) {
    const boss = roster.bosses[Math.floor((nightWave / 10 - 1) % roster.bosses.length)];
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

/** Plans are read every tick, so each Rematch wave and night is built once. */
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
export const seasonRematchPlan = cached(buildSeasonRematchPlan);
export const longNightPlan = cached(buildLongNightPlan);
export const weeklyPlan = cached(buildWeeklyPlan);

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
