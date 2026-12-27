// Checks that between-wave suggestions follow the yard, use Shed prices and only offer unlocked purchases.
// npx tsx scripts/sim-suggestions.mjs
import assert from "node:assert/strict";
import { buy, enterLongNight, migrateSave, newGame, repairCost, startWave, tick } from "../src/game.ts";
import { sellItem, undoPurchase } from "../src/sell.ts";
import { suggestPurchase } from "../src/suggestions.ts";
import { GUNS, STEP } from "../src/data.ts";
import { LINE_IDS } from "../src/tiers.ts";

function fresh(wave = 1, credits = 0) {
  const s = newGame();
  s.phase = "shed";
  s.wave = wave;
  s.campaignWave = wave;
  s.stars = Array(wave).fill(3);
  s.credits = credits;
  return s;
}

function give(s, items) {
  const credits = s.credits;
  s.credits = 10_000_000;
  for (const item of items) assert.equal(buy(s, item), "Bought", `setup purchase ${item}`);
  s.credits = credits;
  s.undo = [];
}

const seen = new Set();
let checks = 0;
function check(s, expected, label) {
  const before = JSON.stringify(s);
  const q = suggestPurchase(s);
  assert.equal(JSON.stringify(s), before, `${label}: suggesting changed the game`);
  assert.ok(q, `${label}: no suggestion`);
  assert.ok(q.title && q.reason && Number.isFinite(q.price) && q.price >= 0, `${label}: incomplete suggestion`);
  if (expected) assert.equal(q.id, expected, `${label}: ${JSON.stringify(q)}`);
  const copy = structuredClone(s);
  copy.credits = Math.max(copy.credits, q.price);
  const result = buy(copy, q.id);
  if (q.id === "patch") assert.ok(copy.houseHp > 0, `${label}: emergency patch failed`);
  else {
    assert.equal(result, "Bought", `${label}: suggested ${q.id} is unavailable`);
    assert.equal(Math.max(s.credits, q.price) - copy.credits, q.price, `${label}: price differs from the Shed`);
  }
  seen.add(q.id.startsWith("evolve:") ? "evolve" : q.id.startsWith("mark:") ? "mark" : q.id);
  checks++;
  return q;
}

{
  const s = fresh(1, 100);
  check(s, "fence", "first purchase is a fence, even while saving");
  s.credits = 5000;
  check(s, "fence", "affordable first fence");
  assert.equal(buy(s, "fence"), "Bought");
  const after = check(s, null, "after buying");
  assert.notEqual(after.id, "fence");
  undoPurchase(s);
  check(s, "fence", "undo restores the fence suggestion");
  buy(s, "fence");
  startWave(s);
  s.phase = "shed";
  sellItem(s, "fence");
  assert.equal(s.fenceOwned, false);
  check(s, "fence", "selling the fence suggests it again");
}

{
  const s = fresh(4, 5000);
  give(s, ["fence"]);
  s.houseHp = 40;
  const q = check(s, "repair", "damaged house");
  assert.equal(q.tab, "repairs");
  assert.equal(q.price, repairCost(s));
  buy(s, "repair");
  assert.notEqual(check(s, null, "after repair").id, "repair");
  undoPurchase(s);
  check(s, "repair", "undo repair");

  s.houseHp = s.houseMax;
  s.fenceHp = 0;
  const fence = check(s, "repair", "broken fence");
  assert.match(fence.reason, /fence is broken/);

  s.credits = 0;
  check(s, null, "broken fence without Credits");

  s.houseHp = 0;
  s.credits = 0;
  const patch = check(s, "patch", "fallen house without Credits");
  assert.equal(patch.price, 0);
  s.credits = repairCost(s);
  check(s, "repair", "fallen house with Credits");
}

{
  const s = fresh(5, 3600);
  give(s, ["fence", "glue"]);
  check(s, "cabin", "unlocked house upgrade");
  s.stars = Array(4).fill(3);
  s.wave = 4;
  assert.notEqual(check(s, null, "locked house").id, "cabin");
}

{
  const s = fresh(5, 2400);
  give(s, ["fence", "glue", "spikes"]);
  s.gunLevels.pellet = 3;
  check(s, "salt", "newly unlocked gun");
  assert.equal(suggestPurchase(s).price, GUNS.salt.price);
}

{
  const s = fresh(3, 3000);
  give(s, ["fence"]);
  check(s, "glue", "defense against fast bugs");
  give(s, ["glue"]);
  s.gunLevels.pellet = 1;
  check(s, "gun", "gun level");
}

