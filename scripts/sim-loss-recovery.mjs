import { PRICES } from "../src/data.ts";
import { EMERGENCY_PATCH, buy, gunLevelOf, newGame, repairCost, startWave, tick } from "../src/game.ts";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function play(state, aim) {
  startWave(state);
  for (let i = 0; i < 60 * 120; i++) {
    const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
    if (aim && bug) {
      state.aimX = bug.x;
      state.aimY = bug.y;
    } else if (!aim) {
      state.aimX = -999;
      state.aimY = -999;
    }
    tick(state, 1 / 60);
    if (state.phase !== "play") break;
  }
}

const state = newGame();
for (let wave = 1; wave <= 3; wave++) {
  state.wave = wave;
  play(state, true);
  if (state.phase !== "result" || !(state.stars[wave - 1] > 0)) fail(`wave ${wave} should clear`);
}
const afterThree = state.credits;

// Spend down in the Shed like the review's player, then lose wave 4.
buy(state, "fence");
while (state.credits >= PRICES.gunLevel(gunLevelOf(state) + 1)) buy(state, "gun");
state.wave = 4;
play(state, false);

const lost = state.message.startsWith("The house fell");
const stuckCost = repairCost(state);
console.log(JSON.stringify({ step: "lost wave 4", afterThree, credits: state.credits, houseHp: state.houseHp, fenceHp: state.fenceHp, repairCost: stuckCost }));
if (!lost || state.houseHp > 0) fail("wave 4 should be lost with the house down");
if (state.credits >= stuckCost) fail("setup should leave the player unable to afford a full repair");

if (buy(state, "repair") !== "Need more Credits") fail("full repair should still be refused");
const credits = state.credits;
const result = buy(state, "patch");
console.log(JSON.stringify({ step: "patch", result, credits: state.credits, houseHp: state.houseHp, repairCost: repairCost(state) }));
if (state.credits !== credits) fail("emergency patch should be free");
if (state.houseHp !== Math.ceil(state.houseMax * EMERGENCY_PATCH)) fail("patch should restore the house to the patch level");
if (state.fenceOwned && state.fenceHp >= state.fenceMax) fail("patch should leave fences broken");
if (repairCost(state) <= 0) fail("a full repair should still cost Credits after the patch");
if (buy(state, "patch") !== "The house is still standing") fail("patch should only work while the house is down");

play(state, true);
console.log(JSON.stringify({ step: "retry wave 4", phase: state.phase, houseHp: Math.ceil(state.houseHp), stars: state.stars[3], message: state.message }));
if (state.phase !== "result" || !(state.stars[3] > 0)) fail("patched house should be able to retry and clear wave 4");
if (state.stars[3] > 1) fail("a patched retry should not earn more than one star");

const night = newGame();
night.mode = "longNight";
night.houseHp = 0;
night.credits = 0;
buy(night, "patch");
if (night.houseHp <= 0) fail("patch should also recover a broken Long Night");

console.log("loss recovery ok");
