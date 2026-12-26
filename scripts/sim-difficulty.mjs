// Win rate per wave band for idle, casual and active players who all spend the same earned Credits.
// npx tsx scripts/sim-difficulty.mjs [--trials=6] [--bands=early,mid,late,yearTwo,night] [--json=out.json] [--report] [--extras]
// --report prints the numbers without failing on the targets.
import * as data from "../src/data.ts";
import { buy, copiesOwned, copyPrice, newGame, startWave, tick } from "../src/game.ts";
import { roomFor } from "../src/arrange.ts";
import { getWavePlan } from "../src/modes.ts";

const { BUGS, ELEMENTS } = data;
// main before this change had no ECONOMY export; these were its numbers.
const ECONOMY = data.ECONOMY ?? { clearBase: 250, clearPerWave: 55, bountyEvery: 50, bountyPerWave: 100 };

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const TRIALS = Number(args.trials ?? 6);

const range = (from, to, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const BANDS = {
  early: { label: "Campaign 1-15", mode: "campaign", waves: range(4, 15) },
  mid: { label: "Campaign 16-30", mode: "campaign", waves: range(16, 30) },
  late: { label: "Campaign 31-50", mode: "campaign", waves: range(31, 50) },
  wall: { label: "Campaign 35-39", mode: "campaign", waves: range(35, 39), derived: "late" },
  yearTwo: { label: "Year Two 51-100", mode: "yearTwo", waves: range(51, 100) },
  night: { label: "Long Night 1-30", mode: "longNight", waves: range(2, 30, 2) },
};
const BAND_LIST = (args.bands ?? "early,mid,late,yearTwo,night").split(",");
// --waves=34,35 keeps only those waves, for quick tuning runs.
const ONLY = args.waves ? new Set(args.waves.split(",").map(Number)) : null;

const STRATEGIES = {
  idle: null,
  casual: { look: 40, spread: 50, holds: (tickIndex) => tickIndex % 120 < 84 },
  active: { look: 15, spread: 14, holds: () => true },
};

/** What a sensible player buys first, then everything else the Shed sells, extra posts, poles, sprinklers and burners included. `gun:N` upgrades to level N. */
const SHOPPING = [
  "nailGun", "fence", "spikes", "cabin", "glue", "gun:3", "zap", "snap", "plank", "cottage", "fence2", "gun:5",
  "thumper", "stone", "zapPole", "nail", "farmhouse", "gun:7", "firework", "steel", "lobPot", "repairBench",
  "brick", "fence3", "gun:9", "lance", "nail", "sprinkler", "zapPole", "glowglass", "burnerVent", "beeBox",
  "homestead", "nail", "sprinkler", "gun:12", "burnerVent", "stronghold", "fortress", "burnerVent", "nail", "nail", "nail", "nail", "sprinkler",
  "popPots", "tallNet", "deepFoot", "yardLamp", "scarecrow", "lookoutBell", "saltRing",
];

/** What --extras keeps buying, in turn. */
const EXTRAS = ["nail", "zapPole", "sprinkler", "burnerVent", "lobPot"];

const planCache = new Map();
function payingPlan(mode, wave) {
  const key = `${mode}:${wave}`;
  if (!planCache.has(key)) {
    const plan = getWavePlan({ mode, wave, longNightWave: wave, rng: 1 });
    planCache.set(key, plan.filter((spawn) => !spawn.bonus));
  }
  return planCache.get(key);
}

/** Credits from clearing one wave once: drops, clear bonus and bounty crates. */
function waveIncome(mode, wave) {
  const paying = payingPlan(mode, wave);
  let total = 0;
  for (const { kind } of paying) {
    const def = BUGS[kind];
    total += def.element === "queenstone" ? def.queenCredits ?? 1500 : ELEMENTS[def.element].credits;
  }
  // The bounty counter carries between waves, so a wave earns its share of a crate.
  const bounty = (paying.length / ECONOMY.bountyEvery) * ECONOMY.bountyPerWave * wave;
  return Math.floor(total + ECONOMY.clearBase + ECONOMY.clearPerWave * wave + bounty);
}

/** Everything earned before this wave, with no idle income. Long Night players are mid-campaign (wave 30). */
function earnedBefore(mode, wave) {
  let total = 0;
  const campaignTo = mode === "campaign" ? wave : mode === "yearTwo" ? 51 : 31;
  for (let n = 1; n < campaignTo; n++) total += waveIncome("campaign", n);
  if (mode === "yearTwo") for (let n = 51; n < wave; n++) total += waveIncome("yearTwo", n);
  if (mode === "longNight") for (let n = 1; n < wave; n++) total += waveIncome("longNight", n);
  return total;
}

function gearUp(state, mode, wave) {
  const cleared = mode === "campaign" ? wave - 1 : mode === "yearTwo" ? 50 : 30;
  state.stars = Array.from({ length: Math.max(cleared, mode === "yearTwo" ? wave - 1 : 0) }, () => 3);
  state.trophies = [["queen", 10], ["pinch", 20], ["granny", 30], ["rumble", 40], ["lantern", 50]]
    .filter(([, at]) => cleared >= at)
    .map(([name]) => name);
  state.credits = earnedBefore(mode, wave);
  for (const item of SHOPPING) {
    const [name, level] = item.split(":");
    if (!level) {
      buy(state, name);
      continue;
    }
    while (state.gunLevel < Number(level)) {
      const reached = state.gunLevel;
      buy(state, "gun");
      if (state.gunLevel === reached) break;
    }
  }
  // --extras: copies are unlimited, so spend what's left on more turrets while the yard has free cells.
  if ("extras" in args) {
    for (let i = 0; i < 200; i++) {
      const piece = EXTRAS[i % EXTRAS.length];
      if (!roomFor(state, piece) || buy(state, piece) !== "Bought") {
        if (EXTRAS.every((each) => !roomFor(state, each) || state.credits < copyPrice(each, copiesOwned(state, each)))) break;
      }
    }
  }
  state.houseHp = state.houseMax;
  const order = ["lance", "firework", "zap", "spud", "nailGun", "pellet"];
  state.gunId = order.find((gun) => state.ownedGuns.includes(gun));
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

function aim(state, rand, spread) {
  const living = state.bugs.filter((bug) => bug.alive && !bug.dug && !bug.faded && bug.y > 0);
  if (!living.length) return;
  const bridge = state.bridges.find((item) => item.hp > 0);
  if (bridge && !living.some((bug) => bug.y > 200)) {
    state.aimX = bridge.x;
    state.aimY = 120;
    return;
  }
  const score = (bug) => bug.y + (bug.ironback ? 160 : 0) + (BUGS[bug.kind].flying ? 40 : 0) + (BUGS[bug.kind].heal ? 80 : 0);
  const target = living.reduce((best, bug) => (score(bug) > score(best) ? bug : best));
  state.aimX = target.x + (rand() - 0.5) * spread;
  state.aimY = target.y + (rand() - 0.5) * spread;
}

function play(mode, wave, strategy, trial) {
  const rand = seeded(wave * 1000 + trial * 31 + strategy.length);
  const state = newGame();
  state.mode = mode;
  state.liveYard = mode !== "campaign";
  state.wave = mode === "longNight" ? 31 : wave;
  state.campaignWave = state.wave;
  state.longNightWave = mode === "longNight" ? wave : 1;
  gearUp(state, mode, wave);
  startWave(state);
  state.nextId = 1 + trial * 7;
  const plan = getWavePlan(state);
  const shooter = STRATEGIES[strategy];
  const restore = jitterPlan(plan, rand);
  for (let i = 0; i < 60 * 600 && state.phase === "play"; i++) {
    if (shooter && i % shooter.look === 0) aim(state, rand, shooter.spread);
    tick(state, 1 / 60, Boolean(shooter?.holds(i)));
  }
  restore();
  return { won: state.phase !== "play" && state.houseHp > 0, stalled: state.phase === "play", house: Math.max(0, state.houseHp) / state.houseMax };
}

const results = {};
const pct = (value) => `${Math.round(value * 100)}%`;
for (const bandName of BAND_LIST) {
  const band = BANDS[bandName];
  const rows = [];
  for (const wave of band.waves.filter((n) => !ONLY || ONLY.has(n))) {
    const row = { wave };
    for (const strategy of Object.keys(STRATEGIES)) {
      const runs = Array.from({ length: TRIALS }, (_, trial) => play(band.mode, wave, strategy, trial));
      row[strategy] = runs.filter((run) => run.won).length / TRIALS;
      row[`${strategy}Stalled`] = runs.filter((run) => run.stalled).length;
      row[`${strategy}House`] = runs.reduce((sum, run) => sum + run.house, 0) / TRIALS;
    }
    rows.push(row);
    const show = (key) => `${key} ${pct(row[key]).padStart(4)} (house ${pct(row[`${key}House`]).padStart(4)})`;
    console.log(`${band.label.padEnd(16)} wave ${String(wave).padStart(3)} | ${Object.keys(STRATEGIES).map(show).join(" | ")}${row.activeStalled ? " stalled" : ""}`);
  }
  results[bandName] = rows;
}
if (results.late) results.wall = results.late.filter((row) => row.wave >= 35 && row.wave <= 39);

const average = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0) / Math.max(1, rows.length);
const minimum = (rows, key) => Math.min(...rows.map((row) => row[key]));
const summary = {};
console.log(`\nband averages, ${TRIALS} trials per wave per strategy (lowest wave in brackets)`);
console.log("| Band | Idle | Casual | Active |");
console.log("| --- | --- | --- | --- |");
for (const [bandName, rows] of Object.entries(results)) {
  summary[bandName] = Object.fromEntries(Object.keys(STRATEGIES).map((key) => [key, average(rows, key)]));
  const cells = Object.keys(STRATEGIES).map((key) => `${pct(average(rows, key))} (${pct(minimum(rows, key))})`);
  console.log(`| ${BANDS[bandName].label} | ${cells.join(" | ")} |`);
}
if (args.json) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(args.json, JSON.stringify({ trials: TRIALS, results, summary }, null, 2));
}

