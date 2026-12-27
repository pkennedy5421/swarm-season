// Arrange yard on the grid: any piece in any cell, unlimited copies, remove and put back, gameplay from wherever a
// piece stands, and the layout surviving a save round trip and the move from the old fixed slots (v15).
import { SAVE_VERSION } from "../src/data.ts";
import { buy, copiesOwned, copyPrice, defenseActive, migrateSave, nailPostSpots, newGame, saveInPhoneLane, startWave, tick } from "../src/game.ts";
import { ownedCopies, placeCopy, placeKind, placedSpots, putBack, slotOf, spotOf, storeCopy, storedCopies } from "../src/arrange.ts";
import { ARRANGE_PIECES, FLAT_PIECES, HOME_COLS, HOME_ROWS, HOUSE_PIECES, HOUSE_SLOTS, LAWN_COLS, LAWN_ROWS, SLOT_IDS, isLawnSlot, slotAllows } from "../src/layout.ts";
import { configureYard, unmapLaneX } from "../src/yard.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

function stocked() {
  const state = newGame();
  state.credits = 1e12;
  state.stars = Array(50).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "fence", "fence2", "fence3"]) buy(state, item);
  for (const item of ARRANGE_PIECES) buy(state, item);
  return state;
}

// A real bug to copy for the hold tests below.
const probe = stocked();
probe.wave = 22;
startWave(probe);
let template = null;
for (let i = 0; i < 60 * 20 && !template; i++) {
  tick(probe, 1 / 60, false);
  template = probe.bugs.find((bug) => bug.alive && !bug.ironback) ?? null;
}
template = structuredClone(template);

/** Tough walkers held at each spot for `seconds` (or left to move with `free`). Returns the bugs. */
function holdBugsAt(state, spots, seconds = 1, extra = {}) {
  startWave(state);
  state.time = 9999;
  state.spawned = Number.MAX_SAFE_INTEGER;
  const { free, ...fields } = extra;
  const bugs = spots.map((spot, i) => ({ ...structuredClone(template), id: 9000 + i, alive: true, kind: "slime", hp: 900, maxHp: 900, ironback: false, bonus: true, dug: false, faded: false, pebble: 0, crystalHp: 0, x: spot.x, y: spot.y, ...fields }));
  state.bugs = bugs;
  for (let i = 0; i < 60 * seconds; i++) {
    if (!free) bugs.forEach((bug, n) => Object.assign(bug, { x: spots[n].x, y: spots[n].y }));
    tick(state, 1 / 60, false);
  }
  return bugs;
}
const roundTrip = (game) => migrateSave(JSON.parse(JSON.stringify(game)));

// --- The grid. ---
check(SLOT_IDS.length === LAWN_ROWS * LAWN_COLS + 2 * HOME_ROWS * HOME_COLS && LAWN_ROWS === 3 && LAWN_COLS === 8 && HOME_ROWS * HOME_COLS === 9, "3 rows of 8 above the wall and 9 cells each side of the house", SLOT_IDS.length);
for (const piece of ARRANGE_PIECES) {
  const cells = SLOT_IDS.filter((slot) => slotAllows(slot, piece));
  if (HOUSE_PIECES.includes(piece)) check(cells.length === 0 && HOUSE_SLOTS.every((slot) => slotAllows(slot, piece)), `${piece} hangs only on the house`, cells.length);
  else if (FLAT_PIECES.includes(piece)) check(cells.length >= 12 && cells.every(isLawnSlot), `${piece} lies on the lawn, where its width fits`, cells.length);
  else check(cells.length === SLOT_IDS.length && HOUSE_SLOTS.every((slot) => !slotAllows(slot, piece)), `${piece} fits every cell, and never a house mount`, cells.length);
}

// --- New copies: fence pieces by the fence, turrets up the lawn, helpers beside the house. ---
const state = stocked();
check(storedCopies(state).length === 0, "a bought yard stands in the grid", storedCopies(state));
check(slotOf(state, "snap:0").startsWith("L0-") && slotOf(state, "sprinkler:0").startsWith("L0-"), "fence pieces start on the fence-line row", [slotOf(state, "snap:0"), slotOf(state, "sprinkler:0")]);
check(slotOf(state, "nail:0").startsWith("L2-") && slotOf(state, "lobPot:0").startsWith("L2-"), "shooters start on the top row", [slotOf(state, "nail:0"), slotOf(state, "lobPot:0")]);
check(slotOf(state, "zapPole:0").startsWith("H") && slotOf(state, "tower:0").startsWith("H"), "Zap Poles and the Watchtower start beside the house, as before the grid", [slotOf(state, "zapPole:0"), slotOf(state, "tower:0")]);
check(slotOf(state, "scarecrow:0").startsWith("H") && slotOf(state, "beeBox:0").startsWith("H"), "helpers start beside the house", [slotOf(state, "scarecrow:0"), slotOf(state, "beeBox:0")]);

