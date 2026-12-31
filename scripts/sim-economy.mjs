// Plays the campaign, Spring (waves 1-50) then Summer (51-100), in order like a player would: shop, fight, repair after a loss, retry, and earn in The Long Night
// after a few losses in a row. Reports Credits and time per wave against the pacing targets in the progression plan.
// npx tsx scripts/sim-economy.mjs [--aims=active,casual] [--json=out.json] [--report]
// --report prints the numbers without failing on the targets. Time is sim seconds plus SHED_SECONDS per attempt, so a
// bot's pace: real players take about 2-3 times as long.
import { BUGS, ELEMENTS, ECONOMY, GUNS, MAX_GUN_LEVEL, PRICES } from "../src/data.ts";
import { buy, copyPrice, enterLongNight, gunLevelOf, leaveLongNight, longNightUnlocked, newGame, repairCost, startWave, tick } from "../src/game.ts";
import { getWavePlan } from "../src/modes.ts";
import { bugVisible } from "../src/night.ts";
/** The standard build the catalogue counts; copies past these are unlimited and cost more. */
const MAX_COPIES = { nail: 8, zapPole: 3, sprinkler: 3, burnerVent: 3 };
import { LINE_IDS, evolvePrice, gunMarkPrice } from "../src/tiers.ts";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const AIMS = (args.aims ?? "active,casual").split(",");
const LAST_WAVE = 200;
const SHED_SECONDS = 20;
const MAX_ATTEMPTS = 400;
/** After this many losses in a row on one wave, the player goes to earn in The Long Night. */
const STUCK_AFTER = 3;

/** Same aims as sim-difficulty. */
const STRATEGIES = {
  active: { look: 15, spread: 14, holds: () => true },
  casual: { look: 40, spread: 50, holds: (tickIndex) => tickIndex % 120 < 84 },
};

/** sim-difficulty's shopping order, then the guns it leaves out. `gun:N` levels the held gun to N. */
const SHOPPING = [
  "nailGun", "fence", "spikes", "cabin", "floodLight", "glue", "gun:3", "zap", "snap", "plank", "cottage", "floodLight", "fence2", "gun:5",
  "thumper", "stone", "zapPole", "nail", "farmhouse", "gun:7", "firework", "gun:9", "steel", "lobPot",
  "brick", "fence3", "lance", "gun:12", "nail", "sprinkler", "zapPole", "glowglass", "burnerVent", "beeBox",
  "homestead", "nail", "sprinkler", "burnerVent", "stronghold", "fortress", "burnerVent", "nail", "nail", "nail", "nail", "sprinkler",
  "popPots", "yardLamp", "scarecrow", "saltRing",
  "salt", "soaker", "spud", "torch",
  // Tier II and Mk II open with the Lantern Moth Trophy, so in Spring Rematch.
  ...LINE_IDS.map((line) => `evolve:${line}`), "mark:lance",
  // Summer's own buys, then Tier III and Mk III once the Gourd Golem's blueprint is in.
  "hail", "villa", ...LINE_IDS.map((line) => `evolve:${line}`), "mark:lance",
  // Winter's own buys, on sale from wave 151, then Tier IV and Mk IV once the Yeti Weevil's blueprint is in.
  "lodge", "drone", ...LINE_IDS.map((line) => `evolve:${line}`), "mark:lance",
];
/** Tier II and Mk II buys, which open with the Lantern Moth Trophy. */
const TIERED = (entry) => entry.startsWith("evolve:") || entry.startsWith("mark:");
/** The Hail Cannon is bought, but the Glow Lance stays the held gun. */
const BEST_GUN = ["lance", "firework", "zap", "torch", "spud", "nailGun", "soaker", "salt", "pellet"];
const HOUSES = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa", "lodge"];
const ONE_OFFS = ["fence", "fence2", "fence3", "plank", "stone", "steel", "glowglass", "glue", "spikes", "snap", "popPots",
  "thumper", "lobPot", "yardLamp", "scarecrow", "beeBox", "saltRing"];

