// Night attacks and the Flood Light: the schedule (one night every 5-7 waves, never a boss wave), what darkness hides
// from turrets and roof guns, where Flood Lights hang and what they light, the night pay, and win rates on every
// night wave in daylight, in the dark, and in the dark with two Flood Lights.
// npx tsx scripts/sim-night.mjs [--trials=4] [--waves=7,13] [--bands=spring,summer,autumn,rematch] [--rules] [--report] [--json=out.json]
import * as data from "../src/data.ts";
import { buy, convertPending, copiesOwned, copyPrice, defenseLock, gunLevelOf, migrateSave, newGame, startWave, tick } from "../src/game.ts";
import { placeCopy, placeKind, placedSpots, slotOf, storeCopy } from "../src/arrange.ts";
import { HOUSE_SLOTS, SLOT_IDS, slotAllows } from "../src/layout.ts";
import { getWavePlan } from "../src/modes.ts";
import { NIGHT, NIGHT_WAVES, bugVisible, floodBeams, nightAttack, nightWaves, revealLine } from "../src/night.ts";
import { sellItem, sellQuote, undoPurchase } from "../src/sell.ts";
import { shedInfo } from "../src/shedInfo.ts";
import { laneCenterX } from "../src/yard.ts";

const { BUGS, ELEMENTS, ECONOMY } = data;
const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const TRIALS = Number(args.trials ?? 4);
const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};
const pct = (value) => `${Math.round(value * 100)}%`;

/* ---------- rules ---------- */

const campaign = nightWaves(1, 200);
check(campaign[0] === NIGHT.first && NIGHT.first >= 6, "the first night attack comes after the Cabin opens", campaign[0]);
campaign.slice(1).forEach((wave, i) => check(wave - campaign[i] >= 5 && wave - campaign[i] <= 7, `night ${wave} comes 5-7 waves after night ${campaign[i]}`));
check(campaign.every((wave) => wave % 10 !== 0), "boss waves stay in daylight", campaign.filter((wave) => wave % 10 === 0));
for (const [from, to, label] of [[1, 50, "Spring"], [51, 100, "Summer"], [101, 150, "Autumn"], [151, 200, "Winter"]]) {
  const count = nightWaves(from, to).length;
  check(count >= 7 && count <= 10, `${label} has 7-10 night attacks`, count);
}
check(!nightAttack({ mode: "longNight", wave: NIGHT.first }), "The Long Night keeps its own rules");
check(nightAttack({ mode: "rematch", wave: campaign.find((wave) => wave > 50) }), "Spring Rematch has night attacks too");

function yard(houseTier = 2) {
  const state = newGame();
  state.credits = 1e9;
  state.stars = Array(150).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
  const houses = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress"].slice(0, houseTier - 1);
  for (const house of houses) check(buy(state, house) === "Bought", `bought ${house}`);
  buy(state, "fence");
  return state;
}

// Locks: the Cabin first, one per house mount, house mounts only.
{
  const hut = newGame();
  hut.credits = 1e6;
  check(defenseLock(hut, "floodLight") === "Needs the Cabin" && buy(hut, "floodLight") !== "Bought", "a Flood Light needs the Cabin");
  const state = yard(2);
  check(buy(state, "floodLight") === "Bought" && slotOf(state, "floodLight:0") === "RL", "the first Flood Light goes up on the house", slotOf(state, "floodLight:0"));
  check(copyPrice("floodLight", 1) > copyPrice("floodLight", 0), "the second Flood Light costs more");
  check(buy(state, "floodLight") === "Bought" && slotOf(state, "floodLight:1") === "RR", "the second takes the other mount", slotOf(state, "floodLight:1"));
  check(buy(state, "floodLight") !== "Bought" && copiesOwned(state, "floodLight") === 2, "only two: one per mount");
  check(SLOT_IDS.every((slot) => !slotAllows(slot, "floodLight")), "a Flood Light never stands in a yard cell");
  check(HOUSE_SLOTS.every((slot) => !slotAllows(slot, "nail")), "nothing else hangs on a house mount");
  check(placeKind(state, "floodLight:0", "RR") === "swap" && placeCopy(state, "floodLight:0", "RR") && slotOf(state, "floodLight:1") === "RL", "Arrange yard swaps the two lights");
  check(storeCopy(state, "floodLight:0") && placedSpots(state, "floodLight")[0] === null, "a Flood Light can be taken down to the shed");
  check(placeCopy(state, "floodLight:0", "RR"), "and put back on its mount");
  const loaded = migrateSave(JSON.parse(JSON.stringify(state)));
  check(JSON.stringify(loaded.yardLayout) === JSON.stringify(state.yardLayout) && loaded.floodLightOwned, "Flood Lights survive a save");
  check(Boolean(shedInfo(state, "floodLight")?.what.includes("night")), "the Shed card explains the Flood Light");
  state.phase = "shed";
  const quote = sellQuote(state, "floodLight");
  check(quote.ok && sellItem(state, "floodLight") && copiesOwned(state, "floodLight") === 1, "a Flood Light sells", quote);
  const undo = yard(2);
  undo.phase = "shed";
  const paid = undo.credits;
  buy(undo, "floodLight");
  undoPurchase(undo);
  check(copiesOwned(undo, "floodLight") === 0 && !undo.floodLightOwned && undo.credits === paid, "Undo takes a Flood Light back in full");
}

