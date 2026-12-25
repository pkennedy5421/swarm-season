// Up to 8 Nail Posts, 2 Zap Poles, 3 Sprinklers and 3 Burner Vents: the Shed stops at the cap, each copy costs
// more, and every copy works from its own spot in a wave.
import { PRICES } from "../src/data.ts";
import { burnerSpots, buy, copiesOwned, copyPrice, newGame, nailPostSpots, sprinklerSpots, startWave, tick } from "../src/game.ts";
import { MAX_COPIES, copySpots, zapPoleReaches } from "../src/layout.ts";
import { storedCopies } from "../src/arrange.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

const state = newGame();
state.credits = 1_000_000;
state.stars = Array(50).fill(3);
state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
for (const house of ["cabin", "cottage", "farmhouse", "brick"]) buy(state, house);
for (const item of ["fence", "fence2", "fence3"]) buy(state, item);

for (const id of Object.keys(MAX_COPIES)) {
  check(copyPrice(id, 0) === PRICES[id], `${id}: first copy at the listed price`, copyPrice(id, 0));
  let last = 0;
  for (let i = 0; i < MAX_COPIES[id] + 2; i++) {
    const before = state.credits;
    const price = copyPrice(id, copiesOwned(state, id));
    const result = buy(state, id);
    if (i < MAX_COPIES[id]) {
      check(result === "Bought" && before - state.credits === price, `${id} #${i + 1}: bought at ${price}`, result);
      check(price > last, `${id} #${i + 1}: costs more than the one before`, { price, last });
      last = price;
    } else {
      check(result !== "Bought" && state.credits === before, `${id}: no copy past ${MAX_COPIES[id]}`, result);
    }
  }
  check(copiesOwned(state, id) === MAX_COPIES[id], `${id}: owns the cap`, copiesOwned(state, id));
  check(new Set(copySpots(state, id, MAX_COPIES[id]).map((s) => `${s.x},${s.y}`)).size === MAX_COPIES[id], `${id}: every copy has its own spot`);
}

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
      if (Math.hypot(shot.x - post.x, shot.y - post.y) < 8) shotsFrom.add(n);
    });
  }
}
check(shotsFrom.size === MAX_COPIES.nail, `all ${MAX_COPIES.nail} Nail Posts fired`, [...shotsFrom]);

/** A tough walker held still at each spot for a second, with nothing else in the yard. */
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

check(storedCopies(state).length === 0, "nothing waits in the shed", storedCopies(state));
check(burnerSpots(state).length === MAX_COPIES.burnerVent, "every Burner Vent stands in the yard", burnerSpots(state).length);
burnerSpots(state).forEach((vent, i) => {
  const [bug] = holdBugsAt([{ x: vent.x, y: vent.y - 20 }]);
  check(bug.hp < 900, `burner vent ${i + 1} burns a bug in its flame`, bug.hp);
});

holdBugsAt(sprinklerSpots(state)).forEach((bug, i) => check(bug.hp < 900, `sprinkler ${i + 1} hurts a bug on it`, bug.hp));
zapPoleReaches(state, MAX_COPIES.zapPole).forEach((reach, i) => {
  const [bug] = holdBugsAt([reach]);
  check(bug.hp < 900 && state.zapPoleCds[i] > 0, `zap pole ${i + 1} arcs at a bug in its reach`, { hp: bug.hp, cds: state.zapPoleCds });
});

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`copies ok: ${MAX_COPIES.nail} Nail Posts, ${MAX_COPIES.zapPole} Zap Poles, ${MAX_COPIES.sprinkler} Sprinklers, ${MAX_COPIES.burnerVent} Burner Vents, each working from its own spot`);
