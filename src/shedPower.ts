/**
 * Seed Shed power ranking from the game's existing combat numbers.
 *
 * Power is the item's main combat figure (DPS, hit damage, health, slow, and so on).
 * Rank is among peers that share a unit: guns by DPS, damaging yard pieces by DPS,
 * fence rows by health, fence rebuilds by health multiplier, houses by house health.
 * Support pieces and helpers show power without a cross-rank, because their numbers
 * are not the same kind of thing. Live Yard, repairs, and Store cards have no rank.
 */

import { DEFENSE_POWER, GUNS, MAX_GUN_LEVEL, fenceMaxFor, gunStats, type FenceMaterial, type GunId } from "./data";
import { FENCE_BASE, ZAP_POLE_DAMAGE, gunLevelOf, newGunLevel, type GameState } from "./game";
import { SHED_NUMBERS as N } from "./shedInfo";
import { GUN_MARK_POWERS, LINE_IDS, MAX_MARK, MAX_TIER, TIER_POWER, gunMark, lineTier, type LineId } from "./tiers";

export type PowerGroup = "gun" | "damage" | "fence" | "rebuild" | "house";

export type ShedPower = {
  /** Main combat figure, already rounded for display. */
  score: number;
  /** Short unit shown on the card, such as "DPS" or "HP". */
  unit: string;
  /** Peer group for ranking, or null when the item is shown without a rank. */
  group: PowerGroup | null;
  rank: number | null;
  groupSize: number;
  /** Accessible label for the badge. */
  label: string;
};

const GUN_IDS = Object.keys(GUNS) as GunId[];
const DAMAGE_IDS = ["spikes", "snap", "thumper", "nail", "sprinkler", "zapPole", "lobPot", "beeBox", "burnerVent", "saltRing", "tower"] as const;
const FENCE_IDS = ["fence", "fence2", "fence3"] as const;
const REBUILD_IDS = ["plank", "stone", "steel", "glowglass"] as const;
const HOUSE_IDS = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa", "lodge"] as const;
const HOUSE_TIER: Record<(typeof HOUSE_IDS)[number], number> = {
  cabin: 2,
  cottage: 3,
  farmhouse: 4,
  brick: 5,
  homestead: 6,
  stronghold: 7,
  fortress: 8,
  villa: 9,
  lodge: 10,
};
const REBUILD_AFTER: Record<(typeof REBUILD_IDS)[number], FenceMaterial> = {
  plank: "plank",
  stone: "stone",
  steel: "steel",
  glowglass: "glowglass",
};

function roundScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value >= 10) return Math.round(value);
  return Math.round(value * 10) / 10;
}

function dps(damage: number, interval: number): number {
  return interval > 0 ? damage / interval : 0;
}

/** Gun DPS using the same "up to" figures the Seed Shed (i) card already quotes. */
export function gunPowerScore(state: GameState, gun: GunId, level?: number, mark?: number): number {
  const owned = state.ownedGuns.includes(gun);
  const useLevel = level ?? (owned ? gunLevelOf(state, gun) : newGunLevel(state));
  const useMark = mark ?? (owned ? gunMark(state, gun) : 1);
  const base = gunStats(gun, useLevel);
  const damage = base.damage * GUN_MARK_POWERS[Math.max(1, Math.min(MAX_MARK, useMark)) - 1];
  const rate = 1 / base.interval;
  const def = GUNS[gun];
  if (gun === "lance") return dps(damage, base.interval);
  if (def.chain) return dps(damage * N.gunChainShare, base.interval);
  const pellets = def.spread ? 3 : 1;
  return damage * pellets * rate;
}

function lineMult(state: GameState, id: LineId, next = false): number {
  const tier = lineTier(state, id);
  const use = next ? Math.min(MAX_TIER, tier + 1) : tier;
  return TIER_POWER[use - 1];
}

