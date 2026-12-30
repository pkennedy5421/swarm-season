import { BUGS, ECONOMY, ELEMENTS, type BugKind, type ElementId, type FenceMaterial } from "./data";

export const GUIDE_MILESTONES = [10, 50, 200, 1000, 5000] as const;
export const STAMP_THRESHOLDS = [10, 50, 200] as const; // bronze, silver, gold
export const OVERNIGHT_MAX_HOURS = 8;

export type GuideEntry = {
  kills: number;
  discovered: boolean;
  claimed: number[]; // milestone kill counts already paid
};

export type DailyGoalKind = "kills" | "waves" | "clean" | "fliers" | "credits";

export type DailyGoal = {
  id: string;
  kind: DailyGoalKind;
  target: number;
  progress: number;
  reward: number;
  done: boolean;
  claimed: boolean;
};

/** Fields the meta systems need — GameState satisfies this. */
export interface MetaState {
  credits: number;
  guide: Record<BugKind, GuideEntry>;
  guideNews: BugKind[];
  familyBonus: string[];
  lastActiveAt: number;
  pendingCatch: number;
  dailyDay: string;
  dailyGoals: DailyGoal[];
  dailyCrateClaimed: boolean;
  streak: number;
  streakDay: string;
  streakGraceUsed: boolean;
  houseTier: number;
  fenceOwned: boolean;
  fence2Owned: boolean;
  fence3Owned: boolean;
  fenceMaterial: FenceMaterial;
  glueOwned: boolean;
  snapOwned: boolean;
  popPotsOwned: boolean;
  thumperOwned: boolean;
  sprinklerOwned: boolean;
  zapPoleOwned: boolean;
  lobPotOwned: boolean;
  nailOwned: boolean;
  beeBoxOwned: boolean;
  yardLampOwned: boolean;
  scarecrowOwned: boolean;
  burnerVentOwned: boolean;
  saltRingOwned: boolean;
  repairBenchOwned: boolean;
  lookoutBellOwned: boolean;
  towerOwned: boolean;
  roof2Owned: boolean;
  searchlightsOwned: boolean;
}

export const BUG_FAMILIES: { id: string; name: string; members: BugKind[] }[] = [
  { id: "lawn", name: "Lawn crawlers", members: ["nibbler", "dart", "pill", "flea", "gnat", "shield", "hauler", "jumbo", "queen"] },
  { id: "creek", name: "Creek pests", members: ["spit", "stink", "hornet", "rammer", "twins", "sipper", "pop", "tunneler", "pack", "spiderling", "pinch"] },
  { id: "orchard", name: "Orchard swarm", members: ["jumper", "termite", "moth", "netter", "boots", "chirp", "cicada", "roach", "egg", "airlift", "granny"] },
  { id: "quarry", name: "Quarry road", members: ["rhino", "slime", "nurse", "shard", "hive", "worm", "phase", "crystal", "pouncer", "rumble"] },
  { id: "crater", name: "Crater glow", members: ["magnet", "spore", "prism", "lantern", "glowDart", "glowHornet", "glowShield", "glowRammer"] },
  { id: "summerShore", name: "Summer shore", members: ["sandFlea", "strider", "dung", "duneCrab", "sandQueen", "mosquito", "earwig", "horsefly", "floatBeetle", "matriarch"] },
  { id: "summerFields", name: "Summer fields", members: ["cornBorer", "cricket", "katydid", "husk", "thunderCicada", "firefly", "sunBeetle", "carousel", "ringmaster", "locust", "stormMantis", "locustKing"] },
  { id: "autumnHarvest", name: "Autumn harvest", members: ["weevil", "mite", "acorn", "gourdGuard", "gourdGolem", "leafMimic", "woolly", "barkBeetle", "leafColossus", "scarecrowMantis", "ciderWasp", "ciderSlug", "ciderVat"] },
  { id: "autumnDusk", name: "Autumn dusk", members: ["batwing", "batMoth", "orbWeaver", "barnOwl", "headlessStag", "frostGnat", "emberBeetle", "frostStag", "frostWidow"] },
  { id: "winterFrost", name: "Winter frost", members: ["springtail", "iceBorer", "snowMoth", "snowplow", "yetiWeevil", "iceSkater", "frostTick", "glacierBeetle", "iceMantis", "pondSkater", "aphid", "orchidBee", "thornBeetle", "orchidMantis"] },
  { id: "winterHive", name: "Winter hive", members: ["silverfish", "cobweb", "atticRoach", "dustQueen", "hiveDrone", "hiveWorker", "royalGuard", "hiveMother"] },
];

