import { buy, gunLevelOf, newGame, startWave, tick } from "../src/game.ts";

function setup() {
  const state = newGame();
  state.credits = 80000;
  state.stars = Array(10).fill(3);
  buy(state, "fence");
  buy(state, "cabin");
  buy(state, "zapPole");
  // What a wave 10 player who has been shooting can afford: the Nail Driver at level 3.
  buy(state, "nailGun");
  while (gunLevelOf(state) < 3) buy(state, "gun");
  state.wave = 10;
  startWave(state);
  return state;
}

function run(shoot) {
  const state = setup();
  let minHouse = state.houseHp;
  for (let i = 0; i < 60 * 180; i++) {
    if (shoot) {
      const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
      if (bug) {
        state.aimX = bug.x;
        state.aimY = bug.y;
      }
    } else {
      // Park aim off the yard so the held gun cannot hit bugs.
      state.aimX = -400;
      state.aimY = 668;
    }
    tick(state, 1 / 60);
    minHouse = Math.min(minHouse, state.houseHp);
    if (state.phase !== "play") break;
  }
  const queen = state.bugs.find((bug) => bug.kind === "queen");
  const cleared = state.phase !== "play" && state.houseHp > 0 && !queen?.alive;
  const row = {
    mode: shoot ? "shoot" : "idle",
    phase: state.phase,
    cleared,
    time: Number(state.time.toFixed(1)),
    kills: state.kills,
    houseHp: Math.ceil(state.houseHp),
    minHouse: Math.ceil(minHouse),
    fenceHp: Math.ceil(state.fenceHp),
    queenHp: queen ? Math.ceil(queen.hp) : 0,
    queenAlive: Boolean(queen?.alive),
    message: state.message,
  };
  console.log(JSON.stringify(row));
  return row;
}

const idle = run(false);
const shoot = run(true);

if (idle.cleared) {
  console.error("wave 10 Zap Pole + basic fence should not clear while idle");
  process.exit(1);
}
if (!shoot.cleared || shoot.houseHp <= 0) {
  console.error("wave 10 Zap Pole + basic fence should still clear when the player shoots");
  process.exit(1);
}
