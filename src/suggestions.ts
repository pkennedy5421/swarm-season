import { BUGS, ECONOMY, ELEMENTS, GUNS, LINEAR_COPIES, MAX_GUN_LEVEL, PRICES, type BugDef, type BugKind, type GunId, type Spawn } from "./data";
import {
  EMERGENCY_PATCH,
  copiesOwned,
  copyPrice,
  defenseActive,
  defenseLock,
  evolveLock,
  gunLevelOf,
  gunUnlocked,
  houseUnlocked,
  ironbacksGunOnly,
  markLock,
  newGunLevel,
  repairCost,
  scarecrowMax,
  waveStar,
  type GameState,
} from "./game";
import { placedSpots, roomFor } from "./arrange";
import type { PieceId } from "./layout";
import { nightAttack } from "./night";
import { CAMPAIGN_LAST, LIVE_SLOT_KEYS, getWavePlan, rematchLast, rematchSeason, type LiveSlotKey } from "./modes";
import { withBlueprint } from "./weekly";
import {
  LINES,
  LINE_IDS,
  MAX_MARK,
  MAX_TIER,
  evolvePrice,
  gunMark,
  gunMarkPrice,
  gunName,
  lineName,
  lineTier,
  markName,
  tierNumeral,
  type LineId,
} from "./tiers";

export interface Suggestion {
  id: string;
  tab: "offense" | "defense" | "repairs" | "helpers";
  title: string;
  reason: string;
  price: number;
}

type Candidate = Suggestion & { score: number };

/** House upgrades in order: entry `i` is house tier `i + 2`, sold when the Shed's own check (`houseUnlocked`) allows. */
const HOUSES: { id: "cabin" | "cottage" | "farmhouse" | "brick" | "homestead" | "stronghold" | "fortress" | "villa" | "lodge"; name: string; hp: number; benefit: string }[] = [
  { id: "cabin", name: "Cabin", hp: 140, benefit: "unlocks Nail Posts, Sprinklers and Zap Poles" },
  { id: "cottage", name: "Cottage", hp: 180, benefit: "unlocks a second fence and Live Yard" },
  { id: "farmhouse", name: "Farmhouse", hp: 220, benefit: "adds a roof gun" },
  { id: "brick", name: "Brick House", hp: 280, benefit: "unlocks a third fence" },
  { id: "homestead", name: "Walled Homestead", hp: 340, benefit: "adds a Watchtower" },
  { id: "stronghold", name: "Stronghold", hp: 400, benefit: "adds a second roof mount" },
  { id: "fortress", name: "Fortress", hp: 480, benefit: "adds searchlights" },
  { id: "villa", name: "Summer Villa", hp: 560, benefit: "a taller house for Summer" },
  { id: "lodge", name: "Winter Lodge", hp: 660, benefit: "gives the house its highest health for Winter" },
];

type Counter = (bug: BugDef, kind: BugKind) => boolean;

const GUN_COUNTERS: Partial<Record<GunId, { test: Counter; use: string }>> = {
  salt: { test: (b, k) => Boolean(b.pack || b.hops || k === "dart" || k === "gnat"), use: "Hits several bugs in a crowd" },
  nailGun: { test: (b) => Boolean(b.shell), use: "Pierces lines of bugs and shells" },
  soaker: { test: (b) => Boolean(b.charge || b.slime), use: "Slows bugs and stops chargers" },
  spud: { test: (b) => Boolean(b.pack || b.split || b.mound), use: "Splashes groups of bugs" },
  zap: { test: (b) => Boolean(b.flying), use: "Chains lightning between bugs" },
  torch: { test: (b) => Boolean(b.web || b.spore || b.split), use: "Burns and slows bugs" },
  firework: { test: (b) => Boolean(b.flying), use: "Homing rockets chase flying bugs" },
  lance: { test: (b) => Boolean(b.boss || b.crystal), use: "Focused beam for bosses and tough bugs" },
  hail: { test: (b) => Boolean(b.charge || b.dash || b.flying), use: "Chills and spreads across a crowd" },
};

