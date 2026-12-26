// Prints a save with every gun, helper and yard defense bought and placed (every extra copy too), for layout checks.
// npx tsx scripts/debug-everything-save.mjs [--live=off] [--material=picket] [--house=2] [--wave=50] [--guns=1..9]
// Then in the browser console: localStorage.setItem("swarm-season-save", <output>); location.reload()
import { buy, copiesOwned, gunLevelOf, newGame, startWave } from "../src/game.ts";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=")));
const material = args.material ?? "glowglass";
const houseTier = Number(args.house ?? 8);

const state = newGame();
state.credits = 1_000_000;
state.stars = Array(50).fill(3);
state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];

for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress"].slice(0, houseTier - 1)) {
  buy(state, item);
}
for (const item of [
  "salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance",
  "fence", "fence2", "fence3",
  ...["plank", "stone", "steel", "glowglass"].slice(0, ["picket", "plank", "stone", "steel", "glowglass"].indexOf(material)),
  "glue", "snap", "popPots", "thumper", "nail", "sprinkler", "zapPole", "lobPot", "yardLamp", "scarecrow",
  "beeBox", "burnerVent", "saltRing",
  "bugBomb", "patchKit", "picnicDecoy",
]) {
  buy(state, item);
}
// Every copy the yard used to hold. Copies are unlimited now; this is the old full build.
for (const [item, cap] of Object.entries({ nail: 8, zapPole: 3, sprinkler: 3, burnerVent: 3 })) while (copiesOwned(state, item) < cap && buy(state, item) === "Bought");
for (const gun of state.ownedGuns) {
  state.gunId = gun;
  while (gunLevelOf(state) < 12) buy(state, "gun");
}

state.ownedGuns = state.ownedGuns.slice(0, Number(args.guns ?? 9));
if (!state.ownedGuns.includes(state.gunId)) state.gunId = state.ownedGuns.at(-1);
state.wave = Number(args.wave ?? 50);
state.campaignWave = state.wave;
state.liveYard = args.live !== "off";
startWave(state);
state.credits = 4200;
state.lastActiveAt = Date.now();

process.stdout.write(JSON.stringify(state));
