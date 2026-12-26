// Arrange yard: moving, swapping, storing and putting back defenses, the spot rules for fence- and lane-tied
// pieces, gameplay following the new spots, and the layout surviving a save round trip and the v12 migration.
import { buy, defenseActive, burnerSpots, migrateSave, nailPostSpots, newGame, saveInPhoneLane, startWave, tick } from "../src/game.ts";
import { placeCopy, placeKind, placedSpots, putBack, slotOf, spotOf, storeCopy, storedCopies } from "../src/arrange.ts";
import { MAX_COPIES, SLOT_IDS, copySpots, defenseSpots, fenceRow, slotAllows, slotZone } from "../src/layout.ts";
import { configureYard, unmapLaneX } from "../src/yard.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

function stocked({ nails = 8, sprinklers = 3, burners = 1 } = {}) {
  const state = newGame();
  state.credits = 1e9;
  state.stars = Array(50).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "fence", "fence2", "fence3"]) buy(state, item);
  for (const item of ["glue", "saltRing", "snap", "popPots", "thumper", "lobPot", "scarecrow", "yardLamp", "beeBox"]) buy(state, item);
  for (let i = 0; i < nails; i++) buy(state, "nail");
  for (let i = 0; i < MAX_COPIES.zapPole; i++) buy(state, "zapPole");
  for (let i = 0; i < sprinklers; i++) buy(state, "sprinkler");
  for (let i = 0; i < burners; i++) buy(state, "burnerVent");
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

/** A tough walker held at each spot for a second. Returns the bugs. */
function holdBugsAt(state, spots, seconds = 1) {
  startWave(state);
  state.time = 9999;
  state.spawned = Number.MAX_SAFE_INTEGER;
  const bugs = spots.map((spot, i) => ({ ...structuredClone(template), id: 9000 + i, alive: true, kind: "slime", hp: 900, maxHp: 900, ironback: false, bonus: true, dug: false, faded: false, pebble: 0, crystalHp: 0, x: spot.x, y: spot.y }));
  state.bugs = bugs;
  for (let i = 0; i < 60 * seconds; i++) {
    bugs.forEach((bug, n) => Object.assign(bug, { x: spots[n].x, y: spots[n].y }));
    tick(state, 1 / 60, false);
  }
  return bugs;
}

const roundTrip = (game) => migrateSave(JSON.parse(JSON.stringify(game)));

// --- Out of the box every copy stands where it always has. ---
const state = stocked();
const spots = defenseSpots(state);
for (const id of ["glue", "saltRing", "snap", "popPots", "thumper", "lobPot", "tower", "scarecrow", "yardLamp", "beeBox"]) {
  check(JSON.stringify(spotOf(state, id)) === JSON.stringify(spots[id]), `${id} starts on its usual spot`, { now: spotOf(state, id), was: spots[id] });
}
for (const id of ["nail", "zapPole", "sprinkler"]) {
  check(JSON.stringify(placedSpots(state, id)) === JSON.stringify(copySpots(state, id, MAX_COPIES[id])), `every ${id} starts on its usual spot`);
}

// --- Spot rules. ---
for (const slot of SLOT_IDS) {
  const zone = slotZone(slot);
  if (zone !== "front" && zone !== "fenceLawn") check(!slotAllows(slot, "snap"), `Snap Trap stays on the fence line, not slot ${slot}`);
  if (zone === "home") for (const id of ["snap", "popPots", "thumper", "sprinkler", "burnerVent", "saltRing", "glue"]) check(!slotAllows(slot, id), `${id} never goes behind the fences (slot ${slot})`);
  if (slot !== "saltRing") check(!slotAllows(slot, "saltRing"), `Salt Ring keeps its fence slot, not ${slot}`);
  if (slot !== "glue") check(!slotAllows(slot, "glue"), `Glue Patch keeps its slot, not ${slot}`);
}
for (const slot of ["scarecrow", "yardLamp", "beeBox"]) check(!slotAllows(slot, "zapPole"), `Zap Pole can't stand where the outer fence is out of reach (${slot})`);
check(placeKind(state, "snap:0", "lobPot") === null, "Snap Trap can't move onto the lawn");
check(placeKind(state, "burnerVent:0", "tower") === null, "Burner Vent can't move behind the fences");
check(placeKind(state, "glue:0", "saltRing") === null, "Glue Patch and Salt Ring can't trade places");
check(placeKind(state, "nail:0", "nail") === null, "a piece can't move onto its own spot");

// --- Remove: stored, not sold, and its effect stops. ---
const credits = state.credits;
check(storeCopy(state, "snap:0") && slotOf(state, "snap:0") === null, "Snap Trap stored");
check(state.snapOwned && state.credits === credits, "storing keeps the Snap Trap and refunds nothing");
check(!defenseActive(state, "snap") && spotOf(state, "snap") === null, "a stored Snap Trap is out of the yard");
check(storedCopies(state).includes("snap:0"), "Snap Trap waits in the shed");
storeCopy(state, "nail:0");
check(nailPostSpots(state)[0] === null && nailPostSpots(state).filter(Boolean).length === 7, "a stored Nail Post leaves the other seven");
state.wave = 22;
startWave(state);
const fired = new Set();
for (let i = 0; i < 60 * 20 && state.phase === "play"; i++) {
  tick(state, 1 / 60, false);
  for (const shot of state.shots) if (shot.look === "nailPost") nailPostSpots(state).forEach((post, n) => post && Math.hypot(shot.x - post.x, shot.y - post.y) < 8 && fired.add(n));
}
check(!fired.has(0) && fired.size >= 5, "the stored Nail Post never fires, the rest do", [...fired]);

