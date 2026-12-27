/**
 * Autumn: campaign waves 101-150 across five yards, built the same way as Summer's (see summer.ts). The Gourd Golem
 * at wave 110 drops the blueprint that opens Tier III. No DOM.
 */

import type { BugKind, Spawn } from "./data";
import { buildSeasonWave, type SeasonWaves, type Yard } from "./summer";

export const AUTUMN_FIRST = 101;
export const AUTUMN_LAST = 150;

export const AUTUMN_YARDS: Yard[] = [
  { name: "Pumpkin Patch", intros: ["weevil", "mite", "acorn"], elite: "gourdGuard", boss: "gourdGolem", patterns: ["column", "tide"], fodder: "sandFlea", lead: "weevil", runner: "strider" },
  { name: "Leaf Pile", intros: ["leafMimic", "woolly", "barkBeetle"], elite: "leafColossus", boss: "scarecrowMantis", patterns: ["pincer", "stampede"], fodder: "sandFlea", lead: "acorn", runner: "strider" },
  { name: "Cider Mill", intros: ["ciderWasp", "ciderSlug"], elite: "ciderVat", boss: "batwing", patterns: ["tide", "column"], fodder: "sandFlea", lead: "weevil", runner: "strider" },
  { name: "Haunted Barn", intros: ["batMoth", "orbWeaver"], elite: "barnOwl", boss: "headlessStag", patterns: ["stampede", "pincer"], fodder: "sandFlea", lead: "acorn", runner: "strider" },
  { name: "First Frost", intros: ["frostGnat", "emberBeetle"], elite: "frostStag", boss: "frostWidow", patterns: ["tide", "pincer"], fodder: "sandFlea", lead: "emberBeetle", runner: "strider" },
];

/** Summer's bugs that keep turning up in Autumn, with a few of Spring's toughest. */
const SUMMER_CARRY: BugKind[] = ["dung", "cornBorer", "cricket", "katydid", "earwig", "horsefly", "sunBeetle", "glowShield", "crystal", "magnet"];

/** Autumn opens a little past Summer's close and climbs. */
export const AUTUMN_RAMP = { depth: 43, depthPerWave: 0.2 };
/** Per-wave share of the late ramp's swarm and Ironbacks. The Bat-wing Moth (130), the Headless Stag (140) and the
 * Frost Widow (150) bring a swarm of their own, and 135, 137, 142, 143 and 147-149 were walls even for sharp aim. */
export const AUTUMN_EASE: Record<number, number> = { 130: 0.65, 135: 0.75, 137: 0.7, 140: 0.5, 142: 0.75, 143: 0.75, 147: 0.75, 148: 0.8, 149: 0.85, 150: 0.7 };

const AUTUMN: SeasonWaves = { first: AUTUMN_FIRST, yards: AUTUMN_YARDS, carry: SUMMER_CARRY, ramp: AUTUMN_RAMP, ease: AUTUMN_EASE, packs: ["glowDart", "sandFlea", "strider"], stretch: 1.3 };
const plans = new Map<number, Spawn[]>();

export function autumnYard(wave: number): Yard {
  return AUTUMN_YARDS[Math.min(4, Math.floor((wave - AUTUMN_FIRST) / 10))];
}

/** The plan for campaign wave 101-150. Built once; plans are read every tick. */
export function autumnPlan(wave: number): Spawn[] {
  let plan = plans.get(wave);
  if (!plan) {
    plan = buildSeasonWave(AUTUMN, Math.max(AUTUMN_FIRST, Math.min(AUTUMN_LAST, wave)));
    plans.set(wave, plan);
  }
  return plan;
}