export const GUIDE_TIPS: Record<BugKind, string> = {
  nibbler: "Waddles straight in. Anything works.",
  dart: "Fast lines. Sweep the aim and use a fence to bunch them.",
  pill: "Curls and rolls when shot. Glue stops the roll.",
  flea: "Hops a picket fence. A Plank Rebuild adds tall netting; Salt Scatter works too.",
  gnat: "One cloud that shrinks as you shoot. Salt and Zap help.",
  shield: "Light shots bounce. Nail Driver, traps, or fire.",
  hauler: "Pebble blocks the front. Splash or break the pebble.",
  jumbo: "Slow and tough. Keep shooting.",
  queen: "Sends Dart Ants from the back. Hit the glow before a batch.",
  spit: "Lobs foam from mid-yard. Shoot it first.",
  stink: "Leaves a green cloud on death. Kill it far from turrets.",
  hornet: "Hovers, then dives. Zap Pole and Firework Rack.",
  rammer: "Charges after a wind-up. Slow it or Snap Trap.",
  twins: "Charge together. Kill one and the other stuns.",
  sipper: "Drains a fence or turret. Bee Box or shoot it off.",
  pop: "Bursts near fences. Pop it in a bug crowd, far from wood.",
  tunneler: "Dives under the fence, then chews it from the surface. A Stone Rebuild adds deep footings; the Thumper digs them out.",
  pack: "Spawns spiderlings on death. Splash the spot.",
  spiderling: "Tiny and fast. Salt Scatter clears the scatter.",
  pinch: "Shielded claws. Only hurts while open.",
  jumper: "Huge leaps. Shoot the sit, Glue the landings.",
  termite: "Chews wood fast. Stone or steel fence, or fire.",
  moth: "Dust blinds turrets. Yard Lamp pulls it away.",
  netter: "Webs turrets. Weed Torch clears webs.",
  boots: "Segments split. Nail along its length or splash.",
  chirp: "Speeds nearby bugs. Kill it first.",
  cicada: "Starts buried. Splash the crack, Pop Pots, Thumper.",
  roach: "Drops egg cases. Zap chains through them.",
  egg: "Hatches into Nibblers. Shoot the case.",
  airlift: "Drops a passenger past fences. Shoot it early.",
  granny: "Silk bridges over fences. Cut the anchors.",
  rhino: "Mound blocks shots. Spud and Lob Pot go over.",
  slime: "Speeds bugs on its trail. Salt Ring or Soaker.",
  nurse: "Heals nearby bugs. Kill it first.",
  shard: "Dashes diagonally. Glue and Salt help.",
  hive: "Spawns hornets until popped. Ignore drones, pop the nest.",
  worm: "Splits twice. Burn and splash.",
  phase: "Fades in and out. Yard Lamp keeps it visible.",
  crystal: "Crystal soaks hits, then shatters. Fast fire or Glow Lance.",
  pouncer: "Leaps onto turrets. Scarecrow draws the leap.",
  rumble: "Surfaces at marked spots. Pop Pots and Thumper on the marks.",
  magnet: "Pulls pellets and nails. Zap, flame, and water ignore it.",
  spore: "Seeds a patch on death. Burn the patch far from the house.",
  prism: "Crystal faces your aim. Aim away so turrets hit the sides.",
  lantern: "Three wing stages, then a dive. Break each crystal wing.",
  glowDart: "Leaves a burning trail. Sweep fast.",
  glowHornet: "Tougher dive. Firework Rack and Zap Pole.",
  glowShield: "Shell plus crystal. Pierce and strip the crystal.",
  glowRammer: "Harder charge. Slow during the wind-up.",
  sandFlea: "Hops the fence and burrows. Plank netting and a stone footing stop both.",
  strider: "Skates in very fast, then dashes. Glue and the Sprinkler slow it.",
  dung: "Shelled and charging. Nail Driver, Snap Trap, or slow the wind-up.",
  cornBorer: "Chews wood fast and tunnels. Stone fences and the Thumper.",
  cricket: "Its fiddle speeds up everything nearby. Shoot it first.",
  katydid: "Leaps the fence. Pop Pots where it lands.",
  mosquito: "Sips your posts and heals the swarm. Zap Pole and Bee Box.",
  earwig: "Pounces on posts. Keep a Scarecrow up front.",
  horsefly: "A fast, tough flier. Firework Rack and Zap Pole.",
  firefly: "Bursts when it dies beside a fence. Pop it far out.",
  sunBeetle: "A crystal shell that glows. Strip the crystal, then pierce.",
  locust: "Splits in two when it falls, twice. Splash and chains.",
  duneCrab: "Elite: shelled and charging. Pierce it and brace the fence.",
  husk: "Elite: splits into a smaller Husk. Save a burst for the second half.",
  floatBeetle: "Elite: a flying hive that drops hornets. Aim up.",
  carousel: "Elite: crystal armor that bends light. Strip it with fire.",
  stormMantis: "Elite: dashes behind its crystal. Slow it, then burn it.",
  sandQueen: "Boss: calls Sand Fleas, faster at two-thirds and one-third health.",
  thunderCicada: "Boss: calls Katydids in waves. Pop Pots and the Thumper help.",
  matriarch: "Boss: flies in high and heals with her Mosquitoes. Zap everything.",
  ringmaster: "Boss: lays eggs and calls Crickets. Kill the Crickets fast.",
  locustKing: "Boss: the Summer finale. Locusts split; keep splash on them.",
  weevil: "A gourd for a shell. Nail Driver, Hail Cannon, or a Snap Trap.",
  mite: "Bursts into spiderlings. Salt, Hail or the Sprinkler.",
  acorn: "Shelled and charging. Chill the wind-up with Hail or the Soaker.",
  leafMimic: "Drifts in faded like a leaf. The Yard Lamp keeps it lit.",
  woolly: "Splits into a second Woolly Bear. Save a burst for it.",
  barkBeetle: "Chews wood fences fast and digs. Stone and better, and the Thumper.",
  ciderWasp: "Darts in erratically. Zap and Firework track it.",
  ciderSlug: "Leaves sticky trails and heals its friends. Salt Ring dries it.",
  batMoth: "Flits in with the Bat-wing Moth. Zap Pole and Bee Box.",
  orbWeaver: "Webs your Nail Posts. Burn the webs off with the Weed Torch.",
  frostGnat: "A cold flier. Zap Pole and Bee Box.",
  emberBeetle: "Shelled, and leaves a burning trail. Pierce it before it reaches the fence.",
  gourdGuard: "Elite: a charging shell. Pierce it and brace the fence.",
  leafColossus: "Elite: splits once. Keep splash for the second half.",
  barnOwl: "Elite: a flying hive. Aim up.",
  ciderVat: "Elite: crystal armor that bends light. Strip it with fire.",
  frostStag: "Elite: a crystal-armored charge. Slow it, then burn it.",
  gourdGolem: "Boss: calls Sand Fleas. Its blueprint opens Tier III.",
  scarecrowMantis: "Boss: dashes and calls Mite swarms.",
  batwing: "Boss: fades in and out of sight with its Bat Moths. The Yard Lamp keeps it lit.",
  headlessStag: "Boss: marches in with Harvest Mite swarms. Splash clears them.",
  frostWidow: "Boss: the Autumn finale. Webs and Frost Gnats; keep chains on them.",
  springtail: "Hops the fence and splits when hit. Salt, Hail or the Sprinkler.",
  iceBorer: "Digs under and ices your Nail Posts. The Thumper and the Weed Torch.",
  snowMoth: "A flier that throws up snow dust. Zap Pole and Bee Box; the Yard Lamp cuts the glare.",
  iceSkater: "Skates in at a sprint. Fence health and Burner Vents.",
  frostTick: "Drinks from your defenses, then bursts into ticks. Splash it early.",
  glacierBeetle: "A shell under crystal armor. Burn the crystal, then pierce the shell.",
  aphid: "Breeds: each one hit splits in two. Burst it down with splash.",
  orchidBee: "A flier that leaves spore clouds. Zap and Firework track it.",
  silverfish: "Darts in and fades out of sight. The Yard Lamp keeps it lit.",
  cobweb: "Webs your Nail Posts and pounces on them. Keep the Scarecrow up.",
  hiveDrone: "The Hive Mother's flier. Zap Pole, Bee Box and the Drone Controller.",
  hiveWorker: "Shelled, and heals the hive. Pierce it first.",
  snowplow: "Elite: a shelled charge. Brace the fence and pierce it.",
  iceMantis: "Elite: a crystal-armored dasher. Slow it, then burn it.",
  thornBeetle: "Elite: splits once. Keep splash for the second half.",
  atticRoach: "Elite: fades from sight and lays eggs. Light it and crack the eggs.",
  royalGuard: "Elite: a shelled healer. Pierce it before it patches the hive.",
  yetiWeevil: "Boss: calls Snow Springtails. Its blueprint opens Tier IV.",
  pondSkater: "Boss: dashes across the ice with Ice Skaters.",
  orchidMantis: "Boss: calls Orchid Bees and their spores.",
  dustQueen: "Boss: a flier that calls Frost Ticks. Zap Pole and the Drone Controller reach it.",
  hiveMother: "The final boss. Lays eggs, heals and calls Hive Drones; Winter's bosses come back first.",
};