// --- Move: gameplay follows. The Thumper takes the Snap Trap's spot. ---
const thumperWas = spotOf(state, "thumper");
check(placeKind(state, "thumper:0", "snap") === "move" && placeCopy(state, "thumper:0", "snap"), "Thumper moves into the free Snap Trap spot");
const thumperNow = spotOf(state, "thumper");
check(thumperNow.x !== thumperWas.x, "Thumper stands somewhere new", { thumperWas, thumperNow });
const [atNew] = holdBugsAt(state, [{ x: thumperNow.x, y: thumperNow.y - 20 }], 4);
check(atNew.hp < 900, "Thumper hits bugs at its new spot", atNew.hp);

// --- Swap. ---
const a = slotOf(state, "nail:1");
const b = slotOf(state, "nail:2");
check(placeKind(state, "nail:1", b) === "swap" && placeCopy(state, "nail:1", b), "two Nail Posts swap");
check(slotOf(state, "nail:1") === b && slotOf(state, "nail:2") === a, "swapped Nail Posts trade slots");

// --- Put back. ---
check(putBack(state, "snap:0") !== null && spotOf(state, "snap") !== null, "Snap Trap put back");
check(putBack(state, "nail:0") === "nail", "Nail Post 1 goes back to its own spot");

// --- Zap Poles: the third stands in its own slot, arcs from there, and can be stored and put back. ---
const poles = stocked();
check(MAX_COPIES.zapPole === 3 && slotOf(poles, "zapPole:2") === "zapPole3", "Zap Pole 3 stands in its own slot", slotOf(poles, "zapPole:2"));
const thirdPole = placedSpots(poles, "zapPole")[2];
const [zapped] = holdBugsAt(poles, [{ x: thirdPole.x, y: thirdPole.y - 30 }]);
check(zapped.hp < 900 && poles.zapPoleCds[2] > 0, "Zap Pole 3 arcs at a bug beside it", { hp: zapped.hp, cds: poles.zapPoleCds });
check(poles.zapFlashes.some((flash) => flash.fromId === -3 && Math.abs(flash.x - thirdPole.x) < 1e-9), "Zap Pole 3's arc leaves from its own pole");
check(storeCopy(poles, "zapPole:2") && placedSpots(poles, "zapPole")[2] === null, "Zap Pole 3 stored");
check(putBack(poles, "zapPole:2") === "zapPole3", "Zap Pole 3 goes back to its own spot");
check(placeKind(poles, "zapPole:2", "zapPole2") === "swap", "Zap Poles 2 and 3 can swap");

// --- Burner Vents: the lawn is full, so the later ones wait until room is made. ---
const full = stocked({ burners: 3 });
// The retired Lookout Bell and Repair Bench left their spots free, so only one copy waits now.
check(storedCopies(full).length === 1, "fully bought yard: one copy waits in the shed", storedCopies(full));
for (const key of storedCopies(full)) storeCopy(full, key);
storeCopy(full, "sprinkler:1");
storeCopy(full, "nail:6");
storeCopy(full, "nail:7");
for (const key of ["burnerVent:0", "burnerVent:1", "burnerVent:2"]) if (slotOf(full, key) === null) putBack(full, key);
for (const key of ["burnerVent:1", "burnerVent:2"]) {
  const own = { "burnerVent:1": "burnerVent2", "burnerVent:2": "burnerVent3" }[key];
  if (slotOf(full, key) !== own && placeKind(full, key, own)) placeCopy(full, key, own);
}
check(burnerSpots(full).length === 3, "three Burner Vents stand in the yard", burnerSpots(full).length);
const flames = holdBugsAt(full, burnerSpots(full).map((vent) => ({ x: vent.x, y: vent.y - 20 })));
flames.forEach((bug, i) => check(bug.hp < 900, `Burner Vent ${i + 1} burns a bug in its flame`, bug.hp));