/** Everything the Shed sells once, consumables and repairs aside. Every gun levels on its own. */
function shedCatalogue() {
  const items = [];
  for (const [id, gun] of Object.entries(GUNS)) {
    if (gun.price) items.push({ id, cost: gun.price });
    for (let level = 2; level <= MAX_GUN_LEVEL; level++) items.push({ id: `${id} level ${level}`, cost: PRICES.gunLevel(level) });
  }
  for (const id of [...HOUSES, ...ONE_OFFS]) items.push({ id, cost: PRICES[id] });
  for (const [id, max] of Object.entries(MAX_COPIES)) for (let owned = 0; owned < max; owned++) items.push({ id: `${id} ${owned + 1}`, cost: copyPrice(id, owned) });
  for (const line of LINE_IDS) items.push({ id: `${line} Tier II`, cost: evolvePrice(line, 1, MAX_COPIES[line] ?? 1) });
  for (const line of LINE_IDS) items.push({ id: `${line} Tier III`, cost: evolvePrice(line, 2, MAX_COPIES[line] ?? 1) });
  for (const line of LINE_IDS) items.push({ id: `${line} Tier IV`, cost: evolvePrice(line, 3, MAX_COPIES[line] ?? 1) });
  for (const gun of Object.keys(GUNS)) items.push({ id: `${gun} Mk II`, cost: gunMarkPrice(gun) }, { id: `${gun} Mk III`, cost: gunMarkPrice(gun, 3) }, { id: `${gun} Mk IV`, cost: gunMarkPrice(gun, 4) });
  return items;
}

