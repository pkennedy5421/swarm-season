/**
 * Tier lines: a yard defense or gun evolves in place instead of a newer piece piling up beside it. A line's tier
 * applies to every copy, so each copy keeps its Arrange slot. No DOM.
 */

import { GUNS, PRICES, type FenceMaterial, type GunId } from "./data";
import type { GameState } from "./game";
import { seasonName, seasonReached } from "./seasons";

export type LineId = "nail" | "zapPole" | "sprinkler" | "burnerVent" | "lobPot" | "snap" | "glue" | "beeBox" | "yardLamp" | "scarecrow" | "thumper";

/** Highest tier the Shed sells. Tiers III and IV come with later seasons. */
export const MAX_TIER = 2;
/** Strength of a line's damage, slow, pull or health by tier, against Tier I. */
export const TIER_POWER = [1, 1.6];
/** Each tier costs this many times the one before, per copy. */
export const TIER_PRICE_STEP = 2.5;
/** The season that opens each tier (index = tier). Tier II opens on reaching Summer, by clearing Spring's wave 50. */
export const TIER_SEASON = [0, 1, 2, 3, 4];
/** Mk II guns open with Tier II. */
export const MARK_TIER = 2;

export const LINES: Record<LineId, { names: [string, string]; evolve: string }> = {
  nail: { names: ["Nail Post", "Rivet Turret"], evolve: "Heavier rivets" },
  zapPole: { names: ["Zap Pole", "Tesla Coil"], evolve: "Stronger arcs" },
  sprinkler: { names: ["Sprinkler", "Frost Mister"], evolve: "Icy spray" },
  burnerVent: { names: ["Burner Vent", "Flame Jet"], evolve: "Hotter flame" },
  lobPot: { names: ["Lob Pot", "Mortar Pot"], evolve: "Bigger shells" },
  snap: { names: ["Snap Trap", "Bear Trap"], evolve: "Harder bite" },
  glue: { names: ["Glue Patch", "Tar Pit"], evolve: "Thicker tar" },
  beeBox: { names: ["Bee Box", "Hornet Hive"], evolve: "Hornets sting harder" },
  yardLamp: { names: ["Yard Lamp", "Zapper Lamp"], evolve: "Brighter pull" },
  scarecrow: { names: ["Scarecrow", "Straw Golem"], evolve: "Tougher decoy" },
  thumper: { names: ["Thumper", "Seismic Post"], evolve: "Deeper pounding" },
};
export const LINE_IDS = Object.keys(LINES) as LineId[];

export function lineTier(state: Pick<GameState, "tiers">, line: LineId): number {
  return Math.max(1, Math.min(MAX_TIER, state.tiers?.[line] ?? 1));
}

export function tierPower(state: Pick<GameState, "tiers">, line: LineId): number {
  return TIER_POWER[lineTier(state, line) - 1];
}

export function lineName(state: Pick<GameState, "tiers">, line: LineId): string {
  return LINES[line].names[lineTier(state, line) - 1];
}

/** Whether the season reached opens `tier` (Tier II by default). */
export function tierUnlocked(state: Pick<GameState, "season">, tier = 2): boolean {
  return seasonReached(state) >= TIER_SEASON[Math.min(tier, TIER_SEASON.length - 1)];
}

/** Lock text for a tier the season doesn't open yet. */
export function tierSeasonLock(tier = 2): string {
  const season = TIER_SEASON[Math.min(tier, TIER_SEASON.length - 1)];
  return `Opens in ${seasonName(season)}: clear ${seasonName(season - 1)} first`;
}

/** Price factor for pieces bought at this tier. */
export function tierPriceFactor(tier: number): number {
  return Math.pow(TIER_PRICE_STEP, tier - 1);
}

/** Evolving a line: the next tier's price for every copy the yard holds. */
export function evolvePrice(line: LineId, tier: number, copies: number): number {
  return Math.round((PRICES[line] * tierPriceFactor(tier + 1) * Math.max(1, copies)) / 50) * 50;
}

/* ---------- guns ---------- */

