// Endgame: a Rematch for every season, Long Night pools from every season reached, and the weekly boss with its
// 3× pay and blueprint. Saves from before it (v23) load unchanged, and Spring's plans stay as they were.
import fs from "node:fs";
import { BUGS, ECONOMY, PRICES, SAVE_VERSION } from "../src/data.ts";
import {
  buy,
  enterLongNight,
  enterRematch,
  enterWeekly,
  leaveLongNight,
  leaveWeekly,
  lineCopies,
  liveYardActive,
  migrateSave,
  newGame,
  rematchCleared,
  rematchUnlocked,
  startWave,
  tick,
  waveStar,
  weeklyLock,
} from "../src/game.ts";
import {
  LONG_NIGHT_SEASON_NIGHTS,
  REMATCH_LAST,
  SEASON_REMATCH_EASE,
  WEEKLY_BOSS_HP,
  bossOfWave,
  chapterTitle,
  displayWave,
  getWavePlan,
  longNightPool,
  longNightRoster,
  modeLabel,
  rematchFirst,
  rematchLast,
  threatScale,
  waveCapLabel,
} from "../src/modes.ts";
import { SEASONS } from "../src/seasons.ts";
import { SUMMER_YARDS } from "../src/summer.ts";
import { WINTER_YARDS } from "../src/winter.ts";
import { nightAttack } from "../src/night.ts";
import { evolvePrice, gunMarkPrice, lineTier } from "../src/tiers.ts";
import { undoPurchase } from "../src/sell.ts";
import { shedInfo } from "../src/shedInfo.ts";
import { BLUEPRINT_SHARE, WEEKLY_PAY, daysToNextWeek, weekKey, weeklyBeaten, weeklyLevel, weeklyPool, weeklyWave, withBlueprint } from "../src/weekly.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const fnv = (text) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16);
};

/** A yard that has cleared every wave through `through`, with Tier IV open. */
function cleared(through) {
  const state = newGame();
  state.stars = Array.from({ length: through }, () => 3);
  state.season = Math.min(4, 1 + Math.floor(through / 50));
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada", "gourdGolem", "yetiWeevil"];
  state.houseHp = state.houseMax;
  return state;
}

/** Ends the wave in play as a clean win: every spawn out, no bugs or drops left. */
function win(state) {
  state.spawned = getWavePlan(state).length;
  state.bugs = [];
  state.drops = [];
  state.houseHp = state.houseMax;
  tick(state, 1 / 60);
}

function lose(state) {
  state.houseHp = 0;
  tick(state, 1 / 60);
}

// Spring's plans changed on waves 21-50 when the closing rush grew. Spring Rematch and a Spring-only Long Night stay as they were.
{
  const rematch = [];
  for (let w = 51; w <= 100; w++) rematch.push(getWavePlan({ mode: "rematch", wave: w, longNightWave: 1, rng: 1 }));
  const night = [];
  for (let n = 1; n <= 60; n++) for (const rng of [1, 7]) night.push(getWavePlan({ mode: "longNight", wave: 1, longNightWave: n, rng }));
  const campaign = [];
  for (let w = 1; w <= 200; w++) campaign.push(getWavePlan({ mode: "campaign", wave: w, longNightWave: 1, rng: 1 }));
  check(fnv(JSON.stringify(rematch)) === "3209164", "Spring Rematch plans unchanged");
  check(fnv(JSON.stringify(night)) === "816e85db", "Spring-only Long Night plans unchanged");
<<<<<<< HEAD
  // Summer waves 53, 59, 64 and 94 got a lighter late-ramp share after this pin was set.
  check(fnv(JSON.stringify(campaign)) === "e2e86aac", "campaign plans unchanged");
=======
  check(fnv(JSON.stringify(campaign)) === "2fc1c88e", "campaign plans match the Spring closing-rush ramp");
>>>>>>> 98dccc1 (Double the Spring closing rush from wave 21 to wave 41)
  const spring = getWavePlan({ mode: "longNight", wave: 1, longNightWave: 40, rng: 3, season: 1, stars: [] });
  check(JSON.stringify(spring) === JSON.stringify(getWavePlan({ mode: "longNight", wave: 1, longNightWave: 40, rng: 3 })), "a Spring save's Long Night is the same with or without its state");
}