/** Credits for clearing a wave once with every paying bug killed. */
function staticIncome(wave) {
  const paying = getWavePlan({ mode: "campaign", wave, longNightWave: wave, rng: 1 }).filter((spawn) => !spawn.bonus);
  let drops = 0;
  for (const { kind } of paying) drops += BUGS[kind].element === "queenstone" ? BUGS[kind].queenCredits ?? 1500 : ELEMENTS[BUGS[kind].element].credits;
  return Math.round(drops + ECONOMY.clearBase + ECONOMY.clearPerWave * wave + (paying.length / ECONOMY.bountyEvery) * ECONOMY.bountyPerWave * wave);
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

function levelHeld(state, level) {
  while (gunLevelOf(state) < level) {
    const reached = gunLevelOf(state);
    buy(state, "gun");
    if (gunLevelOf(state) === reached) return;
  }
}

/** What mending a yard that was wrecked to the ground would cost: every fence row, post, the scarecrow and the house. */
function wreckCost(state) {
  const fences = [state.fenceOwned, state.fence2Owned, state.fence3Owned].filter(Boolean).length;
  const pieces = state.nailHps.length + (state.scarecrowOwned ? 1 : 0);
  return 10 * (fences * PRICES.fenceRepair + pieces * PRICES.pieceRepair + PRICES.houseRepair);
}

/**
 * Buys down the list, skipping whatever is locked or too dear, so a cheap later item isn't held up. Levels go to the
 * best gun owned, and a newly bought best gun is brought up to the level the last one had reached. Like a careful
 * player, it keeps enough back to mend a wrecked yard, since a lost wave pays no clear bonus.
 */
function shop(state, bought, wave) {
  const reserve = wreckCost(state);
  const spendable = state.credits - reserve;
  if (spendable <= 0) return;
  state.credits = spendable;
  const equipBest = () => (state.gunId = BEST_GUN.find((gun) => state.ownedGuns.includes(gun)));
  SHOPPING.forEach((entry, index) => {
    equipBest();
    if (bought.has(index)) return;
    const level = entry.startsWith("gun:") ? Number(entry.slice(4)) : 0;
    if (level) {
      levelHeld(state, level);
      if (gunLevelOf(state) < level) return;
    } else if (buy(state, entry) !== "Bought") return;
    bought.set(index, wave);
  });
  equipBest();
  const reached = Math.max(1, ...[...bought.keys()].filter((index) => SHOPPING[index].startsWith("gun:")).map((index) => Number(SHOPPING[index].slice(4))));
  levelHeld(state, bought.size === SHOPPING.length ? MAX_GUN_LEVEL : reached);
  state.credits += reserve;
}

function playthrough(aimName) {
  const shooter = STRATEGIES[aimName];
  const rand = seeded(7);
  const state = newGame();
  const bought = new Map();
  const rows = [];
  const nights = [];
  let wave = 1;
  let earned = 0;
  let seconds = 0;
  let lostInRow = 0;
  const mend = () => {
    if (state.houseHp <= 0 && state.credits < repairCost(state)) buy(state, "patch");
    else if (repairCost(state) > 0) buy(state, "repair");
  };
  const fight = () => {
    const before = state.credits;
    startWave(state);
    for (let i = 0; i < 60 * 600 && state.phase === "play"; i++) {
      // Keep the lance crosshair on the chosen bug; other guns still use the strategy's look interval.
      if (i % (state.gunId === "lance" ? 1 : shooter.look) === 0) aim(state, rand, shooter.spread);
      tick(state, 1 / 60, shooter.holds(i));
    }
    const gained = state.credits - before;
    earned += gained;
    seconds += state.time + SHED_SECONDS;
    return { won: state.phase !== "play" && state.houseHp > 0, gained, time: state.time };
  };
  while (wave <= LAST_WAVE && rows.length + nights.length < MAX_ATTEMPTS) {
    // Stuck on a wave: earn in The Long Night until a night is lost, as a stuck player would.
    if (lostInRow >= STUCK_AFTER && longNightUnlocked(state)) {
      lostInRow = 0;
      state.wave = wave;
      state.campaignWave = wave;
      mend();
      enterLongNight(state);
      for (let night = 0; night < 10 && rows.length + nights.length < MAX_ATTEMPTS; night++) {
        mend();
        const result = fight();
        nights.push({ night: state.longNightWave, ...result });
        if (!result.won) break;
        state.longNightWave += 1;
        state.longNightBest = Math.max(state.longNightBest, state.longNightWave - 1);
      }
      leaveLongNight(state);
    }
    state.wave = wave;
    state.campaignWave = wave;
    mend();
    if (repairCost(state) === 0) shop(state, bought, wave);
    const { won, gained, time } = fight();
    rows.push({ wave, won, gained, seconds: Math.round(time), earned, minutes: seconds / 60, onHand: state.credits });
    lostInRow = won ? 0 : lostInRow + 1;
    if (won) wave += 1;
  }
  const finished = wave > LAST_WAVE;
  const lastBuy = (test) => {
    const wanted = SHOPPING.map((entry, index) => [entry, index]).filter(([entry]) => test(entry));
    return wanted.every(([, index]) => bought.has(index)) ? Math.max(...wanted.map(([, index]) => bought.get(index))) : null;
  };
  const allBought = lastBuy(() => true);
  const campaignBought = lastBuy((entry) => !TIERED(entry));
  return { aim: aimName, rows, nights, finished, allBought, campaignBought, unspent: state.credits, boughtCount: bought.size };
}

const catalogue = shedCatalogue();
const shedTotal = catalogue.reduce((sum, item) => sum + item.cost, 0);
const dearest = catalogue.reduce((best, item) => (item.cost > best.cost ? item : best));
const statics = Array.from({ length: LAST_WAVE }, (_, i) => staticIncome(i + 1));
const band = (from, to) => Math.round(statics.slice(from - 1, to).reduce((sum, value) => sum + value, 0) / (to - from + 1));

console.log(`Shed: everything once ${shedTotal.toLocaleString("en-US")} Credits; dearest ${dearest.id} ${dearest.cost.toLocaleString("en-US")}`);
console.log(`Static Credits per wave: 1-10 ${band(1, 10)} | 11-20 ${band(11, 20)} | 21-30 ${band(21, 30)} | 31-40 ${band(31, 40)} | 41-50 ${band(41, 50)} | 51-75 ${band(51, 75)} | 76-100 ${band(76, 100)}`);

const MILESTONES = [10, 25, 41, 50, 100, 150, 155, 200];
const runs = AIMS.map(playthrough);
const at = (run, wave) => run.rows.filter((row) => row.wave <= wave).at(-1);
for (const run of runs) {
  const losses = run.rows.filter((row) => !row.won);
  const wins = new Map(run.rows.filter((row) => row.won).map((row) => [row.wave, row.gained]));
  const lossShare = losses.filter((row) => wins.has(row.wave)).map((row) => row.gained / Math.max(1, wins.get(row.wave)));
  run.lossShare = lossShare.length ? Math.max(...lossShare) : 0;
  run.losses = losses.length;
  const nightPay = run.nights.reduce((sum, night) => sum + night.gained, 0);
  console.log(`\n${run.aim}: ${run.rows.length} attempts, ${run.losses} losses${run.finished ? "" : ` · stuck at wave ${run.rows.at(-1).wave}`}`);
  if (run.nights.length) console.log(`  when stuck: ${run.nights.length} Long Night nights paid ${nightPay.toLocaleString("en-US")}`);
  for (const wave of MILESTONES) {
    const row = at(run, wave);
    if (row) console.log(`  through wave ${String(wave).padStart(3)}: ${row.minutes.toFixed(1).padStart(6)} min, earned ${row.earned.toLocaleString("en-US").padStart(9)}, on hand ${row.onHand.toLocaleString("en-US")}`);
  }
  console.log(`  whole Shed bought before wave ${run.allBought ?? "never"} (campaign items by ${run.campaignBought ?? "never"}) · unspent at the end ${run.unspent.toLocaleString("en-US")}`);
  if (losses.length) console.log(`  a lost wave paid at most ${Math.round(run.lossShare * 100)}% of a clean clear`);
  const spring = at(run, 50);
  const summer = at(run, 100);
  const autumn = at(run, 150);
  const winter = at(run, 200);
  if (spring && summer && autumn && winter && run.finished) {
    run.summerMinutes = summer.minutes - spring.minutes;
    run.summerPerWave = Math.round((summer.earned - spring.earned) / 50);
    run.autumnMinutes = autumn.minutes - summer.minutes;
    run.autumnPerWave = Math.round((autumn.earned - summer.earned) / 50);
    console.log(`  Summer: ${run.summerMinutes.toFixed(1)} min, ${run.summerPerWave.toLocaleString("en-US")} Credits a wave on average, ${summer.onHand.toLocaleString("en-US")} on hand at wave 100`);
    console.log(`  Autumn: ${run.autumnMinutes.toFixed(1)} min, ${run.autumnPerWave.toLocaleString("en-US")} Credits a wave on average, ${autumn.onHand.toLocaleString("en-US")} on hand at wave 150`);
    run.winterMinutes = winter.minutes - autumn.minutes;
    run.winterEarned = winter.earned - autumn.earned;
    run.winterPerWave = Math.round(run.winterEarned / 50);
    run.onHand155 = at(run, 155).onHand;
    console.log(`  Winter: ${run.winterMinutes.toFixed(1)} min, ${run.winterPerWave.toLocaleString("en-US")} Credits a wave on average, ${run.onHand155.toLocaleString("en-US")} on hand at wave 155`);
  }
}

/** A lost wave keeps its drops and bounty crates but gets no clear bonus. */
function lossPayout() {
  const state = newGame();
  state.wave = 20;
  startWave(state);
  state.pending.chitinium = 10;
  state.houseHp = 0;
  const before = state.credits;
  tick(state, 1 / 60);
  return state.credits - before;
}

if (args.json) {
  const { writeFileSync } = await import("node:fs");
  writeFileSync(args.json, JSON.stringify({ shedTotal, dearest, statics, runs }, null, 1));
}

/**
 * Pacing targets for today's 50 + 50 waves. The campaign shouldn't hand over the whole Shed, and losing must not pay
 * like winning. Later seasons raise the bar; see the progression plan.
 */
const TARGETS = {
  /** Playing straight through, the active bot shouldn't own everything, Tier II and Mk II included, until Spring Rematch is well
   * under way. The casual bot grinds The Long Night when stuck, whose pay grows every night, so it isn't held to this. */
  allBoughtFrom: 60,
  /** Per-gun levels mustn't make the climb a wall. This seed loses 6 times on the old economy too. */
  activeLossesMax: 20,
  /** Nor make it trivial: the bot still needs about an hour of sim time to reach the Lance. */
  minutesToWave41Min: 45,
  /** Summer is about a week for a player at 30-45 minutes a day, 2-3 times the bot's pace. */
  summerMinutesMin: 60,
  /** Summer pays about 25,000 Credits a wave (the ×2.5 Credit pack season). */
  summerPerWave: [15000, 40000],
  /** Autumn is about a week and a half, and pays about 50,000 a wave. */
  autumnMinutesMin: 90,
  autumnPerWave: [30000, 80000],
  /** Winter is about two weeks, and pays about 85,000 a wave. */
  winterMinutesMin: 110,
  winterPerWave: [50000, 130000],
  /** The Winter Lodge and Drone Controller soak up what Autumn left over as soon as Winter opens. */
  onHand155Max: 500000,
  /** Tier IV and Mk IV keep Winter's own income from piling up: at most this share is left at wave 200. */
  winterUnspentShareMax: 0.3,
};

if (!("report" in args)) {
  const failures = [];
  for (const run of runs) {
    if (!run.finished) failures.push(`${run.aim}: stuck at wave ${run.rows.at(-1).wave}`);
  }
  const lostPay = lossPayout();
  if (lostPay !== 10 * ELEMENTS.chitinium.credits) failures.push(`a lost wave with 10 Chitinium pending paid ${lostPay}, not the drops alone`);
  const active = runs.find((run) => run.aim === "active");
  if (active) {
    if (active.losses > TARGETS.activeLossesMax) failures.push(`active: ${active.losses} losses`);
    if (active.allBought != null && active.allBought < TARGETS.allBoughtFrom) failures.push(`active: whole Shed bought before wave ${active.allBought}`);
    if (active.summerMinutes != null && active.summerMinutes < TARGETS.summerMinutesMin) failures.push(`active: Summer took only ${active.summerMinutes.toFixed(1)} min`);
    if (active.summerPerWave != null && (active.summerPerWave < TARGETS.summerPerWave[0] || active.summerPerWave > TARGETS.summerPerWave[1])) failures.push(`active: Summer paid ${active.summerPerWave} a wave`);
    if (active.autumnMinutes != null && active.autumnMinutes < TARGETS.autumnMinutesMin) failures.push(`active: Autumn took only ${active.autumnMinutes.toFixed(1)} min`);
    if (active.autumnPerWave != null && (active.autumnPerWave < TARGETS.autumnPerWave[0] || active.autumnPerWave > TARGETS.autumnPerWave[1])) failures.push(`active: Autumn paid ${active.autumnPerWave} a wave`);
    if (active.winterMinutes != null && active.winterMinutes < TARGETS.winterMinutesMin) failures.push(`active: Winter took only ${active.winterMinutes.toFixed(1)} min`);
    if (active.winterPerWave != null && (active.winterPerWave < TARGETS.winterPerWave[0] || active.winterPerWave > TARGETS.winterPerWave[1])) failures.push(`active: Winter paid ${active.winterPerWave} a wave`);
    if (active.onHand155 != null && active.onHand155 > TARGETS.onHand155Max) failures.push(`active: ${active.onHand155} on hand at wave 155`);
    if (active.winterEarned && active.unspent > active.winterEarned * TARGETS.winterUnspentShareMax) failures.push(`active: ${active.unspent} unspent at wave 200, over ${Math.round(TARGETS.winterUnspentShareMax * 100)}% of Winter's income`);
    const lance = at(active, 41);
    if (lance && lance.minutes < TARGETS.minutesToWave41Min) failures.push(`active: wave 41 after ${lance.minutes.toFixed(1)} min`);
  }
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
  console.log("\neconomy ok");
}
