// Late campaign: a full defense build with nobody shooting, against players who do shoot.
// Ironbacks are gun-only only on wave 8, so a built yard can hold later waves without the gun.
// The budget columns buy only what clearing the earlier waves paid out; casual is a sloppy shooter.
// npx tsx scripts/sim-late-defense.mjs [--trials=12] [--waves=16,30,50] [--report]
// --report prints the numbers without failing on the targets.
import { BUGS, ECONOMY, ELEMENTS } from "../src/data.ts";
import { buy, copiesOwned, gunLevelOf, newGame, startWave, tick } from "../src/game.ts";
import { getWavePlan } from "../src/modes.ts";
import { NIGHT, bugVisible, nightAttack } from "../src/night.ts";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const TRIALS = Number(args.trials ?? 12);
const DEFAULT_WAVES = [...Array.from({ length: 15 }, (_, i) => i + 16), 33, 36, 38, 39, 41, 43, 45, 47, 49, 50];
const WAVE_LIST = args.waves ? args.waves.split(",").map(Number) : DEFAULT_WAVES;

const HOUSES = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress"];
const YARD = [
  "glue", "snap", "popPots", "thumper", "nail", "sprinkler", "zapPole",
  "lobPot", "yardLamp", "scarecrow", "beeBox", "burnerVent", "saltRing", "floodLight", "floodLight",
];
const GUN_LIST = ["salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance"];

const BUILDS = {
  // Everything the Shed will sell by this wave, whatever it costs.
  full: {
    houses: HOUSES,
    fences: ["fence", "fence2", "fence3", "plank", "stone", "steel", "glowglass"],
    yard: YARD,
    gunLevel: 12,
  },
};

/** What a sensible player buys first. `gun:N` means upgrade to level N. */
const SHOPPING = [
  "nailGun", "fence", "spikes", "cabin", "floodLight", "glue", "gun:3", "zap", "snap", "plank", "cottage", "floodLight", "fence2", "gun:5",
  "thumper", "stone", "zapPole", "nail", "farmhouse", "gun:7", "firework", "steel", "lobPot",
  "brick", "fence3", "gun:9", "lance", "nail", "sprinkler", "zapPole", "glowglass", "burnerVent", "beeBox",
  "homestead", "nail", "sprinkler", "gun:12", "stronghold",
];

/** Credits from clearing every earlier wave once: drops, clear bonus and bounty crates. No idle income. */
function earnedBefore(wave) {
  let total = 0;
  for (let n = 1; n < wave; n++) {
    const paying = getWavePlan({ mode: "campaign", wave: n, longNightWave: 1, rng: 1 }).filter((spawn) => !spawn.bonus);
    for (const { kind } of paying) {
      const def = BUGS[kind];
      total += def.element === "queenstone" ? def.queenCredits ?? 1500 : ELEMENTS[def.element].credits;
    }
    total += (ECONOMY.clearBase + ECONOMY.clearPerWave * n) * (nightAttack({ mode: "campaign", wave: n }) ? 1 + NIGHT.clearBonus : 1) + Math.floor((paying.length / ECONOMY.bountyEvery) * ECONOMY.bountyPerWave * n);
  }
  return total;
}

function shop(state, wave) {
  state.credits = earnedBefore(wave);
  for (const item of SHOPPING) {
    const [name, level] = item.split(":");
    if (!level) {
      buy(state, name);
      continue;
    }
    while (gunLevelOf(state) < Number(level)) {
      const reached = gunLevelOf(state);
      buy(state, name);
      if (gunLevelOf(state) === reached) break;
    }
  }
}

function gearUp(state, wave, build) {
  state.credits = 10_000_000;
  state.stars = Array.from({ length: wave - 1 }, () => 3);
  state.trophies = [["queen", 10], ["pinch", 20], ["granny", 30], ["rumble", 40]]
    .filter(([, at]) => wave > at)
    .map(([name]) => name);
  if (build) {
    for (const item of [...build.houses, ...build.fences, ...build.yard, ...GUN_LIST]) buy(state, item);
    // Every copy the yard used to hold (copies are unlimited now; the grid has room for all of these).
    for (const [item, cap] of Object.entries({ burnerVent: 3, nail: 8, zapPole: 3, sprinkler: 3 })) while (copiesOwned(state, item) < cap && buy(state, item) === "Bought");
    for (const gun of state.ownedGuns) {
      state.gunId = gun;
      while (gunLevelOf(state) < build.gunLevel) buy(state, "gun");
    }
  } else {
    shop(state, wave);
  }
  state.houseHp = state.houseMax;
}