function damageScore(state: GameState, id: string, nextTier = false): number | null {
  const tier = (line: LineId) => lineMult(state, line, nextTier);
  switch (id) {
    case "spikes":
      return N.spikesDps * DEFENSE_POWER;
    case "snap":
      return dps(N.snapHit * DEFENSE_POWER * tier("snap"), N.snapReset);
    case "thumper":
      return dps(N.thumperHit * DEFENSE_POWER * tier("thumper"), N.thumperEvery);
    case "nail":
      return dps(N.nailPostHit * DEFENSE_POWER * tier("nail"), N.nailPostEvery);
    case "sprinkler":
      return dps(N.sprinklerHit * DEFENSE_POWER * tier("sprinkler"), N.sprinklerEvery);
    case "zapPole":
      return dps(ZAP_POLE_DAMAGE * DEFENSE_POWER * tier("zapPole"), N.zapPoleEvery);
    case "lobPot":
      return dps(N.lobPotHit * DEFENSE_POWER * tier("lobPot"), N.lobPotEvery);
    case "beeBox":
      return dps(N.beeHit * DEFENSE_POWER * tier("beeBox"), N.beeEvery);
    case "burnerVent":
      return dps(N.burnerHit * DEFENSE_POWER * tier("burnerVent"), N.burnerEvery);
    case "saltRing":
      return N.saltRingDps * DEFENSE_POWER;
    case "tower":
      return dps(N.towerHit * DEFENSE_POWER, N.towerEvery);
    default:
      return null;
  }
}

function fenceHp(state: GameState, id: (typeof FENCE_IDS)[number]): number {
  const base = id === "fence" ? FENCE_BASE.fence : id === "fence2" ? FENCE_BASE.fence2 : FENCE_BASE.fence3;
  return fenceMaxFor(state.fenceMaterial, base);
}

function supportPower(state: GameState, id: string, nextTier = false): { score: number; unit: string; sort: number } | null {
  switch (id) {
    case "glue": {
      const speed = N.glueSlow / lineMult(state, "glue", nextTier);
      const slow = (1 - speed) * 100;
      return { score: roundScore(slow), unit: "% slow", sort: slow };
    }
    case "scarecrow": {
      const hp = N.scarecrowHp * lineMult(state, "scarecrow", nextTier);
      return { score: roundScore(hp), unit: "HP", sort: hp };
    }
    case "yardLamp": {
      const pull = lineMult(state, "yardLamp", nextTier);
      return { score: roundScore(pull), unit: "× pull", sort: pull };
    }
    case "floodLight":
      return { score: 1, unit: "light", sort: 1 };
    case "popPots": {
      const hit = N.popPotsHit * DEFENSE_POWER;
      return { score: roundScore(hit), unit: "damage", sort: hit };
    }
    default:
      return null;
  }
}

function helperPower(id: string): { score: number; unit: string; sort: number } | null {
  if (id === "bugBomb") return { score: N.bombHit, unit: "damage", sort: N.bombHit };
  if (id === "patchKit") return { score: 100, unit: "% fence", sort: 100 };
  if (id === "picnicDecoy") return { score: N.decoyLife, unit: "s", sort: N.decoyLife };
  return null;
}

function gunIdOf(id: string): GunId | null {
  if (id in GUNS) return id as GunId;
  if (id.startsWith("equip:") && id.slice(6) in GUNS) return id.slice(6) as GunId;
  return null;
}

type RawPower = { score: number; unit: string; group: PowerGroup | null; sort: number };

