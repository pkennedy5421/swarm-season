// Win rate per wave band for idle, casual and active players who all spend the same earned Credits.
// Ironbacks are gun-only only on campaign wave 8, so later casual and idle rates sit higher than when the yard could not hurt them.
// npx tsx scripts/sim-difficulty.mjs [--trials=6] [--bands=early,mid,late,rematch,night] [--json=out.json] [--report] [--extras]
// --report prints the numbers without failing on the targets. The targets are for Normal difficulty.
// --difficulty=relaxed|hard plays with that Settings difficulty; use it with --report.
import * as data from "../src/data.ts";
import { buy, copiesOwned, copyPrice, gunLevelOf, newGame, startWave, tick } from "../src/game.ts";
import { roomFor } from "../src/arrange.ts";
import { getWavePlan } from "../src/modes.ts";
import { NIGHT, bugVisible, nightAttack } from "../src/night.ts";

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
  rematch: { label: "Spring Rematch 51-100", mode: "rematch", waves: range(51, 100) },
  summer: { label: "Summer 51-100", mode: "campaign", waves: range(51, 100) },
  autumn: { label: "Autumn 101-150", mode: "campaign", waves: range(101, 150) },
  winter: { label: "Winter 151-200", mode: "campaign", waves: range(151, 200) },
  summerRematch: { label: "Summer Rematch", mode: "rematch", waves: range(101, 150) },
  autumnRematch: { label: "Autumn Rematch", mode: "rematch", waves: range(151, 200) },
  winterRematch: { label: "Winter Rematch", mode: "rematch", waves: range(201, 250) },
  // The weekly boss by its campaign boss wave: each season's five, for a yard whose furthest season cleared is that one.
  weeklySpring: { label: "Weekly, Spring", mode: "weekly", level: 50, waves: range(10, 50, 10) },
  weeklySummer: { label: "Weekly, Summer", mode: "weekly", level: 100, waves: range(60, 100, 10) },
  weeklyAutumn: { label: "Weekly, Autumn", mode: "weekly", level: 150, waves: range(110, 150, 10) },
  weeklyWinter: { label: "Weekly, Winter", mode: "weekly", level: 200, waves: range(160, 200, 10) },
  night: { label: "Long Night 1-30", mode: "longNight", waves: range(2, 30, 2) },
};
const BAND_LIST = (args.bands ?? "early,mid,late,rematch,summer,autumn,winter,summerRematch,autumnRematch,winterRematch,weeklySpring,weeklySummer,weeklyAutumn,weeklyWinter,night").split(",");
// --waves=34,35 keeps only those waves, for quick tuning runs.
const ONLY = args.waves ? new Set(args.waves.split(",").map(Number)) : null;

const STRATEGIES = {
  idle: null,
  casual: { look: 40, spread: 50, holds: (tickIndex) => tickIndex % 120 < 84 },
  active: { look: 15, spread: 14, holds: () => true },
};

/** What a sensible player buys first, then everything else the Shed sells, extra posts, poles, sprinklers and burners included. `gun:N` levels the held gun (the newest bought) to N. */
const SHOPPING = [
  "nailGun", "fence", "spikes", "cabin", "floodLight", "glue", "gun:3", "zap", "snap", "plank", "cottage", "floodLight", "fence2", "gun:5",
  "thumper", "stone", "zapPole", "nail", "farmhouse", "gun:7", "firework", "gun:9", "steel", "lobPot",
  "brick", "fence3", "lance", "gun:12", "nail", "sprinkler", "zapPole", "glowglass", "burnerVent", "beeBox",
  "homestead", "nail", "sprinkler", "burnerVent", "stronghold", "fortress", "burnerVent", "nail", "nail", "nail", "nail", "sprinkler",
  "popPots", "yardLamp", "scarecrow", "saltRing",
  // Tier II and Mk II open in Summer.
  ...["nail", "zapPole", "sprinkler", "burnerVent", "lobPot", "snap", "glue", "beeBox", "yardLamp", "scarecrow", "thumper"].map((line) => `evolve:${line}`), "mark:lance",
  // Summer's own buys, then Tier III and Mk III with the Gourd Golem's blueprint.
  "hail", "villa",
  ...["nail", "zapPole", "sprinkler", "burnerVent", "lobPot", "snap", "glue", "beeBox", "yardLamp", "scarecrow", "thumper"].map((line) => `evolve:${line}`), "mark:lance",
  // Winter's own buys, then Tier IV and Mk IV with the Yeti Weevil's blueprint.
  "lodge", "drone",
  ...["nail", "zapPole", "sprinkler", "burnerVent", "lobPot", "snap", "glue", "beeBox", "yardLamp", "scarecrow", "thumper"].map((line) => `evolve:${line}`), "mark:lance",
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
  // A held night attack pays more on the clear.
  const clear = (ECONOMY.clearBase + ECONOMY.clearPerWave * wave) * (nightAttack({ mode, wave }) ? 1 + NIGHT.clearBonus : 1);
  return Math.floor(total + clear + bounty);
}