/** Idle players leave the hardest-hitting gun held, which is what the roof mounts copy. */
function heldGun(state, mode) {
  const order =
    mode === "idle"
      ? ["firework", "spud", "nailGun", "pellet"]
      : ["lance", "firework", "zap", "spud", "nailGun", "pellet"];
  return order.find((gun) => state.ownedGuns.includes(gun));
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shifts each spawn a little so a trial is not a replay of the last one. */
function jitterPlan(plan, rand) {
  const saved = plan.map((spawn) => ({ spawn, at: spawn.at, x: spawn.x }));
  for (const spawn of plan) {
    spawn.at = Math.max(0, spawn.at + (rand() - 0.5) * 0.8);
    spawn.x = Math.max(30, Math.min(360, spawn.x + (rand() - 0.5) * 70));
  }
  plan.sort((a, b) => a.at - b.at || a.x - b.x);
  return () => {
    for (const { spawn, at, x } of saved) Object.assign(spawn, { at, x });
    plan.splice(0, plan.length, ...saved.map((item) => item.spawn));
  };
}

/**
 * `shoot` looks again every quarter second and lands close to the target. `casual` is slower, sloppier
 * and lets go of the trigger 30% of the time. Both take Ironbacks and low bugs first.
 */
const SHOOTERS = {
  shoot: { look: 15, spread: 14, holds: () => true },
  casual: { look: 40, spread: 50, holds: (tickIndex) => tickIndex % 120 < 84 },
  // A desktop player who never moves the mouse: the gun keeps firing at one spot mid-yard.
  parked: { look: 0, spread: 0, holds: () => true },
};

function aim(state, rand, spread) {
  const living = state.bugs.filter((bug) => bug.alive && !bug.dug && !bug.faded && bug.y > 0 && bugVisible(state, bug));
  if (!living.length) {
    // Rumblegut is hidden while dug. Aim at the warning mark so the lance is on it when it surfaces.
    const mark = state.rumbleMarks[0];
    if (mark && state.gunId === "lance") {
      state.aimX = mark.x;
      state.aimY = mark.y;
    }
    return;
  }
  // Granny waits behind her bridges, so cut one when nothing is close.
  const bridge = state.bridges.find((item) => item.hp > 0);
  if (bridge && !living.some((bug) => bug.y > 200)) {
    state.aimX = bridge.x;
    state.aimY = 120;
    return;
  }
  const score = (bug) => bug.y + (bug.ironback ? 160 : 0) + (BUGS[bug.kind].flying ? 40 : 0) + (BUGS[bug.kind].heal ? 80 : 0);
  // The lance hits only the aimed bug, so switch to a boss once it is among the bugs nearest the house.
  let pool = living;
  if (state.gunId === "lance") {
    const bosses = living.filter((bug) => BUGS[bug.kind].boss);
    const front = Math.max(...living.map((bug) => bug.y));
    const ready = bosses.filter((bug) => bug.y >= front - 80);
    if (ready.length) pool = ready;
  }
  const target = pool.reduce((best, bug) => (score(bug) > score(best) ? bug : best));
  state.aimX = target.x + (rand() - 0.5) * spread;
  state.aimY = target.y + (rand() - 0.5) * spread;
}

function play(wave, mode, buildName, trial) {
  const rand = seeded(wave * 1000 + trial);
  const state = newGame();
  gearUp(state, wave, BUILDS[buildName]);
  state.gunId = heldGun(state, mode);
  state.wave = wave;
  startWave(state);
  state.nextId = 1 + trial * 7;
  const plan = getWavePlan(state);
  const shooter = SHOOTERS[mode];
  const restore = jitterPlan(plan, rand);
  if (mode === "parked") {
    state.aimX = 195;
    state.aimY = 330;
  }
  for (let i = 0; i < 60 * 600 && state.phase === "play"; i++) {
    // Keep the lance crosshair on the chosen bug; other guns still use the strategy's look interval.
    if (shooter?.look && i % (state.gunId === "lance" ? 1 : shooter.look) === 0) aim(state, rand, shooter.spread);
    tick(state, 1 / 60, Boolean(shooter?.holds(i)));
  }
  restore();
  const won = state.phase !== "play" && state.houseHp > 0;
  return { won, stalled: state.phase === "play", house: Math.max(0, state.houseHp) / state.houseMax };
}

function measure(wave, mode, build) {
  const runs = Array.from({ length: TRIALS }, (_, trial) => play(wave, mode, build, trial));
  const wins = runs.filter((run) => run.won).length;
  return {
    rate: wins / TRIALS,
    house: runs.reduce((sum, run) => sum + run.house, 0) / TRIALS,
    stalled: runs.filter((run) => run.stalled).length,
  };
}

const COLUMNS = [
  ["idle", "full"],
  ["shoot", "full"],
  ["shoot", "budget"],
  ["casual", "budget"],
  ["parked", "full"],
];
const pct = (value) => `${Math.round(value * 100)}%`.padStart(4);
const cell = (row) => `${pct(row.rate)} (house ${pct(row.house)})${row.stalled ? ` ${row.stalled} stalled` : ""}`;

console.log(`win rate (average house HP left), ${TRIALS} trials per cell`);
console.log("wave bugs | idle, full | shooting, full | shooting, budget | casual, budget | parked mouse, full");
const table = [];
for (const wave of WAVE_LIST) {
  const cells = COLUMNS.map(([mode, build]) => measure(wave, mode, build));
  table.push({ wave, cells });
  const bugs = getWavePlan({ mode: "campaign", wave, longNightWave: 1, rng: 1 }).length;
  console.log(`${String(wave).padStart(4)} ${String(bugs).padStart(4)} | ${cells.map(cell).join(" | ")}`);
}

if (!("report" in args)) {
  const failures = [];
  const average = (list) => list.reduce((sum, value) => sum + value, 0) / Math.max(1, list.length);
  for (const { wave, cells } of table) {
    const [idle, full, budget, , parked] = cells;
    if (idle.stalled || full.stalled || budget.stalled || parked.stalled) failures.push(`wave ${wave}: a run never finished`);
    if (full.rate < 0.75) failures.push(`wave ${wave}: shooting with a full build only wins ${pct(full.rate)}`);
  }
  const budget = table.map((row) => row.cells[2].rate);
  if (average(budget) < 0.75) failures.push(`shooting with a budget build averages ${pct(average(budget))}`);
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log("late defense ok: shooting players win; idle rates are reported because Ironbacks are no longer gun-only after wave 8");
}
