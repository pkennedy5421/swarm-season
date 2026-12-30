// Combined progression, grid and Sell/Undo: real v14-v16 saves migrate to the current version, every defense works
// on the grid at every tier, and buying, evolving, selling and undoing never creates Credits.
import assert from "node:assert/strict";
import fs from "node:fs";
import { PRICES, SAVE_VERSION } from "../src/data.ts";
import { buy, copiesOwned, copyPrice, gunLevelOf, migrateSave, newGame, startWave, tick } from "../src/game.ts";
import { ARRANGE_PIECES, FLAT_PIECES, HOUSE_PIECES, HOUSE_SLOTS, SLOT_IDS, slotAllows } from "../src/layout.ts";
import { copyKey, ownedCopies, placeCopy, slotOf, storeCopy } from "../src/arrange.ts";
import { SELL_SHARE, sellItem, sellQuote, undoPurchase } from "../src/sell.ts";
import { LINE_IDS, RETIRED, RETIRED_FLAG, lineTier, tierPriceFactor } from "../src/tiers.ts";
import { seasonOf } from "../src/monetization/config.ts";
import { shedInfo } from "../src/shedInfo.ts";

const clone = (value) => JSON.parse(JSON.stringify(value));
const sum = (values = []) => values.reduce((a, b) => a + b, 0);
const ledgerTotal = (state) => Object.values(state.paid).reduce((total, values) => total + sum(values), 0);

assert.equal(SAVE_VERSION, 27);
const fixtures = JSON.parse(fs.readFileSync(new URL("./fixtures/saves-v14-v16.json", import.meta.url), "utf8"));
for (const version of [14, 15, 16]) {
  const old = clone(fixtures[version]);
  assert.equal(old.version, version);
  // A recorded price different from today's list proves the refund follows the ledger.
  if (version === 16) old.paid.tallNet = [700];
  const refund = RETIRED.reduce((total, item) => total + (version === 16 ? sum(old.paid[item]) : Math.round(PRICES[item] / 2)), 0);
  const state = migrateSave(clone(old));
  assert.equal(state.version, SAVE_VERSION, `v${version}: final version`);
  assert.equal(state.credits, old.credits + refund, `v${version}: retired items refund what was paid`);
  for (const item of RETIRED) {
    assert.equal(state[RETIRED_FLAG[item]], false, `v${version}: ${item} retired`);
    assert.equal(state.paid[item], undefined);
    assert.equal(state.paidEstimated[item], undefined);
    assert.equal(state.yardLayout[`${item}:0`], undefined);
    assert.ok(!state.undo.some((entry) => entry.item === item));
  }
  assert.equal(state.undo.length, 0, `v${version}: undo doesn't cross an update`);
  for (const gun of old.ownedGuns) assert.equal(state.gunLevels[gun], old.gunLevel, `v${version}: ${gun} keeps its level`);
  assert.equal("gunLevel" in state, false);
  assert.equal(state.paid.gun, undefined);
  assert.equal(state.paid[`gun:${old.gunId}`].length, old.gunLevel - 1);
  assert.equal(state.mode, "rematch");
  assert.equal(state.wave, 63);
  assert.equal(state.stars.length, 50);
  assert.equal(state.rematchStars.length, 12);
  assert.equal(state.season, 2);
  assert.equal(seasonOf(state), 2);
  for (const piece of ARRANGE_PIECES) {
    const before = Object.keys(old.yardLayout).filter((key) => key.startsWith(`${piece}:`)).length;
    assert.equal(copiesOwned(state, piece), before, `v${version}: keeps every ${piece}`);
  }
  const cells = Object.values(state.yardLayout).filter(Boolean);
  assert.ok(cells.every((cell) => SLOT_IDS.includes(cell)), `v${version}: layout is on the grid`);
  assert.equal(new Set(cells).size, cells.length, `v${version}: one piece per cell`);
  assert.equal(cells.length, ownedCopies(state).length, `v${version}: every copy placed`);
  assert.equal(state.paid.tower, undefined, "the free Homestead Watchtower has no price");
  if (version === 16) {
    assert.deepEqual(state.paid.nail, old.paid.nail);
    assert.deepEqual(state.paid["gun:salt"], old.paid.gun);
  }
  assert.deepEqual(migrateSave(clone(state)), state, `v${version}: loading again changes nothing`);
}

