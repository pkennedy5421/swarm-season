/**
 * Summer: campaign waves 51-100 across five yards. Each yard introduces its own bugs, fields an elite on its 5th wave
 * and a boss on its 10th, and leans on one or two swarm patterns. Plans are built from the table below, then get the
 * late ramp and the closing rush like every other wave. No DOM.
 */

import {
  BUGS,
  finalSwarmSize,
  merge,
  pincer,
  shieldColumn,
  stampede,
  tide,
  withFinalSwarm,
  withLateRamp,
  type BugKind,
  type Spawn,
} from "./data";

export const SUMMER_FIRST = 51;
export const SUMMER_LAST = 100;

type Pattern = "pincer" | "column" | "tide" | "stampede";

export interface Yard {
  name: string;
  /** Introduced on the yard's waves 1, 2 and 3, in this order. */
  intros: BugKind[];
  elite: BugKind;
  boss: BugKind;
  patterns: [Pattern, Pattern];
  /** Fast fodder for the patterns. */
  fodder: BugKind;
  /** The armored lead of a Shield Column, and the runner of a Stampede. */
  lead: BugKind;
  runner: BugKind;
}

/** Everything a season's wave builder needs. */
export interface SeasonWaves {
  first: number;
  yards: Yard[];
  /** Earlier seasons' bugs that keep turning up. */
  carry: BugKind[];
  ramp: { depth: number; depthPerWave: number };
  ease: Record<number, number>;
  /** The mixed-in fodder of pressure packs. */
  packs: BugKind[];
  /** Scales the length and bug count of every wave but the boss's (1 by default). */
  stretch?: number;
}

export const SUMMER_YARDS: Yard[] = [
  { name: "Beach Dunes", intros: ["sandFlea", "strider", "dung"], elite: "duneCrab", boss: "sandQueen", patterns: ["pincer", "stampede"], fodder: "sandFlea", lead: "dung", runner: "strider" },
  { name: "Cornfield", intros: ["cornBorer", "cricket", "katydid"], elite: "husk", boss: "thunderCicada", patterns: ["column", "pincer"], fodder: "sandFlea", lead: "dung", runner: "strider" },
  { name: "Pool Deck", intros: ["mosquito", "earwig", "horsefly"], elite: "floatBeetle", boss: "matriarch", patterns: ["tide", "stampede"], fodder: "mosquito", lead: "dung", runner: "strider" },
  { name: "Fairground", intros: ["firefly", "sunBeetle"], elite: "carousel", boss: "ringmaster", patterns: ["column", "tide"], fodder: "horsefly", lead: "sunBeetle", runner: "strider" },
  { name: "Storm Front", intros: ["locust"], elite: "stormMantis", boss: "locustKing", patterns: ["tide", "pincer"], fodder: "strider", lead: "sunBeetle", runner: "strider" },
];

/** Spring's late bugs that keep turning up in Summer. */
const SPRING_CARRY: BugKind[] = ["glowDart", "glowHornet", "glowShield", "magnet", "spore", "crystal", "phase", "worm", "pouncer"];

/** Late-ramp depth: Summer opens as hard as Spring's last waves and climbs from there. */
export const SUMMER_RAMP = { depth: 33, depthPerWave: 0.2 };
/** Per-wave share of the late ramp's swarm and Ironbacks. Waves whose pool rolls a pile of Dung Rollers (53, 64, 94)
 * or Split Worms (53, 59, 64) lose every fence row to them plus the Ironbacks, and the Worms' splits then reach the
 * house; before Tier II (53, 59, 64) that was a wall even for sharp aim. 63 (Katydids arrive) and the Locust King's
 * finale were walls too. */
export const SUMMER_EASE: Record<number, number> = { 53: 0.7, 59: 0.75, 63: 0.7, 64: 0.7, 94: 0.85, 100: 0.45 };

function hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

export function summerYard(wave: number): Yard {
  return SUMMER_YARDS[Math.min(4, Math.floor((wave - SUMMER_FIRST) / 10))];
}

