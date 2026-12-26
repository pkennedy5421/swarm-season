// Tier lines: evolving a yard line changes every copy in its own Arrange slot, costs the next tier's price per copy,
// and hits harder; guns reach Mk II at level 12; retired Shed items are refunded in full and built in elsewhere.
import { GUNS, MAX_GUN_LEVEL, PRICES, SAVE_VERSION } from "../src/data.ts";
import { buy, copyPrice, evolveLock, gunPower, migrateSave, newGame, scarecrowMax, startWave, tick } from "../src/game.ts";
import { SLOT_IDS } from "../src/layout.ts";
import { placeCopy, slotOf, storeCopy } from "../src/arrange.ts";
import { shedInfo } from "../src/shedInfo.ts";
import {
  GUN_MARK_POWER,
  LINES,
  LINE_IDS,
  RETIRED,
  TIER_POWER,
  benchBuiltIn,
  evolvePrice,
  fenceFooted,
  fenceSpiked,
  fenceSpikes,
  gunMarkPrice,
  gunName,
  lineName,
  lineTier,
  tierSeasonLock,
} from "../src/tiers.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

/** A built-up yard; Spring is cleared (Summer reached) once the Lantern Moth is down. */
function yard(trophies) {
  const state = newGame();
  state.credits = 2_000_000;
  state.stars = Array(50).fill(3);
  state.trophies = trophies;
  state.season = trophies.includes("lantern") ? 2 : 1;
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "fence", "fence2", "fence3"]) buy(state, item);
  for (const item of ["glue", "snap", "thumper", "lobPot", "yardLamp", "scarecrow", "beeBox"]) buy(state, item);
  for (let i = 0; i < 3; i++) for (const item of ["nail", "zapPole", "sprinkler", "burnerVent"]) buy(state, item);
  return state;
}

// Locked until Summer is reached.
{
  const state = yard(["queen", "pinch", "granny", "rumble"]);
  for (const line of LINE_IDS) {
    check(evolveLock(state, line) === tierSeasonLock(2), `${line}: locked before Summer`, evolveLock(state, line));
    check(buy(state, `evolve:${line}`) !== "Bought" && lineTier(state, line) === 1, `${line}: can't evolve early`);
  }
  check(buy(state, "mark:pellet") !== "Bought", "guns: no Mk II early");
}

// Evolve in place: the price is per copy, every copy keeps its slot, and the yard hits harder.
const state = yard(["queen", "pinch", "granny", "rumble", "lantern"]);
placeCopy(state, "nail:1", SLOT_IDS.find((slot) => !Object.values(state.yardLayout).includes(slot)));
storeCopy(state, "nail:2");
const layoutJson = (layout) => JSON.stringify(Object.entries(layout).sort(([a], [b]) => a.localeCompare(b)));
const before = layoutJson(state.yardLayout);
for (const line of LINE_IDS) {
  const copies = ["nail", "zapPole", "sprinkler", "burnerVent"].includes(line) ? 3 : 1;
  const price = evolvePrice(line, 1, copies);
  check(price === Math.round((PRICES[line] * 2.5 * copies) / 50) * 50, `${line}: Tier II costs 2.5x per copy`, price);
  const credits = state.credits;
  check(buy(state, `evolve:${line}`) === "Bought" && credits - state.credits === price, `${line}: evolves for ${price}`);
  check(lineTier(state, line) === 2 && lineName(state, line) === LINES[line].names[1], `${line}: now ${LINES[line].names[1]}`, lineName(state, line));
  check(buy(state, `evolve:${line}`) !== "Bought", `${line}: no Tier III yet`);
}
check(layoutJson(state.yardLayout) === before, "evolving moves nothing in Arrange yard", { before, after: state.yardLayout });
check(slotOf(state, "nail:2") === null, "a stored copy stays stored and evolves too");
check(state.scarecrowHps[0] === 90 * TIER_POWER[1] && scarecrowMax(state) === 144, "Straw Golem: 144 health", state.scarecrowHps);
// Zap Poles, Sprinklers and Burner Vents are at their cap of 3 here; Nail Posts go to 8.
{
  const next = copyPrice("nail", 3, 2);
  check(next === Math.round((PRICES.nail * 2.5 * 2.5) / 50) * 50, "nail: a copy bought at Tier II costs 2.5x", next);
  const credits = state.credits;
  buy(state, "nail");
  check(credits - state.credits === next, "nail: Shed charges the Tier II copy price", credits - state.credits);
}

// A Rivet Turret's nails carry Tier II damage.
state.wave = 30;
startWave(state);
state.bugs.length = 0;
let nail = null;
for (let i = 0; i < 60 * 20 && !nail; i++) {
  tick(state, 1 / 60, false);
  nail = state.shots.find((shot) => shot.look === "nailPost");
}
check(nail && Math.abs(nail.damage - 8 * TIER_POWER[1]) < 1e-9, "Rivet Turret: 12.8 damage per nail", nail?.damage);