export const GUN_MARK_NAMES: Record<GunId, string> = {
  pellet: "Pellet Repeater",
  salt: "Rock Salt Scatter",
  nailGun: "Rail Nailer",
  soaker: "Cryo Soaker",
  spud: "Cluster Spud",
  zap: "Arc Rifle",
  torch: "Plasma Torch",
  firework: "Rocket Pod",
  lance: "Prism Lance",
};
/** Damage of a Mk II gun against Mk I at the same level. */
export const GUN_MARK_POWER = 1.35;

export function gunMark(state: Pick<GameState, "gunMarks">, gun: GunId): number {
  return Math.max(1, Math.min(2, state.gunMarks?.[gun] ?? 1));
}

export function gunName(state: Pick<GameState, "gunMarks">, gun: GunId): string {
  return gunMark(state, gun) >= 2 ? GUN_MARK_NAMES[gun] : GUNS[gun].name;
}

export function gunMarkPower(state: Pick<GameState, "gunMarks">, gun: GunId): number {
  return gunMark(state, gun) >= 2 ? GUN_MARK_POWER : 1;
}

/** Mk II price: the gun's price times the tier step. The free Pellet Popper counts as the Salt Scatter's price. */
export function gunMarkPrice(gun: GunId): number {
  return Math.round((Math.max(GUNS.salt.price, GUNS[gun].price) * TIER_PRICE_STEP) / 50) * 50;
}

/* ---------- retired pieces ---------- */

/** Items the Shed no longer sells: each is now built into a fence material, the Thumper line or the Homestead. */
export const RETIRED = ["tallNet", "deepFoot", "lookoutBell", "repairBench"] as const;
export type RetiredItem = (typeof RETIRED)[number];
export const RETIRED_FLAG: Record<RetiredItem, "tallNetOwned" | "deepFootOwned" | "lookoutBellOwned" | "repairBenchOwned"> = {
  tallNet: "tallNetOwned",
  deepFoot: "deepFootOwned",
  lookoutBell: "lookoutBellOwned",
  repairBench: "repairBenchOwned",
};
export const RETIRED_NAMES: Record<RetiredItem, string> = {
  tallNet: "Tall Netting",
  deepFoot: "Deep Footing",
  lookoutBell: "Lookout Bell",
  repairBench: "Repair Bench",
};

const SPIKED: FenceMaterial[] = ["plank", "stone", "steel", "glowglass"];
const FOOTED: FenceMaterial[] = ["stone", "steel", "glowglass"];

/** Tall netting and spikes come with Plank fences and up. */
export function fenceSpiked(state: Pick<GameState, "fenceOwned" | "fenceMaterial">): boolean {
  return state.fenceOwned && SPIKED.includes(state.fenceMaterial);
}

/** Spikes: bought for a picket fence, built into Plank and up. */
export function fenceSpikes(state: Pick<GameState, "fenceOwned" | "fenceMaterial" | "spikesOwned">): boolean {
  return (state.fenceOwned && state.spikesOwned) || fenceSpiked(state);
}

/** Deep footings come with Stone fences and up. */
export function fenceFooted(state: Pick<GameState, "fenceOwned" | "fenceMaterial">): boolean {
  return state.fenceOwned && FOOTED.includes(state.fenceMaterial);
}

/** The Walled Homestead and up mend fences during a wave, as the Repair Bench did. */
export function benchBuiltIn(state: Pick<GameState, "houseTier">): boolean {
  return state.houseTier >= 6;
}

/**
 * Takes every retired item off a save and refunds it. `refund` says what the player gets back for one: the list
 * price by default. A save that records what was actually paid can pass that instead.
 */
export function retireItems(state: GameState, refund: (item: RetiredItem) => number = (item) => PRICES[item]): { items: RetiredItem[]; credits: number } {
  const items = RETIRED.filter((item) => state[RETIRED_FLAG[item]]);
  let credits = 0;
  for (const item of items) {
    credits += refund(item);
    state[RETIRED_FLAG[item]] = false;
  }
  state.credits += credits;
  return { items, credits };
}
