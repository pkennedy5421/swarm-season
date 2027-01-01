// Regressions from codereviews/main-code-review.md. Run: npx tsx scripts/sim-main-review.mjs
import assert from "node:assert/strict";
import { SAVE_VERSION } from "../src/data.ts";
import {
  FENCE_Y,
  buy,
  enterLongNight,
  migrateSave,
  newGame,
  phaseAfterLoad,
  resumeCampaign,
  startWave,
  tick,
  waveLost,
} from "../src/game.ts";
import { getWavePlan } from "../src/modes.ts";
import { claimDailyGoal, claimOvernight } from "../src/guide.ts";
import { spotOf } from "../src/arrange.ts";

const clone = (state) => JSON.parse(JSON.stringify(state));
const reload = (state) => migrateSave(clone(state));

let nextId = 1000;
function bug(kind, x, y, extra = {}) {
  return {
    id: nextId++, kind, x, y, hp: 10000, maxHp: 10000, pebble: 0, curled: false, hop: 0, spawnAt: 0,
    alive: true, bite: 0, charge: 0, spitCd: 1.2, sipTarget: "none", dug: false, shielded: false,
    shieldTimer: 0, leapPhase: 0, buryTimer: 0, eggCd: 2.5, passenger: false, splitOnce: false,
    burnSlow: false, fadeTimer: 0, faded: false, crystalHp: 0, splitGen: 0, dashTimer: 0, healCd: 1.5,
    pounceCd: 1.8, rumblePhase: 0, lanternStage: 0, wingHp: 0, ...extra,
  };
}

function arena(items = []) {
  const state = newGame();
  state.phase = "shed";
  state.credits = 1_000_000;
  state.stars = Array(10).fill(3);
  for (const item of items) assert.equal(buy(state, item), "Bought", item);
  state.wave = 6;
  startWave(state);
  state.spawned = 0;
  return state;
}

function step(state, fire = false) {
  // Keep the wave running without adding naturally spawned bugs.
  state.spawned = getWavePlan(state).length;
  tick(state, 1 / 60, fire);
}

// The outcome survives messages from Overnight Catch and Daily rewards, and old saves recover it.
for (const night of [false, true]) {
  const state = arena();
  if (night) {
    state.longNightWave = 4;
    enterLongNight(state);
  }
  state.houseHp = 0;
  tick(state, 1 / 60, false);
  assert.equal(state.phase, "result");
  assert.equal(state.waveOutcome, "lost");

  const legacy = clone(state);
  delete legacy.waveOutcome;
  const migrated = migrateSave(legacy);
  assert.equal(migrated.waveOutcome, "lost");

  state.lastActiveAt = Date.now() - 3 * 3_600_000;
  const loaded = reload(state);
  phaseAfterLoad(loaded);
  assert.equal(loaded.phase, "catch");
  assert.ok(claimOvernight(loaded) > 0);
  loaded.message = "Collected Credits";
  loaded.phase = loaded.uiReturn;
  assert.equal(loaded.phase, "result");
  assert.equal(waveLost(loaded), true);

  const goal = loaded.dailyGoals[0];
  goal.done = true;
  loaded.message = claimDailyGoal(loaded, goal.id);
  assert.equal(waveLost(reload(loaded)), true);
  assert.equal(buy(loaded, "patch").startsWith("House patched"), true);
  assert.equal(waveLost(reload(loaded)), true, "repairing doesn't turn a loss into a win");

  const overwritten = clone(state);
  delete overwritten.waveOutcome;
  overwritten.message = "Collected 72 Credits";
  assert.equal(migrateSave(overwritten).waveOutcome, "lost");

  startWave(loaded);
  assert.equal(loaded.waveOutcome, undefined);
  loaded.spawned = getWavePlan(loaded).length;
  loaded.bugs = [];
  tick(loaded, 1 / 60, false);
  assert.equal(loaded.waveOutcome, "won");
  loaded.message = "Collected Credits";
  assert.equal(waveLost(reload(loaded)), false);
  const legacyWin = clone(loaded);
  delete legacyWin.waveOutcome;
  assert.equal(waveLost(migrateSave(legacyWin)), false);
  assert.equal(loaded.version, SAVE_VERSION);
}

// Continuing a selected season stays within that season.
{
  const state = newGame();
  state.stars = Array(114).fill(3);
  state.season = 3;
  state.phase = "shed";
  resumeCampaign(state, 2);
  assert.equal(state.phase, "shed", "a cleared season doesn't start another season");
  resumeCampaign(state, 4);
  assert.equal(state.phase, "shed", "an unreleased season doesn't start");
  resumeCampaign(state, 3);
  assert.equal(state.mode, "campaign");
  assert.equal(state.wave, 115);
}

// Snap Traps rearm once per tick, however many bugs are in the yard.
for (const count of [0, 1, 10, 40]) {
  const state = arena(["fence", "snap", "snap"]);
  state.snapReadys = [4, 4];
  state.bugs = Array.from({ length: count }, () => bug("nibbler", 195, 40));
  let ticks = 0;
  while (state.snapReadys.some((ready) => ready > 0) && ticks < 600) {
    for (const b of state.bugs) b.y = 40;
    if (count === 0) {
      // Keep the wave alive with a dead bug and a drop, so no living bug is in the yard.
      state.drops = [{ x: 0, y: 0, element: "waxolith", credits: 1, age: 0 }];
    }
    step(state);
    ticks += 1;
  }
  assert.ok(Math.abs(ticks / 60 - 4) < 0.05, `${count} bugs: trap rearmed after ${ticks / 60}s`);
}

