import { buy, newGame, startWave, tick, useBugBomb } from "../src/game.ts";

function gearUp(state) {
  state.credits = 800000;
  state.stars = Array.from({ length: 50 }, () => 3);
  state.trophies = ["queen", "pinch", "granny", "rumble"];
  for (const item of [
    "cabin",
    "cottage",
    "farmhouse",
    "brick",
    "homestead",
    "stronghold",
    "fence",
    "fence2",
    "fence3",
    "plank",
    "stone",
    "steel",
    "glowglass",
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
    "lookoutBell",
    "burnerVent",
    "saltRing",
    "salt",
    "nailGun",
    "soaker",
    "spud",
    "zap",
    "torch",
    "firework",
    "lance",
    "bugBomb",
    "bugBomb",
    "bugBomb",
    "patchKit",
    "picnicDecoy",
  ]) {
    buy(state, item);
  }
  for (const gun of state.ownedGuns) state.gunLevels[gun] = 12;
  state.gunId = "lance";
  state.houseHp = state.houseMax;
}

const results = [];
for (const wave of [41, 43, 45, 47, 49, 50]) {
  const state = newGame();
  gearUp(state);
  state.wave = wave;
  startWave(state);
  for (let i = 0; i < 60 * 360; i++) {
    const bug = state.bugs.filter((item) => item.alive && !item.dug).sort((a, b) => b.y - a.y)[0]
      || state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
    if (bug) {
      state.aimX = bug.x;
      state.aimY = bug.y;
    }
    if (i % 160 === 0 && state.bugBombs > 0) useBugBomb(state);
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
    message: state.message,
  });
}

console.log(JSON.stringify(results, null, 2));
if (results.some((row) => row.phase === "play")) process.exit(1);
