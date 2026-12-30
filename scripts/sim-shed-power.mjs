// Seed Shed power ranks come from existing combat stats, and similar items share a group.
import { GUNS, SAVE_VERSION, fenceMaxFor, gunStats } from "../src/data.ts";
import { FENCE_BASE, buy, newGame } from "../src/game.ts";
import { SHED_NUMBERS as N } from "../src/shedInfo.ts";
import { SHED_POWER_GROUPS, gunPowerScore, shedPower, shedPowerText } from "../src/shedPower.ts";

let failed = false;
function check(label, ok, detail = {}) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

check("save version stays 28", SAVE_VERSION === 28, { SAVE_VERSION });

const fresh = newGame();
fresh.phase = "shed";

const pellet = shedPower(fresh, "equip:pellet");
check("starter gun has a gun rank", pellet?.group === "gun" && pellet.rank != null && pellet.unit === "DPS", { pellet });
check("pellet DPS matches 8 / 0.32", Math.abs(gunPowerScore(fresh, "pellet") - 8 / 0.32) < 1e-9, { dps: gunPowerScore(fresh, "pellet") });

const salt = shedPower(fresh, "salt");
check("spread guns count all three pellets", Math.abs(gunPowerScore(fresh, "salt") - (3 * 5) / 0.38) < 1e-9, { dps: gunPowerScore(fresh, "salt") });
check("salt ranks among guns", salt?.group === "gun" && salt.groupSize === Object.keys(GUNS).length, { salt });

const zap = shedPower(fresh, "zap");
check("zap ranks by the first hop, not the chain total", Math.abs(gunPowerScore(fresh, "zap") - (10 * N.gunChainShare) / 0.36) < 1e-9, { zap, dps: gunPowerScore(fresh, "zap") });

const lance = shedPower(fresh, "lance");
check("lance ranks by starting DPS at the gun's real fire interval", Math.abs(gunPowerScore(fresh, "lance") - 6 / gunStats("lance", 1).interval) < 1e-9, { lance, interval: gunStats("lance", 1).interval });

const guns = SHED_POWER_GROUPS.gun.map((id) => shedPower(fresh, id));
const gunRanks = guns.map((row) => row?.rank);
check("every gun has a rank from 1 to the roster size", gunRanks.every((rank) => rank != null && rank >= 1 && rank <= guns.length), { gunRanks });
const drone = shedPower(fresh, "drone");
check("Drone Controller outranks Pellet Popper at the buy-in level", (drone?.score ?? 0) > (pellet?.score ?? 0) && (drone?.rank ?? 99) < (pellet?.rank ?? 0), { drone, pellet });

const nail = shedPower(fresh, "nail");
check("Nail Post power is Tier I DPS", nail?.group === "damage" && Math.abs((nail?.score ?? 0) - Math.round((N.nailPostHit * 0.8) / N.nailPostEvery)) < 1e-9, { nail, expected: (N.nailPostHit * 0.8) / N.nailPostEvery });

const burner = shedPower(fresh, "burnerVent");
check("Burner Vent ranks #1 among damaging defenses at Tier I", burner?.rank === 1, { burner });

check("glue shows slow, not a DPS rank", shedPower(fresh, "glue")?.rank == null && shedPower(fresh, "glue")?.unit === "% slow" && shedPowerText(shedPower(fresh, "glue")).includes("% slow"), { glue: shedPower(fresh, "glue") });
check("Live Yard has no power badge", shedPower(fresh, "liveYard") == null);
check("repair has no power badge", shedPower(fresh, "repair") == null);

const fence = shedPower(fresh, "fence");
const fence3 = shedPower(fresh, "fence3");
check("picket fence row 1 is 230 HP", fence?.score === FENCE_BASE.fence && fence.unit === "HP", { fence });
check("front fence row ranks above the first row", (fence3?.rank ?? 9) < (fence?.rank ?? 0), { fence, fence3 });

check("glowglass rebuild is 3.6× HP and ranks first", shedPower(fresh, "glowglass")?.score === 3.6 && shedPower(fresh, "glowglass")?.rank === 1, { glow: shedPower(fresh, "glowglass") });
check("lodge ranks first among houses", shedPower(fresh, "lodge")?.rank === 1 && shedPower(fresh, "lodge")?.score === N.houseHp[9], { lodge: shedPower(fresh, "lodge") });
check("cabin is the lowest house rank", shedPower(fresh, "cabin")?.rank === SHED_POWER_GROUPS.house.length, { cabin: shedPower(fresh, "cabin") });

check("Bug Bomb power is 80 damage", shedPower(fresh, "bugBomb")?.score === N.bombHit, { bomb: shedPower(fresh, "bugBomb") });
check("card text includes rank and unit", shedPowerText(salt).includes("#") && shedPowerText(salt).includes("DPS"), { text: shedPowerText(salt) });

fresh.credits = 1_000_000;
fresh.stars = Array(50).fill(3);
buy(fresh, "cabin");
buy(fresh, "nail");
buy(fresh, "nail");
check("a second Nail Post does not change one post's DPS rank", shedPower(fresh, "nail")?.score === nail?.score, { after: shedPower(fresh, "nail") });

const geared = newGame();
geared.credits = 1_000_000;
geared.stars = Array(50).fill(3);
geared.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
geared.houseTier = 6;
buy(geared, "fence");
buy(geared, "plank");
check("plank rebuild raises fence-row HP", shedPower(geared, "fence")?.score === fenceMaxFor("plank", FENCE_BASE.fence), { hp: shedPower(geared, "fence") });

if (failed) process.exit(1);
console.log("shed power ok");