// A Rematch for every season.
for (const season of SEASONS) {
  const first = rematchFirst(season.id);
  const last = rematchLast(season.id);
  check(first === season.last + 1 && last === season.last + 50, `${season.name} Rematch runs as waves ${season.last + 1}-${season.last + 50}`, [first, last]);
  const before = cleared(season.last - 1);
  before.season = season.id;
  check(!rematchUnlocked(before, season.id) || season.id === 1, `${season.name} Rematch waits for ${season.name} to be cleared`);
  const state = cleared(season.last);
  check(rematchUnlocked(state, season.id), `${season.name} Rematch opens once ${season.name} is cleared`);
  enterRematch(state, season.id);
  check(state.mode === "rematch" && state.wave === first && state.liveYard, `${season.name} Rematch starts at its wave 1`, state.wave);
  check(modeLabel(state.mode, state.wave) === `${season.name} Rematch` && waveCapLabel(state) === "1/50" && displayWave(state) === 1, `${season.name} Rematch labels`, [modeLabel(state.mode, state.wave), waveCapLabel(state)]);
  check(chapterTitle(state.wave, state.mode).startsWith(`${season.name} Rematch · `), `${season.name} Rematch chapter title`, chapterTitle(state.wave, state.mode));
  for (let i = 0; i < 50; i++) {
    const wave = first + i;
    const plan = getWavePlan({ mode: "rematch", wave, longNightWave: 1, rng: 1 });
    check(plan.length > 20 && plan.every((spawn, j) => j === 0 || plan[j - 1].at <= spawn.at), `${season.name} Rematch wave ${i + 1}: a full plan in order`, plan.length);
    if ((i + 1) % 10 === 0) check(plan.some((spawn) => spawn.kind === bossOfWave(season.first + i)), `${season.name} Rematch wave ${i + 1}: ${BUGS[bossOfWave(season.first + i)].name}`);
    const campaignWave = { mode: "campaign", wave: season.first + i, longNightWave: 1 };
    if (season.id > 1) check(threatScale({ mode: "rematch", wave, longNightWave: 1 }) >= threatScale(campaignWave) * (SEASON_REMATCH_EASE[wave] ?? 1) * (1 + i * 0.002) - 1e-9, `${season.name} Rematch wave ${i + 1}: the campaign's skins, climbing`);
  }
  // Stars land in the season's own slots and its last wave ends on the won screen.
  state.wave = last;
  startWave(state);
  win(state);
  check(state.rematchStars[last - 51] === 3 && waveStar(state, last) === 3, `${season.name} Rematch keeps its stars at rematchStars[${last - 51}]`);
  check(state.phase === "won" && state.message.startsWith(`${season.name} Rematch wave 50 done`), `${season.name} Rematch's last wave ends on the won screen`, state.message);
  check(rematchCleared(state, season.id) === 1, `${season.name} Rematch counts its own clears`, rematchCleared(state, season.id));
  check(state.stars.length === season.last, `${season.name} Rematch leaves campaign stars alone`, state.stars.length);
}
check(REMATCH_LAST === 250, "Rematches end at wave 250");

// Night attacks keep their schedule in the campaign and every Rematch.
check(nightAttack({ mode: "campaign", wave: 7 }) && nightAttack({ mode: "rematch", wave: 153 }) === nightAttack({ mode: "campaign", wave: 153 }), "night attacks keep their schedule");

