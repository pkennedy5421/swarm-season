import { buy, newGame, startWave, tick } from "../src/game.ts";

const state = newGame();
state.credits = 20000;
state.stars = Array(20).fill(3);
state.trophies = ["queen"];
buy(state, "fence");
buy(state, "glue");
buy(state, "cabin");
buy(state, "nail");
buy(state, "cottage");
buy(state, "fence2");
buy(state, "salt");
buy(state, "tallNet");
state.gunId = "salt";
state.wave = 11;
startWave(state);
for (let i = 0; i < 60 * 120; i++) {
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
  fenceHp: Math.ceil(state.fenceHp),
  message: state.message,
}));
if (state.phase === "play") process.exit(1);