/** A Nail Post on the top row fires at a bug held far out in the yard, or doesn't. */
function postFires(state, x, y, wave, age = 0) {
  state.wave = wave;
  startWave(state);
  state.time = 999;
  state.spawned = Number.MAX_SAFE_INTEGER;
  state.bugs = [{ ...structuredClone(TEMPLATE), id: 1, x, y, hp: 1e6, maxHp: 1e6, alive: true, bonus: true, ironback: false, spawnAt: state.time - age }];
  for (let i = 0; i < 60; i++) {
    state.bugs[0].x = x;
    state.bugs[0].y = y;
    tick(state, 1 / 60, false);
  }
  return state.bugs[0].hp < 1e6;
}
const TEMPLATE = (() => {
  const state = yard(2);
  startWave(state);
  for (let i = 0; i < 600 && !state.bugs.length; i++) tick(state, 1 / 60, false);
  return structuredClone(state.bugs[0]);
})();
{
  const night = campaign[1];
  const day = night + 1;
  const state = yard(2);
  buy(state, "nail");
  check(placeCopy(state, "nail:0", "L2-1"), "Nail Post on the top row");
  const farX = laneCenterX() - 120;
  check(postFires(state, farX, 220, day), "by day a Nail Post shoots a bug far out");
  check(!postFires(state, farX, 220, night), "at night it can't see that bug", revealLine(state));
  check(postFires(state, farX, revealLine(state) + 10, night), "at night it shoots bugs that reach the front fence");
  check(postFires(state, farX, 220, night, NIGHT.adjust + 1), "a bug that lingers in the dark shows after a while, so a stand-off can't stall the wave");
  buy(state, "floodLight");
  check(floodBeams(state).length === 1 && floodBeams(state)[0].side === -1, "the left Flood Light lights the left side");
  check(postFires(state, farX, 220, night), "with a Flood Light on that side it shoots the far bug again");
  check(!postFires(state, laneCenterX() + 140, 220, night), "the far right stays dark with one light");
  buy(state, "floodLight");
  check(postFires(state, laneCenterX() + 140, 220, night), "a second Flood Light lights the right side");
  check(!postFires(state, farX, NIGHT.floodTop - 40, night), "the far edge of the yard stays dark even with both lights");
  state.wave = night;
  check(bugVisible(state, { x: farX, y: 220, spawnAt: state.time }) && !bugVisible(state, { x: farX, y: NIGHT.floodTop - 40, spawnAt: state.time }), "bugVisible follows the beams");
}
{
  const night = campaign[1];
  const state = yard(2);
  for (const wave of [night - 1, night]) {
    state.wave = wave;
    startWave(state);
    const before = state.credits;
    const gained = convertPending(state, true);
    const clear = ECONOMY.clearBase + ECONOMY.clearPerWave * wave;
    const expected = wave === night ? Math.round(clear * (1 + NIGHT.clearBonus)) : clear;
    check(gained === expected && state.credits === before + gained, `wave ${wave} clear pay${wave === night ? " has the night bonus" : ""}`, { gained, expected });
  }
}

if ("rules" in args) finish();

/* ---------- win rates ---------- */

const BANDS = {
  spring: { label: "Spring night attacks", mode: "campaign", waves: nightWaves(1, 50) },
  summer: { label: "Summer night attacks", mode: "campaign", waves: nightWaves(51, 100) },
  autumn: { label: "Autumn night attacks", mode: "campaign", waves: nightWaves(101, 150) },
  rematch: { label: "Rematch night attacks", mode: "rematch", waves: nightWaves(51, 100) },
};
const BAND_LIST = (args.bands ?? "spring,summer,autumn,rematch").split(",");
const ONLY = args.waves ? new Set(args.waves.split(",").map(Number)) : null;

const STRATEGIES = {
  idle: null,
  casual: { look: 40, spread: 50, holds: (tickIndex) => tickIndex % 120 < 84 },
  active: { look: 15, spread: 14, holds: () => true },
};