// A retired item's undo entry is dropped even within the current version.
{
  const state = newGame();
  state.phase = "shed";
  state.credits = 100000;
  buy(state, "fence");
  const entry = { item: "tallNet", label: "Tall Netting", paid: 1350, gunId: "pellet", changes: [{ key: "tallNetOwned", value: false }] };
  state.undo.push(entry);
  state.paid.tallNet = [1350];
  const loaded = migrateSave(clone(state));
  assert.deepEqual(loaded.undo.map((e) => e.item), ["fence"]);
  assert.equal(loaded.paid.tallNet, undefined);
}

function unlocked() {
  const state = newGame();
  state.phase = "shed";
  state.credits = 1e12;
  state.stars = Array(150).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada", "gourdGolem"];
  state.season = 3;
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa", "fence"]) {
    assert.equal(buy(state, item), "Bought", item);
  }
  return state;
}

// Every defense: unlimited copies, rising prices, every tier, placement on both sides of the wall, selling and undo.
for (const piece of ARRANGE_PIECES) {
  const state = unlocked();
  const line = LINE_IDS.includes(piece);
  const initial = copiesOwned(state, piece);
  // House pieces stop at one per house mount.
  const extra = HOUSE_PIECES.includes(piece) ? HOUSE_SLOTS.length - initial : 3;
  let last = 0;
  for (let i = 0; i < extra; i++) {
    const before = state.credits;
    const price = copyPrice(piece, copiesOwned(state, piece));
    assert.equal(buy(state, piece), "Bought", `${piece} copy ${i + 1}`);
    assert.equal(before - state.credits, price);
    assert.equal(state.paid[piece].at(-1), price, `${piece}: purchase recorded`);
    assert.ok(price > last, `${piece}: price rises`);
    last = price;
  }
  assert.equal(copiesOwned(state, piece), initial + extra);

  if (line) {
    for (const tier of [2, 3]) {
      const before = clone(state);
      assert.equal(buy(state, `evolve:${piece}`), "Bought", `${piece}: evolve to ${tier}`);
      const paid = before.credits - state.credits;
      assert.equal(lineTier(state, piece), tier);
      assert.equal(ledgerTotal(state) - ledgerTotal(before), paid, `${piece}: evolution recorded`);
      const evolved = clone(state);
      undoPurchase(state);
      assert.equal(lineTier(state, piece), tier - 1, `${piece}: undo restores the tier`);
      assert.equal(state.credits, before.credits);
      assert.deepEqual(state.paid, before.paid);
      assert.equal(buy(state, `evolve:${piece}`), "Bought");
      assert.deepEqual(state.paid, evolved.paid);
    }
    const price = copyPrice(piece, copiesOwned(state, piece), 3);
    assert.ok(Math.abs(price - copyPrice(piece, copiesOwned(state, piece)) * tierPriceFactor(3)) <= 25 * (tierPriceFactor(3) + 1));
    assert.equal(buy(state, piece), "Bought");
    assert.equal(state.paid[piece].at(-1), price);
  }

  // Move the first copy to a lawn cell and a house-side cell.
  const key = copyKey(piece, 0);
  for (const side of HOUSE_PIECES.includes(piece) ? ["R"] : ["L2-", "HL"]) {
    if (FLAT_PIECES.includes(piece) && side === "HL") continue;
    storeCopy(state, key);
    // Clear the other copies of this defense so wide flat marks have room to move.
    if (FLAT_PIECES.includes(piece)) for (let i = 1; i < copiesOwned(state, piece); i++) storeCopy(state, copyKey(piece, i));
    const target = [...SLOT_IDS, ...HOUSE_SLOTS].find((slot) => slot.startsWith(side) && slotAllows(slot, piece) && placeCopy(state, key, slot));
    assert.ok(target, `${piece}: moves to a ${side} cell`);
  }

  const reloaded = migrateSave(clone(state));
  reloaded.phase = "shed";
  assert.deepEqual(reloaded.paid, state.paid, `${piece}: ledger survives reload`);
  assert.deepEqual(reloaded.yardLayout, state.yardLayout, `${piece}: layout survives reload`);

  const startCredits = state.credits;
  const recorded = ledgerTotal(state);
  let refunded = 0;
  while (sellQuote(state, piece).ok) {
    const before = state.credits;
    const quote = sellQuote(state, piece);
    sellItem(state, piece);
    assert.equal(state.credits - before, quote.refund);
    refunded += state.credits - before;
  }
  assert.ok(refunded > 0);
  assert.equal(state.credits - startCredits, refunded);
  assert.ok(refunded <= Math.floor(recorded * SELL_SHARE), `${piece}: sales never refund more than 60%`);
  assert.equal(copiesOwned(state, piece), piece === "tower" ? 1 : 0, `${piece}: every paid copy sold`);
  if (line) assert.equal(state.paid[`evolve:${piece}`], undefined);

  // Run a short wave with this defense in each season.
  for (const [season, wave] of [[1, 10], [2, 60], [3, 110]]) {
    const fight = unlocked();
    fight.season = season;
    buy(fight, piece);
    buy(fight, piece);
    if (line) {
      buy(fight, `evolve:${piece}`);
      buy(fight, `evolve:${piece}`);
    }
    fight.wave = wave;
    startWave(fight);
    for (let i = 0; i < 120; i++) tick(fight, 1 / 60, false);
    assert.equal(copiesOwned(fight, piece), initial + 2);
    assert.ok(shedInfo(fight, piece)?.what, `${piece}: Shed description`);
  }
}