// Long Night pools: each reached season's bugs join from its night; elites and bosses only from cleared seasons.
{
  check(LONG_NIGHT_SEASON_NIGHTS.join() === "26,31,36", "later seasons join on nights 26, 31 and 36");
  const spring = new Set(longNightPool(60, 1));
  const winter = new Set(longNightPool(60, 4));
  const summerBugs = SUMMER_YARDS.flatMap((yard) => yard.intros);
  const winterBugs = WINTER_YARDS.flatMap((yard) => yard.intros);
  check(summerBugs.every((kind) => !spring.has(kind)) && winterBugs.every((kind) => !spring.has(kind)), "a Spring save's Long Night keeps to Spring's bugs");
  check(summerBugs.every((kind) => winter.has(kind)) && winterBugs.every((kind) => winter.has(kind)), "a Winter save's Long Night draws from every season");
  check(!longNightPool(25, 4).some((kind) => summerBugs.includes(kind)) && longNightPool(26, 4).some((kind) => summerBugs.includes(kind)), "Summer's bugs join on night 26");
  check(!longNightPool(35, 4).some((kind) => winterBugs.includes(kind)) && longNightPool(36, 4).some((kind) => winterBugs.includes(kind)), "Winter's bugs join on night 36");
  check(longNightRoster(1).bosses.length === 5 && longNightRoster(4).bosses.length === 20 && longNightRoster(4).bosses.includes("yetiWeevil"), "bosses from every cleared season", longNightRoster(4).bosses.length);
  check(!longNightRoster(3).bosses.includes("yetiWeevil") && longNightRoster(3).bosses.includes("gourdGolem"), "a season's bosses wait for it to be cleared");
  const reachedWinter = cleared(150);
  const plansReached = [];
  for (let n = 5; n <= 200; n += 5) plansReached.push(...getWavePlan({ ...reachedWinter, mode: "longNight", longNightWave: n, rng: 1 }));
  check(!plansReached.some((spawn) => spawn.kind === "yetiWeevil" || spawn.kind === "hiveMother" || WINTER_YARDS.some((yard) => yard.elite === spawn.kind)), "Winter reached but not cleared: no Winter elites or bosses");
  check(plansReached.some((spawn) => winterBugs.includes(spawn.kind)), "Winter reached: Winter's bugs join the night");
  const all = cleared(200);
  const bosses = new Set();
  for (let n = 10; n <= 200; n += 10) for (const spawn of getWavePlan({ ...all, mode: "longNight", longNightWave: n, rng: 1 })) if (BUGS[spawn.kind].boss) bosses.add(spawn.kind);
  check(bosses.has("sandQueen") && bosses.has("gourdGolem") && bosses.has("yetiWeevil") && bosses.has("queen"), "every season's bosses come round in the night", [...bosses]);
  // Entering and leaving still hands back to the Rematch being played.
  enterRematch(all, 3);
  const wave = all.wave;
  enterLongNight(all);
  leaveLongNight(all);
  check(all.mode === "rematch" && all.wave === wave, "The Long Night hands back to Autumn Rematch", [all.mode, all.wave]);
}