export function emptyGuide(): Record<BugKind, GuideEntry> {
  const out = {} as Record<BugKind, GuideEntry>;
  for (const kind of Object.keys(BUGS) as BugKind[]) {
    out[kind] = { kills: 0, discovered: false, claimed: [] };
  }
  return out;
}

export function stampTier(kills: number): 0 | 1 | 2 | 3 {
  if (kills >= 200) return 3;
  if (kills >= 50) return 2;
  if (kills >= 10) return 1;
  return 0;
}

export function stampLabel(tier: number): string {
  return ["—", "Bronze", "Silver", "Gold"][tier] ?? "—";
}

export function guideDamageBonus(state: MetaState, kind: BugKind): number {
  const entry = state.guide[kind];
  if (!entry) return 1;
  return 1 + 0.02 * stampTier(entry.kills);
}

export function threatNote(kind: BugKind): string {
  const def = BUGS[kind];
  const tags: string[] = [];
  if (def.boss) tags.push("Boss");
  if (def.queenCredits && !def.boss) tags.push("Elite");
  if (def.flying) tags.push("Flier");
  if (def.dig || def.rumble) tags.push("Digger");
  if (def.shell || def.crystal) tags.push("Shell");
  if (def.hops || def.leap || def.pounce) tags.push("Jumper");
  if (def.glow) tags.push("Glow");
  if (!tags.length) tags.push("Crawler");
  return tags.join(" · ");
}

