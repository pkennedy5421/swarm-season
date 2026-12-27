/**
 * Tier lines: a yard defense or gun evolves in place instead of a newer piece piling up beside it. A line's tier
 * applies to every copy, so each copy keeps its Arrange slot. No DOM.
 */

import { COPY_PAST_CAP_JUMP, COPY_PRICE_GROWTH, GUNS, LINEAR_COPIES, PRICES, type FenceMaterial, type GunId } from "./data";
import type { GameState } from "./game";
import { seasonName, seasonReached } from "./seasons";

export type LineId = "nail" | "zapPole" | "sprinkler" | "burnerVent" | "lobPot" | "snap" | "glue" | "beeBox" | "yardLamp" | "scarecrow" | "thumper";

/** Highest tier the Shed sells. */
export const MAX_TIER = 4;
/** Strength of a line's damage, slow, pull or health by tier, against Tier I. */
export const TIER_POWER = [1, 1.6, 2.5, 4];
/** Each tier costs this many times the one before, per copy. */
export const TIER_PRICE_STEP = 2.5;
/** The season that opens each tier (index = tier). Tier II opens on reaching Summer, by clearing Spring's wave 50. */
export const TIER_SEASON = [0, 1, 2, 3, 4];
/** From Tier III on, a tier also needs its blueprint: the trophy of that season's first boss. */
export const TIER_BLUEPRINT: (string | null)[] = [null, null, null, "gourdGolem", "yetiWeevil"];
/** How the lock text names each blueprint. */
const BLUEPRINT_TEXT: Record<string, string> = {
  gourdGolem: "the Gourd Golem's blueprint (Autumn wave 110)",
  yetiWeevil: "the Yeti Weevil's blueprint (Winter wave 160)",
};
/** Mk II guns open with Tier II, Mk III with Tier III and Mk IV with Tier IV (same season and blueprint). */
export const MARK_TIER = 2;
export const MAX_MARK = 4;

/** Each line's names by tier, and what the next evolve does (Tier II, then Tier III). */
export const LINES: Record<LineId, { names: [string, string, string, string]; evolve: [string, string, string] }> = {
  nail: { names: ["Nail Post", "Rivet Turret", "Bolt Cannon", "Rail Spire"], evolve: ["Heavier rivets", "Cannon bolts", "Rail slugs"] },
  zapPole: { names: ["Zap Pole", "Tesla Coil", "Storm Mast", "Ion Pylon"], evolve: ["Stronger arcs", "Storm arcs", "Ion arcs"] },
  sprinkler: { names: ["Sprinkler", "Frost Mister", "Frost Fogger", "Cryo Tower"], evolve: ["Icy spray", "Freezing fog", "Deep freeze"] },
  burnerVent: { names: ["Burner Vent", "Flame Jet", "Magma Vent", "Plasma Vent"], evolve: ["Hotter flame", "Molten flame", "Plasma"] },
  lobPot: { names: ["Lob Pot", "Mortar Pot", "Cluster Mortar", "Seeker Mortar"], evolve: ["Bigger shells", "Cluster shells", "Seeking shells"] },
  snap: { names: ["Snap Trap", "Bear Trap", "Crusher Plate", "Singularity Plate"], evolve: ["Harder bite", "Crushing plate", "A plate that pulls"] },
  glue: { names: ["Glue Patch", "Tar Pit", "Amber Pool", "Stasis Field"], evolve: ["Thicker tar", "Amber that sets", "Stasis"] },
  beeBox: { names: ["Bee Box", "Hornet Hive", "Drone Bay", "Nanite Hive"], evolve: ["Hornets sting harder", "Drones", "Nanites"] },
  yardLamp: { names: ["Yard Lamp", "Zapper Lamp", "Beacon", "Searchlight Array"], evolve: ["Brighter pull", "A beacon's pull", "Searchlights"] },
  scarecrow: { names: ["Scarecrow", "Straw Golem", "Iron Sentinel", "Mirror Sentinel"], evolve: ["Tougher decoy", "Iron decoy", "Mirror decoy"] },
  thumper: { names: ["Thumper", "Seismic Post", "Quake Drum", "Fault Line"], evolve: ["Deeper pounding", "Quakes", "A fault line"] },
};
/** Roman numeral for a tier, as badges and Shed text show it. */
export function tierNumeral(tier: number): string {
  return ["", "I", "II", "III", "IV"][tier] ?? String(tier);
}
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