if (!("report" in args)) {
  const failures = [];
  for (const [bandName, rows] of Object.entries(results)) {
    for (const row of rows) {
      if (row.activeStalled || row.casualStalled || row.idleStalled) failures.push(`${bandName} wave ${row.wave}: a run never finished`);
      if (row.active < 0.5) failures.push(`${bandName} wave ${row.wave}: active players only win ${pct(row.active)}`);
    }
  }
  const s = summary;
  const house = (band, key) => average(results[band], `${key}House`);
  if (s.early && s.early.idle > 0.6) failures.push(`waves 1-15: idle players win ${pct(s.early.idle)}`);
  if (s.mid && s.mid.idle > 0.1) failures.push(`waves 16-30: idle players win ${pct(s.mid.idle)}`);
  if (s.early && s.early.active < 0.9) failures.push(`waves 1-15: active players only win ${pct(s.early.active)}`);
  for (const band of ["mid", "late", "yearTwo"]) {
    if (s[band] && s[band].active < 0.8) failures.push(`${band}: active players only win ${pct(s[band].active)}`);
  }
  // Casual aim should be losing more as the campaign goes on.
  if (s.mid && s.mid.casual > 0.92) failures.push(`waves 16-30: too easy, casual wins ${pct(s.mid.casual)}`);
  if (s.late && s.late.casual > 0.6) failures.push(`waves 31-50: too easy, casual wins ${pct(s.late.casual)}`);
  if (s.yearTwo && s.yearTwo.idle > 0.1) failures.push(`Year Two: idle players win ${pct(s.yearTwo.idle)}`);
  if (s.night && s.night.idle > 0.25) failures.push(`Long Night: idle players win ${pct(s.night.idle)}`);
  if (s.wall && average(results.wall, "casual") === 0) failures.push("waves 35-39: casual players never win");
  if (s.wall && s.wall.active < 0.8) failures.push(`waves 35-39: active players only win ${pct(s.wall.active)}`);
  if (s.late && s.yearTwo) {
    if (s.yearTwo.casual > s.late.casual + 0.05) failures.push(`Year Two is easier than the late campaign: casual ${pct(s.yearTwo.casual)} vs ${pct(s.late.casual)}`);
    if (house("yearTwo", "active") > house("late", "active") + 0.05) failures.push("Year Two leaves active players more house than the late campaign");
  }
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log("difficulty ok");
}
