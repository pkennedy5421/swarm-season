import { BUGS, DEFENSE_POWER, GUNS, PRICES, fenceMaxFor, gunStats, type BugKind, type FenceMaterial, type GunId } from "./data";
import { EMERGENCY_PATCH, SPRINKLER_RANGE, ZAP_POLE_DAMAGE, ZAP_POLE_JUMPS, ZAP_POLE_RANGE, copiesOwned, copyPrice, type GameState } from "./game";
import { GUIDE_TIPS } from "./guide";
import { ARRANGE_PIECES, type PieceId } from "./layout";
import { storedCopies } from "./arrange";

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
  roofShare: 0.5,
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
  houseHp: [100, 140, 180, 220, 280, 340, 400, 480],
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
const NO_IRONBACK = "Can't hurt Ironbacks. Only your own gun can.";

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
  return `No limit: copies fill free yard spots, then wait in the shed.${where} The next costs ${copyPrice(id, owned)}.`;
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
    what: "A beam that locks onto one bug and grows stronger the longer you hold it there.",
    good: "Bosses, crystals and Lantern Moth wings: the beam hits them directly, from any side, through shells.",
    weak: "One target at a time. Moving off the bug resets the build-up.",
    tip: /Glow Lance/,
  },
};

function gunInfo(state: GameState, gun: GunId): ShedInfo {
  const g = GUNS[gun];
  const text = GUN_TEXT[gun];
  const { damage, interval } = gunStats(gun, state.gunLevel);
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
  stats.push(`Gun level ${state.gunLevel}: +8% damage per level, also powers the roof guns`);
  stats.push("Hurts Ironbacks. Your gun is the only thing that can.");
  const lock =
    gun === "pellet"
      ? "Starter gun"
      : gun === "lance"
        ? `Clear wave ${g.unlockWave} and own the Rumblegut Trophy · ${g.price} Credits`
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
    weak: "Fliers go over. Pogo Fleas and Long Jumpers hop it without Tall Netting; Tunnelers dig under without Deep Footing.",
  };
}