/** Whether the season reached (and, from Tier III, the blueprint) opens `tier` (Tier II by default). */
export function tierUnlocked(state: Pick<GameState, "season"> & Partial<Pick<GameState, "trophies">>, tier = 2): boolean {
  const index = Math.min(tier, TIER_SEASON.length - 1);
  const blueprint = TIER_BLUEPRINT[index];
  return seasonReached(state) >= TIER_SEASON[index] && (!blueprint || Boolean(state.trophies?.includes(blueprint)));
}

/** Lock text for a tier the season or blueprint doesn't open yet. */
export function tierSeasonLock(tier = 2, state?: Pick<GameState, "season">): string {
  const index = Math.min(tier, TIER_SEASON.length - 1);
  const season = TIER_SEASON[index];
  const blueprint = TIER_BLUEPRINT[index];
  if (state && seasonReached(state) >= season && blueprint) return `Needs ${BLUEPRINT_TEXT[blueprint]}`;
  return `Opens in ${seasonName(season)}: clear ${seasonName(season - 1)} first`;
}

/** Tier IV (and Mk IV) costs this many times Tier III: Winter pays the most, so its top step is the steepest. */
export const TIER_IV_STEP = 3;

/** Price factor for pieces bought at this tier. */
export function tierPriceFactor(tier: number): number {
  return tier >= 4 ? Math.pow(TIER_PRICE_STEP, 2) * TIER_IV_STEP : Math.pow(TIER_PRICE_STEP, tier - 1);
}

/**
 * Evolving a line: the next tier's price for every copy the yard holds. Copies past the old caps climb as their
 * purchase prices do, so buying extras first and evolving afterwards doesn't skip the tier's price.
 */
export function evolvePrice(line: LineId, tier: number, copies: number): number {
  const count = Math.max(1, copies);
  const linear = LINEAR_COPIES[line] ?? 1;
  let weight = Math.min(count, linear);
  for (let i = linear; i < count; i++) weight += COPY_PAST_CAP_JUMP * COPY_PRICE_GROWTH ** (i - linear);
  return Math.round((PRICES[line] * tierPriceFactor(tier + 1) * weight) / 50) * 50;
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
  hail: "Blizzard Cannon",
  drone: "Drone Swarm",
};
export const GUN_MARK3_NAMES: Record<GunId, string> = {
  pellet: "Buzzsaw Repeater",
  salt: "Frag Scatter",
  nailGun: "Rail Driver",
  soaker: "Glacier Soaker",
  spud: "Spud Mortar",
  zap: "Storm Rifle",
  torch: "Sun Torch",
  firework: "Rocket Battery",
  lance: "Starlance",
  hail: "Avalanche Cannon",
  drone: "Drone Fleet",
};
export const GUN_MARK4_NAMES: Record<GunId, string> = {
  pellet: "Gatling Popper",
  salt: "Shard Storm",
  nailGun: "Gauss Nailer",
  soaker: "Absolute Soaker",
  spud: "Spud Barrage",
  zap: "Tempest Rifle",
  torch: "Nova Torch",
  firework: "Skyfall Battery",
  lance: "Sunlance",
  hail: "Glacier Cannon",
  drone: "Drone Armada",
};
/** Damage of a Mk II gun against Mk I at the same level. */
export const GUN_MARK_POWER = 1.35;
/** Damage by mark (index = mark - 1). */
export const GUN_MARK_POWERS = [1, GUN_MARK_POWER, 1.8, 2.4];

export function gunMark(state: Pick<GameState, "gunMarks">, gun: GunId): number {
  return Math.max(1, Math.min(MAX_MARK, state.gunMarks?.[gun] ?? 1));
}

/** A gun's name at a mark (its current mark by default). */
export function markName(gun: GunId, mark: number): string {
  return mark >= 4 ? GUN_MARK4_NAMES[gun] : mark >= 3 ? GUN_MARK3_NAMES[gun] : mark === 2 ? GUN_MARK_NAMES[gun] : GUNS[gun].name;
}

export function gunName(state: Pick<GameState, "gunMarks">, gun: GunId): string {
  return markName(gun, gunMark(state, gun));
}

export function gunMarkPower(state: Pick<GameState, "gunMarks">, gun: GunId): number {
  return GUN_MARK_POWERS[gunMark(state, gun) - 1];
}

/** Price to reach `mark` (Mk II by default): the gun's price times the tier step per mark. The free Pellet Popper counts as the Salt Scatter's price. */
export function gunMarkPrice(gun: GunId, mark = 2): number {
  return Math.round((Math.max(GUNS.salt.price, GUNS[gun].price) * tierPriceFactor(mark)) / 50) * 50;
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
