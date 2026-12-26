// Autumn (campaign waves 101-150) and the Summer Shed sink: the Hail Cannon and Summer Villa unlock from Summer
// trophies, Tier III and Mk III need Autumn plus the Gourd Golem's blueprint, and wave 150 reaches Winter.
import { BUGS, GUNS, PRICES } from "../src/data.ts";
import { buy, evolveLock, gunPower, newGame, startWave, tick } from "../src/game.ts";
import { CAMPAIGN_LAST, chapterTitle, getWavePlan, modeLabel, waveCapLabel } from "../src/modes.ts";
import { AUTUMN_FIRST, AUTUMN_LAST, AUTUMN_YARDS, autumnPlan } from "../src/autumn.ts";
import { seasonReached } from "../src/seasons.ts";
import { GUN_MARK_POWERS, TIER_POWER, evolvePrice, gunMark, gunMarkPrice, gunName, lineName, lineTier } from "../src/tiers.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

// Plans.
const seen = new Set();
AUTUMN_YARDS.forEach((yard, y) => {
  for (let c = 1; c <= 10; c++) {
    const wave = AUTUMN_FIRST + y * 10 + c - 1;
    const plan = autumnPlan(wave);
    plan.forEach((spawn) => seen.add(spawn.kind));
    check(plan.length > 60 && plan.some((spawn) => spawn.swarm), `wave ${wave}: a full plan with a rush`, plan.length);
    if (c <= yard.intros.length) check(plan.filter((spawn) => spawn.kind === yard.intros[c - 1]).length >= 3, `wave ${wave}: introduces the ${BUGS[yard.intros[c - 1]].name}`);
    if (c === 5) check(plan.some((spawn) => spawn.kind === yard.elite), `wave ${wave}: ${BUGS[yard.elite].name} elite`);
    if (c === 10) check(plan.some((spawn) => spawn.kind === yard.boss), `wave ${wave}: ${BUGS[yard.boss].name} boss`);
  }
});
const autumnKinds = AUTUMN_YARDS.flatMap((yard) => [...yard.intros, yard.elite, yard.boss]);
check(autumnKinds.length === 22 && autumnKinds.every((kind) => seen.has(kind)), "all 22 Autumn bugs turn up", autumnKinds.filter((kind) => !seen.has(kind)));
check(CAMPAIGN_LAST === AUTUMN_LAST && getWavePlan({ mode: "campaign", wave: 123, longNightWave: 1, rng: 1 }) === autumnPlan(123), "campaign wave 123 is Autumn's");
check(chapterTitle(123, "campaign") === "Autumn · Cider Mill" && modeLabel("campaign", 123) === "Autumn", "Autumn labels", chapterTitle(123, "campaign"));
check(waveCapLabel({ mode: "campaign", wave: 123, longNightWave: 1, longNightBest: 0 }) === "123/150", "Autumn counts to 150");

// The Summer sink: Hail Cannon from the Sand Queen, Summer Villa from the Thunder Cicada.
function yard(trophies, season) {
  const state = newGame();
  state.credits = 10_000_000;
  state.stars = Array(100).fill(3);
  state.trophies = trophies;
  state.season = season;
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "fence", "nail", "nail", "thumper"]) buy(state, item);
  return state;
}
{
  const early = yard(["queen", "pinch", "granny", "rumble", "lantern"], 2);
  check(buy(early, "hail") === "Locked" && buy(early, "villa") !== "Bought", "Hail Cannon and Summer Villa wait for Summer trophies");
  const summer = yard(["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada"], 2);
  let credits = summer.credits;
  check(buy(summer, "hail") === "Bought" && credits - summer.credits === GUNS.hail.price && summer.gunId === "hail", "Hail Cannon bought", GUNS.hail.price);
  check(gunPower(summer, "hail").damage > 0 && GUNS.hail.spread && GUNS.hail.slow, "Hail Cannon fans and chills");
  credits = summer.credits;
  check(buy(summer, "villa") === "Bought" && credits - summer.credits === PRICES.villa && summer.houseTier === 9 && summer.houseMax === 560, "Summer Villa: house tier 9, 560 health", summer.houseTier);
}