export function creditValue(kind: BugKind): string {
  const def = BUGS[kind];
  if (def.element === "queenstone") return `${def.queenCredits ?? 1500} Queenstone`;
  return `${ELEMENTS[def.element].credits} Credits (${ELEMENTS[def.element].name})`;
}

export function recordGuideKill(state: MetaState, kind: BugKind): string[] {
  if (!state.guide[kind]) state.guide[kind] = { kills: 0, discovered: false, claimed: [] };
  const entry = state.guide[kind];
  const notes: string[] = [];
  if (!entry.discovered) {
    entry.discovered = true;
    notes.push(`Field Guide: ${BUGS[kind].name}`);
    state.guideNews.push(kind);
  }
  entry.kills += 1;
  for (const milestone of GUIDE_MILESTONES) {
    if (entry.kills >= milestone && !entry.claimed.includes(milestone)) {
      entry.claimed.push(milestone);
      const pay = milestone <= 10 ? 40 : milestone <= 50 ? 120 : milestone <= 200 ? 400 : milestone <= 1000 ? 1200 : 4000;
      state.credits += pay;
      notes.push(`${BUGS[kind].name} ×${milestone}: +${pay} Credits`);
    }
  }
  for (const family of BUG_FAMILIES) {
    if (!family.members.includes(kind)) continue;
    if (state.familyBonus.includes(family.id)) continue;
    const done = family.members.every((member) => state.guide[member]?.discovered);
    if (done) {
      state.familyBonus.push(family.id);
      state.credits += 800;
      notes.push(`${family.name} complete: +800 Credits`);
    }
  }
  bumpDaily(state, "kills", 1);
  if (BUGS[kind].flying) bumpDaily(state, "fliers", 1);
  return notes;
}

