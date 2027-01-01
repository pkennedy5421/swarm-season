// Winter (campaign waves 151-200): the Winter Lodge and Drone Controller go on sale as Winter opens, Tier IV and Mk IV
// need Winter plus the Yeti Weevil's blueprint, and wave 200 brings Winter's bosses back before The Hive Mother.
import { BUGS, ECONOMY, GUNS, PRICES } from "../src/data.ts";
import { buy, chainHit, enterLongNight, enterRematch, evolveLock, gunPower, newGame, resumeCampaign, startWave, tick } from "../src/game.ts";
import { CAMPAIGN_LAST, chapterTitle, getWavePlan, modeLabel, threatScale, waveCapLabel } from "../src/modes.ts";
import { FINALE_GAUNTLET, FINALE_GAUNTLET_HP, FINALE_MOTHER_AT, WINTER_FIRST, WINTER_LAST, WINTER_YARDS, winterPlan } from "../src/winter.ts";
import { SEASONS, seasonReached } from "../src/seasons.ts";
import { GUN_MARK_POWERS, TIER_POWER, evolvePrice, gunMark, gunMarkPrice, gunName, lineName, lineTier } from "../src/tiers.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

// Plans.
const seen = new Set();
WINTER_YARDS.forEach((yard, y) => {
  for (let c = 1; c <= 10; c++) {
    const wave = WINTER_FIRST + y * 10 + c - 1;
    const plan = winterPlan(wave);
    plan.forEach((spawn) => seen.add(spawn.kind));
    check(plan.length > 60 && plan.some((spawn) => spawn.swarm), `wave ${wave}: a full plan with a rush`, plan.length);
    check(plan.every((spawn, i) => i === 0 || plan[i - 1].at <= spawn.at), `wave ${wave}: spawns in order`);
    if (c <= yard.intros.length) check(plan.filter((spawn) => spawn.kind === yard.intros[c - 1]).length >= 3, `wave ${wave}: introduces the ${BUGS[yard.intros[c - 1]].name}`);
    if (c === 5) check(plan.some((spawn) => spawn.kind === yard.elite), `wave ${wave}: ${BUGS[yard.elite].name} elite`);
    if (c === 10) check(plan.some((spawn) => spawn.kind === yard.boss), `wave ${wave}: ${BUGS[yard.boss].name} boss`);
  }
});
// No Winter bug turns up before its debut: patterns, packs and carried bugs only use bugs already met.
const debut = new Map();
WINTER_YARDS.forEach((yard, y) => {
  yard.intros.forEach((kind, i) => debut.set(kind, WINTER_FIRST + y * 10 + i));
  debut.set(yard.elite, WINTER_FIRST + y * 10 + 4);
  debut.set(yard.boss, WINTER_FIRST + y * 10 + 9);
});
const early = [];
for (let wave = WINTER_FIRST; wave <= WINTER_LAST; wave++) {
  for (const spawn of winterPlan(wave)) if ((debut.get(spawn.kind) ?? 0) > wave) early.push(`${spawn.kind}@${wave}`);
}
check(early.length === 0, "no Winter bug before its debut", [...new Set(early)].slice(0, 8));
const winterKinds = WINTER_YARDS.flatMap((yard) => [...yard.intros, yard.elite, yard.boss]);
check(winterKinds.length === 22 && winterKinds.every((kind) => seen.has(kind)), "all 22 Winter bugs turn up", winterKinds.filter((kind) => !seen.has(kind)));
check(CAMPAIGN_LAST === WINTER_LAST && WINTER_LAST === 200 && getWavePlan({ mode: "campaign", wave: 177, longNightWave: 1, rng: 1 }) === winterPlan(177), "campaign wave 177 is Winter's, and 200 is the last");
check(chapterTitle(177, "campaign") === "Winter · Greenhouse" && modeLabel("campaign", 177) === "Winter", "Winter labels", chapterTitle(177, "campaign"));
check(waveCapLabel({ mode: "campaign", wave: 177, longNightWave: 1, longNightBest: 0 }) === "177/200", "Winter counts to 200");
check(SEASONS.every((season) => season.playable), "every season is playable");
const skins = (wave) => threatScale({ mode: "campaign", wave, longNightWave: 1 });
check(skins(151) > skins(101) && skins(199) > skins(151) && skins(199) > skins(149), "Winter skins open above Autumn's opening and climb past its close", [skins(101), skins(149), skins(151), skins(199)]);