/** Everything earned before this wave, with no idle income. Long Night players are mid-campaign (wave 30). */
function earnedBefore(mode, wave, level = 0) {
  let total = 0;
  // A later season's Rematch opens once that season is cleared; the weekly boss once its level's season is.
  if (mode === "weekly" || (mode === "rematch" && wave > 100)) {
    const through = mode === "weekly" ? level : Math.floor((wave - 1) / 50) * 50;
    for (let n = 1; n <= through; n++) total += waveIncome("campaign", n);
    if (mode === "rematch") for (let n = through + 1; n < wave; n++) total += waveIncome("rematch", n);
    return total;
  }
  const campaignTo = mode === "campaign" ? wave : mode === "rematch" ? 51 : 31;
  for (let n = 1; n < campaignTo; n++) total += waveIncome("campaign", n);
  if (mode === "rematch") for (let n = 51; n < wave; n++) total += waveIncome("rematch", n);
  if (mode === "longNight") for (let n = 1; n < wave; n++) total += waveIncome("longNight", n);
  return total;
}

function gearUp(state, mode, wave, level = 0) {
  const later = mode === "weekly" || (mode === "rematch" && wave > 100);
  const cleared = mode === "campaign" ? wave - 1 : mode === "weekly" ? level : mode === "rematch" ? (wave > 100 ? Math.floor((wave - 1) / 50) * 50 : 50) : 30;
  state.stars = Array.from({ length: later ? cleared : Math.max(cleared, mode === "rematch" ? wave - 1 : 0) }, () => 3);
  state.trophies = [["queen", 10], ["pinch", 20], ["granny", 30], ["rumble", 40], ["lantern", 50], ["sandQueen", 60], ["thunderCicada", 70], ["matriarch", 80], ["ringmaster", 90], ["locustKing", 100], ["gourdGolem", 110], ["scarecrowMantis", 120], ["batwing", 130], ["headlessStag", 140], ["frostWidow", 150], ["yetiWeevil", 160], ["pondSkater", 170], ["orchidMantis", 180], ["dustQueen", 190]]
    .filter(([, at]) => cleared >= at)
    .map(([name]) => name);
  // Clearing Spring reaches Summer, which opens Tier II and Mk II. The Rematch band stays at Tier I, as before.
  state.season = mode !== "campaign" && !later ? 1 : cleared >= 150 ? 4 : cleared >= 100 ? 3 : cleared >= 50 ? 2 : 1;
  state.credits = earnedBefore(mode, wave, level);
  for (const item of SHOPPING) {
    const level = item.startsWith("gun:") ? Number(item.slice(4)) : 0;
    if (!level) {
      buy(state, item);
      continue;
    }
    while (gunLevelOf(state) < level) {
      const reached = gunLevelOf(state);
      buy(state, "gun");
      if (gunLevelOf(state) === reached) break;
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

function play(mode, wave, strategy, trial, level = 0) {
  const rand = seeded(wave * 1000 + trial * 31 + strategy.length);
  const state = newGame();
  if (args.difficulty) state.settings.gameplay.difficulty = args.difficulty;
  state.mode = mode;
  state.liveYard = mode !== "campaign";
  state.wave = mode === "longNight" ? 31 : wave;
  state.campaignWave = state.wave;
  state.longNightWave = mode === "longNight" ? wave : 1;
  state.weeklyLevel = level;
  gearUp(state, mode, wave, level);
  startWave(state);
  state.nextId = 1 + trial * 7;
  const plan = getWavePlan(state);
  const shooter = STRATEGIES[strategy];
  const restore = jitterPlan(plan, rand);
  // Weekly Rumblegut can take a little over 10 minutes once the lance only hits it while it is surfaced.
  for (let i = 0; i < 60 * 720 && state.phase === "play"; i++) {
    // Keep the lance crosshair on the chosen bug; other guns still use the strategy's look interval.
    if (shooter && i % (state.gunId === "lance" ? 1 : shooter.look) === 0) aim(state, rand, shooter.spread);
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
      const runs = Array.from({ length: TRIALS }, (_, trial) => play(band.mode, wave, strategy, trial, band.level));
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
  for (const band of ["mid", "late", "rematch", "summer", "autumn", "winter", "summerRematch", "autumnRematch", "winterRematch"]) {
    if (s[band] && s[band].active < 0.8) failures.push(`${band}: active players only win ${pct(s[band].active)}`);
  }
  for (const band of ["summerRematch", "autumnRematch", "winterRematch", "weeklySpring", "weeklySummer", "weeklyAutumn", "weeklyWinter"]) {
    if (s[band] && s[band].idle > 0.1) failures.push(`${band}: idle players win ${pct(s[band].idle)}`);
  }
  // The weekly boss is a fight: sharp aim should usually win it.
  for (const band of ["weeklySpring", "weeklySummer", "weeklyAutumn", "weeklyWinter"]) {
    if (s[band] && s[band].active < 0.7) failures.push(`${band}: active players only win ${pct(s[band].active)}`);
  }
  // Casual aim should be losing more as the campaign goes on. After wave 8 the yard can hurt Ironbacks, so these caps sit above the old gun-only rates.
  if (s.mid && s.mid.casual > 0.96) failures.push(`waves 16-30: too easy, casual wins ${pct(s.mid.casual)}`);
  if (s.late && s.late.casual > 0.78) failures.push(`waves 31-50: too easy, casual wins ${pct(s.late.casual)}`);
  if (s.rematch && s.rematch.idle > 0.1) failures.push(`Spring Rematch: idle players win ${pct(s.rematch.idle)}`);
  if (s.summer && s.summer.idle > 0.1) failures.push(`Summer: idle players win ${pct(s.summer.idle)}`);
  if (s.late && s.summer && s.summer.casual > s.late.casual + 0.05) failures.push(`Summer is easier than late Spring: casual ${pct(s.summer.casual)} vs ${pct(s.late.casual)}`);
  if (s.autumn && s.autumn.idle > 0.1) failures.push(`Autumn: idle players win ${pct(s.autumn.idle)}`);
  if (s.summer && s.autumn && s.autumn.casual > s.summer.casual + 0.05) failures.push(`Autumn is easier than Summer: casual ${pct(s.autumn.casual)} vs ${pct(s.summer.casual)}`);
  if (s.winter && s.winter.idle > 0.1) failures.push(`Winter: idle players win ${pct(s.winter.idle)}`);
  if (s.autumn && s.winter && s.winter.casual > s.autumn.casual + 0.05) failures.push(`Winter is easier than Autumn: casual ${pct(s.winter.casual)} vs ${pct(s.autumn.casual)}`);
  if (s.night && s.night.idle > 0.45) failures.push(`Long Night: idle players win ${pct(s.night.idle)}`);
  if (s.wall && average(results.wall, "casual") === 0) failures.push("waves 35-39: casual players never win");
  if (s.wall && s.wall.active < 0.8) failures.push(`waves 35-39: active players only win ${pct(s.wall.active)}`);
  if (s.late && s.rematch) {
    if (s.rematch.casual > s.late.casual + 0.12) failures.push(`Spring Rematch is easier than the late campaign: casual ${pct(s.rematch.casual)} vs ${pct(s.late.casual)}`);
    if (house("rematch", "active") > house("late", "active") + 0.05) failures.push("Spring Rematch leaves active players more house than the late campaign");
  }
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log("difficulty ok");
}