// A rearmed trap still springs on a bug chewing the fence.
{
  const state = arena(["fence", "snap"]);
  const at = spotOf(state, "snap");
  state.snapReadys[0] = 1 / 60;
  const target = bug("nibbler", at.x, FENCE_Y - 10);
  state.bugs = [target];
  step(state);
  assert.equal(state.snapReadys[0], 4);
  assert.ok(target.hp < 10000);
}

// A shot keeps the armor behavior of the gun that fired it.
function shoot(fired, held, legacy = false) {
  const state = arena();
  state.ownedGuns = ["pellet", "nailGun", "zap"];
  state.gunId = fired;
  state.aimX = 195;
  state.aimY = 300;
  state.fireCd = 0;
  const target = bug("shield", 195, 300);
  state.bugs = [target];
  step(state, true);
  assert.ok(state.shots.length > 0, `${fired} fired`);
  const shots = state.shots;
  for (const shot of shots) {
    shot.damage = 8;
    if (legacy) delete shot.armorPierce;
  }
  const loaded = reload(state);
  loaded.phase = "play";
  loaded.gunId = held;
  const victim = loaded.bugs[0];
  const before = victim.hp;
  for (let i = 0; i < 120 && victim.hp === before; i++) {
    victim.x = 195;
    victim.y = 300;
    step(loaded, false);
  }
  return Number((before - victim.hp).toFixed(2));
}

for (const legacy of [false, true]) {
  assert.equal(shoot("pellet", "pellet", legacy), 2.24);
  assert.equal(shoot("pellet", "nailGun", legacy), 2.24);
  assert.equal(shoot("nailGun", "nailGun", legacy), 8);
  assert.equal(shoot("nailGun", "pellet", legacy), 8);
  assert.equal(shoot("zap", "nailGun", legacy), shoot("zap", "zap", legacy));
  assert.ok(shoot("zap", "nailGun", legacy) < 8);
}

// The last hit of a piercing shot still ignores armor after its pierce count runs out.
{
  const state = arena();
  state.ownedGuns = ["pellet", "nailGun"];
  state.gunId = "nailGun";
  state.aimX = 195;
  state.aimY = 300;
  const target = bug("shield", 195, 300);
  state.bugs = [target];
  step(state, true);
  state.shots[0].pierce = 0;
  state.shots[0].damage = 8;
  state.gunId = "pellet";
  const before = target.hp;
  for (let i = 0; i < 120 && target.hp === before; i++) {
    target.x = 195;
    target.y = 300;
    step(state);
  }
  assert.equal(before - target.hp, 8);
}

// Higher Lamp tiers pull moths, gnats and Phase Moths farther.
for (const kind of ["moth", "gnat", "phase"]) {
  const positions = [];
  for (const tier of [1, 2, 3]) {
    const state = arena(["yardLamp"]);
    state.tiers.yardLamp = tier;
    const at = spotOf(state, "yardLamp");
    const target = bug(kind, at.x < 195 ? 330 : 60, 100, { id: 5000 });
    state.bugs = [target];
    for (let i = 0; i < 30; i++) step(state);
    positions.push({ x: target.x, y: target.y, at });
  }
  const distance = (p) => Math.abs(p.x - p.at.x);
  assert.ok(distance(positions[1]) < distance(positions[0]), `${kind}: Tier II pulls harder`);
  assert.ok(distance(positions[2]) < distance(positions[1]), `${kind}: Tier III pulls harder`);
}

// Nail Driver pierce hits three different bugs, including after a lethal first hit.
{
  const lined = (hps) => {
    const state = arena();
    state.ownedGuns = ["pellet", "nailGun"];
    state.gunId = "nailGun";
    state.aimX = 195;
    state.aimY = 240;
    state.fireCd = 0;
    state.bugs = hps.map((hp, i) => bug("nibbler", 195, 240 - i * 18, { hp, maxHp: 100 }));
    step(state, true);
    for (let i = 0; i < 90 && state.shots.length; i++) {
      state.bugs.forEach((b, n) => {
        if (!b.alive) return;
        b.x = 195;
        b.y = 240 - n * 18;
      });
      step(state, false);
    }
    return state.bugs.map((b) => (b.alive ? Math.round(b.hp) : 0));
  };
  assert.deepEqual(lined([100, 100, 100]), [89, 89, 89]);
  assert.deepEqual(lined([5, 100, 100]), [0, 89, 89]);
}

// Old Pinch's shield timer keeps running while the boss is stopped at the fence.
for (const shielded of [true, false]) {
  const state = arena(["fence"]);
  state.wave = 20;
  startWave(state);
  state.spawned = getWavePlan(state).length;
  const pinch = bug("pinch", 195, FENCE_Y - 20, { hp: 700, maxHp: 700, shielded, shieldTimer: 1.55 });
  state.bugs = [pinch];
  const fenceBefore = state.fenceHp;
  for (let i = 0; i < 30; i++) {
    pinch.x = 195;
    pinch.y = FENCE_Y - 20;
    step(state, true);
  }
  assert.ok(pinch.shieldTimer < 1.55, `shielded=${shielded}: timer advanced from 1.55 to ${pinch.shieldTimer}`);
  assert.ok(state.fenceHp < fenceBefore, `shielded=${shielded}: fence still takes damage`);
}

console.log("main review OK: wave outcomes, season selection, Snap Trap timing, projectile armor, Lamp tiers, Nail Driver pierce, Old Pinch shield");