// The finale: Winter's four bosses at reduced health, then The Hive Mother.
{
  const plan = winterPlan(200);
  const gauntlet = FINALE_GAUNTLET.map(({ kind }) => plan.find((spawn) => spawn.kind === kind && spawn.hpScale === FINALE_GAUNTLET_HP));
  check(gauntlet.every(Boolean), "wave 200 brings back Winter's four bosses at reduced health");
  const mother = plan.find((spawn) => spawn.kind === "hiveMother");
  check(mother && mother.at === FINALE_MOTHER_AT && gauntlet.every((spawn) => spawn && spawn.at < mother.at), "The Hive Mother lands after the gauntlet", mother?.at);
  const state = newGame();
  state.wave = 200;
  startWave(state);
  state.spawned = plan.findIndex((spawn) => spawn.kind === "yetiWeevil");
  state.time = plan[state.spawned].at;
  tick(state, 1 / 60, false);
  const yeti = state.bugs.find((bug) => bug.kind === "yetiWeevil");
  const full = Math.round(BUGS.yetiWeevil.hp * threatScale(state));
  check(yeti && Math.abs(yeti.maxHp - Math.round(full * FINALE_GAUNTLET_HP)) <= 1, "a returning boss has its reduced health", [yeti?.maxHp, full]);
}

// Winter's own buys: on sale as soon as Winter is reached.
function yard(trophies, season) {
  const state = newGame();
  state.credits = 20_000_000;
  state.stars = Array(150).fill(3);
  state.trophies = [...trophies];
  state.season = season;
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa", "fence", "nail", "nail", "thumper"]) buy(state, item);
  return state;
}
const ALL_AUTUMN = ["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada", "matriarch", "ringmaster", "locustKing", "gourdGolem", "scarecrowMantis", "batwing", "headlessStag", "frostWidow"];
{
  const autumn = yard(ALL_AUTUMN, 3);
  check(autumn.houseTier === 9, "the yard has the Summer Villa", autumn.houseTier);
  check(buy(autumn, "drone") === "Locked" && buy(autumn, "lodge") !== "Bought", "Drone Controller and Winter Lodge wait for Winter");
  const winter = yard(ALL_AUTUMN, 4);
  let credits = winter.credits;
  check(buy(winter, "drone") === "Bought" && credits - winter.credits === GUNS.drone.price && winter.gunId === "drone", "Drone Controller bought", GUNS.drone.price);
  check(gunPower(winter, "drone").damage > 0 && GUNS.drone.seek && GUNS.drone.pierce, "Drone Controller darts home and pierce");
  credits = winter.credits;
  check(buy(winter, "lodge") === "Bought" && credits - winter.credits === PRICES.lodge && winter.houseTier === 10 && winter.houseMax === 660, "Winter Lodge: house tier 10, 660 health", winter.houseTier);
}

// Tier IV: Winter and the Yeti Weevil's blueprint.
{
  const state = yard(ALL_AUTUMN, 3);
  buy(state, "evolve:nail");
  buy(state, "evolve:nail");
  check(lineTier(state, "nail") === 3 && /Winter/.test(evolveLock(state, "nail")), "Tier IV waits for Winter", evolveLock(state, "nail"));
  state.season = 4;
  check(/Yeti Weevil/.test(evolveLock(state, "nail")), "…then for the Yeti Weevil's blueprint", evolveLock(state, "nail"));
  state.trophies.push("yetiWeevil");
  const price = evolvePrice("nail", 3, 2);
  const credits = state.credits;
  check(buy(state, "evolve:nail") === "Bought" && credits - state.credits === price && lineTier(state, "nail") === 4 && lineName(state, "nail") === "Rail Spire", "Rail Spire: Tier IV", price);
  check(price === Math.round((PRICES.nail * 18.75 * 2) / 50) * 50 && TIER_POWER[3] === 4, "Tier IV prices and power");
  check(buy(state, "evolve:nail") !== "Bought" && lineTier(state, "nail") === 4, "Tier IV is the top");
}

