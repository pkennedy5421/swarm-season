// Glow Lance hits only the bug under the crosshair. Aiming off every bug deals no lance damage,
// aiming at one bug hits that bug, and Firework Rack still homes when the crosshair is off a bug.
// npx tsx scripts/sim-lance.mjs
import assert from "node:assert/strict";
import { STEP } from "../src/data.ts";
import { LANCE_AIM_REACH, buy, newGame, startWave, tick } from "../src/game.ts";
import { shedInfo } from "../src/shedInfo.ts";

function yard() {
  const state = newGame();
  state.credits = 1_000_000;
  state.stars = Array(50).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble"];
  assert.equal(buy(state, "lance"), "Bought");
  assert.equal(buy(state, "firework"), "Bought");
  state.gunId = "lance";
  state.wave = 41;
  startWave(state);
  for (let i = 0; i < 600 && !state.bugs.some((bug) => bug.alive); i++) tick(state, STEP, false);
  const base = state.bugs.find((bug) => bug.alive);
  assert.ok(base, "wave spawned a bug");
  state.bugs = [
    { ...base, id: 11, kind: "nibbler", x: 90, y: 240, hp: 400, maxHp: 400, alive: true, ironback: false, faded: false, dug: false },
    { ...base, id: 12, kind: "nibbler", x: 300, y: 240, hp: 400, maxHp: 400, alive: true, ironback: false, faded: false, dug: false },
  ];
  state.spawned = 10_000;
  state.drops = [];
  state.shots = [];
  state.lanceHold = 0;
  state.lanceTargetId = 0;
  state.fireCd = 0;
  return state;
}

function fireFor(state, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) tick(state, STEP, true);
}

const lance = yard();
lance.aimX = 195;
lance.aimY = 80;
fireFor(lance, 0.5);
assert.equal(lance.bugs[0].hp, 400, "aiming away from every bug leaves the left bug unhurt");
assert.equal(lance.bugs[1].hp, 400, "aiming away from every bug leaves the right bug unhurt");
assert.equal(lance.lanceTargetId, 0, "lance does not lock a bug the player is not aiming at");

lance.aimX = lance.bugs[0].x;
lance.aimY = lance.bugs[0].y;
fireFor(lance, 0.4);
assert.ok(lance.bugs[0].hp < 400, "aiming at the left bug damages it");
assert.equal(lance.bugs[1].hp, 400, "aiming at the left bug leaves the right bug unhurt");
assert.equal(lance.lanceTargetId, 11, "lance locks the aimed bug");

const leftHp = lance.bugs[0].hp;
lance.aimX = lance.bugs[1].x;
lance.aimY = lance.bugs[1].y;
fireFor(lance, 0.4);
assert.equal(lance.bugs[0].hp, leftHp, "moving aim to the other bug stops hitting the first");
assert.ok(lance.bugs[1].hp < 400, "aiming at the right bug damages it");
assert.equal(lance.lanceTargetId, 12, "lance follows the newly aimed bug");

const edge = yard();
edge.aimX = edge.bugs[0].x + LANCE_AIM_REACH + 8;
edge.aimY = edge.bugs[0].y;
fireFor(edge, 0.3);
assert.equal(edge.bugs[0].hp, 400, "a bug just outside the aim reach is not hit");

const firework = yard();
firework.gunId = "firework";
firework.aimX = 195;
firework.aimY = 80;
fireFor(firework, 2.2);
assert.ok(
  firework.bugs.some((bug) => bug.hp < 400) || firework.kills > 0,
  "Firework Rack still homes onto a bug when the crosshair is off it",
);

const info = shedInfo(newGame(), "lance");
assert.match(info.what, /aim at/i);
assert.match(info.weak ?? "", /not aiming at/i);

console.log("lance manual targeting ok");