function rebuild(material: FenceMaterial, previous: string): ShedInfo {
  const mult = fenceMaxFor(material, 1000) / 1000;
  return {
    what: `Rebuilds every fence row in ${material}, so each row takes more chewing to break.`,
    stats: [
      `×${num(mult)} fence health: ${N.fenceBase.map((base) => fenceMaxFor(material, base)).join(" / ")} for rows 1 / 2 / 3`,
      `Termite Gnawers chew it at ×${N.termiteChew[material]} speed`,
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
  if (info && (ARRANGE_PIECES as string[]).includes(id)) info.stats.push(copies(state, id as PieceId));
  return info;
}

function baseInfo(state: GameState, id: string): ShedInfo | null {
  if (id in GUNS) return gunInfo(state, id as GunId);
  const held = gunStats(state.gunId, state.gunLevel);
  switch (id) {
    case "gun": {
      const next = gunStats(state.gunId, Math.min(12, state.gunLevel + 1));
      return {
        what: "Upgrades every gun you own, not just the one you're holding. Roof guns use your gun's damage too.",
        stats: [
          `+8% damage and 0.01 s faster per level, up to level 12 (now ${state.gunLevel})`,
          `${GUNS[state.gunId].name}: ${num(held.damage)} → ${num(next.damage)} damage per shot`,
        ],
      };
    }
    case "liveYard":
      return {
        what: "Lets you place, swap and switch off yard defenses while a wave is running.",
        stats: ["Unlocks with the Cottage (house tier 3)", "Always on in Year Two and The Long Night"],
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
        stats: [`Bugs on it move at ${pct(N.glueSlow)} speed`, `A curled Pill Roller crawls at ${N.pillOnGlue} instead of rolling`, "Slows Ironbacks too"],
        good: "Pill Rollers, Long Jumper landings, Shard Mantis dashes.",
        weak: "Fliers don't touch it.",
        tipBugs: tipBugs(state, /Glue/),
      };
    case "spikes":
      return {
        what: "Spikes on the fence hurt every bug while it chews.",
        stats: [`${def(N.spikesDps)} damage/s to each chewing bug, on every fence row`, "Needs a fence", NO_IRONBACK],
        good: "Crowds stuck on the fence.",
        weak: "Does nothing to fliers or bugs that hop or dig past.",
      };
    case "tallNet":
      return {
        what: "Tall netting on the fence so hopping bugs can't jump over it.",
        stats: ["Pogo Fleas and Long Jumpers have to stop and chew instead", "Needs a fence"],
        good: "Pogo Fleas, Long Jumpers.",
        tipBugs: tipBugs(state, /Tall Netting/),
      };
    case "snap":
      return {
        what: "A trap by the fence that slams one chewing bug hard, then resets.",
        stats: [`${def(N.snapHit)} damage in one hit`, `Resets in ${N.snapReset} s`, NO_IRONBACK],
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
          NO_IRONBACK,
        ],
        good: "Tunnelers and Rumblegut.",
        weak: "Can't reach fliers.",
        tipBugs: tipBugs(state, /Thumper/),
      };
    case "deepFoot":
      return {
        what: "Deep footings under the fence so digging bugs can't tunnel past it.",
        stats: ["Tunnelers have to chew through like everyone else", "Needs a fence"],
        good: "Tunnelers.",
        tipBugs: tipBugs(state, /Deep Footing/),
      };
    case "nail":
      return {
        what: "A turret that keeps shooting nails at the nearest bug.",
        stats: [
          `${def(N.nailPostHit)} damage every ${N.nailPostEvery} s (${num((N.nailPostHit * DEFENSE_POWER) / N.nailPostEvery)}/s), reaches the whole yard, nails pass through one bug`,
          `${N.nailPostHp} health: bugs can chew it, sip it, web it or pounce on it`,
          "Needs the Cabin",
          NO_IRONBACK,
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
        ],
        good: "Dive Hornets and other fliers.",
        weak: "Moth Duster dust shuts it off for a moment.",
        tipBugs: tipBugs(state, /Zap Pole/),
      };
    case "lobPot":
      return {
        what: "A catapult that lobs clay pots at the nearest bug. Pots splash.",
        stats: [`${def(N.lobPotHit)} damage every ${N.lobPotEvery} s, plus ${pct(N.splashShare)} to bugs within ${N.lobPotSplash}`, "Needs the Cottage", NO_IRONBACK],
        good: "Groups, and Rhino Plows: pots go over the mound.",
        tipBugs: tipBugs(state, /Lob Pot/),
      };
    case "yardLamp":
      return {
        what: "A lamp that draws moths and gnats toward it and keeps Phase Moths from fading out.",
        stats: ["Pulls Moth Dusters, Gnat Clouds and Phase Moths", "Your turrets aim at those bugs first"],
        good: "Moth Dusters, Gnat Clouds, Phase Moths.",
        tipBugs: tipBugs(state, /Yard Lamp/),
      };
    case "scarecrow":
      return {
        what: "A decoy near the house. Walking bugs that reach it stop to beat on it.",
        stats: [`${N.scarecrowHp} health, back to full every wave`, "Pouncers leap at it instead of your Nail Posts"],
        good: "Pouncers, and buying time near the house.",
        weak: "Fliers ignore it.",
        tipBugs: tipBugs(state, /Scarecrow/),
      };
    case "beeBox":
      return {
        what: "Friendly bees that go after flying bugs anywhere in the yard.",
        stats: [`${def(N.beeHit)} damage every ${N.beeEvery} s (${num((N.beeHit * DEFENSE_POWER) / N.beeEvery)}/s) to a flier`, "Clear wave 22 first", NO_IRONBACK],
        good: "Sippers, Gnat Clouds, Dive Hornets.",
        weak: "Useless against walking bugs.",
        tipBugs: tipBugs(state, /Bee Box/),
      };
    case "repairBench":
      return {
        what: "Mends your fences while a wave is running.",
        stats: [`Each fence row gets ${N.benchMend} health back per second`, "A broken row stays broken", "Clear wave 25 first"],
        good: "Long waves of chewers, Termite Gnawers.",
      };
    case "lookoutBell":
      return {
        what: "Rings earlier when Rumblegut is about to burst out of the ground.",
        stats: [`Surfacing marks show ${N.bellWarn} s ahead instead of ${N.bellWarnWithout} s`, "Clear wave 26 first"],
        good: "Rumblegut (wave 40).",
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
          "Slows Ironbacks but can't hurt them",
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
        stats: [`House health ${N.houseHp[2]} → ${N.houseHp[3]}`, `Roof gun: ${pct(N.roofShare)} of your gun's damage every ${N.roofEvery} s (${num(held.damage * N.roofShare * DEFENSE_POWER)} now)`, "Roof gun can't hurt Ironbacks"],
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
          "Needs the Granny Longlegs Trophy",
        ],
      };
    case "tower":
      return {
        what: "A watchtower that shoots the nearest bug anywhere in the yard. The Walled Homestead brings the first.",
        stats: [`${def(N.towerHit)} damage every ${N.towerEvery} s, shots pass through one bug`, "Needs the Walled Homestead", NO_IRONBACK],
      };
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