/** sim-difficulty's shopping order without Flood Lights. `flood` buys them where sim-difficulty does: after the Cabin and the Cottage. */
const SHOPPING = [
  "nailGun", "fence", "spikes", "cabin", "glue", "gun:3", "zap", "snap", "plank", "cottage", "fence2", "gun:5",
  "thumper", "stone", "zapPole", "nail", "farmhouse", "gun:7", "firework", "gun:9", "steel", "lobPot",
  "brick", "fence3", "lance", "gun:12", "nail", "sprinkler", "zapPole", "glowglass", "burnerVent", "beeBox",
  "homestead", "nail", "sprinkler", "burnerVent", "stronghold", "fortress", "burnerVent", "nail", "nail", "nail", "nail", "sprinkler",
  "popPots", "yardLamp", "scarecrow", "saltRing",
  ...["nail", "zapPole", "sprinkler", "burnerVent", "lobPot", "snap", "glue", "beeBox", "yardLamp", "scarecrow", "thumper"].map((line) => `evolve:${line}`), "mark:lance",
  "hail", "villa",
  ...["nail", "zapPole", "sprinkler", "burnerVent", "lobPot", "snap", "glue", "beeBox", "yardLamp", "scarecrow", "thumper"].map((line) => `evolve:${line}`), "mark:lance",
];
const VARIANTS = {
  day: { night: false, shopping: SHOPPING },
  dark: { night: true, shopping: SHOPPING },
  flood: { night: true, shopping: SHOPPING.flatMap((item) => (item === "cabin" || item === "cottage" ? [item, "floodLight"] : [item])) },
};

const planCache = new Map();
function payingPlan(mode, wave) {
  const key = `${mode}:${wave}`;
  if (!planCache.has(key)) planCache.set(key, getWavePlan({ mode, wave, longNightWave: wave, rng: 1 }).filter((spawn) => !spawn.bonus));
  return planCache.get(key);
}

function waveIncome(mode, wave) {
  const paying = payingPlan(mode, wave);
  let total = 0;
  for (const { kind } of paying) {
    const def = BUGS[kind];
    total += def.element === "queenstone" ? def.queenCredits ?? 1500 : ELEMENTS[def.element].credits;
  }
  const bounty = (paying.length / ECONOMY.bountyEvery) * ECONOMY.bountyPerWave * wave;
  const clear = (ECONOMY.clearBase + ECONOMY.clearPerWave * wave) * (nightAttack({ mode, wave }) ? 1 + NIGHT.clearBonus : 1);
  return Math.floor(total + clear + bounty);
}

function earnedBefore(mode, wave) {
  let total = 0;
  const campaignTo = mode === "campaign" ? wave : 51;
  for (let n = 1; n < campaignTo; n++) total += waveIncome("campaign", n);
  if (mode === "rematch") for (let n = 51; n < wave; n++) total += waveIncome("rematch", n);
  return total;
}

