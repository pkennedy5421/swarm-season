// Every yard defense can be bought again and again: each copy costs more, works from its own cell in a wave, and
// once the grid is full the rest wait in the shed.
import { PRICES } from "../src/data.ts";
import { burnerSpots, buy, copiesOwned, copyPrice, newGame, nailPostSpots, sprinklerSpots, startWave, tick } from "../src/game.ts";
import { ARRANGE_PIECES, HOUSE_SLOTS, SLOT_IDS } from "../src/layout.ts";
import { ownedCopies, placedSpots, slotOf, storedCopies } from "../src/arrange.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

const state = newGame();
state.credits = 1e12;
state.stars = Array(50).fill(3);
state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
for (const house of ["cabin", "cottage", "farmhouse", "brick", "homestead"]) buy(state, house);
for (const item of ["fence", "fence2", "fence3"]) buy(state, item);

// Two of every piece (the Watchtower's first came with the Homestead), each dearer than the last.
for (const id of ARRANGE_PIECES) {
  if (id !== "tower") check(copyPrice(id, 0) === PRICES[id], `${id}: first copy at the listed price`, copyPrice(id, 0));
  let last = 0;
  while (copiesOwned(state, id) < 2) {
    const price = copyPrice(id, copiesOwned(state, id));
    const before = state.credits;
    check(buy(state, id) === "Bought" && before - state.credits === price, `${id} #${copiesOwned(state, id)}: bought at ${price}`);
    check(price > last, `${id}: each copy costs more`, { price, last });
    last = price;
  }
}
// Two of each of the 14 grid defenses is 28 pieces, and two Flood Lights fill the house mounts; four more Nail Posts make six, and other defenses fill the rest.
for (let i = 0; i < 4; i++) buy(state, "nail");
while (ownedCopies(state).length < SLOT_IDS.length + HOUSE_SLOTS.length) {
  const id = ["sprinkler", "zapPole", "burnerVent", "scarecrow"].sort((a, b) => copiesOwned(state, a) - copiesOwned(state, b))[0];
  if (buy(state, id) !== "Bought") break;
}
check(ownedCopies(state).length === SLOT_IDS.length + HOUSE_SLOTS.length && ownedCopies(state).every((key) => slotOf(state, key)), "every piece bought so far stands in its own cell", storedCopies(state));

// Every Nail Post shoots during a real wave.
state.wave = 22;
startWave(state);
const posts = nailPostSpots(state);
const shotsFrom = new Set();
let template = null;
for (let i = 0; i < 60 * 30 && state.phase === "play"; i++) {
  tick(state, 1 / 60, false);
  const first = state.bugs.find((bug) => bug.alive && !bug.ironback);
  if (!template && first) template = structuredClone(first);
  for (const shot of state.shots) {
    if (shot.look !== "nailPost") continue;
    posts.forEach((post, n) => {
      if (post && Math.hypot(shot.x - post.x, shot.y - post.y) < 8) shotsFrom.add(n);
    });
  }
}
check(shotsFrom.size === 6, "all 6 Nail Posts fired", [...shotsFrom]);

/** A tough walker held still at each spot for a second. */
function holdBugsAt(spots) {
  startWave(state);
  state.time = 9999;
  state.spawned = Number.MAX_SAFE_INTEGER;
  const bugs = spots.map((spot, i) => ({ ...structuredClone(template), id: 9000 + i, alive: true, kind: "slime", hp: 900, maxHp: 900, ironback: false, bonus: true, dug: false, faded: false, pebble: 0, crystalHp: 0, x: spot.x, y: spot.y }));
  state.bugs = bugs;
  for (let i = 0; i < 60; i++) {
    bugs.forEach((bug, n) => Object.assign(bug, { x: spots[n].x, y: spots[n].y }));
    tick(state, 1 / 60, false);
  }
  return bugs;
}

holdBugsAt(burnerSpots(state).map((vent) => ({ x: vent.x, y: vent.y - 20 }))).forEach((bug, i) => check(bug.hp < 900, `burner vent ${i + 1} burns a bug in its flame`, bug.hp));
holdBugsAt(sprinklerSpots(state)).forEach((bug, i) => check(bug.hp < 900, `sprinkler ${i + 1} hurts a bug on it`, bug.hp));
placedSpots(state, "zapPole").forEach((pole, i) => {
  const [bug] = holdBugsAt([pole]);
  check(bug.hp < 900 && state.zapPoleCds[i] > 0, `zap pole ${i + 1} arcs at a bug beside it`, { hp: bug.hp, cds: state.zapPoleCds });
});

// Keep buying: the grid fills, and then copies wait in the shed.
while (ownedCopies(state).filter((key) => SLOT_IDS.includes(slotOf(state, key))).length < SLOT_IDS.length) buy(state, "sprinkler");
check(buy(state, "beeBox") === "Bought" && storedCopies(state).includes(`beeBox:${copiesOwned(state, "beeBox") - 1}`), "a copy bought with the grid full waits in the shed");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`copies ok: every defense buys again at a rising price, ${SLOT_IDS.length} cells fill, then copies wait in the shed; every copy works from its own cell`);