interface DefensePlan {
  id: Exclude<PieceId, "lookoutBell" | "repairBench">;
  name: string;
  score: number;
  reason: string;
  counter?: Counter;
  counterReason?: string;
}

const DEFENSES: DefensePlan[] = [
  { id: "nail", name: "Nail Post", score: 73, reason: "Shoots the nearest bug anywhere in the yard" },
  { id: "glue", name: "Glue Patch", score: 68, reason: "Slows walking bugs, including Ironbacks", counter: (b, k) => k === "pill" || b.speed >= 45, counterReason: "Slows the fast and rolling bugs ahead" },
  { id: "snap", name: "Snap Trap", score: 62, reason: "Hits bugs that chew your fence", counter: (b) => Boolean(b.charge || b.wood), counterReason: "Hits the big bugs chewing your fence" },
  { id: "zapPole", name: "Zap Pole", score: 64, reason: "Lightning chains between nearby bugs", counter: (b) => Boolean(b.flying), counterReason: "Zaps the flying bugs in the next wave" },
  { id: "sprinkler", name: "Sprinkler", score: 60, reason: "Slows and hurts groups of bugs" },
  { id: "thumper", name: "Thumper", score: 40, reason: "Shakes out diggers and hurts nearby walkers", counter: (b) => Boolean(b.dig || b.bury), counterReason: "Shakes out the digging bugs ahead" },
  { id: "popPots", name: "Pop Pots", score: 38, reason: "Bursts when bugs come close", counter: (b) => Boolean(b.leap), counterReason: "Bursts when jumping bugs land" },
  { id: "lobPot", name: "Lob Pot", score: 61, reason: "Lobs pots that splash groups of bugs", counter: (b) => Boolean(b.mound), counterReason: "Lobs pots over Rhino Plow mounds" },
  { id: "yardLamp", name: "Yard Lamp", score: 25, reason: "Draws moths and gnats into turret fire", counter: (b, k) => Boolean(b.phase || k === "gnat" || k === "moth"), counterReason: "Draws in the moths and gnats ahead" },
  { id: "scarecrow", name: "Scarecrow", score: 35, reason: "Absorbs hits from bugs near the house", counter: (b) => Boolean(b.pounce), counterReason: "Distracts Pouncers near the house" },
  { id: "beeBox", name: "Bee Box", score: 20, reason: "Bees attack flying bugs anywhere in the yard", counter: (b) => Boolean(b.flying), counterReason: "Bees attack the flying bugs ahead" },
  { id: "burnerVent", name: "Burner Vent", score: 63, reason: "Burns and slows bugs along a column", counter: (b) => Boolean(b.spore || b.split), counterReason: "Burns Split Worms and spore patches" },
  { id: "saltRing", name: "Salt Ring", score: 35, reason: "Slows bugs and hurts soft ones near fences", counter: (b) => Boolean(b.slime || b.dash), counterReason: "Slows dashing bugs and dries slime" },
  { id: "tower", name: "Watchtower", score: 45, reason: "Shoots bugs anywhere in the yard" },
];

/** The wave the player faces next, following the same progression as the between-wave buttons. */
function upcomingWave(state: GameState): { wave: number; longNightWave: number } {
  if (state.mode === "longNight") {
    const lost =
      state.waveOutcome !== undefined
        ? state.waveOutcome === "lost"
        : state.message.startsWith("The Long Night ends") ||
          state.message.startsWith("The house fell") ||
          state.houseHp <= 0 ||
          state.bugs.some((bug) => bug.alive);
    return { wave: state.wave, longNightWave: state.longNightWave + (state.paidOut && !lost ? 1 : 0) };
  }
  if (state.mode === "weekly") return { wave: state.wave, longNightWave: state.longNightWave };
  const last = state.mode === "rematch" ? rematchLast(rematchSeason(state.wave)) : CAMPAIGN_LAST;
  const advance = waveStar(state) > 0 && state.wave < last;
  return { wave: state.wave + (advance ? 1 : 0), longNightWave: state.longNightWave };
}

