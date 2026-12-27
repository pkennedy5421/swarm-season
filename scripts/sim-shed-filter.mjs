// The Shed's purchase filter agrees with actually buying, and checking availability never changes the game.
import assert from "node:assert/strict";
import { GUNS, MAX_GUN_LEVEL, PRICES } from "../src/data.ts";
import { buy, canPurchase, newGame, repairCost } from "../src/game.ts";
import { ARRANGE_PIECES } from "../src/layout.ts";
import { LINE_IDS } from "../src/tiers.ts";

const houses = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa"];
const guns = Object.keys(GUNS);
const ids = [
  "fence", "fence2", "fence3", "plank", "stone", "steel", "glowglass", "spikes",
  ...ARRANGE_PIECES, ...houses, ...guns, "gun",
  ...guns.map((gun) => `mark:${gun}`),
  ...LINE_IDS.map((line) => `evolve:${line}`),
  "bugBomb", "patchKit", "picnicDecoy", "repair", "patch", "liveYard",
  ...guns.map((gun) => `equip:${gun}`),
];

let checks = 0;
let available = 0;
function compare(state, label) {
  const before = structuredClone(state);
  for (const id of ids) {
    const result = buy(structuredClone(state), id);
    const expected = id === "patch" ? state.houseHp <= 0 : result === "Bought";
    assert.equal(canPurchase(state, id), expected, `${label}: ${id} (${result})`);
    checks++;
    if (expected) available++;
  }
  assert.deepEqual(state, before, `${label}: checking purchases changed the game`);
}

const fresh = newGame();
fresh.phase = "shed";
compare(fresh, "new game");
assert.equal(canPurchase(fresh, "fence"), false);
fresh.credits = PRICES.fence - 1;
assert.equal(canPurchase(fresh, "fence"), false);
fresh.credits = PRICES.fence;
assert.equal(canPurchase(fresh, "fence"), true);
assert.equal(buy(fresh, "fence"), "Bought");
assert.equal(canPurchase(fresh, "fence"), false);
assert.equal(canPurchase(fresh, "spikes"), false);

const state = newGame();
state.phase = "shed";
state.stars = Array(150).fill(3);
state.trophies = ["queen", "pinch", "granny", "rumble", "lantern", "thunderCicada", "sandQueen"];

// Unlocked by trophies or waves, but the preceding house has not been built.
state.credits = 1e9;
assert.equal(canPurchase(state, "cottage"), false);
compare(state, "unlocked, first house");

for (let tier = 1; tier <= 9; tier++) {
  for (const credits of [0, 900, 3000, 12000, 1e9]) {
    state.credits = credits;
    compare(state, `house ${tier}, ${credits} Credits`);
  }
  state.credits = 1e9;
  if (tier === 1) {
    buy(state, "fence");
    for (const piece of ARRANGE_PIECES) buy(state, piece);
  }
  if (tier === 2) buy(state, "plank");
  if (tier === 3) buy(state, "stone");
  if (tier === 4) buy(state, "steel");
  if (tier === 5) buy(state, "glowglass");
  if (tier < 9) assert.equal(buy(state, houses[tier - 1]), "Bought");
}

state.wave = 101;
state.campaignWave = 101;
state.credits = 1e9;
for (const gun of guns) {
  if (!state.ownedGuns.includes(gun)) buy(state, gun);
  state.gunId = gun;
  state.gunLevels[gun] = MAX_GUN_LEVEL;
}
compare(state, "late game");

state.houseHp = state.houseMax - 20;
const repair = repairCost(state);
assert(repair > 0);
state.credits = repair - 1;
assert.equal(canPurchase(state, "repair"), false);
state.credits = repair;
assert.equal(canPurchase(state, "repair"), true);
state.houseHp = 0;
state.credits = 0;
assert.equal(canPurchase(state, "patch"), true);
compare(state, "destroyed house");

// The Flood Light: only from the Cabin, only while a house mount is free, and only with the Credits.
const lights = newGame();
lights.phase = "shed";
lights.stars = Array(10).fill(3);
lights.credits = 1e6;
assert.equal(canPurchase(lights, "floodLight"), false, "Flood Light before the Cabin");
assert.equal(buy(lights, "cabin"), "Bought");
lights.credits = PRICES.floodLight - 1;
assert.equal(canPurchase(lights, "floodLight"), false, "Flood Light without the Credits");
lights.credits = 1e6;
for (let i = 0; i < 2; i++) {
  assert.equal(canPurchase(lights, "floodLight"), true, `Flood Light ${i + 1}`);
  assert.equal(buy(lights, "floodLight"), "Bought");
}
assert.equal(canPurchase(lights, "floodLight"), false, "Flood Light with both house mounts taken");
compare(lights, "both Flood Lights");

assert(available > 0);
console.log(`shed filter ok: ${checks} availability checks match actual purchases and leave the game unchanged`);
