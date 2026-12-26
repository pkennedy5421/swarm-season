import { buy, newGame, startWave, tick } from "../src/game.ts";

function gearUp(state) {
  state.credits = 200000;
  state.stars = Array.from({ length: 30 }, () => 3);
  state.trophies = ["queen", "pinch"];
  for (const item of [
    "cabin",
    "cottage",
    "farmhouse",
    "brick",
    "fence",
    "fence2",
    "fence3",
    "plank",
    "stone",
    "glue",
    "spikes",
    "tallNet",
    "snap",
    "popPots",
    "thumper",
    "deepFoot",
    "nail",
    "sprinkler",
    "zapPole",
    "lobPot",
    "yardLamp",
    "scarecrow",
    "beeBox",
    "repairBench",
    "salt",
    "nailGun",
    "soaker",
    "spud",
    "zap",
    "torch",
    "bugBomb",
    "bugBomb",
  ]) {
    buy(state, item);
  }
  for (const gun of state.ownedGuns) state.gunLevels[gun] = 12;
  state.gunId = "zap";
  state.houseHp = state.houseMax;
}

const results = [];
for (const wave of [21, 25, 26, 29, 30]) {
  const state = newGame();
  gearUp(state);
  state.wave = wave;
  startWave(state);
  for (let i = 0; i < 60 * 240; i++) {
    const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
    if (bug) {
      state.aimX = bug.x;
      state.aimY = bug.y;
    }
    if (i % 180 === 0 && state.bugBombs > 0 && state.bugs.some((b) => b.alive)) {
      state.bugBombs -= 1;
      for (const live of state.bugs) {
        if (!live.alive) continue;
        live.hp -= 80;
      }
    }
    tick(state, 1 / 60);
    if (state.phase !== "play") break;
  }
  results.push({
    wave,
    phase: state.phase,
    time: Number(state.time.toFixed(1)),
    kills: state.kills,
    houseHp: Math.ceil(state.houseHp),
    trophies: state.trophies,
    bridges: state.bridges.map((b) => Math.ceil(b.hp)),
    message: state.message,
  });
}

console.log(JSON.stringify(results, null, 2));
if (results.some((row) => row.phase === "play" || row.phase === "result" && row.message?.startsWith("The house"))) {
  // allow losses in sim if house fell; fail only on hang
  if (results.some((row) => row.phase === "play")) process.exit(1);
}
