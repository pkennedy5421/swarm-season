import { BUGS } from "../src/data.ts";
import { buy, FENCE_Y, newGame, startWave, tick } from "../src/game.ts";

function run(label, buys, extras, aimHz) {
  const state = newGame();
  state.credits = 80000;
  state.stars = Array(10).fill(3);
  for (const item of buys) buy(state, item);
  Object.assign(state, extras);
  if (extras.gunId) state.gunId = extras.gunId;
  state.wave = 6;
  startWave(state);
  let minFence = state.fenceHp;
  let minHouse = state.houseHp;
  let past = 0;
  const seen = new Set();
  for (let i = 0; i < 60 * 90; i++) {
    if (aimHz <= 0 || Math.floor(state.time * aimHz) !== Math.floor((state.time - 1 / 60) * aimHz)) {
      const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
      if (bug) {
        state.aimX = bug.x;
        state.aimY = bug.y;
      }
    }
    tick(state, 1 / 60);
    minFence = Math.min(minFence, state.fenceHp);
    minHouse = Math.min(minHouse, state.houseHp);
    for (const bug of state.bugs) {
      if (!bug.alive || seen.has(bug.id)) continue;
      if (bug.y + BUGS[bug.kind].radius >= FENCE_Y - 4) {
        seen.add(bug.id);
        past += 1;
      }
    }
    if (state.phase !== "play") break;
  }
  const leaked = minHouse < 99.5 || minFence <= 0.5;
  console.log(JSON.stringify({
    label,
    phase: state.phase,
    houseHp: Math.ceil(state.houseHp),
    minHouse: Math.ceil(minHouse),
    minFence: Math.ceil(minFence),
    past,
    leaked,
    time: Number(state.time.toFixed(1)),
  }));
  return { leaked, houseHp: state.houseHp, phase: state.phase, minHouse };
}

const basic = run("picket-human", ["fence"], {}, 3);
const plank = run("plank-human", ["fence", "plank"], {}, 3);
const gun = run("picket-gun2-human", ["fence", "gun"], {}, 3);
const salt = run("salt-picket-human", ["fence", "salt"], { gunId: "salt" }, 3);
const spikes = run("picket-spikes-human", ["fence", "spikes"], {}, 3);

if (basic.phase === "play") process.exit(1);
if (!basic.leaked) {
  console.error("wave 6 basic fence should leak");
  process.exit(1);
}
if (plank.phase !== "result" || plank.houseHp <= 0) {
  console.error("plank rebuild should still be able to finish wave 6");
  process.exit(1);
}
if (gun.houseHp < 90 || salt.houseHp < 90 || spikes.houseHp < 90) {
  console.error("gun / salt / spikes should hold wave 6");
  process.exit(1);
}
