import { buy, newGame, startWave, tick } from "../src/game.ts";

const state = newGame();
state.credits = 410;
state.stars[0] = 3;
buy(state, "fence");
state.wave = 2;
startWave(state);
let minFence = state.fenceHp;
for (let i = 0; i < 60 * 80; i++) {
  const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
  if (bug) {
    state.aimX = bug.x;
    state.aimY = bug.y;
  }
  tick(state, 1 / 60);
  minFence = Math.min(minFence, state.fenceHp);
  if (state.phase !== "play") break;
}
console.log(JSON.stringify({
  phase: state.phase,
  time: Number(state.time.toFixed(1)),
  credits: state.credits,
  kills: state.kills,
  houseHp: Math.ceil(state.houseHp),
  fenceHp: Math.ceil(state.fenceHp),
  minFence: Math.ceil(minFence),
  message: state.message,
}));
if (state.phase === "play" || state.houseHp < 100) process.exit(1);