function pattern(kind: Pattern, at: number, yard: Yard, wave: number): Spawn[] {
  const x = 80 + Math.round(hash(wave * 3 + at) * 230);
  if (kind === "pincer") return pincer(at, yard.fodder, 8);
  if (kind === "column") return shieldColumn(at, x, yard.lead, yard.fodder, 8);
  if (kind === "tide") return tide(at, [yard.fodder, "glowDart", yard.runner], 3, 8, 6);
  return stampede(at, x, yard.runner, 10);
}

/** One wave of a season built from its yard table: see the file comment. */
export function buildSeasonWave(season: SeasonWaves, wave: number): Spawn[] {
  const yardIndex = Math.floor((wave - season.first) / 10);
  const yard = season.yards[yardIndex];
  const chapter = wave - season.first - yardIndex * 10 + 1;
  const met = season.yards.slice(0, yardIndex).flatMap((item) => item.intros);
  const fresh = yard.intros.slice(0, Math.min(yard.intros.length, chapter));
  const pool: BugKind[] = [...season.carry, ...met, ...fresh];
  const breather = chapter === 1 || chapter === 6;
  const boss = chapter === 10;
  const stretch = boss ? 1 : season.stretch ?? 1;
  const count = Math.round((boss ? 10 : breather ? 10 : 12 + chapter) * stretch);
  const length = Math.round((boss ? 150 : breather ? 70 : 80 + chapter * 3) * stretch);
  const spawns: Spawn[] = [];
  if (boss) spawns.push({ at: 0.8, kind: yard.boss, x: 195 });
  if (chapter === 5) spawns.push({ at: 0.8, kind: yard.elite, x: 195 });
  // The yard's newest bug opens the wave, three of them.
  const intro = yard.intros[Math.min(yard.intros.length, chapter) - 1];
  if (chapter <= yard.intros.length) for (let i = 0; i < 3; i++) spawns.push({ at: 0.5 + i * 7, kind: intro, x: [120, 270, 195][i] });
  for (let i = 0; i < count; i++) {
    const kind = pool[Math.floor(hash(wave * 101 + i * 7) * pool.length)];
    if (BUGS[kind].boss || BUGS[kind].queenCredits) continue;
    spawns.push({ at: Number((4 + (i / count) * (length - 8) + hash(wave + i) * 2).toFixed(2)), kind, x: 60 + Math.round(hash(wave * 13 + i) * 270) });
  }
  if (!breather) {
    spawns.push(...pattern(yard.patterns[0], length * 0.3, yard, wave));
    if (chapter >= 7 || boss) spawns.push(...pattern(yard.patterns[1], length * 0.65, yard, wave));
  }
  // Pressure packs between beats, as Spring's late waves have.
  for (let t = 9; t < length - 4; t += breather ? 14 : 9) {
    for (let i = 0; i < (breather ? 3 : 5); i++) {
      spawns.push({ at: Number((t + i * 0.2).toFixed(2)), kind: [yard.fodder, ...season.packs][i % (season.packs.length + 1)], x: 80 + ((i * 55 + wave * 11) % 230) });
    }
  }
  const index = wave - season.first;
  const ramped = withLateRamp(merge(spawns), wave, season.ramp.depth + Math.floor(index * season.ramp.depthPerWave), season.ease[wave] ?? 1);
  return withFinalSwarm(ramped, wave, finalSwarmSize(wave));
}

const SUMMER: SeasonWaves = { first: SUMMER_FIRST, yards: SUMMER_YARDS, carry: SPRING_CARRY, ramp: SUMMER_RAMP, ease: SUMMER_EASE, packs: ["glowDart", "nibbler", "dart"] };
const plans = new Map<number, Spawn[]>();

/** The plan for campaign wave 51-100. Built once; plans are read every tick. */
export function summerPlan(wave: number): Spawn[] {
  let plan = plans.get(wave);
  if (!plan) {
    plan = buildSeasonWave(SUMMER, Math.max(SUMMER_FIRST, Math.min(SUMMER_LAST, wave)));
    plans.set(wave, plan);
  }
  return plan;
}