// --- Unlimited copies, each dearer, and a full yard sends the rest to the shed. ---
const many = stocked();
let last = 0;
for (let i = 1; i < 12; i++) {
  const price = copyPrice("snap", copiesOwned(many, "snap"));
  check(price > last, `Snap Trap ${i + 1} costs more than the one before`, { price, last });
  last = price;
  check(buy(many, "snap") === "Bought", `Snap Trap ${i + 1} can be bought`);
}
check(copiesOwned(many, "snap") === 12 && many.snapReadys.length === 12, "12 Snap Traps, each with its own reset timer", many.snapReadys.length);
check(copyPrice("nail", 7) === Math.round((1650 * 4.5) / 50) * 50, "Nail Posts up to the old 8 keep their old prices", copyPrice("nail", 7));
check(copyPrice("nail", 9) > copyPrice("nail", 8) * 1.3, "copies past the old cap climb steeply", [copyPrice("nail", 8), copyPrice("nail", 9)]);
while (ownedCopies(many).filter((key) => SLOT_IDS.includes(slotOf(many, key))).length < SLOT_IDS.length) buy(many, "nail");
const before = storedCopies(many).length;
check(buy(many, "zapPole") === "Bought" && storedCopies(many).length === before + 1, "with every cell full, a new copy waits in the shed");

// Two Snap Traps on different columns each spring on a bug chewing the fence there, from rows away from the fence.
const snaps = stocked();
buy(snaps, "snap");
check(placeCopy(snaps, "snap:0", "L2-1") && placeCopy(snaps, "snap:1", "L2-6"), "Snap Traps move up to the top row");
// Held against the outer fence (row 3, y 452), so they chew it; a spring takes 36.
const sprung = holdBugsAt(snaps, placedSpots(snaps, "snap").map((at) => ({ x: at.x, y: 452 - 10 })), 0.5);
check(sprung.every((bug) => bug.hp <= 900 - 36), "each Snap Trap springs on the bug chewing the fence in its column", sprung.map((bug) => bug.hp));

// --- Remove: stored, not sold, and its effect stops. ---
const credits = state.credits;
check(storeCopy(state, "snap:0") && slotOf(state, "snap:0") === null, "Snap Trap stored");
check(state.snapOwned && state.credits === credits, "storing keeps the Snap Trap and refunds nothing");
check(!defenseActive(state, "snap") && spotOf(state, "snap") === null, "a stored Snap Trap is out of the yard");
storeCopy(state, "nail:0");
check(nailPostSpots(state)[0] === null, "a stored Nail Post has no spot");

// --- Move and swap; gameplay follows. ---
const homeCell = SLOT_IDS.find((slot) => slot.startsWith("HL") && placeKind(state, "thumper:0", slot) === "move");
check(homeCell && placeCopy(state, "thumper:0", homeCell), "the Thumper moves beside the house", homeCell);
const thumper = spotOf(state, "thumper");
const [nearThumper] = holdBugsAt(state, [{ x: thumper.x, y: thumper.y - 20 }], 4);
check(nearThumper.hp < 900, "the Thumper hits bugs beside the house", nearThumper.hp);
const [dug] = holdBugsAt(state, [{ x: thumper.x, y: 600 }], 4, { kind: "tunneler", dug: true, free: true });
check(dug.dug === false && dug.y < 452, "a digger the house-side Thumper shakes out lands in front of the fences, not in the house yard", { y: Math.round(dug.y), dug: dug.dug });
// A yard with only a Zap Pole beside the house. The second bug is past its range, too far for an arc to jump to.
const lone = newGame();
lone.credits = 1e6;
lone.houseTier = 2;
buy(lone, "zapPole");
placeCopy(lone, "zapPole:0", "HR1-0");
const zap = spotOf(lone, "zapPole");
const [inReach, outOfReach] = holdBugsAt(lone, [{ x: zap.x, y: zap.y - 120 }, { x: zap.x, y: zap.y - 260 }], 2);
check(inReach.hp < 900 && outOfReach.hp === 900, "a Zap Pole measures its range from where it stands", [inReach.hp, outOfReach.hp]);
const a = slotOf(state, "burnerVent:0");
const b = slotOf(state, "lobPot:0");
check(placeKind(state, "burnerVent:0", b) === "swap" && placeCopy(state, "burnerVent:0", b), "the Burner Vent swaps with the Lob Pot");
check(slotOf(state, "burnerVent:0") === b && slotOf(state, "lobPot:0") === a, "swapped pieces trade cells");
const glueCell = slotOf(state, "glue:0");
check(placeKind(state, "glue:0", "HL0-0") === null, "the Glue Patch can't squeeze beside the house");
check(placeKind(state, "glue:0", "L0-0") === null, "the Glue Patch can't hang off the lane edge");
check(SLOT_IDS.some((slot) => slot !== glueCell && placeKind(state, "glue:0", slot)), "the Glue Patch still has lawn cells to move to");