function rawPower(state: GameState, id: string): RawPower | null {
  const gun = gunIdOf(id);
  if (gun) {
    const sort = gunPowerScore(state, gun);
    return { score: roundScore(sort), unit: "DPS", group: "gun", sort };
  }
  if (id === "gun") {
    const level = gunLevelOf(state);
    const next = Math.min(MAX_GUN_LEVEL, level + 1);
    const sort = gunPowerScore(state, state.gunId, next, gunMark(state, state.gunId));
    return { score: roundScore(sort), unit: "DPS", group: null, sort };
  }
  if (id.startsWith("mark:") && id.slice(5) in GUNS) {
    const gid = id.slice(5) as GunId;
    const next = Math.min(MAX_MARK, gunMark(state, gid) + 1);
    const sort = gunPowerScore(state, gid, gunLevelOf(state, gid), next);
    return { score: roundScore(sort), unit: "DPS", group: null, sort };
  }
  if (id.startsWith("evolve:") && (LINE_IDS as string[]).includes(id.slice(7))) {
    const line = id.slice(7) as LineId;
    const dmg = damageScore(state, line, true);
    if (dmg != null) return { score: roundScore(dmg), unit: "DPS", group: null, sort: dmg };
    const support = supportPower(state, line, true);
    if (support) return { score: support.score, unit: support.unit, group: null, sort: support.sort };
  }

  const dmg = damageScore(state, id);
  if (dmg != null) return { score: roundScore(dmg), unit: "DPS", group: "damage", sort: dmg };
  const support = supportPower(state, id);
  if (support) return { score: support.score, unit: support.unit, group: null, sort: support.sort };

  if ((FENCE_IDS as readonly string[]).includes(id)) {
    const hp = fenceHp(state, id as (typeof FENCE_IDS)[number]);
    return { score: hp, unit: "HP", group: "fence", sort: hp };
  }
  if ((REBUILD_IDS as readonly string[]).includes(id)) {
    const mult = fenceMaxFor(REBUILD_AFTER[id as (typeof REBUILD_IDS)[number]], 1000) / 1000;
    return { score: Math.round(mult * 10) / 10, unit: "× HP", group: "rebuild", sort: mult };
  }
  if ((HOUSE_IDS as readonly string[]).includes(id)) {
    const hp = N.houseHp[HOUSE_TIER[id as (typeof HOUSE_IDS)[number]] - 1];
    return { score: hp, unit: "HP", group: "house", sort: hp };
  }
  const helper = helperPower(id);
  if (helper) return { score: helper.score, unit: helper.unit, group: null, sort: helper.sort };
  return null;
}

const GROUP_IDS: Record<PowerGroup, readonly string[]> = {
  gun: GUN_IDS,
  damage: DAMAGE_IDS,
  fence: FENCE_IDS,
  rebuild: REBUILD_IDS,
  house: HOUSE_IDS,
};

function rankInGroup(state: GameState, group: PowerGroup, sort: number): { rank: number; groupSize: number } {
  const scores = GROUP_IDS[group]
    .map((id) => rawPower(state, id)?.sort)
    .filter((value): value is number => value != null)
    .sort((a, b) => b - a);
  const rank = scores.findIndex((value) => value <= sort + 1e-9) + 1;
  return { rank: rank || scores.length, groupSize: scores.length };
}

const GROUP_NOUN: Record<PowerGroup, string> = {
  gun: "guns",
  damage: "damaging defenses",
  fence: "fence rows",
  rebuild: "fence rebuilds",
  house: "houses",
};

/** Power badge for a Seed Shed buy id, or null when the card is not a combat item. */
export function shedPower(state: GameState, id: string): ShedPower | null {
  const raw = rawPower(state, id);
  if (!raw) return null;
  const ranked = raw.group ? rankInGroup(state, raw.group, raw.sort) : { rank: null, groupSize: 0 };
  const scoreText = raw.unit.startsWith("%") ? `${raw.score}${raw.unit}` : `${raw.score} ${raw.unit}`;
  const label =
    ranked.rank != null
      ? `Rank ${ranked.rank} of ${ranked.groupSize} ${GROUP_NOUN[raw.group!]}, power ${scoreText}`
      : `Power ${scoreText}`;
  return {
    score: raw.score,
    unit: raw.unit,
    group: raw.group,
    rank: ranked.rank,
    groupSize: ranked.groupSize,
    label,
  };
}

/** Compact card text: `#2 · 33 DPS` or `80 damage`. */
export function shedPowerText(power: ShedPower): string {
  const figure = power.unit.startsWith("%") ? `${power.score}${power.unit}` : `${power.score} ${power.unit}`;
  return power.rank != null ? `#${power.rank} · ${figure}` : figure;
}

export const SHED_POWER_GROUPS = GROUP_IDS;
export const SHED_POWER_GUNS = GUN_IDS;
