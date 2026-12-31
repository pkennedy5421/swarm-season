// Player gun shots must pass the BETA lawn mark and reach the top of the play area.
// Spud Lobber keeps its short lob. npx tsx scripts/sim-shot-range.mjs
import { newGame, startWave, tick } from "../src/game.ts";
import { STEP } from "../src/data.ts";
import { configureYard, laneCenterX } from "../src/yard.ts";
import { W } from "../src/data.ts";

let failed = false;
function check(label, ok, detail = {}) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

function dummy(overrides = {}) {
  return {
    id: 9999, kind: "nibbler", x: 40, y: 500, hp: 9999, maxHp: 9999, pebble: 0, curled: false, hop: 0,
    spawnAt: 0, alive: true, bite: 0, charge: 0, spitCd: 99, sipTarget: "none", dug: false,
    shielded: false, shieldTimer: 0, leapPhase: 0, buryTimer: 0, eggCd: 99, passenger: false,
    splitOnce: false, burnSlow: false, fadeTimer: 99, faded: true, crystalHp: 0, splitGen: 0,
    dashTimer: 0, healCd: 99, pounceCd: 99, rumblePhase: 0, lanternStage: 0, wingHp: 0,
    ...overrides,
  };
}

function holdWave(state) {
  const bug = state.bugs[0];
  if (!bug) return;
  bug.alive = true;
  bug.hp = Math.max(bug.hp, 1);
}

function fireUntilGone(gunId, aimY = 16) {
  const state = newGame();
  state.ownedGuns = ["pellet", "salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance", "hail", "drone"];
  state.gunId = gunId;
  startWave(state);
  state.spawned = 999;
  // A faded dummy keeps the wave open; seekers and collisions skip faded bugs.
  state.bugs = [dummy({ x: 40, y: 520 })];
  state.aimX = laneCenterX();
  state.aimY = aimY;
  let minY = 999;
  let fired = false;
  for (let i = 0; i < 60 * 6; i++) {
    holdWave(state);
    state.bugs[0].x = 40;
    state.bugs[0].y = 520;
    tick(state, STEP, true);
    if (state.shots.some((shot) => shot.from === "gun")) fired = true;
    for (const shot of state.shots) {
      if (shot.from === "gun" && shot.y < minY) minY = shot.y;
    }
    if (fired && !state.shots.some((shot) => shot.from === "gun") && i > 20) break;
  }
  return { minY, fired, phase: state.phase };
}

configureYard(W, false);

const pellet = fireUntilGone("pellet");
check("Pellet Popper shots pass the BETA mark", pellet.fired && pellet.minY < 140, pellet);
check("Pellet Popper shots reach the top of the play area", pellet.fired && pellet.minY <= 0, pellet);

for (const gunId of ["salt", "nailGun", "soaker", "zap", "torch", "hail"]) {
  const result = fireUntilGone(gunId);
  check(`${gunId} shots reach the top of the play area`, result.fired && result.minY <= 0, result);
}

const firework = fireUntilGone("firework");
check("Firework rockets with no target reach the top of the play area", firework.fired && firework.minY <= 0, firework);

const drone = fireUntilGone("drone");
check("Drone darts with no target reach the top of the play area", drone.fired && drone.minY <= 0, drone);

const spud = fireUntilGone("spud");
check("Spud Lobber still lobs short of the BETA mark", spud.fired && spud.minY > 200, spud);

{
  const state = newGame();
  startWave(state);
  state.spawned = 999;
  state.bugs = [dummy({ id: 7, x: laneCenterX(), y: 36, hp: 40, maxHp: 40, faded: false, fadeTimer: 0 })];
  state.aimX = laneCenterX();
  state.aimY = 36;
  const hp0 = 40;
  let minY = 999;
  for (let i = 0; i < 120; i++) {
    const bug = state.bugs[0];
    bug.x = laneCenterX();
    bug.y = 36;
    bug.alive = true;
    tick(state, STEP, true);
    for (const shot of state.shots) if (shot.y < minY) minY = shot.y;
    if (bug.hp < hp0) break;
  }
  check("shots still hit a bug near the top of the yard", state.bugs[0].hp < hp0, { hp: state.bugs[0].hp, minY });
}

if (failed) process.exit(1);