export function overnightRate(state: MetaState): number {
  let rate = 18 + state.houseTier * 14;
  if (state.fenceOwned) rate += 8;
  if (state.fence2Owned) rate += 8;
  if (state.fence3Owned) rate += 10;
  if (state.fenceMaterial === "plank") rate += 4;
  if (state.fenceMaterial === "stone") rate += 8;
  if (state.fenceMaterial === "steel") rate += 12;
  if (state.fenceMaterial === "glowglass") rate += 16;
  if (state.glueOwned) rate += 4;
  if (state.snapOwned) rate += 6;
  if (state.popPotsOwned) rate += 5;
  if (state.thumperOwned) rate += 6;
  if (state.sprinklerOwned) rate += 6;
  if (state.zapPoleOwned) rate += 8;
  if (state.lobPotOwned) rate += 8;
  if (state.nailOwned) rate += 10;
  if (state.beeBoxOwned) rate += 8;
  if (state.yardLampOwned) rate += 4;
  if (state.scarecrowOwned) rate += 4;
  if (state.burnerVentOwned) rate += 7;
  if (state.saltRingOwned) rate += 6;
  if (state.towerOwned) rate += 12;
  if (state.roof2Owned) rate += 14;
  if (state.searchlightsOwned) rate += 10;
  return Math.round(rate * ECONOMY.overnight);
}

export function computeOvernight(state: MetaState, now = Date.now()): { credits: number; hours: number } {
  const last = state.lastActiveAt || now;
  const hours = Math.max(0, (now - last) / 3_600_000);
  const capped = Math.min(OVERNIGHT_MAX_HOURS, hours);
  const credits = Math.floor(capped * overnightRate(state));
  return { credits, hours: capped };
}

export function claimOvernight(state: MetaState, now = Date.now()): number {
  const computed = computeOvernight(state, now).credits;
  const credits = state.pendingCatch > 0 ? state.pendingCatch : computed;
  if (credits <= 0) {
    state.lastActiveAt = now;
    state.pendingCatch = 0;
    return 0;
  }
  state.credits += credits;
  state.pendingCatch = 0;
  state.lastActiveAt = now;
  noteStreak(state, now);
  return credits;
}

export function touchActivity(state: MetaState, now = Date.now()): void {
  state.lastActiveAt = now;
}

