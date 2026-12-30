// Fence damage the player can see: Pop Beetles only burst a fence they die beside, and a digging
// bug that gets pulled back onto a fence surfaces before it chews.
// npx tsx scripts/sim-fence-sight.mjs
import { buy, newGame, startWave, tick } from "../src/game.ts";
import { FENCE_Y } from "../src/layout.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

function yard(wave, items) {
  const state = newGame();
  state.credits = 50000;
  state.stars = Array(Math.max(0, wave - 1)).fill(3);
  state.trophies = ["queen"];
  for (const item of items) buy(state, item);
  state.houseHp = state.houseMax;
  state.wave = wave;
  startWave(state);
  return state;
}

function living(state) {
  return state.bugs.filter((bug) => bug.alive);
}

// Nail Posts kill the first Pop Beetle up the yard. The fence must stay whole, and the HUD can read 0 bugs.
{
  const state = yard(17, ["fence", "cabin", "nail", "cottage"]);
  let sawZero = false;
  for (let i = 0; i < 60 * 3.2; i++) {
    tick(state, 1 / 60, false);
    if (living(state).length === 0 && state.spawned > 0) sawZero = true;
  }
  check(sawZero, "wave 17 Nail Post clears the first Pop Beetle before the next spawn");
  check(state.fenceHp === state.fenceMax, "a Pop Beetle killed far from the fence does not damage it", {
    fenceHp: state.fenceHp,
    fenceMax: state.fenceMax,
  });
}

// A Pop Beetle that dies on the fence still bursts it, and the chips mark where.
{
  const state = yard(17, ["fence", "cabin", "cottage"]);
  let chewing = null;
  for (let i = 0; i < 60 * 30; i++) {
    tick(state, 1 / 60, false);
    chewing = living(state).find((bug) => bug.kind === "pop" && bug.y > FENCE_Y - 40);
    if (chewing) break;
  }
  check(Boolean(chewing), "a Pop Beetle reaches the fence when nothing shoots it", chewing && { y: Math.round(chewing.y) });
  const before = state.fenceHp;
  let burst = false;
  for (let i = 0; i < 60 * 8 && chewing; i++) {
    state.aimX = chewing.x;
    state.aimY = chewing.y;
    const wasAlive = chewing.alive;
    tick(state, 1 / 60, true);
    if (wasAlive && !chewing.alive) {
      burst = true;
      break;
    }
  }
  check(burst, "the chewing Pop Beetle can be shot");
  check(before - state.fenceHp >= 17.5, "a Pop Beetle that dies on the fence bursts it", {
    before,
    after: state.fenceHp,
    drop: before - state.fenceHp,
  });
}

// Tunnelers that meet a picket fence chew it on the surface.
{
  const state = yard(18, ["fence", "cabin", "cottage"]);
  let seen = null;
  for (let i = 0; i < 60 * 25; i++) {
    tick(state, 1 / 60, false);
    const chewed = state.fenceHp < state.fenceMax - 0.5;
    const tunneler = living(state).find((bug) => bug.kind === "tunneler" && bug.y > FENCE_Y - 40);
    if (chewed && tunneler) {
      seen = tunneler;
      break;
    }
  }
  check(Boolean(seen), "a Tunneler reaches the fence");
  check(Boolean(seen && !seen.dug), "the Tunneler chewing the fence is on the surface", seen && { dug: seen.dug, y: Math.round(seen.y) });
  check(state.fenceHp < state.fenceMax, "the surfaced Tunneler is damaging the fence", { fenceHp: state.fenceHp });
}

if (failures.length) {
  for (const failure of failures) console.error(failure);
  process.exit(1);
}
console.log("fence sight checks passed");
