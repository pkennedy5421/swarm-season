import { BUGS, DEFENSE_POWER, GUNS, LINEAR_COPIES, MAX_GUN_LEVEL, PRICES, fenceMaxFor, gunStats, type BugKind, type FenceMaterial, type GunId } from "./data";
import {
  EMERGENCY_PATCH,
  SPRINKLER_RANGE,
  ZAP_POLE_DAMAGE,
  ZAP_POLE_JUMPS,
  ZAP_POLE_RANGE,
  copiesOwned,
  copyPrice,
  evolveLock,
  gunLevelOf,
  gunPower,
  lineCopies,
  markLock,
  newGunLevel,
  type GameState,
} from "./game";
import { GUIDE_TIPS } from "./guide";
import { ARRANGE_PIECES, HOUSE_PIECES, HOUSE_SLOTS, type PieceId } from "./layout";
import { NIGHT, nightWaves } from "./night";
import { withBlueprint } from "./weekly";
import { rematchIndex, rematchLast, rematchSeason } from "./modes";
import { storedCopies } from "./arrange";
import {
  GUN_MARK_POWERS,
  MAX_MARK,
  markName,
  LINES,
  LINE_IDS,
  MAX_TIER,
  TIER_POWER,
  evolvePrice,
  gunMark,
  gunMarkPower,
  gunMarkPrice,
  gunName,
  lineName,
  lineTier,
  tierNumeral,
  tierPower,
  type LineId,
} from "./tiers";

/**
 * Numbers the game keeps inline in game.ts. scripts/sim-shed-info.mjs reads them back out of game.ts,
 * so a balance change there fails the sim until this table follows.
 */
export const SHED_NUMBERS = {
  /** Fence row health before the material multiplier, rows 1-3. */
  fenceBase: [230, 320, 360],
  /** Termite chew rate by material. */
  termiteChew: { picket: 1.6, plank: 1.6, stone: 0.55, steel: 0.25, glowglass: 0.15 } as Record<FenceMaterial, number>,
  glueSlow: 0.45,
  pillOnGlue: 8,
  spikesDps: 6,
  snapHit: 45,
  snapReset: 4,
  popPotsHit: 40,
  popPotsTrigger: 60,
  popPotsRadius: 80,
  thumperEvery: 3.2,
  thumperHit: 8,
  thumperRadius: 70,
  nailPostHit: 8,
  nailPostEvery: 0.5,
  nailPostHp: 80,
  sprinklerHit: 2.2,
  sprinklerEvery: 0.35,
  sprinklerSlow: 0.55,
  zapPoleEvery: 0.55,
  chainReach: 90,
  gunChainJumps: 2,
  gunSplash: 48,
  rocketSplash: 56,
  chainFalloff: 0.75,
  gunChainShare: 0.7,
  lobPotHit: 16,
  lobPotEvery: 1.4,
  lobPotSplash: 42,
  splashShare: 0.55,
  scarecrowHp: 90,
  beeHit: 5,
  beeEvery: 0.4,
  benchMend: 4,
  bellWarn: 2.8,
  bellWarnWithout: 1.6,
  burnerHit: 6,
  burnerEvery: 0.25,
  burnSlow: 0.7,
  burnExtra: 0.25,
  saltRingDps: 5,
  saltRingSlow: 0.55,
  saltRingReach: 55,
  shellShare: 0.28,
  roofEvery: 0.55,
  roofShare: 0.35,
  roofEveryHomestead: 0.42,
  roofShareHomestead: 0.7,
  roof2Every: 0.4,
  roof2Share: 0.55,
  towerHit: 10,
  towerEvery: 0.48,
  bombHit: 80,
  bombBossHit: 40,
  decoyLife: 8,
  lanceGrowPerSecond: 1.4,
  lanceGrowCap: 3.5,
  houseHp: [100, 140, 180, 220, 280, 340, 400, 480, 560, 660],
};

export type ShedInfo = {
  /** One plain sentence: what it does. */
  what: string;
  /** Numbers from the live data, at the player's current gun level and copy count. */
  stats: string[];
  good?: string;
  weak?: string;
  /** Field Guide tips that name this item, for bugs the player has met. */
  tipBugs?: string[];
};

const N = SHED_NUMBERS;
const NO_IRONBACK = "On wave 8, the first round Ironbacks appear, only your gun and Bug Bombs hurt them.";