// The weekly boss.
{
  const monday = Date.UTC(2026, 11, 28, 0, 0, 0);
  check(weekKey(monday) === "2026-W53" && weekKey(monday - 1) === "2026-W52" && weekKey(Date.UTC(2027, 0, 4)) === "2027-W01" && weekKey(Date.UTC(2027, 0, 3, 23, 59)) === "2026-W53", "ISO week keys in UTC", [weekKey(monday), weekKey(monday - 1)]);
  check(daysToNextWeek(monday) === 7 && daysToNextWeek(monday + 6.5 * 86_400_000) === 1, "days to the next Monday");
  const fresh = cleared(49);
  check(weeklyLock(fresh, monday) === "Clear Spring to meet the weekly boss" && !enterWeekly(fresh, monday), "locked until Spring is cleared");
  const spring = cleared(50);
  check(weeklyPool(spring).join() === "10,20,30,40,50", "Spring's five bosses", weeklyPool(spring));
  const all = cleared(200);
  check(weeklyPool(all).join() === "160,170,180,190,200" && weeklyLevel(all) === 200, "the furthest cleared season's bosses, on its skins", weeklyPool(all));
  const picks = Array.from({ length: 5 }, (_, i) => weeklyWave(all, monday + i * 7 * 86_400_000));
  check(new Set(picks).size === 5, "five weeks walk all five bosses", picks);
  check(weeklyWave(all, monday) === weeklyWave(all, monday + 6 * 86_400_000 + 3_600_000), "one boss all week");

  // A win: three normal clears, a blueprint, and the week is done.
  const state = cleared(120);
  state.wave = 121;
  state.campaignWave = 121;
  state.credits = 1000;
  const stars = [...state.stars];
  const now = Date.now();
  check(enterWeekly(state, now), "the weekly boss opens");
  const boss = bossOfWave(state.wave);
  check(state.mode === "weekly" && weeklyPool(state).includes(state.wave) && state.weeklyLevel === 100 && liveYardActive(state), "the week's boss wave, on Summer's closing skins", [state.wave, state.weeklyLevel]);
  check(getWavePlan(state).some((spawn) => spawn.kind === boss), `the plan fields ${BUGS[boss].name}`);
  check(!nightAttack(state), "no night attack in the weekly fight");
  const base = threatScale({ mode: "campaign", wave: Math.max(state.wave, 100), longNightWave: 1 });
  check(Math.abs(threatScale(state) - base * 1.3) < 1e-9, "weekly skins: 1.3× the furthest cleared season's close");
  check(getWavePlan(state).find((spawn) => spawn.kind === boss)?.hpScale === WEEKLY_BOSS_HP[boss], "the weekly boss has its own health share");
  check(Object.keys(WEEKLY_BOSS_HP).length === 20 && [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200].every((wave) => WEEKLY_BOSS_HP[bossOfWave(wave)] > 0), "every boss has a weekly health share");
  check(modeLabel(state.mode, state.wave) === "Weekly Boss" && chapterTitle(state.wave, state.mode) === `Weekly Boss · ${BUGS[boss].name}`, "weekly labels", chapterTitle(state.wave, state.mode));
  lose(state);
  check(state.phase === "result" && state.weeklyBlueprints === 0 && !state.weeklyWon && state.message.includes("held the yard"), "a loss pays drops only, no blueprint", state.message);
  check(weeklyLock(state, now) === null, "a loss can be retried this week");
  startWave(state);
  const before = state.credits;
  win(state);
  const clear = (ECONOMY.clearBase + ECONOMY.clearPerWave * Math.max(state.wave, 100)) * WEEKLY_PAY;
  check(state.credits - before === Math.round(clear), `a win pays ${WEEKLY_PAY}× a normal clear`, [state.credits - before, clear]);
  check(state.weeklyBlueprints === 1 && state.weeklyWon === weekKey(now) && weeklyBeaten(state, now), "a win banks a blueprint and closes the week");
  check(JSON.stringify(state.stars) === JSON.stringify(stars), "the weekly boss leaves campaign stars alone");
  check(weeklyLock(state, now) === "Beaten this week", "one win a week");
  check(weeklyBeaten(state, now - 14 * 86_400_000), "a clock set back doesn't reopen the week");
  check(!weeklyBeaten(state, now + 7 * 86_400_000), "next week's boss opens");
  leaveWeekly(state);
  check(state.mode === "campaign" && state.wave === 121 && state.phase === "shed", "leaving goes back to the campaign wave", [state.mode, state.wave]);
  // From a Rematch, back to it.
  const rem = cleared(200);
  enterRematch(rem, 2);
  rem.wave = 117;
  enterWeekly(rem, now);
  leaveWeekly(rem);
  check(rem.mode === "rematch" && rem.wave === 117, "leaving goes back to the Rematch wave");
  const night = cleared(200);
  enterLongNight(night);
  check(weeklyLock(night, now) === "Leave The Long Night first" && !enterWeekly(night, now), "not from inside The Long Night");

  // The blueprint halves the next Tier or Mk step, once; Undo gives it back.
  state.phase = "shed";
  state.credits = 10_000_000;
  check(buy(state, "cabin") === "Bought" && buy(state, "nail") === "Bought", "a Nail Post to evolve");
  const full = evolvePrice("nail", lineTier(state, "nail"), 1);
  check(withBlueprint(state, full) === Math.round((full * (1 - BLUEPRINT_SHARE)) / 50) * 50, "a blueprint halves the price");
  let credits = state.credits;
  check(buy(state, "evolve:nail") === "Bought" && credits - state.credits === withBlueprint({ weeklyBlueprints: 1 }, full) && state.weeklyBlueprints === 0, "the evolve costs half and spends the blueprint", credits - state.credits);
  undoPurchase(state);
  check(state.credits === credits && state.weeklyBlueprints === 1 && lineTier(state, "nail") === 1, "Undo refunds it and gives the blueprint back");
  check(buy(state, "lance") === "Bought", "a Glow Lance to mark");
  state.gunLevels.lance = 12;
  credits = state.credits;
  const mark = gunMarkPrice("lance", 2);
  check(buy(state, "mark:lance") === "Bought" && credits - state.credits === withBlueprint({ weeklyBlueprints: 1 }, mark) && state.weeklyBlueprints === 0, "a Mk step takes it too");
  credits = state.credits;
  check(buy(state, "evolve:nail") === "Bought" && credits - state.credits === full, "the next step is full price");
}