// Guns: levels and marks are recorded per gun; selling a gun returns a share of all of them.
{
  const state = unlocked();
  assert.equal(buy(state, "hail"), "Bought");
  assert.deepEqual(state.paid.hail, [48000]);
  assert.deepEqual(state.paid.villa, [PRICES.villa]);
  while (gunLevelOf(state, "hail") < 12) assert.equal(buy(state, "gun"), "Bought");
  const hailLevels = [...state.paid["gun:hail"]];
  assert.equal(buy(state, "mark:hail"), "Bought");
  assert.equal(buy(state, "mark:hail"), "Bought");
  const marks = [...state.paid["mark:hail"]];
  assert.equal(marks.length, 2);
  state.gunId = "pellet";
  assert.equal(buy(state, "gun"), "Bought");
  assert.deepEqual(state.paid["gun:hail"], hailLevels);
  state.gunId = "hail";
  undoPurchase(state);
  assert.equal(state.paid["gun:pellet"], undefined, "undo removes the level from the gun it was bought for");
  assert.equal(gunLevelOf(state, "pellet"), 1);
  state.gunId = "hail";
  const expected = 48000 + sum(hailLevels) + sum(marks);
  assert.equal(sellQuote(state, "hail").paid, expected);
  const before = state.credits;
  sellItem(state, "hail");
  assert.equal(state.credits - before, Math.floor(expected * SELL_SHARE));
  assert.equal(state.paid["gun:hail"], undefined);
  assert.equal(state.paid["mark:hail"], undefined);
  assert.equal(buy(state, "hail"), "Bought");
  assert.equal(state.gunMarks.hail, undefined);
}

// Random buy, evolve, sell and undo sequences never end with more Credits than they started with.
{
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const state = unlocked();
  state.undo = [];
  const start = state.credits;
  const pieces = [...ARRANGE_PIECES];
  for (let i = 0; i < 1500; i++) {
    const piece = pieces[Math.floor(rand() * pieces.length)];
    const roll = rand();
    if (roll < 0.4) {
      if (copiesOwned(state, piece) < 5) buy(state, piece);
    } else if (roll < 0.55) {
      if (LINE_IDS.includes(piece)) buy(state, `evolve:${piece}`);
    } else if (roll < 0.85) {
      const count = copiesOwned(state, piece);
      sellItem(state, piece, count ? Math.floor(rand() * count) : undefined);
    } else undoPurchase(state);
    assert.ok(state.credits <= start, `step ${i}: Credits increased`);
  }
}

for (const season of [1, 2, 3, 4]) {
  const state = newGame();
  state.season = season;
  assert.equal(seasonOf(state), season);
}

console.log("integration ok: v14-v16 saves migrate, every defense works on the grid at every tier, ledger and refunds agree");
