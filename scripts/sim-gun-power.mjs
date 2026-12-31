// Checks the wave gun-button power ranking and that a saved gunId still selects the same gun.
// npx tsx scripts/sim-gun-power.mjs
import { GUNS } from "../src/data.ts";
import { gunRankPower, gunsByPower, migrateSave, newGame } from "../src/game.ts";

let failed = false;
function check(label, ok, detail = {}) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

const state = newGame();
state.ownedGuns = Object.keys(GUNS);
const ranked = gunsByPower(state);
const scores = Object.fromEntries(ranked.map((gun) => [gun, Number(gunRankPower(state, gun).toFixed(2))]));

check("every gun is ranked once", ranked.length === Object.keys(GUNS).length && new Set(ranked).size === ranked.length, { ranked });
check(
  "ranking is weakest first",
  ranked.every((gun, i) => i === 0 || gunRankPower(state, ranked[i - 1]) <= gunRankPower(state, gun)),
  { scores },
);
check("Pellet Popper is the weakest catalog gun", ranked[0] === "pellet", { ranked });
check("Drone Controller is the strongest catalog gun", ranked.at(-1) === "drone", { ranked });
check(
  "level 1 Mk I order follows the combat score",
  ranked.join() === "pellet,soaker,salt,spud,lance,hail,zap,nailGun,firework,torch,drone",
  { ranked },
);

// A save stores the held gun by id, not by button index. Loading it must keep that id
// even though the left-side buttons are no longer in purchase order.
const saved = {
  ...newGame(),
  ownedGuns: ["pellet", "salt", "nailGun", "soaker", "spud", "zap"],
  gunId: "soaker",
};
const loaded = migrateSave(saved);
check("saved gunId stays Soaker after load", loaded.gunId === "soaker", { gunId: loaded.gunId });
check(
  "ownedGuns stays in purchase order",
  loaded.ownedGuns.join() === "pellet,salt,nailGun,soaker,spud,zap",
  { ownedGuns: loaded.ownedGuns },
);
check(
  "Soaker is still owned and ranked among the buttons",
  gunsByPower(loaded).includes("soaker") && loaded.ownedGuns.includes(loaded.gunId),
  { ranked: gunsByPower(loaded) },
);

// Leveling one gun can move it in the stack; selection still follows gunId.
loaded.gunLevels = { ...loaded.gunLevels, pellet: 12 };
loaded.gunMarks = { pellet: 4 };
const afterUpgrade = gunsByPower(loaded);
check("a maxed Pellet outranks a fresh Salt Scatter", afterUpgrade.indexOf("pellet") > afterUpgrade.indexOf("salt"), {
  ranked: afterUpgrade,
  pellet: gunRankPower(loaded, "pellet"),
  salt: gunRankPower(loaded, "salt"),
});
check("upgrade does not change the held gun", loaded.gunId === "soaker");

if (failed) {
  console.error("gun power sim failed");
  process.exit(1);
}
console.log("gun power sim OK", scores);