// PR 59 review: one reward per week, the week the fight started, matching prices, and the Live Yard preference.
{
  const realNow = Date.now;
  const sunday = Date.UTC(2026, 11, 27, 23, 59, 0);
  const monday = Date.UTC(2026, 11, 28, 0, 1, 0);
  let clock = sunday;
  Date.now = () => clock;
  try {
    const state = cleared(50);
    state.wave = 50;
    check(enterWeekly(state), "weekly fight starts on Sunday");
    win(state);
    const credits = state.credits;
    check(state.weeklyBlueprints === 1, "first weekly win pays a blueprint");
    check(!enterWeekly(state), "a beaten weekly boss can't be entered again from weekly mode");
    check(state.credits === credits && state.weeklyBlueprints === 1 && state.phase === "result", "refused entry changes nothing");
    // Even a direct restart pays no second reward.
    startWave(state);
    win(state);
    check(state.credits === credits && state.weeklyBlueprints === 1, "a direct restart pays no second weekly reward", [state.credits - credits, state.weeklyBlueprints]);

    const crossing = cleared(50);
    crossing.wave = 50;
    check(enterWeekly(crossing), "another fight starts on Sunday");
    const saved = migrateSave(clone(crossing));
    check(saved.weeklyWeek === weekKey(sunday), "the fight's week survives a save");
    clock = monday;
    win(saved);
    check(saved.weeklyWon === weekKey(sunday) && saved.weeklyBlueprints === 1, "a Sunday fight won on Monday counts for Sunday's week", saved.weeklyWon);
    check(weeklyLock(saved) === null, "Monday's new weekly boss stays open");
    leaveWeekly(saved);
    check(enterWeekly(saved), "Monday's boss can be fought");
    win(saved);
    check(saved.weeklyWon === weekKey(monday) && saved.weeklyBlueprints === 2, "Monday's boss pays its own reward");

    for (const preferred of [false, true]) {
      const yard = cleared(50);
      yard.wave = 50;
      yard.liveYard = preferred;
      check(enterWeekly(yard), "weekly fight opens");
      check(liveYardActive(yard), "Live Yard is active during the weekly fight");
      lose(yard);
      yard.houseHp = yard.houseMax;
      check(enterWeekly(yard), "weekly loss can be retried");
      const loaded = migrateSave(clone(yard));
      check(liveYardActive(loaded), "Live Yard stays active after reloading the weekly fight");
      leaveWeekly(loaded);
      check(loaded.mode === "campaign" && loaded.liveYard === preferred && liveYardActive(loaded) === preferred, "leaving the weekly boss keeps the campaign's Live Yard preference", { preferred, liveYard: loaded.liveYard });
    }
    const rem = cleared(100);
    enterRematch(rem, 2);
    enterWeekly(rem);
    leaveWeekly(rem);
    check(rem.mode === "rematch" && liveYardActive(rem), "returning to a Rematch keeps Live Yard on");
  } finally {
    Date.now = realNow;
  }

  const state = cleared(200);
  state.phase = "shed";
  state.credits = 10_000_000;
  buy(state, "cabin");
  buy(state, "nail");
  buy(state, "lance");
  for (const copies of [1, 2, 5]) {
    while (lineCopies(state, "nail") < copies) {
      if (buy(state, "nail") !== "Bought") break;
    }
    const count = lineCopies(state, "nail");
    for (const blueprints of [0, 1]) {
      state.weeklyBlueprints = blueprints;
      const price = withBlueprint(state, evolvePrice("nail", lineTier(state, "nail"), count));
      const info = shedInfo(state, "evolve:nail").stats.join(" | ");
      if (blueprints || count === 1) check(info.includes(`${price} Credits`), `Shed details show the Tier price for ${count} copies and ${blueprints} blueprints`, { price, info });
      const mark = withBlueprint(state, gunMarkPrice("lance", 2));
      const markDetails = shedInfo(state, "mark:lance").stats.join(" | ");
      check(markDetails.includes(`${mark} Credits`), `Shed details show the Mk price with ${blueprints} blueprints`, { mark, markDetails });
    }
  }
}

