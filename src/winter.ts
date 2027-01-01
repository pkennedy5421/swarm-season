/**
 * Winter: campaign waves 151-200 across five yards, built the same way as Summer's (see summer.ts). The Yeti Weevil
 * at wave 160 drops the blueprint that opens Tier IV. Wave 200 is the finale: Winter's four bosses come back at reduced
 * health, one after another, then The Hive Mother. No DOM.
 */

import type { BugKind, Spawn } from "./data";
import { buildSeasonWave, type SeasonWaves, type Yard } from "./summer";

export const WINTER_FIRST = 151;
export const WINTER_LAST = 200;

export const WINTER_YARDS: Yard[] = [
  { name: "Snow Drift", intros: ["springtail", "iceBorer", "snowMoth"], elite: "snowplow", boss: "yetiWeevil", patterns: ["column", "tide"], fodder: "sandFlea", lead: "weevil", runner: "strider" },
  { name: "Frozen Pond", intros: ["iceSkater", "frostTick", "glacierBeetle"], elite: "iceMantis", boss: "pondSkater", patterns: ["stampede", "pincer"], fodder: "sandFlea", lead: "weevil", runner: "iceSkater" },
  { name: "Greenhouse", intros: ["aphid", "orchidBee"], elite: "thornBeetle", boss: "orchidMantis", patterns: ["tide", "column"], fodder: "sandFlea", lead: "glacierBeetle", runner: "iceSkater" },
  { name: "Attic", intros: ["silverfish", "cobweb"], elite: "atticRoach", boss: "dustQueen", patterns: ["pincer", "stampede"], fodder: "sandFlea", lead: "hiveWorker", runner: "iceSkater" },
  { name: "Hive Core", intros: ["hiveDrone", "hiveWorker"], elite: "royalGuard", boss: "hiveMother", patterns: ["tide", "pincer"], fodder: "sandFlea", lead: "hiveWorker", runner: "iceSkater" },
];

/** Autumn's bugs that keep turning up in Winter, with a few of Summer's. */
const AUTUMN_CARRY: BugKind[] = ["weevil", "acorn", "woolly", "barkBeetle", "ciderWasp", "batMoth", "orbWeaver", "frostGnat", "emberBeetle", "cricket", "earwig", "horsefly"];

/** Winter opens a little past Autumn's close and climbs. */
export const WINTER_RAMP = { depth: 53, depthPerWave: 0.2 };
/** Per-wave share of the late ramp's swarm and Ironbacks. The Orchid Mantis (180), the Dust Queen (190) and the finale
 * (199, 200) bring swarms of their own. 163 and 167 used to be eased while the Drone held back Tier IV; the Lodge
 * price now leaves enough for Nail Tier IV on wave 162, so those two waves use the normal ramp.
 * 165 is a little fuller for the same reason. 180 keeps a thinner Orchid Mantis swarm, but less of one.
 * 177-179, 182 (Cobweb Spiders), 187, 188, 192, 194, 197 and 198 were walls even for sharp aim. */
export const WINTER_EASE: Record<number, number> = { 165: 1.3, 177: 0.65, 178: 0.75, 179: 0.8, 180: 0.75, 182: 0.7, 187: 0.6, 188: 0.55, 190: 0.45, 192: 0.8, 194: 0.7, 197: 0.7, 198: 0.7, 199: 0.6, 200: 0.35 };

/** The finale's returning bosses: when each arrives in wave 200, at what share of its health. */
export const FINALE_GAUNTLET: { kind: BugKind; at: number }[] = [
  { kind: "yetiWeevil", at: 0.8 },
  { kind: "pondSkater", at: 22 },
  { kind: "orchidMantis", at: 44 },
  { kind: "dustQueen", at: 66 },
];
export const FINALE_GAUNTLET_HP = 0.25;
/** The Hive Mother lands once the gauntlet is under way. */
export const FINALE_MOTHER_AT = 90;

const WINTER: SeasonWaves = { first: WINTER_FIRST, yards: WINTER_YARDS, carry: AUTUMN_CARRY, ramp: WINTER_RAMP, ease: WINTER_EASE, packs: ["glowDart", "sandFlea", "strider"], stretch: 1.7 };
const plans = new Map<number, Spawn[]>();

export function winterYard(wave: number): Yard {
  return WINTER_YARDS[Math.min(4, Math.floor((wave - WINTER_FIRST) / 10))];
}

function finale(plan: Spawn[]): Spawn[] {
  const spawns = plan.map((spawn) => (spawn.kind === "hiveMother" ? { ...spawn, at: FINALE_MOTHER_AT } : spawn));
  for (const { kind, at } of FINALE_GAUNTLET) spawns.push({ at, kind, x: 195, hpScale: FINALE_GAUNTLET_HP });
  return spawns.sort((a, b) => a.at - b.at);
}

/** The plan for campaign wave 151-200. Built once; plans are read every tick. */
export function winterPlan(wave: number): Spawn[] {
  let plan = plans.get(wave);
  if (!plan) {
    const clamped = Math.max(WINTER_FIRST, Math.min(WINTER_LAST, wave));
    plan = buildSeasonWave(WINTER, clamped);
    if (clamped === WINTER_LAST) plan = finale(plan);
    plans.set(wave, plan);
  }
  return plan;
}