function gearUp(state, mode, wave, shopping) {
  const cleared = mode === "campaign" ? wave - 1 : 50;
  state.stars = Array.from({ length: Math.max(cleared, mode === "rematch" ? wave - 1 : 0) }, () => 3);
  state.trophies = [["queen", 10], ["pinch", 20], ["granny", 30], ["rumble", 40], ["lantern", 50], ["sandQueen", 60], ["thunderCicada", 70], ["matriarch", 80], ["ringmaster", 90], ["locustKing", 100], ["gourdGolem", 110], ["scarecrowMantis", 120], ["batwing", 130], ["headlessStag", 140]]
    .filter(([, at]) => cleared >= at)
    .map(([name]) => name);
  state.season = mode !== "campaign" ? 1 : cleared >= 100 ? 3 : cleared >= 50 ? 2 : 1;
  state.credits = earnedBefore(mode, wave);
  for (const item of shopping) {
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

/** sim-difficulty's aim, but only at bugs the player can see. In the dark it waits at the front fence. */
function aim(state, rand, spread) {
  const living = state.bugs.filter((bug) => bug.alive && !bug.dug && !bug.faded && bug.y > 0 && bugVisible(state, bug));
  if (!living.length) {
    if (nightAttack(state) && state.bugs.some((bug) => bug.alive)) {
      state.aimX = laneCenterX() + (rand() - 0.5) * 160;
      state.aimY = revealLine(state) + 10;
    } else {
      // Rumblegut is hidden while dug. Aim at the warning mark so the lance is on it when it surfaces.
      const mark = state.rumbleMarks[0];
      if (mark && state.gunId === "lance") {
        state.aimX = mark.x;
        state.aimY = mark.y;
      }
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

function play(mode, wave, strategy, trial, variant) {
  const { night, shopping } = VARIANTS[variant];
  if (!night) NIGHT_WAVES.delete(wave);
  try {
    const rand = seeded(wave * 1000 + trial * 31 + strategy.length);
    const state = newGame();
    state.mode = mode;
    state.liveYard = mode !== "campaign";
    state.wave = wave;
    state.campaignWave = wave;
    gearUp(state, mode, wave, shopping);
    startWave(state);
    state.nextId = 1 + trial * 7;
    const plan = getWavePlan(state);
    const shooter = STRATEGIES[strategy];
    const restore = jitterPlan(plan, rand);
    for (let i = 0; i < 60 * 600 && state.phase === "play"; i++) {
      // Keep the lance crosshair on the chosen bug; other guns still use the strategy's look interval.
      if (shooter && i % (state.gunId === "lance" ? 1 : shooter.look) === 0) aim(state, rand, shooter.spread);
      tick(state, 1 / 60, Boolean(shooter?.holds(i)));
    }
    restore();
    return { won: state.phase !== "play" && state.houseHp > 0, house: Math.max(0, state.houseHp) / state.houseMax, lights: copiesOwned(state, "floodLight") };
  } finally {
    NIGHT_WAVES.add(wave);
  }
}

const results = {};
for (const bandName of BAND_LIST) {
  const band = BANDS[bandName];
  const rows = [];
  for (const wave of band.waves.filter((n) => !ONLY || ONLY.has(n))) {
    const row = { wave };
    for (const variant of Object.keys(VARIANTS)) {
      for (const strategy of Object.keys(STRATEGIES)) {
        const runs = Array.from({ length: TRIALS }, (_, trial) => play(band.mode, wave, strategy, trial, variant));
        row[`${variant}.${strategy}`] = runs.filter((run) => run.won).length / TRIALS;
        if (variant === "flood") row.lights = runs[0].lights;
      }
    }
    rows.push(row);
    const cell = (variant) => Object.keys(STRATEGIES).map((s) => pct(row[`${variant}.${s}`]).padStart(4)).join(" ");
    const shown = band.mode === "rematch" ? wave - 50 : wave;
    console.log(`${band.label.padEnd(22)} wave ${String(shown).padStart(3)} | day ${cell("day")} | dark ${cell("dark")} | dark+${row.lights} lights ${cell("flood")}`);
  }
  results[bandName] = rows;
}

const average = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0) / Math.max(1, rows.length);
console.log(`\nnight attack win rates, ${TRIALS} trials per wave (idle / casual / active)`);
console.log("| Band | Waves | Daylight | Dark, no Flood Light | Dark, two Flood Lights |");
console.log("| --- | --- | --- | --- | --- |");
const summary = {};
for (const [bandName, rows] of Object.entries(results)) {
  if (!rows.length) continue;
  summary[bandName] = Object.fromEntries(Object.keys(VARIANTS).flatMap((variant) => Object.keys(STRATEGIES).map((s) => [`${variant}.${s}`, average(rows, `${variant}.${s}`)])));
  const cells = Object.keys(VARIANTS).map((variant) => Object.keys(STRATEGIES).map((s) => pct(summary[bandName][`${variant}.${s}`])).join(" / "));
  const waves = rows.map((row) => (BANDS[bandName].mode === "rematch" ? row.wave - 50 : row.wave)).join(", ");
  console.log(`| ${BANDS[bandName].label} | ${waves} | ${cells.join(" | ")} |`);
}
if (args.json) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(args.json, JSON.stringify({ trials: TRIALS, results, summary }, null, 2));
}

if (!("report" in args)) {
  for (const [bandName, rows] of Object.entries(results)) {
    for (const row of rows) {
      if (row["flood.active"] < 0.5) failures.push(`${bandName} night ${row.wave}: active players with Flood Lights only win ${pct(row["flood.active"])}`);
    }
    const s = summary[bandName];
    if (!s) continue;
    // The dark has to matter, the Flood Light has to answer it, and a lit night stays near its daylight difficulty.
    if (s["dark.casual"] > s["day.casual"] + 0.05) failures.push(`${bandName}: the dark doesn't make nights harder (casual ${pct(s["dark.casual"])} vs ${pct(s["day.casual"])} by day)`);
    if (s["flood.casual"] + 0.05 < s["dark.casual"]) failures.push(`${bandName}: Flood Lights don't help (casual ${pct(s["flood.casual"])} vs ${pct(s["dark.casual"])})`);
    if (s["flood.active"] < s["day.active"] - 0.15) failures.push(`${bandName}: lit nights are much harder than days for active players (${pct(s["flood.active"])} vs ${pct(s["day.active"])})`);
    if (s["flood.idle"] > 0.6) failures.push(`${bandName}: idle players win ${pct(s["flood.idle"])} of lit nights`);
  }
}
finish();

function finish() {
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log("rules" in args ? "night rules ok" : "night ok");
  process.exit(0);
}