// --- Put back. ---
check(putBack(state, "snap:0") !== null && spotOf(state, "snap") !== null, "Snap Trap put back");

// --- Save round trip, from the phone and from a desktop lane. ---
const loaded = roundTrip(state);
check(loaded.version === SAVE_VERSION && JSON.stringify(loaded.yardLayout) === JSON.stringify(state.yardLayout), "layout survives a save and load");
check(JSON.stringify(placedSpots(loaded, "nail")) === JSON.stringify(placedSpots(state, "nail")), "Nail Posts load where they were");
configureYard(1180, true);
const desktopThumper = spotOf(state, "thumper");
const fromDesktop = roundTrip(saveInPhoneLane(state));
check(JSON.stringify(fromDesktop.yardLayout) === JSON.stringify(state.yardLayout), "a desktop save writes the same layout");
check(Math.abs(unmapLaneX(desktopThumper.x) - thumper.x) < 1e-9, "desktop spots map back to the phone spot");
configureYard(390, false);
check(JSON.stringify(spotOf(fromDesktop, "thumper")) === JSON.stringify(thumper), "loaded on the phone, the moved Thumper is on its phone spot");

// --- v15 saves: fixed slots map to the nearest cell on their side of the wall; what doesn't fit goes to the shed. ---
const old = stocked();
const legacy = JSON.parse(JSON.stringify(old));
legacy.version = 15;
legacy.phase = "arrange";
legacy.snapReady = 1.5;
legacy.scarecrowHp = 40;
for (const key of ["copyCounts", "snapReadys", "popPotsSpent", "lobPotCds", "towerCds", "beeBoxCds", "scarecrowHps"]) delete legacy[key];
legacy.nailHps = [80, 80];
legacy.nailCds = [0, 0];
legacy.yardLayout = { "nail:0": "nail", "nail:1": "nail5", "snap:0": null, "zapPole:0": "zapPole", "glue:0": "glue", "saltRing:0": "saltRing", "sprinkler:0": "sprinkler" };
const migrated = migrateSave(legacy);
check(migrated.copyCounts.snap === 1 && migrated.copyCounts.tower === 1 && migrated.copyCounts.glue === 1, "v15 one-off pieces become one copy each", migrated.copyCounts);
check(migrated.snapReadys[0] === 1.5 && migrated.scarecrowHps[0] === 40, "v15 Snap Trap timer and Scarecrow health carry over", [migrated.snapReadys, migrated.scarecrowHps]);
check(migrated.phase === "shed", "a save left in Arrange yard opens in the Shed");
check(slotOf(migrated, "nail:0").startsWith("HR"), "the home-yard Nail Post stays beside the house, on its side", slotOf(migrated, "nail:0"));
check(slotOf(migrated, "zapPole:0").startsWith("HL"), "the home-yard Zap Pole stays beside the house, on its side", slotOf(migrated, "zapPole:0"));
check(slotOf(migrated, "nail:1").startsWith("L2-"), "a top-row Nail Post lands on the top row", slotOf(migrated, "nail:1"));
check(slotOf(migrated, "sprinkler:0").startsWith("L0-"), "a fence-line Sprinkler stays on the fence line", slotOf(migrated, "sprinkler:0"));
check(slotOf(migrated, "snap:0") === null, "a stored piece stays stored");
check(slotOf(migrated, "glue:0") && slotOf(migrated, "saltRing:0"), "the Glue Patch and Salt Ring find lawn cells", [slotOf(migrated, "glue:0"), slotOf(migrated, "saltRing:0")]);
// Every old copy bought: more lawn pieces than the lawn has cells, so the extras wait in the shed and none are lost.
const crowded = stocked();
for (const [item, cap] of Object.entries({ nail: 8, zapPole: 3, sprinkler: 3, burnerVent: 3 })) while (copiesOwned(crowded, item) < cap) buy(crowded, item);
const crowdedOld = JSON.parse(JSON.stringify(crowded));
crowdedOld.version = 15;
delete crowdedOld.yardLayout;
const crowdedNew = migrateSave(crowdedOld);
const owned = ownedCopies(crowdedNew);
const placed = owned.filter((key) => slotOf(crowdedNew, key));
check(owned.length === ownedCopies(crowded).length, "migration keeps every copy owned", [owned.length, ownedCopies(crowded).length]);
check(placed.filter((key) => slotOf(crowdedNew, key).startsWith("L")).length <= LAWN_ROWS * LAWN_COLS, "no more lawn pieces than lawn cells");
check(storedCopies(crowdedNew).length === owned.length - placed.length, "the rest wait in the shed", storedCopies(crowdedNew));

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("arrange ok: grid of 42, any piece in any cell, unlimited copies, remove and put back, move and swap, gameplay from new cells, save round trip (phone and desktop), v15 migration");
