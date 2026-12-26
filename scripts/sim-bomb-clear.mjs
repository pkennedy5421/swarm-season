import assert from "node:assert/strict";
import {
  bombClearedWave, migrateSave, newGame, phaseAfterLoad, startWave, tick, useBugBomb,
} from "../src/game.ts";
import { getWavePlan, REMATCH_MAX } from "../src/modes.ts";
import { STEP } from "../src/data.ts";
import { bombBlast, blastsActive, holdForBlast, stepBlasts } from "../src/blast.ts";
import { configureYard } from "../src/yard.ts";

const cases = [
  ["campaign", "campaign", 1, "result"],
  ["Spring finale", "campaign", 50, "won"],
  ["Summer", "campaign", 51, "result"],
  ["Summer finale", "campaign", 100, "won"],
  ["Autumn", "campaign", 101, "result"],
  ["Autumn finale", "campaign", 150, "won"],
  ["Rematch", "rematch", 51, "result"],
  ["Rematch finale", "rematch", REMATCH_MAX, "won"],
  ["Long Night", "longNight", 1, "result"],
  ["Long Night later", "longNight", 25, "result"],
];

function setup(mode, wave) {
  const s = newGame();
  s.mode = mode;
  s.wave = wave;
  s.longNightWave = wave;
  startWave(s);
  s.bugBombs = 3;
  for (let i = 0; i < 600 && !s.bugs.some((b) => b.alive); i++) tick(s, STEP, false);
  const base = s.bugs.find((b) => b.alive);
  assert.ok(base, "wave spawned a bug");
  s.bugs = [0, 1, 2, 3, 4, 5].map((i) => ({
    ...base, id: s.nextId++, kind: "nibbler", x: 60 + i * 50, y: 220 + (i % 3) * 70,
    hp: 10, maxHp: 10, alive: true, ironback: false, bonus: false, dug: false, buryTimer: 0,
  }));
  s.spawned = getWavePlan(s).length;
  s.drops = [];
  s.shots = [];
  s.aimX = 20;
  s.aimY = 20;
  return s;
}

function finish(s) {
  for (let i = 0; i < 180 && s.phase === "play"; i++) tick(s, STEP, false);
}

function reload(s) {
  const loaded = migrateSave(JSON.parse(JSON.stringify(s)));
  phaseAfterLoad(loaded);
  return loaded;
}

for (const [name, mode, wave, expected] of cases) {
  const s = setup(mode, wave);
  const before = s.bugs.map((b) => ({ ...b }));
  const credits = s.credits;
  assert.equal(useBugBomb(s), "Boom");
  assert.equal(bombClearedWave(s, before), true, name);
  finish(s);
  assert.equal(s.phase, expected, name);
  assert.equal(s.paidOut, true, name);
  assert.ok(s.lastGain > 0, name);
  assert.equal(s.credits, credits + s.lastGain, name);
  const paid = s.credits;

  let loaded = s;
  for (let i = 0; i < 2; i++) {
    loaded = reload(loaded);
    assert.equal(loaded.phase, expected, `${name}: reload`);
    tick(loaded, STEP, false);
    assert.equal(useBugBomb(loaded), "Only during a wave");
    assert.equal(loaded.credits, paid, `${name}: no double reward`);
    assert.equal(loaded.bugBombs, 2, `${name}: bomb consumption saved`);
  }

  // Reloading before the drops disappear resumes the wave and pays exactly once.
  const early = setup(mode, wave);
  useBugBomb(early);
  const resumed = reload(early);
  assert.equal(resumed.phase, "resume");
  resumed.phase = "play";
  finish(resumed);
  assert.equal(resumed.phase, expected, `${name}: early reload`);
  assert.equal(resumed.credits, paid, `${name}: early reload reward`);

  const partial = setup(mode, wave);
  partial.spawned -= 1;
  const partialBefore = partial.bugs.map((b) => ({ ...b }));
  useBugBomb(partial);
  assert.equal(bombClearedWave(partial, partialBefore), false, `${name}: unspawned bugs remain`);

  const survivor = setup(mode, wave);
  survivor.bugs[0].hp = 10000;
  const survivorBefore = survivor.bugs.map((b) => ({ ...b }));
  useBugBomb(survivor);
  assert.equal(bombClearedWave(survivor, survivorBefore), false, `${name}: surviving bug`);

  const none = setup(mode, wave);
  assert.equal(bombClearedWave(none, []), false);
  console.log(JSON.stringify({ name, phase: s.phase, gained: s.lastGain, ok: true }));
}

for (const wide of [false, true]) {
  if (wide) configureYard(1248, true);
  const s = setup("campaign", 1);
  const before = s.bugs.map((b) => ({ ...b }));
  useBugBomb(s);
  bombBlast(before, s.bugs);
  assert.equal(holdForBlast(), true);
  let elapsed = 0;
  while (holdForBlast() && elapsed < 10) {
    stepBlasts(STEP);
    elapsed += STEP;
  }
  assert.equal(holdForBlast(), false);
  assert.ok(elapsed > 1 && elapsed < 4, `explosion lasted ${elapsed}s`);
  assert.equal(blastsActive(), true, "ground marks outlast the airborne explosion");
  while (blastsActive()) stepBlasts(STEP);
  console.log(JSON.stringify({ wide, explosionSeconds: Number(elapsed.toFixed(2)), ok: true }));
}