function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function noteStreak(state: MetaState, now: number): void {
  const today = dayKey(now);
  if (state.streakDay === today) return;
  if (!state.streakDay) {
    state.streak = 1;
  } else {
    const prev = new Date(state.streakDay + "T00:00:00Z").getTime();
    const diff = Math.round((new Date(today + "T00:00:00Z").getTime() - prev) / 86_400_000);
    if (diff === 1) state.streak = Math.min(7, state.streak + 1);
    else if (diff === 2 && !state.streakGraceUsed) {
      state.streakGraceUsed = true;
      state.streak = Math.min(7, state.streak + 1);
    } else if (diff > 2) state.streak = 1;
  }
  state.streakDay = today;
}

export function ensureDaily(state: MetaState, now = Date.now()): void {
  const today = dayKey(now);
  if (state.dailyDay === today && state.dailyGoals.length === 3) return;
  state.dailyDay = today;
  state.dailyGoals = rollDailyGoals(today);
  state.dailyCrateClaimed = false;
}

function rollDailyGoals(day: string): DailyGoal[] {
  let seed = 0;
  for (let i = 0; i < day.length; i++) seed = (seed * 31 + day.charCodeAt(i)) >>> 0;
  const pick = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed;
  };
  const kinds: DailyGoalKind[] = ["kills", "waves", "clean", "fliers", "credits"];
  const chosen: DailyGoalKind[] = [];
  while (chosen.length < 3) {
    const kind = kinds[pick() % kinds.length];
    if (!chosen.includes(kind)) chosen.push(kind);
  }
  return chosen.map((kind, index) => {
    if (kind === "kills") return goal(`kills-${index}`, kind, 40 + (pick() % 3) * 20, 120);
    if (kind === "waves") return goal(`waves-${index}`, kind, 2 + (pick() % 2), 100);
    if (kind === "clean") return goal(`clean-${index}`, kind, 1 + (pick() % 2), 140);
    if (kind === "fliers") return goal(`fliers-${index}`, kind, 12 + (pick() % 3) * 6, 110);
    return goal(`credits-${index}`, kind, 400 + (pick() % 3) * 200, 100);
  });
}

function goal(id: string, kind: DailyGoalKind, target: number, reward: number): DailyGoal {
  return { id, kind, target, progress: 0, reward, done: false, claimed: false };
}

export function dailyLabel(goal: DailyGoal): string {
  if (goal.kind === "kills") return `Pop ${goal.target} bugs`;
  if (goal.kind === "waves") return `Clear ${goal.target} waves`;
  if (goal.kind === "clean") return `Clear ${goal.target} wave${goal.target > 1 ? "s" : ""} with no house damage`;
  if (goal.kind === "fliers") return `Down ${goal.target} fliers`;
  return `Earn ${goal.target} Credits from waves`;
}

export function bumpDaily(state: MetaState, kind: DailyGoalKind, amount: number): void {
  ensureDaily(state);
  for (const goal of state.dailyGoals) {
    if (goal.kind !== kind || goal.done) continue;
    goal.progress = Math.min(goal.target, goal.progress + amount);
    if (goal.progress >= goal.target) goal.done = true;
  }
}

export function claimDailyGoal(state: MetaState, id: string): string {
  ensureDaily(state);
  const goal = state.dailyGoals.find((item) => item.id === id);
  if (!goal) return "Missing goal";
  if (!goal.done) return "Not finished";
  if (goal.claimed) return "Already claimed";
  goal.claimed = true;
  state.credits += goal.reward;
  noteStreak(state, Date.now());
  return `+${goal.reward} Credits`;
}

export function claimDailyCrate(state: MetaState): string {
  ensureDaily(state);
  if (state.dailyCrateClaimed) return "Crate already opened";
  if (!state.dailyGoals.every((goal) => goal.claimed)) return "Finish and claim all three goals";
  state.dailyCrateClaimed = true;
  const pay = 500 + state.streak * 40;
  state.credits += pay;
  return `Daily crate +${pay} Credits`;
}

export function discoveredCount(state: MetaState): number {
  return (Object.keys(state.guide) as BugKind[]).filter((kind) => state.guide[kind]?.discovered).length;
}

export function elementName(id: ElementId): string {
  return ELEMENTS[id].name;
}