// Mk IV guns: the same gates as Tier IV.
{
  const state = yard(ALL_AUTUMN, 3);
  state.ownedGuns.push("lance");
  state.gunLevels.lance = 12;
  buy(state, "mark:lance");
  buy(state, "mark:lance");
  check(gunMark(state, "lance") === 3 && /Winter/.test(buy(state, "mark:lance")), "Mk IV waits for Winter");
  state.season = 4;
  check(/Yeti Weevil/.test(buy(state, "mark:lance")), "…then for the Yeti Weevil's blueprint");
  state.trophies.push("yetiWeevil");
  const before = gunPower(state, "lance").damage;
  const credits = state.credits;
  check(buy(state, "mark:lance") === "Bought" && credits - state.credits === gunMarkPrice("lance", 4) && gunName(state, "lance") === "Sunlance", "Sunlance: Mk IV", gunMarkPrice("lance", 4));
  check(Math.abs(gunPower(state, "lance").damage / before - GUN_MARK_POWERS[3] / GUN_MARK_POWERS[2]) < 1e-9, "Mk IV hits 2.4x Mk I");
  check(buy(state, "mark:lance") !== "Bought" && gunMark(state, "lance") === 4, "Mk IV is the top");
}

// The Yeti Weevil leaves its trophy (the blueprint).
{
  const state = newGame();
  state.wave = 160;
  startWave(state);
  const plan = getWavePlan(state);
  state.spawned = plan.findIndex((spawn) => spawn.kind === "yetiWeevil");
  for (let i = 0; i < 60 && !state.bugs.some((bug) => bug.kind === "yetiWeevil"); i++) tick(state, 1 / 60, false);
  const yeti = state.bugs.find((bug) => bug.kind === "yetiWeevil");
  check(Boolean(yeti), "the Yeti Weevil spawns");
  if (yeti) {
    // Wave 160 is fought with the Glow Lance, which hits the aimed boss through its escorts.
    if (!state.ownedGuns.includes("lance")) state.ownedGuns.push("lance");
    state.gunId = "lance";
    state.gunLevels.lance = 12;
    yeti.hp = 1;
    for (let i = 0; i < 60 * 30 && yeti.alive; i++) {
      state.aimX = yeti.x;
      state.aimY = yeti.y;
      tick(state, 1 / 60);
    }
    check(state.trophies.includes("yetiWeevil"), "the Yeti Weevil's trophy is its blueprint", state.trophies);
  }
}

// A yard with no planned spawns left, for placing bugs by hand. A far, tough bonus bug keeps the wave from ending.
function emptyYard(wave) {
  const state = newGame();
  state.wave = wave;
  startWave(state);
  while (!state.bugs.length) tick(state, 1 / 60, false);
  const template = structuredClone(state.bugs[0]);
  state.spawned = getWavePlan(state).length;
  state.bugs = [];
  state.shots = [];
  const place = (kind, x, y, hp, extra = {}) => {
    const bug = { ...structuredClone(template), id: state.nextId++, kind, x, y, hp, maxHp: hp, alive: true, bonus: false, splitGen: 0, ...extra };
    state.bugs.push(bug);
    return bug;
  };
  place("nibbler", 60, 20, 1e9, { bonus: true });
  return { state, place };
}