// --- Open spots: free ground over the Glue Patch, Salt Ring and fence-line slots, usable once those are clear. ---
const open = stocked();
check(placeKind(open, "nail:0", "open2") === null, "the Glue Patch's band is taken while the patch stands there");
storeCopy(open, "glue:0");
check(placeKind(open, "nail:0", "open2") === "move" && placeCopy(open, "nail:0", "open2"), "a Nail Post moves onto the open lawn once the Glue Patch is stored");
check(putBack(open, "glue:0") === null, "the Glue Patch can't go back over the Nail Post");
check(placeKind(open, "snap:0", "open5") === null, "the Salt Ring's band is taken while the ring stands there");
storeCopy(open, "saltRing:0");
check(placeCopy(open, "snap:0", "open5"), "the Snap Trap moves to the open fence-line spot");
check(placeKind(open, "nail:1", "open8") === null, "the raised spot is taken while a Sprinkler stands below it");
storeCopy(open, "sprinkler:0");
check(placeCopy(open, "nail:1", "open8"), "a Nail Post stands over the empty Sprinkler slot");
check(!slotAllows("open8", "sprinkler") && slotAllows("open5", "sprinkler"), "raised spots leave fence-line pieces to the slots below them");
check(placeCopy(open, "zapPole:1", "open3"), "a Zap Pole moves onto the open lawn");
const openPosts = nailPostSpots(open);
const [postBug] = holdBugsAt(open, [{ x: openPosts[1].x, y: openPosts[1].y - 60 }], 3);
check(postBug.hp < 900, "the Nail Post on the raised spot shoots", postBug.hp);
const pole = placedSpots(open, "zapPole")[1];
const [poleBug] = holdBugsAt(open, [{ x: pole.x + 40, y: pole.y - 60 }], 2);
check(poleBug.hp < 900 && open.zapPoleCds[1] > 0, "the Zap Pole on the open lawn arcs from where it stands", { hp: poleBug.hp, cds: open.zapPoleCds });
const snapAt = spotOf(open, "snap");
check(Math.abs(snapAt.y - spotOf(stocked(), "snap").y) <= 6, "the open fence-line spot keeps the Snap Trap at the fence", snapAt);
check(JSON.stringify(roundTrip(open).yardLayout) === JSON.stringify(open.yardLayout), "open spots survive a save and load");

// --- A new fence row keeps every piece in its slot, and lawn pieces follow the outer fence. ---
const rows = stocked();
storeCopy(rows, "snap:0");
placeCopy(rows, "thumper:0", "snap");
const beforeRow = JSON.stringify(rows.yardLayout);
const yBefore = spotOf(rows, "thumper").y;
rows.fence3Owned = false;
check(JSON.stringify(rows.yardLayout) === beforeRow && fenceRow(rows) === 1, "losing a fence row keeps the layout");
check(spotOf(rows, "thumper").y === yBefore + 48, "lawn pieces move down with the outer fence", spotOf(rows, "thumper").y - yBefore);
rows.fence3Owned = true;

// --- Save round trip, from the phone and from a desktop lane. ---
const loaded = roundTrip(state);
check(JSON.stringify(loaded.yardLayout) === JSON.stringify(state.yardLayout), "layout survives a save and load");
check(JSON.stringify(placedSpots(loaded, "nail")) === JSON.stringify(placedSpots(state, "nail")), "Nail Posts load where they were");
storeCopy(state, "burnerVent:0");
check(slotOf(roundTrip(state), "burnerVent:0") === null, "a stored piece stays stored after loading");
configureYard(1180, true);
const desktopThumper = spotOf(state, "thumper");
const fromDesktop = roundTrip(saveInPhoneLane(state));
check(JSON.stringify(fromDesktop.yardLayout) === JSON.stringify(state.yardLayout), "a desktop save writes the same layout");
check(Math.abs(unmapLaneX(desktopThumper.x) - thumperNow.x) < 1e-9, "desktop spots map back to the phone spot", { desktop: unmapLaneX(desktopThumper.x), phone: thumperNow.x });
configureYard(390, false);
check(JSON.stringify(spotOf(fromDesktop, "thumper")) === JSON.stringify(thumperNow), "loaded on the phone, the moved Thumper is on its phone spot");

// --- v12 saves: every piece keeps its spot, the one Burner Vent becomes copy 1. ---
const v12 = stocked();
const v12Spots = Object.fromEntries(["snap", "thumper", "glue", "tower", "scarecrow"].map((id) => [id, spotOf(v12, id)]));
const v12Nails = JSON.stringify(placedSpots(v12, "nail"));
const raw = { ...JSON.parse(JSON.stringify(v12)), version: 12, phase: "arrange" };
delete raw.yardLayout;
delete raw.burnerVents;
const migrated = migrateSave(raw);
check(migrated.burnerVents === 1 && migrated.burnerVentOwned, "v12 Burner Vent becomes one copy", migrated.burnerVents);
check(storedCopies(migrated).length === 0, "v12 save: nothing goes to the shed", storedCopies(migrated));
for (const [id, at] of Object.entries(v12Spots)) check(JSON.stringify(spotOf(migrated, id)) === JSON.stringify(at), `v12 ${id} keeps its spot`);
check(JSON.stringify(placedSpots(migrated, "nail")) === v12Nails, "v12 Nail Posts keep their spots");
check(migrated.phase === "shed", "a save left in Arrange yard opens in the Shed", migrated.phase);
const none = migrateSave({ ...newGame(), version: 12, yardLayout: undefined, burnerVents: undefined });
check(none.burnerVents === 0 && Object.keys(none.yardLayout).length === 0, "v12 without defenses: empty layout");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("arrange ok: spot rules, remove and put back, move and swap, gameplay at new spots, open spots, three Zap Poles, three Burner Vents, fence rows, save round trip (phone and desktop), v12 migration");
