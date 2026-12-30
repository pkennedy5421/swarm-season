// Three evenly spaced columns beside each side of the house: existing v22 saves keep their places, and every
// standing defense works from each added cell on the phone and on desktop.
import assert from "node:assert/strict";
import { SAVE_VERSION } from "../src/data.ts";
import { buy, migrateSave, newGame, startWave, tick } from "../src/game.ts";
import { copyKey, ownedCopies, placeCopy, placeKind, putBack, slotOf, spotOf, storeCopy } from "../src/arrange.ts";
import { ARRANGE_PIECES, FENCE_Y, FLAT_PIECES, HOME_COLS, HOME_ROWS, HOUSE_PIECES, SLOT_IDS, cellBox, slotAllows, slotPlacement } from "../src/layout.ts";
import { configureYard, laneScale, mapLaneX } from "../src/yard.ts";

const clone = (value) => JSON.parse(JSON.stringify(value));
const STANDING = ARRANGE_PIECES.filter((piece) => !FLAT_PIECES.includes(piece) && !HOUSE_PIECES.includes(piece));
const ADDED = ["HL", "HR"].flatMap((side) => Array.from({ length: HOME_ROWS }, (_, row) => `${side}${row}-2`));

function alone(piece) {
  const state = newGame();
  state.credits = 1e12;
  state.stars = Array(50).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
  for (const house of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress"]) assert.equal(buy(state, house), "Bought", house);
  assert.equal(buy(state, "fence"), "Bought");
  assert.equal(buy(state, piece), "Bought", piece);
  // Houses bring a Watchtower; keep only the defense under test. The house itself has no roof guns in these fights.
  for (const key of ownedCopies(state)) if (key !== copyKey(piece, 0)) storeCopy(state, key);
  state.houseTier = 2;
  return state;
}

configureYard(390, false);
assert.equal(SAVE_VERSION, 27);
assert.equal(SLOT_IDS.length, 42);
assert.equal(new Set(SLOT_IDS).size, 42);

// Where the two original columns stood before the third was added.
const originalX = { HL: [59.25, 83.75], HR: [306.25, 330.75] };
for (const side of ["HL", "HR"]) {
  for (let row = 0; row < HOME_ROWS; row++) {
    const slots = Array.from({ length: HOME_COLS }, (_, col) => `${side}${row}-${col}`);
    const boxes = slots.map((slot) => cellBox(0, slot));
    const centers = boxes.map((box) => (box[0] + box[2]) / 2).sort((a, b) => a - b);
    assert.ok(Math.abs(centers[1] - centers[0] - (centers[2] - centers[1])) < 1e-9, `${side} row ${row}: evenly spaced`);
    for (const box of boxes) {
      assert.ok(Math.abs(box[2] - box[0] - (boxes[0][2] - boxes[0][0])) < 1e-9);
      assert.equal(box[1], boxes[0][1]);
      assert.equal(box[3], boxes[0][3]);
    }
    // Existing copies keep their slot ids and move only slightly to make room for clear gaps.
    for (const col of [0, 1]) {
      const x = slotPlacement(0, `${side}${row}-${col}`, "nail").x;
      assert.ok(Math.abs(x - originalX[side][col]) <= 12, `${side}${row}-${col}: existing column moved too far`);
    }
    const added = slotPlacement(0, `${side}${row}-2`, "nail").x;
    assert.ok(Math.abs(added - 195) < Math.abs(originalX[side][side === "HL" ? 1 : 0] - 195), "added column is nearest the house");
  }
}

// A full v22 yard from before the added columns, with one copy stored, loads unchanged and can use the new cells.
{
  const old = newGame();
  old.credits = 1e12;
  old.stars = Array(50).fill(3);
  old.houseTier = 2;
  const original = SLOT_IDS.filter((slot) => !ADDED.includes(slot));
  // Fill every original cell with standing pieces.
  for (let i = 0; i < original.length + 1; i++) assert.equal(buy(old, i % 2 ? "nail" : "snap"), "Bought");
  ownedCopies(old).forEach((key, i) => { old.yardLayout[key] = original[i] ?? null; });
  old.phase = "shed";
  for (const phase of ["shed", "play"]) {
    const raw = clone(old);
    raw.phase = phase;
    const loaded = migrateSave(raw);
    assert.equal(loaded.version, SAVE_VERSION);
    assert.deepEqual(loaded.yardLayout, old.yardLayout, `v22 ${phase}: every copy keeps its cell`);
  }
  const loaded = migrateSave(clone(old));
  const stored = ownedCopies(loaded).find((key) => slotOf(loaded, key) === null);
  assert.ok(ADDED.includes(putBack(loaded, stored)), "a stored copy can be put back into an added cell");
  assert.deepEqual(migrateSave(clone(loaded)).yardLayout, loaded.yardLayout);
}

const probe = alone("nail");
probe.wave = 22;
startWave(probe);
let template = null;
for (let i = 0; i < 60 * 20 && !template; i++) {
  tick(probe, 1 / 60, false);
  template = probe.bugs.find((bug) => bug.alive && !bug.ironback) ?? null;
}
assert.ok(template);
template = clone(template);

function fight(state, spot, seconds, { kind = "nibbler", free = false } = {}) {
  startWave(state);
  state.time = 9999;
  state.spawned = Number.MAX_SAFE_INTEGER;
  const bug = { ...clone(template), id: 9000, alive: true, kind, hp: 5000, maxHp: 5000, ironback: false, bonus: true, dug: false, faded: false, pebble: 0, crystalHp: 0, x: spot.x, y: spot.y };
  state.bugs = [bug];
  for (let i = 0; i < 60 * seconds; i++) {
    if (!free) Object.assign(bug, { x: spot.x, y: spot.y });
    tick(state, 1 / 60, false);
  }
  return { bug };
}

let cases = 0;
for (const [view, setView] of [["phone", () => configureYard(390, false)], ["desktop", () => configureYard(1068, true)]]) {
  setView();
  for (const slot of ADDED) {
    for (const piece of FLAT_PIECES) assert.equal(slotAllows(slot, piece), false, `${piece}: ground marks stay on the lawn`);
    for (const piece of STANDING) {
      const label = `${view} ${piece} in ${slot}`;
      const state = alone(piece);
      const key = copyKey(piece, 0);
      assert.ok(storeCopy(state, key), label);
      assert.equal(placeKind(state, key, slot), "move", label);
      assert.ok(placeCopy(state, key, slot), label);
      const at = spotOf(state, piece);
      assert.deepEqual(at, slotPlacement(0, slot, piece), label);

      const other = piece === "nail" ? "tower" : "nail";
      if (slotOf(state, copyKey(other, 0)) === null && ownedCopies(state).includes(copyKey(other, 0))) putBack(state, copyKey(other, 0));
      else buy(state, other);
      const otherSlot = slotOf(state, copyKey(other, 0));
      assert.equal(placeKind(state, copyKey(other, 0), slot), "swap", label);
      assert.ok(placeCopy(state, copyKey(other, 0), slot), label);
      assert.equal(slotOf(state, key), otherSlot, label);
      assert.ok(placeCopy(state, key, slot), label);
      storeCopy(state, copyKey(other, 0));

      const inward = slot.startsWith("HL") ? 1 : -1;
      if (piece === "snap") {
        const { bug } = fight(state, { x: at.x, y: FENCE_Y - 10 }, 0.5);
        assert.ok(bug.hp < 5000 && state.snapReadys[0] > 0, `${label}: springs on a bug chewing the fence in its column`);
      } else if (piece === "scarecrow") {
        const hp = state.scarecrowHps[0];
        state.fenceOwned = false;
        fight(state, { x: at.x, y: at.y }, 0.5);
        assert.ok(state.scarecrowHps[0] < hp, `${label}: takes the hit from a bug beside it`);
      } else if (piece === "yardLamp") {
        const start = { x: at.x + inward * 50 * laneScale(), y: at.y - 60 };
        const { bug } = fight(state, start, 0.1, { kind: "moth", free: true });
        const control = clone(state);
        storeCopy(control, key);
        const plain = fight(control, start, 0.1, { kind: "moth", free: true }).bug;
        assert.ok((plain.x - bug.x) * inward > 0, `${label}: draws a moth toward the lamp`);
      } else if (piece === "beeBox") {
        const { bug } = fight(state, { x: at.x, y: 300 }, 1, { kind: "moth" });
        assert.ok(bug.hp < 5000, `${label}: bees attack a flyer`);
      } else {
        // Without the fence, a bug can reach the house yard beside the piece.
        state.fenceOwned = false;
        const { bug } = fight(state, { x: at.x, y: at.y - 20 }, 4);
        // Compare with an original cell in the same row. On desktop, bugs stop at the house line above the bottom row.
        const reference = alone(piece);
        const referenceSlot = `${slot.slice(0, 4)}0`;
        storeCopy(reference, key);
        assert.ok(placeCopy(reference, key, referenceSlot), label);
        reference.fenceOwned = false;
        const refAt = spotOf(reference, piece);
        const expected = fight(reference, { x: refAt.x, y: refAt.y - 20 }, 4).bug;
        assert.ok(Math.abs(bug.hp - expected.hp) < 1e-6, `${label}: same damage as ${referenceSlot} (${bug.hp} vs ${expected.hp})`);
        if (view === "phone" || slot[2] !== "2") {
          assert.ok(bug.hp < 5000, `${label}: damages a nearby bug (${bug.hp})`);
        }
      }

      storeCopy(state, key);
      const stored = fight(state, { x: at.x, y: at.y - 20 }, 1);
      assert.equal(stored.bug.hp, 5000, `${label}: stored copy stops fighting`);
      cases++;
    }
  }
}
configureYard(390, false);

// Projectile origins on the first firing tick.
for (const slot of ADDED) {
  for (const [piece, look] of [["nail", "nailPost"], ["tower", "tower"], ["lobPot", "lobPot"]]) {
    const state = alone(piece);
    if (slotOf(state, copyKey(piece, 0)) !== slot) assert.ok(placeCopy(state, copyKey(piece, 0), slot));
    const at = spotOf(state, piece);
    startWave(state);
    state.time = 9999;
    state.spawned = Number.MAX_SAFE_INTEGER;
    state.bugs = [{ ...clone(template), id: 9000, alive: true, kind: "nibbler", hp: 5000, maxHp: 5000, ironback: false, bonus: true, dug: false, faded: false, x: mapLaneX(195), y: 300 }];
    let shot = null;
    for (let i = 0; i < 120 && !shot; i++) {
      tick(state, 1 / 60, false);
      shot = state.shots.find((each) => each.look === look) ?? null;
    }
    assert.ok(shot, `${piece} in ${slot} fires`);
    const x = shot.x - shot.vx / 60;
    const y = shot.y - shot.vy / 60;
    assert.ok(Math.hypot(x - at.x, y - at.y) < 1 || Math.hypot(shot.x - at.x, shot.y - at.y) < 1, `${piece} in ${slot}: shot starts at its cell`);
  }
}

console.log(`house columns ok: 3 evenly spaced columns each side, v22 saves keep their cells, ${cases} placement and combat cases on phone and desktop`);
