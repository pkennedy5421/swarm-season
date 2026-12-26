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

interface Yard {
  name: string;
  /** Introduced on the yard's waves 1, 2 and 3, in this order. */
  intros: BugKind[];
  elite: BugKind;
  boss: BugKind;
  patterns: [Pattern, Pattern];
  /** Fast fodder for the patterns. */
  fodder: BugKind;
}

export const SUMMER_YARDS: Yard[] = [
  { name: "Beach Dunes", intros: ["sandFlea", "strider", "dung"], elite: "duneCrab", boss: "sandQueen", patterns: ["pincer", "stampede"], fodder: "sandFlea" },
  { name: "Cornfield", intros: ["cornBorer", "cricket", "katydid"], elite: "husk", boss: "thunderCicada", patterns: ["column", "pincer"], fodder: "sandFlea" },
  { name: "Pool Deck", intros: ["mosquito", "earwig", "horsefly"], elite: "floatBeetle", boss: "matriarch", patterns: ["tide", "stampede"], fodder: "mosquito" },
  { name: "Fairground", intros: ["firefly", "sunBeetle"], elite: "carousel", boss: "ringmaster", patterns: ["column", "tide"], fodder: "horsefly" },
  { name: "Storm Front", intros: ["locust"], elite: "stormMantis", boss: "locustKing", patterns: ["tide", "pincer"], fodder: "strider" },
];

/** Spring's late bugs that keep turning up in Summer. */
const SPRING_CARRY: BugKind[] = ["glowDart", "glowHornet", "glowShield", "magnet", "spore", "crystal", "phase", "worm", "pouncer"];

/** Late-ramp depth: Summer opens as hard as Spring's last waves and climbs from there. */
export const SUMMER_RAMP = { depth: 33, depthPerWave: 0.2 };
/** Per-wave share of the late ramp's swarm and Ironbacks. 53 (Dung Rollers arrive), 64 (a Shield Column into a
 * Pincer) and the Locust King's finale were walls even for sharp aim. */
export const SUMMER_EASE: Record<number, number> = { 53: 0.8, 64: 0.8, 100: 0.75 };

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
  if (kind === "column") return shieldColumn(at, x, wave >= 81 ? "sunBeetle" : "dung", yard.fodder, 8);
  if (kind === "tide") return tide(at, [yard.fodder, "glowDart", "strider"], 3, 8, 6);
  return stampede(at, x, "strider", 10);
}

function build(wave: number): Spawn[] {
  const yardIndex = Math.floor((wave - SUMMER_FIRST) / 10);
  const yard = SUMMER_YARDS[yardIndex];
  const chapter = wave - SUMMER_FIRST - yardIndex * 10 + 1;
  const met = SUMMER_YARDS.slice(0, yardIndex).flatMap((item) => item.intros);
  const fresh = yard.intros.slice(0, Math.min(yard.intros.length, chapter));
  const pool: BugKind[] = [...SPRING_CARRY, ...met, ...fresh];
  const breather = chapter === 1 || chapter === 6;
  const boss = chapter === 10;
  const count = boss ? 10 : breather ? 10 : 12 + chapter;
  const length = boss ? 150 : breather ? 70 : 80 + chapter * 3;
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
      spawns.push({ at: Number((t + i * 0.2).toFixed(2)), kind: ([yard.fodder, "glowDart", "nibbler", "dart"] as BugKind[])[i % 4], x: 80 + ((i * 55 + wave * 11) % 230) });
    }
  }
  const index = wave - SUMMER_FIRST;
  const ramped = withLateRamp(merge(spawns), wave, SUMMER_RAMP.depth + Math.floor(index * SUMMER_RAMP.depthPerWave), SUMMER_EASE[wave] ?? 1);
  return withFinalSwarm(ramped, wave, finalSwarmSize(wave));
}

const plans = new Map<number, Spawn[]>();

/** The plan for campaign wave 51-100. Built once; plans are read every tick. */
export function summerPlan(wave: number): Spawn[] {
  let plan = plans.get(wave);
  if (!plan) {
    plan = build(Math.max(SUMMER_FIRST, Math.min(SUMMER_LAST, wave)));
    plans.set(wave, plan);
  }
  return plan;
}