// Tier III: Autumn and the Gourd Golem's blueprint.
{
  const state = yard(["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada"], 2);
  buy(state, "evolve:nail");
  check(lineTier(state, "nail") === 2 && /Autumn/.test(evolveLock(state, "nail")), "Tier III waits for Autumn", evolveLock(state, "nail"));
  state.season = 3;
  check(/Gourd Golem/.test(evolveLock(state, "nail")), "…then for the Gourd Golem's blueprint", evolveLock(state, "nail"));
  state.trophies.push("gourdGolem");
  const price = evolvePrice("nail", 2, 2);
  const credits = state.credits;
  check(buy(state, "evolve:nail") === "Bought" && credits - state.credits === price && lineTier(state, "nail") === 3 && lineName(state, "nail") === "Bolt Cannon", "Bolt Cannon: Tier III for 6.25x per copy", price);
  check(price === Math.round((PRICES.nail * 6.25 * 2) / 50) * 50 && TIER_POWER[2] === 2.5, "Tier III prices and power");
  check(buy(state, "evolve:nail") !== "Bought", "no Tier IV yet");
}

// Mk III guns: the same gates as Tier III, after Mk II and level 12.
{
  const state = yard(["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada"], 2);
  state.ownedGuns.push("lance");
  state.gunLevels.lance = 12;
  check(buy(state, "mark:lance") === "Bought" && gunMark(state, "lance") === 2, "Prism Lance (Mk II) in Summer");
  check(/Autumn/.test(buy(state, "mark:lance")), "Mk III waits for Autumn");
  state.season = 3;
  check(/Gourd Golem/.test(buy(state, "mark:lance")), "…then for the Gourd Golem's blueprint");
  state.trophies.push("gourdGolem");
  const before = gunPower(state, "lance").damage;
  const credits = state.credits;
  check(buy(state, "mark:lance") === "Bought" && credits - state.credits === gunMarkPrice("lance", 3) && gunName(state, "lance") === "Starlance", "Starlance: Mk III", gunMarkPrice("lance", 3));
  check(Math.abs(gunPower(state, "lance").damage / before - GUN_MARK_POWERS[2] / GUN_MARK_POWERS[1]) < 1e-9, "Mk III hits 1.8x Mk I");
  check(buy(state, "mark:lance") !== "Bought" && gunMark(state, "lance") === 3, "no Mk IV yet");
}

// Killing an Autumn boss leaves its trophy (the blueprint).
{
  const state = newGame();
  state.wave = 110;
  startWave(state);
  const plan = getWavePlan(state);
  state.spawned = plan.findIndex((spawn) => spawn.kind === "gourdGolem");
  for (let i = 0; i < 60 && !state.bugs.some((bug) => bug.kind === "gourdGolem"); i++) tick(state, 1 / 60, false);
  const golem = state.bugs.find((bug) => bug.kind === "gourdGolem");
  check(Boolean(golem), "the Gourd Golem spawns");
  if (golem) {
    golem.hp = 1;
    for (let i = 0; i < 60 * 30 && golem.alive; i++) {
      state.aimX = golem.x;
      state.aimY = golem.y;
      tick(state, 1 / 60);
    }
    check(state.trophies.includes("gourdGolem"), "the Gourd Golem's trophy is its blueprint", state.trophies);
  }
}

// Season flow: wave 100 into Autumn, wave 150 reaches Winter.
function hold(state) {
  startWave(state);
  state.spawned = getWavePlan(state).length;
  state.bugs = [];
  state.drops = [];
  tick(state, 1 / 60);
}
{
  const state = newGame();
  state.stars = Array(99).fill(3);
  state.wave = 100;
  hold(state);
  check(state.phase === "won" && seasonReached(state) === 3, "wave 100 reaches Autumn", state.season);
  state.wave = 101;
  hold(state);
  check(state.phase === "result" && state.mode === "campaign" && state.stars[100] > 0, "wave 101 is a campaign wave");
  state.stars = Array(149).fill(3);
  state.wave = 150;
  hold(state);
  check(state.phase === "won" && seasonReached(state) === 4, "wave 150 reaches Winter", state.season);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`autumn OK: waves ${AUTUMN_FIRST}-${AUTUMN_LAST}, 22 bugs, Tier III and Mk III behind the Gourd Golem blueprint, Hail Cannon and Summer Villa`);