// A Drone Controller dart spends each pierce on a different bug, whether the first one dies or not.
for (const frontHp of [1000, 1]) {
  const { state, place } = emptyYard(151);
  state.ownedGuns.push("drone");
  state.gunLevels.drone = 1;
  state.gunId = "drone";
  const front = place("nibbler", 195, 560, frontHp);
  const rear = place("nibbler", 195, 480, 1000);
  state.aimX = 195;
  state.aimY = 480;
  state.fireCd = 0;
  tick(state, 1 / 60, true);
  state.fireCd = 999;
  for (let i = 0; i < 90; i++) tick(state, 1 / 60, false);
  const dart = gunPower(state, "drone").damage;
  const frontTook = frontHp - Math.max(0, front.hp);
  const rearTook = 1000 - rear.hp;
  check(frontHp === 1 ? !front.alive : Math.abs(frontTook - dart) < 1e-6, `drone dart hits the front bug once (front ${frontHp} hp)`, { frontTook, dart });
  check(Math.abs(rearTook - dart) < 1e-6, `drone dart goes on to hit the rear bug once (front ${frontHp} hp)`, { rearTook, dart });
}

// A boss escort's offspring (Frost Tick spiderlings, Orchid Bee spore spiderlings) pay nothing, as the escort doesn't.
for (const [wave, kind] of [[190, "frostTick"], [180, "orchidBee"]]) {
  for (const escort of [true, false]) {
    const { state, place } = emptyYard(wave);
    state.bounty = ECONOMY.bountyEvery - 1;
    const pending = () => Object.values(state.pending).reduce((a, b) => a + b, 0);
    const before = { credits: state.credits, pending: pending(), bounty: state.bounty };
    const parents = [place(kind, 150, 300, 50, { bonus: escort, splitGen: escort ? 2 : 0 }), place(kind, 240, 300, 50, { bonus: escort, splitGen: escort ? 2 : 0 })];
    for (const bug of parents) chainHit(state, bug, 1e6, 0, "gun", bug.x, bug.y, true);
    let offspring = 0;
    for (let i = 0; i < 60 * 7; i++) {
      tick(state, 1 / 60, false);
      for (const bug of state.bugs) {
        if (!bug.alive || bug.hp > 1e8) continue;
        offspring += 1;
        chainHit(state, bug, 1e6, 0, "gun", bug.x, bug.y, true);
      }
    }
    const after = { credits: state.credits, pending: pending(), bounty: state.bounty };
    check(offspring > 0, `${kind} parents leave offspring`, offspring);
    if (escort) check(JSON.stringify(after) === JSON.stringify(before), `${kind} escorts and their ${offspring} offspring pay nothing`, { before, after });
    else check(after.pending > before.pending + 2 && after.credits > before.credits, `ordinary ${kind}s and their offspring still pay`, { before, after });
  }
}

// Continuing Winter from Spring Rematch or The Long Night picks up at the first uncleared Winter wave.
for (const from of ["rematch", "longNight"]) {
  const state = newGame();
  state.stars = Array(172).fill(3);
  state.season = 4;
  state.wave = 173;
  state.campaignWave = 173;
  state.phase = "shed";
  if (from === "rematch") enterRematch(state);
  else enterLongNight(state);
  check(state.mode === from, `entered ${from}`, state.mode);
  resumeCampaign(state, 4);
  check(state.mode === "campaign" && state.wave === 173 && state.phase === "play", `Play Winter from ${from} resumes at wave 173`, { mode: state.mode, wave: state.wave, phase: state.phase });
}

// Season flow: wave 150 into Winter, wave 200 ends the campaign.
function hold(state) {
  startWave(state);
  state.spawned = getWavePlan(state).length;
  state.bugs = [];
  state.drops = [];
  tick(state, 1 / 60);
}
{
  const state = newGame();
  state.stars = Array(149).fill(3);
  state.wave = 150;
  hold(state);
  check(state.phase === "won" && seasonReached(state) === 4, "wave 150 reaches Winter", state.season);
  state.wave = 151;
  hold(state);
  check(state.phase === "result" && state.mode === "campaign" && state.stars[150] > 0, "wave 151 is a campaign wave");
  state.stars = Array(199).fill(3);
  state.wave = 200;
  hold(state);
  check(state.phase === "won" && seasonReached(state) === 4 && state.stars[199] > 0, "wave 200 ends the campaign", state.phase);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`winter OK: waves ${WINTER_FIRST}-${WINTER_LAST}, 22 bugs, the finale gauntlet, Tier IV and Mk IV behind the Yeti Weevil blueprint, Winter Lodge and Drone Controller`);