// Guns: Mk II needs level 12, keeps the level and hits harder.
{
  const gunState = yard(["queen", "pinch", "granny", "rumble", "lantern"]);
  check(buy(gunState, "mark:pellet") === "Needs level 12", "Mk II needs level 12");
  while (gunState.gunLevels.pellet < MAX_GUN_LEVEL) buy(gunState, "gun");
  const base = gunPower(gunState).damage;
  const credits = gunState.credits;
  check(buy(gunState, "mark:pellet") === "Bought" && credits - gunState.credits === gunMarkPrice("pellet"), "Pellet Repeater bought", gunMarkPrice("pellet"));
  check(Math.abs(gunPower(gunState).damage - base * GUN_MARK_POWER) < 1e-9 && gunState.gunLevels.pellet === MAX_GUN_LEVEL, "Mk II: x1.35 damage, same level");
  check(gunName(gunState, "pellet") === "Pellet Repeater", "Mk II renamed");
  check(gunMarkPrice("lance") === Math.round((GUNS.lance.price * 2.5) / 50) * 50, "Mk II priced at 2.5x the gun", gunMarkPrice("lance"));
}

// Retired items: no longer sold, built in, and refunded in full from an older save.
{
  const fresh = yard(["queen", "pinch", "granny", "rumble"]);
  for (const item of RETIRED) check(buy(fresh, item) !== "Bought", `${item}: no longer sold`);
  fresh.fenceMaterial = "picket";
  check(!fenceSpikes(fresh) && !fenceSpiked(fresh) && !fenceFooted(fresh), "picket: no spikes, netting or footing");
  check(buy(fresh, "spikes") === "Bought" && fenceSpikes(fresh) && !fenceSpiked(fresh), "picket: Spikes still sold, no netting");
  fresh.fenceMaterial = "plank";
  check(fenceSpikes(fresh) && fenceSpiked(fresh) && !fenceFooted(fresh), "plank: spikes and netting");
  fresh.spikesOwned = false;
  check(fenceSpikes(fresh) && buy(fresh, "spikes") !== "Bought", "plank: spikes built in, not sold");
  fresh.fenceMaterial = "stone";
  check(fenceSpiked(fresh) && fenceFooted(fresh), "stone: footing too");
  check(benchBuiltIn(fresh), "Homestead mends fences");

  const old = { ...newGame(), version: 16, credits: 1000, houseTier: 6, fenceOwned: true, fenceMaterial: "plank" };
  old.spikesOwned = old.tallNetOwned = old.deepFootOwned = old.lookoutBellOwned = old.repairBenchOwned = true;
  old.yardLayout = { "lookoutBell:0": "lookoutBell", "repairBench:0": "repairBench" };
  delete old.tiers;
  delete old.gunMarks;
  old.paid = Object.fromEntries(RETIRED.map((item) => [item, [PRICES[item]]]));
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  const refund = RETIRED.reduce((sum, item) => sum + PRICES[item], 0);
  check(migrated.version === SAVE_VERSION && migrated.credits === 1000 + refund, `v16 save: +${refund} refunded`, migrated.credits);
  check(RETIRED.every((item) => !migrated[`${item}Owned`]) && migrated.spikesOwned, "v16 save: retired flags cleared, Spikes kept");
  check(!("lookoutBell:0" in migrated.yardLayout) && !("repairBench:0" in migrated.yardLayout), "v16 save: their Arrange spots are free", migrated.yardLayout);
  check(/reorganized/.test(migrated.message) && migrated.message.includes(String(refund)), "v16 save: the Shed says why", migrated.message);
  check(JSON.stringify(migrated.tiers) === "{}" && JSON.stringify(migrated.gunMarks) === "{}", "v16 save: every line at Tier I");
  const again = migrateSave(JSON.parse(JSON.stringify(migrated)));
  check(again.credits === migrated.credits, "a v17 save isn't refunded twice", again.credits);
}

// Every evolve and Mk II card has a description.
{
  const info = yard(["queen", "pinch", "granny", "rumble", "lantern"]);
  for (const line of LINE_IDS) check(shedInfo(info, `evolve:${line}`)?.stats.length >= 3, `${line}: evolve card described`);
  for (const gun of Object.keys(GUNS)) {
    info.ownedGuns.includes(gun) || info.ownedGuns.push(gun);
    check(shedInfo(info, `mark:${gun}`)?.stats.length === 3, `${gun}: Mk II card described`);
  }
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`tiers OK: ${LINE_IDS.length} lines evolve in place, ${Object.keys(GUNS).length} guns reach Mk II, ${RETIRED.length} retired items refunded`);