function late() {
  const s = fresh(51, 200000);
  s.season = 2;
  s.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
  give(s, ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "fence", "fence2", "fence3", "glue", "nail", "zapPole"]);
  return s;
}
{
  const s = late();
  s.gunLevels.pellet = 12;
  check(s, "mark:pellet", "evolve held gun");
  buy(s, "mark:pellet");
  const q = check(s, null, "evolve defense");
  assert.ok(q.id.startsWith("evolve:"), JSON.stringify(q));
  undoPurchase(s);
  check(s, "mark:pellet", "undo evolution");
}

{
  // A real wave: the suggestion is recomputed from the settled result.
  const s = fresh(1, 0);
  startWave(s);
  for (let i = 0; i < 60 * 180 && s.phase === "play"; i++) {
    const bug = s.bugs.filter((b) => b.alive).sort((a, b) => b.y - a.y)[0];
    if (bug) {
      s.aimX = bug.x;
      s.aimY = bug.y;
    }
    tick(s, STEP);
  }
  assert.equal(s.phase, "result");
  check(s, null, "after finishing a wave");
  const loaded = migrateSave(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(suggestPurchase(loaded), suggestPurchase(s));
  assert.equal(loaded.hudOpen, false);
}

{
  const s = late();
  enterLongNight(s);
  s.phase = "shed";
  check(s, null, "Long Night");
  const r = late();
  r.mode = "rematch";
  r.wave = 60;
  check(r, null, "Spring Rematch");
}

// Follow the suggestions through the campaign, checking every offered purchase.
{
  const s = fresh(1, 0);
  const trophies = { 10: "queen", 20: "pinch", 30: "granny", 40: "rumble", 50: "lantern", 60: "sandQueen", 70: "thunderCicada", 110: "gourdGolem" };
  for (let wave = 1; wave <= 150; wave++) {
    s.wave = wave;
    s.campaignWave = wave;
    s.stars[wave - 1] = 3;
    s.season = wave >= 100 ? 3 : wave >= 50 ? 2 : 1;
    if (trophies[wave]) s.trophies.push(trophies[wave]);
    s.lastGain = 1500 + wave * 180;
    s.credits += s.lastGain;
    s.undo = [];
    if (wave % 9 === 0) s.houseHp = Math.round(s.houseMax * 0.4);
    for (let i = 0; i < 20; i++) {
      const q = check(s, null, `campaign wave ${wave}`);
      if (q.price > s.credits) break;
      assert.equal(buy(s, q.id), "Bought");
    }
  }
}

// Autumn's victory screen: Winter is reached, so the Winter Lodge and Drone Controller are on sale at once.
for (const phase of ["won", "shed"]) {
  const s = fresh(150, 1_300_000);
  s.phase = phase;
  s.season = 4;
  s.trophies = ["queen", "pinch", "granny", "rumble", "lantern", "sandQueen", "thunderCicada", "matriarch", "ringmaster", "locustKing", "gourdGolem", "scarecrowMantis", "batwing", "headlessStag", "frostWidow"];
  give(s, ["fence", "glue", "cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa", "nailGun", "zap", "firework", "lance"]);
  s.gunId = "lance";
  s.gunLevels.lance = 12;
  // A full Autumn yard: every fence and material, every defense at Tier III, and a Starlance.
  give(s, ["fence2", "fence3", "plank", "stone", "steel", "glowglass", "snap", "thumper", "lobPot", "yardLamp", "scarecrow", "beeBox", "saltRing", "popPots"]);
  give(s, ["nail", "nail", "nail", "zapPole", "zapPole", "sprinkler", "sprinkler", "burnerVent", "burnerVent"]);
  give(s, [...LINE_IDS.flatMap((line) => [`evolve:${line}`, `evolve:${line}`]), "mark:lance", "mark:lance"]);
  check(s, "lodge", `Autumn cleared (${phase}): the Winter Lodge`);
  give(s, ["lodge"]);
  check(s, "drone", `Autumn cleared (${phase}), Lodge built: the Drone Controller`);
  s.season = 3;
  const before = suggestPurchase(s);
  assert.notEqual(before?.id, "drone", "the Drone Controller waits for Winter");
}

for (const id of ["repair", "fence", "cabin", "gun", "salt", "glue", "evolve", "mark", "lodge", "drone"]) {
  assert.ok(seen.has(id), `never suggested ${id}`);
}
console.log(JSON.stringify({ ok: true, checks, suggested: [...seen].sort() }));
