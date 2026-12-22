import { newGame, startWave, tick } from "../src/game.ts";

const state = newGame();
startWave(state);
for (let i = 0; i < 60 * 90; i++) {
  const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
  if (bug) {
    state.aimX = bug.x;
    state.aimY = bug.y;
  }
  tick(state, 1 / 60);
  if (state.phase !== "play") break;
}
console.log(JSON.stringify({
  phase: state.phase,
  time: Number(state.time.toFixed(1)),
  credits: state.credits,
  kills: state.kills,
  houseHp: Math.ceil(state.houseHp),
  message: state.message,
}));
if (state.phase === "play" || state.kills < 8) process.exit(1);