function num(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(value < 10 ? 1 : 0).replace(/\.0$/, "");
}

function pct(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function def(value: number): string {
  return num(value * DEFENSE_POWER);
}

function names(test: (kind: BugKind) => boolean): string {
  return (Object.keys(BUGS) as BugKind[])
    .filter(test)
    .map((kind) => BUGS[kind].name)
    .join(", ");
}

function tipBugs(state: GameState, pattern: RegExp): string[] {
  return (Object.keys(GUIDE_TIPS) as BugKind[]).filter((kind) => state.guide[kind]?.discovered && pattern.test(GUIDE_TIPS[kind])).map((kind) => BUGS[kind].name);
}

/** Copy line for any yard defense: there is no cap, only room in the yard. */
function copies(state: GameState, id: PieceId): string {
  const owned = copiesOwned(state, id);
  const stored = storedCopies(state).filter((key) => key.startsWith(`${id}:`)).length;
  const where = owned ? ` You have ${owned}${stored ? ` (${stored} in the shed)` : ""}.` : "";
  return `No limit: copies fill free yard spots, then wait in the shed.${where} The next costs ${copyPrice(id, owned, (LINE_IDS as string[]).includes(id) ? lineTier(state, id as LineId) : 1)}.`;
}

/** For an evolved line: how much the Tier I numbers listed above are multiplied by. */
function tierNote(state: GameState, line: LineId, what: string): string[] {
  const tier = lineTier(state, line);
  return tier > 1 ? [`Tier ${tierNumeral(tier)} ${lineName(state, line)}: ×${num(TIER_POWER[tier - 1])} ${what} on the numbers above`] : [];
}

function evolveInfo(state: GameState, line: LineId): ShedInfo | null {
  const tier = lineTier(state, line);
  if (tier >= MAX_TIER) return null;
  const next = LINES[line].names[tier];
  const count = lineCopies(state, line);
  const lock = evolveLock(state, line);
  const power = num(TIER_POWER[tier] / TIER_POWER[tier - 1]);
  const stat: Record<LineId, string> = {
    nail: `${def(N.nailPostHit * TIER_POWER[tier - 1])} → ${def(N.nailPostHit * TIER_POWER[tier])} damage per shot`,
    zapPole: `${def(ZAP_POLE_DAMAGE * TIER_POWER[tier - 1])} → ${def(ZAP_POLE_DAMAGE * TIER_POWER[tier])} damage per zap, before the chain`,
    sprinkler: `${def(N.sprinklerHit * TIER_POWER[tier - 1])} → ${def(N.sprinklerHit * TIER_POWER[tier])} damage per spray`,
    burnerVent: `${def(N.burnerHit * TIER_POWER[tier - 1])} → ${def(N.burnerHit * TIER_POWER[tier])} damage per burn`,
    lobPot: `${def(N.lobPotHit * TIER_POWER[tier - 1])} → ${def(N.lobPotHit * TIER_POWER[tier])} damage per pot`,
    snap: `${def(N.snapHit * TIER_POWER[tier - 1])} → ${def(N.snapHit * TIER_POWER[tier])} damage per snap`,
    glue: `Bugs on it move at ${pct(N.glueSlow / TIER_POWER[tier - 1])} → ${pct(N.glueSlow / TIER_POWER[tier])} speed`,
    beeBox: `${def(N.beeHit * TIER_POWER[tier - 1])} → ${def(N.beeHit * TIER_POWER[tier])} damage per sting`,
    yardLamp: `Moths, gnats and Phase Moths pulled ×${power} harder into your turrets' aim`,
    scarecrow: `${num(N.scarecrowHp * TIER_POWER[tier - 1])} → ${num(N.scarecrowHp * TIER_POWER[tier])} health`,
    thumper: `${def(N.thumperHit * TIER_POWER[tier - 1])} → ${def(N.thumperHit * TIER_POWER[tier])} damage per pound`,
  };
  const price = evolvePrice(line, tier, count);
  return {
    what: `Evolves ${count > 1 ? `all ${count} of your ${LINES[line].names[tier - 1]}s` : `your ${LINES[line].names[tier - 1]}`} into ${count > 1 ? `${next}s` : `a ${next}`}, right where ${count > 1 ? "they stand" : "it stands"}. Nothing new to place.`,
    stats: [
      stat[line],
      state.weeklyBlueprints > 0
        ? `${withBlueprint(state, price)} Credits${count > 1 ? " in all" : ""} with a blueprint (${price} without it). Copies bought later come as ${next}s.`
        : count > 1
        ? count > (LINEAR_COPIES[line] ?? 1)
          ? `${evolvePrice(line, tier, count)} Credits in all; extra copies cost more to evolve. Copies bought later come as ${next}s.`
          : `Priced per copy: ${evolvePrice(line, tier, 1)} each. Copies bought later come as ${next}s.`
        : `${evolvePrice(line, tier, 1)} Credits`,
      lock ?? "Ready to evolve",
    ],
  };
}

function markInfo(state: GameState, gun: GunId): ShedInfo | null {
  const next = gunMark(state, gun) + 1;
  if (next > MAX_MARK) return null;
  const level = gunLevelOf(state, gun);
  const damage = gunStats(gun, level).damage * gunMarkPower(state, gun);
  const step = GUN_MARK_POWERS[next - 1] / GUN_MARK_POWERS[next - 2];
  return {
    what: `Evolves your ${gunName(state, gun)} into the ${markName(gun, next)}. It keeps its level and everything it does, and hits harder.`,
    stats: [
      `×${num(step)} damage: ${num(damage)} → ${num(damage * step)} per shot at level ${level}`,
      state.weeklyBlueprints > 0
        ? `${withBlueprint(state, gunMarkPrice(gun, next))} Credits with a blueprint (${gunMarkPrice(gun, next)} without it)`
        : `${gunMarkPrice(gun, next)} Credits`,
      markLock(state, gun) ?? "Ready to evolve",
    ],
  };
}

/** Guns whose shots a Magnet Scarab pulls and a Rhino Plow mound blocks. */
function plainShot(gun: GunId): boolean {
  const g = GUNS[gun];
  return gun !== "lance" && !g.slow && !g.burn && !g.chain && !g.splash && !g.seek;
}

const GUN_TEXT: Record<GunId, { what: string; good?: string; weak?: string; tip?: RegExp }> = {
  pellet: { what: "Your starter gun: one pellet per shot where you aim." },
  salt: {
    what: "Fires three pellets in a fan, so a sweep hits more of a crowd.",
    good: "Spread-out swarms, fleas, spiderlings and Gnat Clouds.",
    tip: /Salt Scatter|Salt and|Salt help/,
  },
  nailGun: {
    what: "Nails punch through the first bugs they hit and keep going.",
    good: "Lines of bugs, and shells: nails do full damage to Shield Beetles.",
    tip: /Nail Driver|Pierce|Nail along/,
  },
  soaker: {
    what: "A fast stream of water. Each hit knocks back a charger's wind-up and washes slime trails off the lawn.",
    good: "Stag Rammers and Battering Twins (stops their charge), Slime Slug trails. Water ignores Magnet Scarabs.",
    tip: /Soaker/,
  },
  spud: {
    what: "Lobs a heavy potato that splashes every bug around the one it hits.",
    good: "Packed groups, Pack Spider spiderlings, Hauler pebbles. Arcs over Rhino Plow mounds.",
    tip: /Spud|Splash|splash/,
  },
  zap: {
    what: "Each shot zaps the bug it hits, then the lightning jumps to the nearest other bugs.",
    good: "Clumps of bugs and fliers. Lightning ignores Magnet Scarabs and Rhino Plow mounds.",
    weak: "Each jump is weaker, and it's only 28% damage into shells.",
    tip: /\bZap(?! Pole)/,
  },
  torch: {
    what: "Sprays three short flames. Burning bugs take extra damage and slow down.",
    good: "Webs on Nail Posts (burns them off), Spore patches, Split Worms. Flame ignores Magnet Scarabs.",
    tip: /Weed Torch|or fire|flame|Burn/,
  },
  firework: {
    what: "Rockets home in on the nearest bug and burst in a wide splash.",
    good: "Fliers and Dive Hornets: rockets chase them. Ignores Magnet Scarabs and mounds.",
    weak: "Slow to reload.",
    tip: /Firework/,
  },
  lance: {
    what: "A beam that hits the bug you aim at and grows stronger the longer you hold it there.",
    good: "Bosses, crystals and Lantern Moth wings: the beam hits them directly, from any side, through shells.",
    weak: "One target at a time. Aim off the bug and the build-up resets. It will not jump to a bug you are not aiming at.",
    tip: /Glow Lance/,
  },
  hail: {
    what: "Fires a fan of three hailstones. Each one chills: chargers lose their wind-up, and the fan sweeps a crowd.",
    good: "Summer's Dung Rollers and Dune Crabs, Water Strider stampedes, Locust swarms.",
    tip: /Hail Cannon/,
  },
  drone: {
    what: "Launches homing drone darts that find the nearest bug and punch through it into the next.",
    good: "Winter's Hive Drones and Orchid Bees, Silverfish that fade from sight, anything the crosshair can't keep up with.",
    tip: /Drone Controller/,
  },
};

function gunInfo(state: GameState, gun: GunId): ShedInfo {
  const g = GUNS[gun];
  const text = GUN_TEXT[gun];
  const owned = state.ownedGuns.includes(gun);
  const level = owned ? gunLevelOf(state, gun) : newGunLevel(state);
  const base = gunStats(gun, level);
  const damage = base.damage * gunMarkPower(state, gun);
  const { interval } = base;
  const rate = 1 / interval;
  const stats: string[] = [];
  if (gun === "lance") {
    stats.push(`${num(damage)} damage every ${+interval.toFixed(2)} s (${num(damage * rate)}/s), growing to ×${num(1 + N.lanceGrowCap)} after ${num(N.lanceGrowCap / N.lanceGrowPerSecond)} s on the same bug (${num(damage * (1 + N.lanceGrowCap) * rate)}/s)`);
  } else if (g.chain) {
    const first = damage * N.gunChainShare;
    const hops = Array.from({ length: N.gunChainJumps }, (_, i) => first * Math.pow(N.chainFalloff, i + 1));
    stats.push(`${num(first)} to the bug hit, then ${hops.map(num).join(" and ")} to ${N.gunChainJumps} more within ${N.chainReach} (${num(first + hops.reduce((a, b) => a + b, 0))} total per shot)`);
    stats.push(`${num(rate)} shots/s · ${num(first * rate)}/s on one bug`);
  } else {
    const pellets = g.spread ? 3 : 1;
    const each = pellets > 1 ? `${pellets} × ${num(damage)}` : num(damage);
    stats.push(`${each} damage per shot · ${num(rate)} shots/s · up to ${num(damage * pellets * rate)}/s`);
  }
  if (g.pierce) stats.push("Each nail passes through 2 bugs and hits a 3rd");
  if (g.splash) stats.push(`Splash: ${pct(N.splashShare)} to bugs within ${g.seek ? N.rocketSplash : N.gunSplash}`);
  if (g.seek) stats.push("Rockets steer toward the nearest bug");
  if (g.burn) stats.push(`Burn: +${pct(N.burnExtra)} damage, bug slows to ${pct(N.burnSlow)} speed`);
  if (g.slow) stats.push("Each hit takes 0.4 s off a charger's wind-up");
  stats.push(
    owned
      ? `Level ${level}: +8% damage per level. Each gun levels on its own; the held gun powers the roof guns`
      : `Arrives at level ${level}, half your best gun's level. Each gun levels on its own`,
  );
  stats.push("Hurts Ironbacks. On wave 8 they shrug off every yard defense.");
  const lock =
    gun === "pellet"
      ? "Starter gun"
      : gun === "lance"
        ? `Clear wave ${g.unlockWave} and own the Rumblegut Trophy · ${g.price} Credits`
        : gun === "hail"
          ? `Needs the Sand Queen Trophy (Summer wave 60) · ${g.price} Credits`
          : gun === "drone"
            ? `Opens in Winter · ${g.price} Credits`
          : `Clear wave ${g.unlockWave} · ${g.price} Credits`;
  stats.push(lock);
  const weak = [text.weak, plainShot(gun) ? "Magnet Scarabs pull its shots; Rhino Plow mounds block them." : "", !g.pierce && gun !== "lance" && !text.weak?.includes("shell") ? `Only ${pct(N.shellShare)} damage into Shield Beetle shells.` : ""]
    .filter(Boolean)
    .join(" ");
  return { what: text.what, stats, good: text.good, weak: weak || undefined, tipBugs: text.tip ? tipBugs(state, text.tip) : undefined };
}

function fenceRow(state: GameState, row: number, what: string, lock: string): ShedInfo {
  const base = N.fenceBase[row];
  return {
    what,
    stats: [
      state.fenceMaterial === "picket" ? `${base} health` : `${fenceMaxFor(state.fenceMaterial, base)} health as ${state.fenceMaterial} (${base} as picket)`,
      "Walking bugs stop and chew it before they reach the house",
      lock,
    ],
    weak: "Fliers go over. Pogo Fleas and Long Jumpers hop a picket fence; Tunnelers dig under anything softer than stone.",
  };
}

function rebuild(material: FenceMaterial, previous: string): ShedInfo {
  const mult = fenceMaxFor(material, 1000) / 1000;
  return {
    what: `Rebuilds every fence row in ${material}, so each row takes more chewing to break.`,
    stats: [
      `×${num(mult)} fence health: ${N.fenceBase.map((base) => fenceMaxFor(material, base)).join(" / ")} for rows 1 / 2 / 3`,
      `Termite Gnawers chew it at ×${N.termiteChew[material]} speed`,
      ...(material === "plank" ? [`Comes with spikes (${def(N.spikesDps)} damage/s to each chewing bug) and tall netting, so hoppers have to chew. Spikes you bought stay.`] : []),
      ...(material === "stone" ? ["Adds deep footings: Tunnelers can't dig under, they chew like everyone else"] : []),
      `Needs ${previous} first`,
    ],
    good: "Termite Gnawers, Stag Rammers and any bug that sits on the fence.",
  };
}

function houseInfo(tier: number, what: string, lock: string): ShedInfo {
  return { what, stats: [`House health ${N.houseHp[tier - 2]} → ${N.houseHp[tier - 1]}`, lock] };
}

/** Description for a Shed card by its buy id, or null for a card that sells nothing. */
export function shedInfo(state: GameState, id: string): ShedInfo | null {
  if (id.startsWith("equip:")) return shedInfo(state, id.slice(6));
  const info = baseInfo(state, id);
  if (info && (ARRANGE_PIECES as string[]).includes(id) && !(HOUSE_PIECES as string[]).includes(id)) info.stats.push(copies(state, id as PieceId));
  return info;
}

function baseInfo(state: GameState, id: string): ShedInfo | null {
  if (id in GUNS) return gunInfo(state, id as GunId);
  const held = gunPower(state);
  if (id.startsWith("evolve:") && (LINE_IDS as string[]).includes(id.slice(7))) return evolveInfo(state, id.slice(7) as LineId);
  if (id.startsWith("mark:") && id.slice(5) in GUNS) return markInfo(state, id.slice(5) as GunId);
  switch (id) {
    case "gun": {
      const level = gunLevelOf(state);
      const next = gunStats(state.gunId, Math.min(MAX_GUN_LEVEL, level + 1));
      return {
        what: "Upgrades only the gun you're holding. Equip another gun to level it. Roof guns use the held gun's damage too.",
        stats: [
          `+8% damage and 0.01 s faster per level, up to level ${MAX_GUN_LEVEL} (now ${level})`,
          `${gunName(state, state.gunId)}: ${num(held.damage)} → ${num(next.damage * gunMarkPower(state, state.gunId))} damage per shot`,
        ],
      };
    }
    case "liveYard":
      return {
        what: "Lets you place, swap and switch off yard defenses while a wave is running.",
        stats: ["Unlocks with the Cottage (house tier 3)", "Always on in Rematch, The Long Night and the weekly boss"],
      };
    case "fence":
      return fenceRow(state, 0, "A fence row across the yard that walking bugs have to chew through.", `${PRICES.fence} Credits`);
    case "fence2":
      return fenceRow(state, 1, "A second, outer fence row: bugs chew this one first.", "Needs the Cottage");
    case "fence3":
      return fenceRow(state, 2, "A third fence row out front.", "Needs the Brick House");
    case "plank":
      return rebuild("plank", "a fence");
    case "stone":
      return rebuild("stone", "Plank Rebuild");
    case "steel":
      return rebuild("steel", "Stone Rebuild");
    case "glowglass":
      return rebuild("glowglass", "Steel Rebuild");
    case "glue":
      return {
        what: "A sticky patch on the lawn. Walking bugs crossing it slow right down.",
        stats: [`Bugs on it move at ${pct(N.glueSlow)} speed`, `A curled Pill Roller crawls at ${N.pillOnGlue} instead of rolling`, "Slows Ironbacks too", ...tierNote(state, "glue", "slow")],
        good: "Pill Rollers, Long Jumper landings, Shard Mantis dashes.",
        weak: "Fliers don't touch it.",
        tipBugs: tipBugs(state, /Glue/),
      };
    case "spikes":
      return {
        what: "Spikes on the fence hurt every bug while it chews.",
        stats: [`${def(N.spikesDps)} damage/s to each chewing bug, on every fence row`, "Needs a picket fence: a Plank Rebuild or better has them built in", NO_IRONBACK],
        good: "Crowds stuck on the fence.",
        weak: "Does nothing to fliers or bugs that hop or dig past.",
      };
    case "snap":
      return {
        what: "A trap by the fence that slams one chewing bug hard, then resets.",
        stats: [`${def(N.snapHit)} damage in one hit`, `Resets in ${N.snapReset} s`, NO_IRONBACK, ...tierNote(state, "snap", "damage")],
        good: "Big single bugs on the fence, like Stag Rammers.",
        tipBugs: tipBugs(state, /Snap Trap/),
      };
    case "popPots":
      return {
        what: "Fireworks in pots that burst when bugs come close. Once per wave.",
        stats: [`Goes off when a bug is within ${N.popPotsTrigger}`, `${def(N.popPotsHit)} damage to every bug within ${N.popPotsRadius}, fliers included`, "Refills every wave", NO_IRONBACK],
        good: "Long Jumper landings, Cicada Sleepers, Rumblegut's surfacing spots.",
        tipBugs: tipBugs(state, /Pop Pots/),
      };
    case "thumper":
      return {
        what: "A weight that pounds the ground, shaking diggers out and hurting bugs nearby.",
        stats: [
          `Every ${N.thumperEvery} s: ${def(N.thumperHit)} damage to walking bugs within ${N.thumperRadius}`,
          "Pops buried Tunnelers back up and keeps them from digging under the fence",
          `Rings Rumblegut's surfacing marks ${N.bellWarn} s ahead instead of ${N.bellWarnWithout} s (it took over the Lookout Bell's job)`,
          NO_IRONBACK,
          ...tierNote(state, "thumper", "damage"),
        ],
        good: "Tunnelers and Rumblegut.",
        weak: "Can't reach fliers.",
        tipBugs: tipBugs(state, /Thumper/),
      };
    case "nail":
      return {
        what: "A turret that keeps shooting nails at the nearest bug.",
        stats: [
          `${def(N.nailPostHit)} damage every ${N.nailPostEvery} s (${num((N.nailPostHit * DEFENSE_POWER) / N.nailPostEvery)}/s), reaches the whole yard, nails pass through one bug`,
          `${N.nailPostHp} health: bugs can chew it, sip it, web it or pounce on it`,
          "Needs the Cabin",
          NO_IRONBACK,
          ...tierNote(state, "nail", "damage"),
        ],
        weak: "Net Casters web it and Moth Duster dust blinds it. It can't aim into stink clouds.",
      };
    case "sprinkler":
      return {
        what: "Sprays water in a circle: hurts every bug in the spray and slows walkers.",
        stats: [
          `${def(N.sprinklerHit)} damage every ${N.sprinklerEvery} s (${num((N.sprinklerHit * DEFENSE_POWER) / N.sprinklerEvery)}/s) to each bug within ${SPRINKLER_RANGE}`,
          `Walking bugs in the spray move at ${pct(N.sprinklerSlow)} speed; washes away stink clouds`,
          "Overlapping sprays don't stack",
          "Needs the Cabin",
          NO_IRONBACK,
          ...tierNote(state, "sprinkler", "damage"),
        ],
        good: "Swarms of small walkers, Stink Marcher clouds.",
      };
    case "zapPole":
      return {
        what: "A lightning pole that zaps the nearest bug in reach and chains to more.",
        stats: [
          `Every ${N.zapPoleEvery} s: ${def(ZAP_POLE_DAMAGE)} damage, then jumps to ${ZAP_POLE_JUMPS} more bugs (×${N.chainFalloff} each jump)`,
          `Reach ${ZAP_POLE_RANGE} from its dotted ring; hits fliers`,
          "Needs the Cabin",
          NO_IRONBACK,
          ...tierNote(state, "zapPole", "damage"),
        ],
        good: "Dive Hornets and other fliers.",
        weak: "Moth Duster dust shuts it off for a moment.",
        tipBugs: tipBugs(state, /Zap Pole/),
      };
    case "lobPot":
      return {
        what: "A catapult that lobs clay pots at the nearest bug. Pots splash.",
        stats: [`${def(N.lobPotHit)} damage every ${N.lobPotEvery} s, plus ${pct(N.splashShare)} to bugs within ${N.lobPotSplash}`, "Needs the Cottage", NO_IRONBACK, ...tierNote(state, "lobPot", "damage")],
        good: "Groups, and Rhino Plows: pots go over the mound.",
        tipBugs: tipBugs(state, /Lob Pot/),
      };
    case "yardLamp":
      return {
        what: "A lamp that draws moths and gnats toward it and keeps Phase Moths from fading out.",
        stats: ["Pulls Moth Dusters, Gnat Clouds and Phase Moths", "Your turrets aim at those bugs first", ...tierNote(state, "yardLamp", "pull")],
        good: "Moth Dusters, Gnat Clouds, Phase Moths.",
        tipBugs: tipBugs(state, /Yard Lamp/),
      };
    case "scarecrow":
      return {
        what: "A decoy near the house. Walking bugs that reach it stop to beat on it.",
        stats: [`${N.scarecrowHp} health, back to full every wave`, "Pouncers leap at it instead of your Nail Posts", ...tierNote(state, "scarecrow", "health")],
        good: "Pouncers, and buying time near the house.",
        weak: "Fliers ignore it.",
        tipBugs: tipBugs(state, /Scarecrow/),
      };
    case "beeBox":
      return {
        what: "Friendly bees that go after flying bugs anywhere in the yard.",
        stats: [`${def(N.beeHit)} damage every ${N.beeEvery} s (${num((N.beeHit * DEFENSE_POWER) / N.beeEvery)}/s) to a flier`, "Clear wave 22 first", NO_IRONBACK, ...tierNote(state, "beeBox", "damage")],
        good: "Sippers, Gnat Clouds, Dive Hornets.",
        weak: "Useless against walking bugs.",
        tipBugs: tipBugs(state, /Bee Box/),
      };
    case "burnerVent":
      return {
        what: "A vent that burns a column of lawn in front of it. Burning bugs slow down.",
        stats: [
          `${def(N.burnerHit)} damage every ${N.burnerEvery} s (${num((N.burnerHit * DEFENSE_POWER) / N.burnerEvery)}/s) to every bug in its column, slows them to ${pct(N.burnSlow)}`,
          "Burns away Spore Puffer patches",
          "Overlapping flames don't stack",
          "Clear wave 27 first",
          NO_IRONBACK,
          ...tierNote(state, "burnerVent", "damage"),
        ],
        good: "Split Worms, Spore patches, anything walking up its lane.",
      };
    case "saltRing":
      return {
        what: "A ring of salt that slows bugs inside it and hurts soft bugs chewing nearby fence.",
        stats: [
          `Bugs within ${N.saltRingReach} move at ${pct(N.saltRingSlow)} speed`,
          `${def(N.saltRingDps)} damage/s to soft bugs chewing a fence inside it`,
          "Dries up Slime Slug trails",
          "Clear wave 30 first",
          "Slows Ironbacks. On wave 8 the salt can't hurt them.",
        ],
        good: "Slime Slugs, Shard Mantis.",
        weak: `Shelled bugs (${names((kind) => Boolean(BUGS[kind].shell))}) take no salt damage.`,
        tipBugs: tipBugs(state, /Salt Ring/),
      };
    case "cabin":
      return houseInfo(2, "Upgrades the house to a cabin.", "Opens Nail Posts, Sprinklers and Zap Poles");
    case "cottage":
      return houseInfo(3, "Upgrades the house to a cottage.", "Opens the second fence row, the Lob Pot and Live Yard. Needs the Queen Crumb Trophy.");
    case "farmhouse":
      return {
        what: "Upgrades the house to a farmhouse with a roof gun that fires on its own.",
        stats: [`House health ${N.houseHp[2]} → ${N.houseHp[3]}`, `Roof gun: ${pct(N.roofShare)} of your gun's damage every ${N.roofEvery} s (${num(held.damage * N.roofShare * DEFENSE_POWER)} now)`, "On wave 8 the roof gun can't hurt Ironbacks"],
      };
    case "brick":
      return houseInfo(5, "Upgrades to a brick house.", "Opens the third fence row. Needs the Old Pinch Trophy.");
    case "homestead":
      return {
        what: "Walls in the homestead and adds a watchtower. The roof gun gets faster and stronger.",
        stats: [
          `House health ${N.houseHp[4]} → ${N.houseHp[5]}`,
          `Watchtower: ${def(N.towerHit)} damage every ${N.towerEvery} s, shots pass through one bug`,
          `Roof gun: ${pct(N.roofShareHomestead)} of your gun's damage every ${N.roofEveryHomestead} s`,
          `Mends every fence row by ${N.benchMend} health per second during a wave (it took over the Repair Bench's job)`,
          "Needs the Granny Longlegs Trophy",
        ],
      };
    case "tower":
      return {
        what: "A watchtower that shoots the nearest bug anywhere in the yard. The Walled Homestead brings the first.",
        stats: [`${def(N.towerHit)} damage every ${N.towerEvery} s, shots pass through one bug`, "Needs the Walled Homestead", NO_IRONBACK],
      };
    case "floodLight": {
      const owned = copiesOwned(state, "floodLight");
      const next = state.mode === "longNight" || state.mode === "weekly" ? undefined : nightWaves(state.wave, state.mode === "rematch" ? Math.min(state.wave + 20, rematchLast(rematchSeason(state.wave))) : state.wave + 20)[0];
      const shown = next && state.mode === "rematch" ? rematchIndex(next) : next;
      return {
        what: "A flood lamp bolted to the house. On a night attack it lights its side of the lawn, so you and your turrets see bugs long before they reach the fence.",
        stats: [
          "Night attacks come every 5 to 7 waves: the yard goes dark and bugs stay hidden until they reach your front fence",
          `Each light covers its half of the lane, a little past the middle, out to near the far edge of the yard. Two light it all`,
          "Turrets, roof guns and homing shots only aim at bugs they can see",
          `Night attacks pay ${Math.round(NIGHT.clearBonus * 100)}% more clear bonus`,
          `Only on the house: ${HOUSE_SLOTS.length} mounts, one light each. Needs the Cabin`,
          `You have ${owned} of ${HOUSE_SLOTS.length}.${owned < HOUSE_SLOTS.length ? ` The next costs ${copyPrice("floodLight", owned)}.` : ""}${shown ? ` Next night attack: wave ${shown}.` : ""}`,
        ],
        good: "Night attacks, especially fliers and fast bugs that would reach the fence unseen.",
        weak: "Does nothing in daylight. Yard Lamps also light a small pool around themselves at night.",
      };
    }
    case "stronghold":
      return {
        what: "Adds a second, twin-barrel roof mount.",
        stats: [`House health ${N.houseHp[5]} → ${N.houseHp[6]}`, `Second roof gun: ${pct(N.roof2Share)} of your gun's damage every ${N.roof2Every} s`, "Needs the Rumblegut Trophy"],
      };
    case "fortress":
      return {
        what: "Adds searchlights on the house that keep Phase Moths from fading out.",
        stats: [`House health ${N.houseHp[6]} → ${N.houseHp[7]}`, "Needs the Lantern Moth Trophy"],
        good: "Phase Moths, everywhere in the yard.",
      };
    case "lodge":
      return houseInfo(10, "Winter's house: thick log walls for the last season, on sale as soon as Winter is reached.", "Needs the Summer Villa and Winter reached");
    case "villa":
      return houseInfo(9, "Summer's house: the grandest walls in the yard, for a yard that has everything else.", "Needs the Fortress and the Thunder Cicada Trophy (Summer wave 70)");
    case "repair":
      return { what: "Fixes every fence, Nail Post, the scarecrow and the house back to full.", stats: ["Price grows with the damage"] };
    case "patch":
      return { what: `Free: props the fallen house back up to ${pct(EMERGENCY_PATCH)} so you can keep playing.`, stats: ["Fences stay broken"] };
    case "bugBomb":
      return {
        what: "One-use bomb you set off during a wave. Hits every bug in the yard.",
        stats: [`${N.bombHit} damage to every bug, ${N.bombBossHit} to bosses and elites`, "Hits Ironbacks too"],
        good: "A closing SWARM rush that's about to break through.",
      };
    case "patchKit":
      return { what: "One-use kit you use during a wave: every fence row goes back to full health.", stats: ["Doesn't heal the house"] };
    case "picnicDecoy":
      return {
        what: "One-use picnic you drop where you aim. Walking bugs head for it instead of the house.",
        stats: [`Lasts ${N.decoyLife} s`, "Bosses and fliers ignore it"],
        good: "Pulling a crowd into a splash shot or off a weak fence.",
      };
  }
  return null;
}