// Saves from before the endgame (v23, made by main at 898bd95) load unchanged.
{
  const fixtures = JSON.parse(fs.readFileSync(new URL("./fixtures/saves-v23.json", import.meta.url), "utf8"));
  const rematch = migrateSave(clone(fixtures.rematch));
  check(rematch.version === SAVE_VERSION && SAVE_VERSION === 28, "saves move to v28", rematch.version);
  check(rematch.mode === "rematch" && rematch.wave === 73 && modeLabel(rematch.mode, rematch.wave) === "Spring Rematch" && waveCapLabel(rematch) === "23/50", "a v23 Spring Rematch save stays on its wave", [rematch.mode, rematch.wave, waveCapLabel(rematch)]);
  check(JSON.stringify(rematch.rematchStars) === JSON.stringify(fixtures.rematch.rematchStars) && rematch.credits === fixtures.rematch.credits, "its stars and Credits are kept");
  check(rematch.weeklyWon === "" && rematch.weeklyBlueprints === 0 && rematch.weeklyLevel === 0, "the weekly fields start empty");
  const night = migrateSave(clone(fixtures.longNight));
  check(night.mode === "longNight" && night.longNightWave === 12 && night.campaignWave === 73, "a v23 Long Night save keeps its night and its way back", [night.longNightWave, night.campaignWave]);
  leaveLongNight(night);
  check(night.mode === "rematch" && night.wave === 73, "and hands back to Spring Rematch wave 23");
  const done = migrateSave(clone(fixtures.done));
  check(done.wave === 200 && done.stars.length === 200 && rematchUnlocked(done, 4) && weeklyLock(done) === null, "a finished v23 campaign opens every Rematch and the weekly boss");
  check(rematchCleared(done, 2) === 0, "later Rematches start from wave 1");
}

// Price sanity: the Winter Lodge and Long Night numbers the earlier seasons pinned stay put.
check(PRICES.lodge === 1_000_000, "Winter Lodge price unchanged");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("endgame OK: a Rematch for every season, Long Night pools from every season, the weekly boss, v23 saves load");
