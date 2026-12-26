// Summer: campaign waves 51-100 in five yards. Every yard brings its bugs, elite and boss; bosses call escorts that
// drop no loot; the campaign flows from Spring into Summer and ends at wave 100, reaching Autumn.
import { BUGS, SAVE_VERSION } from "../src/data.ts";
import { enterLongNight, enterRematch, leaveLongNight, migrateSave, newGame, resumeCampaign, startWave, tick } from "../src/game.ts";
import { CAMPAIGN_LAST, chapterTitle, getWavePlan, modeLabel, waveCapLabel } from "../src/modes.ts";
import { SUMMER_FIRST, SUMMER_LAST, SUMMER_YARDS, summerPlan } from "../src/summer.ts";
import { seasonReached } from "../src/seasons.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

// Plans: every yard introduces its bugs and fields its elite on wave 5 and boss on wave 10.
const seen = new Set();
SUMMER_YARDS.forEach((yard, y) => {
  for (let c = 1; c <= 10; c++) {
    const wave = SUMMER_FIRST + y * 10 + c - 1;
    const plan = summerPlan(wave);
    plan.forEach((spawn) => seen.add(spawn.kind));
    check(plan.length > 60 && plan.every((spawn) => spawn.kind in BUGS && spawn.at >= 0), `wave ${wave}: a full plan`, plan.length);
    check(plan.some((spawn) => spawn.swarm), `wave ${wave}: closes with a rush`);
    if (c <= yard.intros.length) check(plan.filter((spawn) => spawn.kind === yard.intros[c - 1]).length >= 3, `wave ${wave}: introduces the ${BUGS[yard.intros[c - 1]].name}`);
    if (c === 5) check(plan.some((spawn) => spawn.kind === yard.elite), `wave ${wave}: ${BUGS[yard.elite].name} elite`);
    if (c === 10) check(plan.some((spawn) => spawn.kind === yard.boss), `wave ${wave}: ${BUGS[yard.boss].name} boss`);
  }
});
const summerKinds = SUMMER_YARDS.flatMap((yard) => [...yard.intros, yard.elite, yard.boss]);
check(summerKinds.length === 22 && summerKinds.every((kind) => seen.has(kind)), "all 22 Summer bugs turn up", summerKinds.filter((kind) => !seen.has(kind)));
check(getWavePlan({ mode: "campaign", wave: 63, longNightWave: 1, rng: 1 }) === summerPlan(63), "campaign wave 63 is Summer's");
check(getWavePlan({ mode: "rematch", wave: 63, longNightWave: 1, rng: 1 }) !== summerPlan(63), "Rematch wave 63 is still the Spring remix");

// Labels.
check(chapterTitle(63, "campaign") === "Summer · Cornfield" && modeLabel("campaign", 63) === "Summer" && modeLabel("campaign", 12) === "Spring", "Summer labels");
check(waveCapLabel({ mode: "campaign", wave: 63, longNightWave: 1, longNightBest: 0 }) === "63/100", "Summer counts to 100");

/** Holds the current wave: every bug spawned and gone, house standing. */
function hold(state) {
  startWave(state);
  state.spawned = getWavePlan(state).length;
  state.bugs = [];
  state.drops = [];
  tick(state, 1 / 60);
}

// Spring flows into Summer, and Summer's last wave reaches Autumn.
const state = newGame();
state.stars = Array(49).fill(3);
state.wave = 50;
hold(state);
check(state.phase === "won" && seasonReached(state) === 2, "wave 50 ends Spring", { phase: state.phase, season: state.season });
state.wave = 51;
state.campaignWave = 51;
hold(state);
check(state.phase === "result" && state.stars[50] > 0 && state.mode === "campaign", "wave 51 is a campaign wave with its own star", { phase: state.phase, mode: state.mode });
state.stars = Array(99).fill(3);
state.wave = CAMPAIGN_LAST;
hold(state);
check(state.phase === "won" && seasonReached(state) === 3, "wave 100 ends Summer and reaches Autumn", { phase: state.phase, season: state.season });

// Bosses call escorts that drop no loot and don't split; each third of their health brings a burst.
{
  const boss = newGame();
  boss.wave = 100;
  startWave(boss);
  boss.spawned = getWavePlan(boss).length;
  boss.bugs = [];
  // Spawn the Locust King by hand and let it call.
  const plan = getWavePlan(boss);
  boss.spawned = plan.findIndex((spawn) => spawn.kind === "locustKing");
  for (let i = 0; i < 60 && !boss.bugs.some((bug) => bug.kind === "locustKing"); i++) tick(boss, 1 / 60, false);
  const king = boss.bugs.find((bug) => bug.kind === "locustKing");
  check(Boolean(king), "the Locust King spawns");
  if (king) {
    boss.spawned = plan.length;
    for (let i = 0; i < 60 * 6; i++) tick(boss, 1 / 60, false);
    const escorts = boss.bugs.filter((bug) => bug.kind === "locust");
    check(escorts.length >= 2 && escorts.every((bug) => bug.bonus && bug.splitGen === 2), "escorts: no loot, no split", escorts.map((bug) => [bug.bonus, bug.splitGen]));
    const before = boss.bugs.length;
    king.hp = king.maxHp * 0.6;
    tick(boss, 1 / 60, false);
    check(king.bossPhase === 1 && boss.bugs.length >= before + 4, "two-thirds health: a burst", { phase: king.bossPhase, added: boss.bugs.length - before });
    check(BUGS.locustKing.boss && BUGS.locustKing.escort === "locust", "the Locust King calls Locusts");
  }
}

// Summer, Spring Rematch and The Long Night hand back to each other.
{
  const flow = newGame();
  flow.stars = Array(62).fill(3);
  flow.season = 2;
  resumeCampaign(flow);
  check(flow.mode === "campaign" && flow.wave === 63, "Play Summer resumes at the first uncleared wave", flow.wave);
  enterLongNight(flow);
  leaveLongNight(flow);
  check(flow.mode === "campaign" && flow.wave === 63, "The Long Night returns to Summer", { mode: flow.mode, wave: flow.wave });
  flow.rematchStars = [3, 3, 3];
  enterRematch(flow);
  check(flow.mode === "rematch" && flow.wave === 54, "Spring Rematch resumes at its own first uncleared wave", flow.wave);
  enterLongNight(flow);
  leaveLongNight(flow);
  check(flow.mode === "rematch" && flow.wave === 54, "The Long Night returns to Spring Rematch", { mode: flow.mode, wave: flow.wave });
}

// A v18 save that was in The Long Night from Spring Rematch still goes back to the Rematch.
{
  const old = { ...newGame(), version: 18, mode: "longNight", campaignWave: 63, stars: Array(50).fill(3), rematchStars: Array(12).fill(3), season: 2 };
  delete old.longNightReturn;
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.version === SAVE_VERSION && migrated.longNightReturn === "rematch", "v18 Long Night save returns to the Rematch", migrated.longNightReturn);
  leaveLongNight(migrated);
  check(migrated.mode === "rematch" && migrated.wave === 63, "…at its wave", { mode: migrated.mode, wave: migrated.wave });
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`summer OK: waves ${SUMMER_FIRST}-${SUMMER_LAST} in ${SUMMER_YARDS.length} yards, 22 new bugs, escort bosses, season flow, v18 migration`);