function active(state: GameState, id: PieceId): boolean {
  if ((LIVE_SLOT_KEYS as readonly string[]).includes(id)) return defenseActive(state, id as LiveSlotKey);
  return placedSpots(state, id).some(Boolean);
}

const gunOpen = gunUnlocked;

function expectedIncome(plan: Spawn[], progress: number): number {
  let income = ECONOMY.clearBase + ECONOMY.clearPerWave * progress;
  for (const spawn of plan) {
    if (spawn.bonus) continue;
    const bug = BUGS[spawn.kind];
    if (bug) income += bug.element === "queenstone" ? bug.queenCredits ?? 1500 : ELEMENTS[bug.element].credits;
  }
  return income;
}

function isMajor(id: string): boolean {
  return (HOUSES.some((h) => h.id === id) && id !== "villa") || id.startsWith("mark:") || id.startsWith("evolve:");
}

const percent = (ratio: number): number => Math.max(0, Math.min(99, Math.round(ratio * 100)));

/** Chooses one unlocked purchase from the current yard, Credits and upcoming wave. Never changes the state. */
export function suggestPurchase(state: GameState): Suggestion | null {
  const repair = repairCost(state);
  const house = state.houseHp / Math.max(1, state.houseMax);
  const fences = (["fence", "fence2", "fence3"] as const)
    .filter((row) => state[`${row}Owned`])
    .map((row) => ({
      name: row === "fence" ? "fence" : row === "fence2" ? "second fence" : "third fence",
      ratio: state[`${row}Hp`] / Math.max(1, state[`${row}Max`]),
    }))
    .sort((a, b) => a.ratio - b.ratio);
  const fence = fences[0];
  const houseDamaged = state.houseHp < state.houseMax - 0.5;
  const fenceDamaged = Boolean(fence && fence.ratio < 1);

  if (state.houseHp <= 0 && state.credits < repair) {
    return {
      id: "patch",
      tab: "repairs",
      title: "Emergency patch",
      reason: `Your house fell. This free patch restores ${Math.round(EMERGENCY_PATCH * 100)}% so you can retry.`,
      price: 0,
    };
  }

  const next = upcomingWave(state);
  const plan = getWavePlan({ mode: state.mode, wave: next.wave, longNightWave: next.longNightWave, rng: state.rng, season: state.season, stars: state.stars });
  const bugs = plan.map((spawn) => ({ def: BUGS[spawn.kind], kind: spawn.kind }));
  const has = (test: Counter): boolean => bugs.some(({ def, kind }) => def && test(def, kind));
  const ironbacks = plan.filter((spawn) => spawn.ironback).length;
  const boss = bugs.find(({ def }) => def?.boss)?.def;
  const flying = has((b) => Boolean(b.flying));
  const progress =
    state.mode === "campaign"
      ? next.wave
      : state.mode === "rematch"
        ? 30 + (next.wave - 50) * 0.4
        : Math.max(20, Math.min(state.campaignWave, 50), 20 + next.longNightWave);

  const candidates: Candidate[] = [];
  const add = (id: string, tab: Suggestion["tab"], title: string, reason: string, price: number, score: number): void => {
    candidates.push({ id, tab, title, reason, price, score });
  };

  if (repair > 0) {
    let title = "Repair everything";
    let reason = "Mends your damaged yard defenses";
    let score = 32;
    if (houseDamaged && (!fence || house <= fence.ratio || house <= 0.75)) {
      title = fenceDamaged ? "Repair house and fences" : "Repair house";
      reason = state.houseHp <= 0 ? "Your house fell. Repair it before the next wave." : `Your house is at ${percent(house)}% health.`;
      score = state.houseHp <= 0 ? 130 : house <= 0.5 ? 120 : house <= 0.75 ? 100 : house <= 0.9 ? 65 : 40;
    } else if (fence && fence.ratio < 1) {
      title = houseDamaged ? "Repair house and fences" : "Repair fences";
      reason = fence.ratio <= 0 ? `Your ${fence.name} is broken.` : `Your ${fence.name} is at ${percent(fence.ratio)}% health.`;
      score = fence.ratio <= 0 ? 110 : fence.ratio <= 0.5 ? 98 : fence.ratio <= 0.75 ? 78 : 36;
    } else {
      const broken = state.nailHps.some((hp) => hp <= 0) || state.scarecrowHps.some((hp) => hp <= 0);
      const damaged = state.nailHps.some((hp) => hp < state.nailMax * 0.5) || state.scarecrowHps.some((hp) => hp < scarecrowMax(state) * 0.5);
      score = broken ? 76 : damaged ? 58 : 30;
      if (broken) reason = "One of your yard defenses is broken.";
    }
    add("repair", "repairs", title, reason, repair, score);
  }

  if (!state.fenceOwned) add("fence", "defense", "Fence", "Stops walking bugs before they reach the house", PRICES.fence, 94);
  if (state.houseTier >= 3 && !state.fence2Owned) add("fence2", "defense", "Second fence", "Adds an outer row that walking bugs must chew through", PRICES.fence2, 77);
  if (state.houseTier >= 5 && !state.fence3Owned) add("fence3", "defense", "Third fence", "Adds a front row for more time to shoot", PRICES.fence3, 77);

  if (state.fenceOwned) {
    if (state.fenceMaterial === "picket" && !state.spikesOwned) {
      add("spikes", "defense", "Spikes", "Hurts bugs while they chew your fence", PRICES.spikes, 67);
    }
    const rebuilds = [
      { id: "plank", from: "picket", title: "Plank Rebuild", wave: 4, reason: "Stronger fences with spikes and netting against hoppers" },
      { id: "stone", from: "plank", title: "Stone Rebuild", wave: 12, reason: "Harder fences that Tunnelers can't dig under" },
      { id: "steel", from: "stone", title: "Steel Rebuild", wave: 22, reason: "Makes every fence row last longer" },
      { id: "glowglass", from: "steel", title: "Glowglass Rebuild", wave: 35, reason: "The strongest fence material for every row" },
    ] as const;
    for (const rebuild of rebuilds) {
      if (state.fenceMaterial !== rebuild.from) continue;
      let score = progress >= rebuild.wave ? 69 : 45;
      let reason: string = rebuild.reason;
      if (rebuild.id === "stone" && has((b) => Boolean(b.dig))) {
        score += 10;
        reason = "Stops the digging bugs ahead from going under fences";
      } else if (rebuild.id === "plank" && has((b) => Boolean(b.hops || b.leap))) {
        score += 8;
        reason = "Adds netting to stop the hopping bugs ahead";
      } else if (has((b) => Boolean(b.wood || b.charge))) {
        score += 5;
        reason = "Stronger fences against the fence-breaking bugs ahead";
      }
      add(rebuild.id, "defense", rebuild.title, reason, PRICES[rebuild.id], score);
    }
  }

  const upgrade = HOUSES[state.houseTier - 1];
  if (upgrade && houseUnlocked(state, state.houseTier + 1)) {
    const damaged = houseDamaged && state.houseHp > 0;
    const reason = damaged
      ? `Restores the house to full, with ${upgrade.hp} health`
      : `${upgrade.hp} health; ${upgrade.benefit}`;
    add(upgrade.id, "defense", `Upgrade to ${upgrade.name}`, reason, PRICES[upgrade.id], upgrade.id === "villa" ? 48 : damaged ? 89 : 87);
  }

  const level = gunLevelOf(state);
  const targetLevel = Math.min(MAX_GUN_LEVEL, 2 + Math.floor(progress / 4));
  const gunOnlyAhead = ironbacks > 0 && ironbacksGunOnly({ mode: state.mode, wave: next.wave });
  const gunThreat = gunOnlyAhead
    ? `${ironbacks} Ironback${ironbacks === 1 ? "" : "s"} ahead: only your gun and Bug Bombs hurt them`
    : ironbacks > 0
      ? `${ironbacks} Ironback${ironbacks === 1 ? "" : "s"} ahead: they're tough, but your yard can hurt them`
      : boss
        ? `${boss.name} is coming. More gun damage helps.`
        : "";
  if (level < MAX_GUN_LEVEL) {
    const behind = level < targetLevel;
    add(
      "gun",
      "offense",
      `${gunName(state, state.gunId)} level ${level + 1}`,
      behind && gunThreat ? gunThreat : `More damage and faster shots for your ${gunName(state, state.gunId)}`,
      PRICES.gunLevel(level + 1),
      (behind ? 71 : 49) + (behind && (ironbacks > 0 || boss) ? 7 : 0) + (level === 1 ? 4 : 0),
    );
  }

  const guns = Object.keys(GUNS) as GunId[];
  const bestOwned = Math.max(...state.ownedGuns.map((gun) => GUNS[gun].price));
  const latestOpen = Math.max(0, ...guns.filter((gun) => gunOpen(state, gun)).map((gun) => GUNS[gun].price));
  for (const gun of guns) {
    if (state.ownedGuns.includes(gun) || !gunOpen(state, gun)) continue;
    const counter = GUN_COUNTERS[gun];
    const matches = counter ? has(counter.test) : false;
    const newer = GUNS[gun].price > bestOwned && GUNS[gun].price === latestOpen;
    const heldBehind = level < 3 && state.ownedGuns.length > 1;
    let score = newer ? 76 : 36;
    if (matches) score += 4;
    if (heldBehind) score -= 12;
    // A new gun starts at half the best level, so keep a much stronger held gun ahead of it.
    if (level - newGunLevel(state) >= 5) score -= 16;
    add(gun, "offense", GUNS[gun].name, counter?.use ?? "Adds another weapon to switch to during a wave", GUNS[gun].price, score);
  }

  const nextMark = gunMark(state, state.gunId) + 1;
  if (nextMark <= MAX_MARK && !markLock(state, state.gunId)) {
    add(
      `mark:${state.gunId}`,
      "offense",
      `Evolve to ${markName(state.gunId, nextMark)}`,
      gunThreat || `Mk ${tierNumeral(nextMark)}: your gun hits harder and keeps its level`,
      withBlueprint(state, gunMarkPrice(state.gunId, nextMark)),
      83 + (ironbacks > 0 || boss ? 3 : 0),
    );
  }

  for (const defense of DEFENSES) {
    const id = defense.id;
    if (defenseLock(state, id) || !roomFor(state, id)) continue;
    const owned = copiesOwned(state, id);
    if (owned >= (LINEAR_COPIES[id] ?? 1)) continue;
    if (owned > 0 && !active(state, id)) continue;
    const matches = defense.counter ? has(defense.counter) : false;
    if ((id === "beeBox" || id === "yardLamp") && !matches) continue;
    let score = defense.score + (matches ? (defense.score < 45 ? 30 : 9) : 0);
    if (owned > 0) score -= 20 + owned * 2;
    const name = (LINE_IDS as string[]).includes(id) ? lineName(state, id as LineId) : defense.name;
    const tier = (LINE_IDS as string[]).includes(id) ? lineTier(state, id as LineId) : 1;
    add(id, "defense", owned ? `Another ${name}` : name, matches && defense.counterReason ? defense.counterReason : defense.reason, copyPrice(id, owned, tier), score);
  }

  if (nightAttack(state, next.wave) && !defenseLock(state, "floodLight")) {
    const owned = copiesOwned(state, "floodLight");
    add(
      "floodLight",
      "defense",
      owned ? "Another Flood Light" : "Flood Light",
      owned ? "Night attack next: a second light covers the other half of the lawn" : "Night attack next: lights the lawn so bugs can't hide",
      copyPrice("floodLight", owned),
      owned ? 72 : 88,
    );
  }

  for (const line of LINE_IDS) {
    const copies = copiesOwned(state, line);
    const tier = lineTier(state, line);
    if (!copies || tier >= MAX_TIER || evolveLock(state, line) || !active(state, line)) continue;
    if ((line === "beeBox" || line === "yardLamp") && !flying) continue;
    const offensive = ["nail", "zapPole", "burnerVent", "lobPot", "sprinkler"].includes(line);
    add(
      `evolve:${line}`,
      "defense",
      `Evolve to ${LINES[line].names[tier]}`,
      `Tier ${tierNumeral(tier + 1)}: ${LINES[line].evolve[tier - 1].toLowerCase()}${copies > 1 ? ` for all ${copies} copies` : ""}`,
      withBlueprint(state, evolvePrice(line, tier, copies)),
      (offensive ? 82 : 64) + Math.min(copies, 4) - 1,
    );
  }

  if (state.bugBombs === 0) {
    add("bugBomb", "helpers", "Bug Bomb", gunOnlyAhead ? "Hits every bug, including the Ironbacks ahead" : "Hits every bug in the yard during a wave", PRICES.bugBomb, ironbacks >= 8 || boss ? 55 : 22);
  }
  if (state.patchKits === 0 && state.fenceOwned) {
    const needed = Boolean(fence && fence.ratio <= 0.5 && state.credits >= PRICES.patchKit && state.credits < repair);
    add("patchKit", "helpers", "Patch Kit", needed ? "An affordable way to mend fences during the next wave" : "Mends every fence row during a wave", PRICES.patchKit, needed ? 90 : 20);
  }
  if (state.picnicDecoys === 0) {
    add("picnicDecoy", "helpers", "Picnic Decoy", "Pulls walking bugs away from the house", PRICES.picnicDecoy, 18);
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates[0];
  if (!top) return null;
  let chosen: Candidate | undefined;
  // A badly hurt house needs mending first, even when the player must save for it.
  if (top.id === "repair" && house <= 0.5 && top.score >= 100) {
    const houseUpgrade = candidates.find((c) => HOUSES.some((h) => h.id === c.id) && c.price <= state.credits);
    chosen = top.price <= state.credits ? top : houseUpgrade ?? top;
  } else {
    chosen = candidates.find((c) => c.price <= state.credits && c.score >= 30);
    // Save for a major upgrade that is within a few waves, once the yard has basic defenses.
    // Otherwise cheaper purchases would postpone every house upgrade and evolution.
    const income = Math.max(state.lastGain, expectedIncome(plan, progress), 1000);
    const reach = (c: Candidate) => c.score - Math.min(20, (Math.max(0, c.price - state.credits) / income) * 3);
    const major = candidates.filter((c) => isMajor(c.id) && c.score >= 80).sort((a, b) => reach(b) - reach(a))[0];
    const basicDefenses = DEFENSES.filter((d) => copiesOwned(state, d.id) > 0).length;
    if (major && major.price > state.credits && state.fenceOwned && basicDefenses >= 2 && top.score < 94) {
      const reachable = major.price - state.credits <= income * 4;
      // An affordable major upgrade or an urgent repair still comes first.
      if (reachable && (!chosen || (chosen.score < 90 && !(isMajor(chosen.id) && chosen.score >= 80)))) chosen = major;
    }
    if (!chosen) {
      // Nothing substantial is affordable: give the player a useful, reasonably close goal.
      const goals = candidates.filter((c) => c.score >= 40 && c.tab !== "helpers");
      const cheapest = Math.min(...goals.map((c) => c.price));
      chosen =
        goals.find((c) => c.price <= Math.max(cheapest * 2, state.credits * 2)) ??
        candidates.find((c) => c.price <= state.credits) ??
        candidates.find((c) => c.score >= 30) ??
        top;
    }
  }
  const { score: _score, ...suggestion } = chosen;
  return suggestion;
}
