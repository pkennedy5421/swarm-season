// Fails if a yard grid cell, holding any piece it takes, reaches a fence row, the house, a roof mount, the HUD or a
// side of the yard, if pieces in different cells could overlap, or if a full or rearranged yard overlaps. Also fails
// if a roof gun is off its house roof, or if the held house gun is off the roof of house tiers 1-10. Phone and the wide desktop yard, 1-3 fence rows.
import { readFileSync } from "node:fs";
import {
  ARRANGE_PIECES, FENCE_ART, FENCE_Y, FENCE2_Y, FENCE3_Y, FLAT_PIECES, HOUSE_GROUND, HOUSE_PIECES, HOUSE_SLOTS, PIECE_ART, SIDE_CLEAR, SLOT_IDS,
  HOME_WALL_BELOW, houseGunAt, houseGunRect, houseMountPlacement, isHouseSlot, decoyPosition, grownHouseWidth, homeCellRect, houseHealthY, isLawnSlot, pieceRect, placementRect, roofGun2At, roofGunAt, roofGunRect, roofScale, searchlightAt, slotAllows, slotPlacement,
} from "../src/layout.ts";
import { configureYard, defenseScale, laneCenterX, laneLeftX, laneRightX, laneWidth, pieceScale } from "../src/yard.ts";
import { ownedCopies, parseCopyKey, placeCopy, placeKind, putBack, slotOf, storeCopy, storedCopies } from "../src/arrange.ts";
import { buy, newGame } from "../src/game.ts";

// World-unit reach of the phone HUD into the yard: top boxes, guns stacking up from the bottom left, helpers from
// the bottom right. On shorter phones the button stacks move out to the sides.
const PHONE_HUD = {
  topBar: [0, 0, 390, 126],
  gunStack: [0, FENCE_Y + FENCE_ART.below, 46, 780],
  helperStack: [344, 660, 390, 780],
};

// Wide desktop (style.css): side margins hold the buttons, and the open top boxes end 134px down the yard.
const SIDE_PAD = 202;
const DUO_SIDE_PAD = 168;
const TOP_BOXES_PX = 134;
const DESKTOP_VIEWS = [[1024, 659], [1280, 800], [1440, 900], [1920, 1080]];
const DUO_VIEWS = [[951, 669]];
// Touching boxes on the phone may pick up float error once spread on desktop.
const EPS = 1e-6;
const overlaps = (a, b) => a[0] < b[2] - EPS && b[0] < a[2] - EPS && a[1] < b[3] - EPS && b[1] < a[3] - EPS;

const aspects = {};
for (let tier = 1; tier <= 8; tier++) {
  const png = readFileSync(new URL(`../public/sprites/house${tier}.png`, import.meta.url));
  aspects[tier] = png.readUInt32BE(20) / png.readUInt32BE(16);
}

function houseRect(tier) {
  const aspect = aspects[tier];
  const w = Math.min(laneWidth() - 36, grownHouseWidth(tier, aspect, pieceScale()));
  return [laneCenterX() - w / 2, HOUSE_GROUND - w * aspect, laneCenterX() + w / 2, HOUSE_GROUND];
}

const ROWS = [
  { fence2Owned: false, fence3Owned: false, lines: [FENCE_Y] },
  { fence2Owned: true, fence3Owned: false, lines: [FENCE_Y, FENCE2_Y] },
  { fence2Owned: true, fence3Owned: true, lines: [FENCE_Y, FENCE2_Y, FENCE3_Y] },
];

const VIEWS = [["phone", () => configureYard(390, false), PHONE_HUD]];
for (const [vw, vh] of DESKTOP_VIEWS) {
  const yardW = Math.min(vw - SIDE_PAD * 2, (vh * 1180) / 780);
  VIEWS.push([`${vw}x${vh}`, () => configureYard((yardW / vh) * 780, true), { topBoxes: [0, 0, 99999, (TOP_BOXES_PX / vh) * 780] }]);
}
for (const [vw, vh] of DUO_VIEWS) {
  const yardW = Math.min(vw - DUO_SIDE_PAD * 2, (vh * 1180) / 780);
  VIEWS.push([`${vw}x${vh}`, () => configureYard((yardW / vh) * 780, true), { topBoxes: [0, 0, 99999, (TOP_BOXES_PX / vh) * 780] }]);
}

const failures = [];
const STANDING = ARRANGE_PIECES.filter((piece) => !FLAT_PIECES.includes(piece) && !HOUSE_PIECES.includes(piece));
const rectIn = (row, slot, piece) => placementRect(piece, slotPlacement(row, slot, piece));

/** Every cell with every piece it takes, against the fences, house, roof mounts, HUD and yard sides. */
function checkCells(view, hud) {
  const fenceGrow = pieceScale();
  const left = laneLeftX();
  const right = laneRightX();
  const roof = [4, 5, 6, 7, 8].flatMap((tier) =>
    [["roofGun", roofGunAt(tier)], ...(tier >= 7 ? [["roofGun2", roofGun2At(tier)]] : [])].map(([id, at]) => [`${id} tier ${tier}`, pieceRect(id, at.x, at.y, defenseScale() * roofScale(tier))]),
  );
  ROWS.forEach((config, row) => {
    const where = `${view}, ${config.lines.length} fence(s)`;
    const fences = config.lines.map((y) => [`fence@${y}`, [left, y - FENCE_ART.above, right, y + FENCE_ART.below * fenceGrow]]);
    const houses = Array.from({ length: 8 }, (_, i) => [`house tier ${i + 1}`, houseRect(i + 1)]);
    // The space each cell's standing pieces can paint into, so neighbours can be checked against each other.
    const reach = {};
    for (const slot of SLOT_IDS) {
      for (const piece of ARRANGE_PIECES) {
        if (!slotAllows(slot, piece)) continue;
        const rect = rectIn(row, slot, piece);
        const flat = FLAT_PIECES.includes(piece);
        // Ground marks lie under everything and may run past the side clearance, but stay on the lane.
        const blockers = flat ? [...fences, ...Object.entries(hud).filter(([id]) => id !== "gunStack" && id !== "helperStack"), ...houses] : [...fences, ...Object.entries(hud), ...houses, ...roof];
        for (const [other, box] of blockers) if (overlaps(rect, box)) failures.push(`${where}: ${piece} in ${slot} overlaps ${other}`);
        const sideClear = flat ? 0 : SIDE_CLEAR;
        if (rect[0] < left + sideClear - EPS || rect[2] > right - sideClear + EPS || rect[3] > 780 + EPS) failures.push(`${where}: ${piece} in ${slot} reaches a side of the yard`);
        if (!flat) {
          const r = (reach[slot] ??= [...rect]);
          reach[slot] = [Math.min(r[0], rect[0]), Math.min(r[1], rect[1]), Math.max(r[2], rect[2]), Math.max(r[3], rect[3])];
        }
      }
    }
    const cells = Object.entries(reach);
    cells.forEach(([slot, box], i) => {
      for (const [other, otherBox] of cells.slice(i + 1)) if (overlaps(box, otherBox)) failures.push(`${where}: pieces in ${slot} and ${other} can overlap`);
    });
    for (let tier = 1; tier <= 8; tier++) {
      const house = houseRect(tier);
      // House roofs stay below the main fence foot, with lawn in front of the building on the grown desktop yard.
      const limit = FENCE_Y + FENCE_ART.below * fenceGrow + (fenceGrow === 1 ? 0 : 8);
      if (house[1] < limit) failures.push(`${where}: house tier ${tier} reaches into the main fence`);
      if (tier < 4) continue;
      for (const [id, at] of [["roofGun", roofGunAt(tier)], ["roofGun2", roofGun2At(tier)]]) {
        if (id === "roofGun2" && tier < 7) continue;
        const rect = roofGunRect(at);
        const ground = at.y + PIECE_ART.roofGun.foot * defenseScale() * roofScale(tier);
        const roofBottom = house[1] + (house[3] - house[1]) * 0.55;
        if (ground < house[1] - EPS || ground > roofBottom + EPS) failures.push(`${where}: ${id} foot is not on the roof of house tier ${tier}`);
        if (rect[0] < house[0] - EPS || rect[2] > house[2] + EPS) failures.push(`${where}: ${id} hangs off house tier ${tier}`);
        if (rect[3] > house[1] + (house[3] - house[1]) * 0.62 + EPS) failures.push(`${where}: ${id} sits below the roof of house tier ${tier}`);
        if (!overlaps(rect, house)) failures.push(`${where}: ${id} misses house tier ${tier}`);
      }
    }
  });
}

/** No two standing pieces, and no two ground marks, overlap on any view, for this yard on every fence row. */
function checkYard(label, state) {
  for (const [view, setView] of VIEWS) {
    setView();
    ROWS.forEach((config, row) => {
      const placed = ownedCopies(state)
        .map((key) => [key, slotOf(state, key)])
        .filter(([, slot]) => slot)
        .map(([key, slot]) => {
          const piece = parseCopyKey(key).piece;
          return [key, FLAT_PIECES.includes(piece), isHouseSlot(slot) ? placementRect(piece, houseMountPlacement(state.houseTier, slot)) : rectIn(row, slot, piece)];
        });
      placed.forEach(([key, flat, rect], i) => {
        for (const [other, otherFlat, box] of placed.slice(i + 1)) {
          if (flat === otherFlat && overlaps(rect, box)) failures.push(`${label}, ${view}, ${config.lines.length} fence(s): ${key} overlaps ${other}`);
        }
      });
    });
  }
  configureYard(390, false);
}

for (const [view, setView, hud] of VIEWS) {
  setView();
  checkCells(view, hud);
}
configureYard(390, false);

for (const piece of STANDING) {
  if (SLOT_IDS.some((slot) => !slotAllows(slot, piece))) failures.push(`${piece} isn't allowed in every cell`);
}
for (const piece of FLAT_PIECES) {
  if (!SLOT_IDS.some((slot) => isLawnSlot(slot) && slotAllows(slot, piece))) failures.push(`${piece} has no cell`);
}

// Everything bought, then extra copies until the yard is full: every cell holds a piece and the rest wait in the shed.
const full = newGame();
full.credits = 1e12;
full.stars = Array(50).fill(3);
full.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "fence", "fence2", "fence3"]) buy(full, item);
for (const item of ARRANGE_PIECES) buy(full, item);
for (let i = 0; i < 40; i++) buy(full, ["nail", "zapPole", "sprinkler", "burnerVent", "scarecrow"][i % 5]);
checkYard("full yard", full);
const standing = ownedCopies(full).filter((key) => SLOT_IDS.includes(slotOf(full, key)));
if (standing.length !== SLOT_IDS.length) failures.push(`full yard: ${standing.length} of ${SLOT_IDS.length} cells used`);
if (!storedCopies(full).length) failures.push("full yard: nothing waits in the shed");

// Random rearranging: every move Arrange yard allows stays clear on every view.
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const keys = ownedCopies(full);
let moves = 0;
for (let step = 0; step < 4000; step++) {
  const key = keys[Math.floor(rand() * keys.length)];
  const roll = rand();
  if (roll < 0.15) storeCopy(full, key);
  else if (roll < 0.3) putBack(full, key);
  else {
    const slot = SLOT_IDS[Math.floor(rand() * SLOT_IDS.length)];
    if (placeKind(full, key, slot) && placeCopy(full, key, slot)) moves++;
  }
  if (step % 400 === 0) checkYard(`after ${step} random steps`, full);
}
checkYard("after random rearranging", full);
if (moves < 200) failures.push(`random rearranging only managed ${moves} moves`);

// Beside the house, check the whole painted area, including shadows, glows and evolution badges.
// Every standing piece must leave a clear gap from the house, the wall and every other standing piece.
const HOME_GAP = 2;
const separated = (a, b, gap = HOME_GAP) =>
  a[2] + gap <= b[0] + EPS || b[2] + gap <= a[0] + EPS || a[3] + gap <= b[1] + EPS || b[3] + gap <= a[1] + EPS;
const HOME_VIEWS = [...VIEWS.map(([view, setView]) => [view, setView]), ["narrow desktop", () => configureYard(480, true)]];
let homeCases = 0;
for (const [view, setView] of HOME_VIEWS) {
  setView();
  const home = SLOT_IDS.filter((slot) => !isLawnSlot(slot));
  const wall = [laneLeftX(), FENCE_Y - FENCE_ART.above, laneRightX(), FENCE_Y + HOME_WALL_BELOW * pieceScale()];
  const blockers = [
    ["wall", wall],
    ...Array.from({ length: 8 }, (_, i) => [`house tier ${i + 1}`, houseRect(i + 1)]),
    ...[4, 5, 6, 7, 8].flatMap((tier) =>
      [["roofGun", roofGunAt(tier)], ...(tier >= 7 ? [["roofGun2", roofGun2At(tier)]] : [])].map(([id, at]) => [
        `${id} tier ${tier}`, pieceRect(id, at.x, at.y, defenseScale() * roofScale(tier)),
      ]),
    ),
  ];
  const painted = {};
  for (const slot of home) {
    const cell = homeCellRect(slot);
    for (const piece of STANDING) {
      const at = slotPlacement(0, slot, piece);
      const body = placementRect(piece, at);
      const label = `${view}: ${piece} in ${slot}`;
      homeCases++;
      if (!at.clip) {
        failures.push(`${label} has no bounds for its shadows and glows`);
        continue;
      }
      const box = at.clip;
      if (body[0] < box[0] - EPS || body[1] < box[1] - EPS || body[2] > box[2] + EPS || body[3] > box[3] + EPS)
        failures.push(`${label}: art extends outside its painted bounds`);
      if (box[0] < cell[0] - EPS || box[1] < cell[1] - EPS || box[2] > cell[2] + EPS || box[3] > cell[3] + EPS)
        failures.push(`${label}: painted bounds extend outside its cell`);
      for (const [other, blocker] of blockers)
        if (!separated(box, blocker)) failures.push(`${label} is too close to or overlaps ${other}`);
      if (view === "phone" && (box[0] < PHONE_HUD.gunStack[2] || box[2] > PHONE_HUD.helperStack[0]))
        failures.push(`${label} overlaps the phone buttons`);
      if (box[0] < laneLeftX() || box[2] > laneRightX() || box[3] > 780)
        failures.push(`${label} reaches the edge of the yard`);
      const r = painted[slot] ?? [...box];
      painted[slot] = [Math.min(r[0], box[0]), Math.min(r[1], box[1]), Math.max(r[2], box[2]), Math.max(r[3], box[3])];
    }
  }
  home.forEach((slot, i) => {
    if (!painted[slot]) return;
    for (const other of home.slice(i + 1)) {
      if (painted[other] && !separated(painted[slot], painted[other]))
        failures.push(`${view}: pieces beside the house in ${slot} and ${other} are too close or overlap`);
    }
    for (const lawn of SLOT_IDS.filter(isLawnSlot)) {
      for (let row = 0; row < ROWS.length; row++) {
        for (const piece of STANDING) {
          if (!separated(painted[slot], rectIn(row, lawn, piece)))
            failures.push(`${view}: ${slot} overlaps ${piece} in ${lawn}`);
        }
      }
    }
  });

  // Each side is a regular 3 by 3 grid, whatever pieces stand in it.
  for (const side of ["HL", "HR"]) {
    const slots = home.filter((slot) => slot.startsWith(side));
    if (slots.length !== 9) failures.push(`${view}: ${side} has ${slots.length} positions, expected 9`);
    for (const piece of STANDING) {
      const centers = slots.map((slot) => {
        const r = placementRect(piece, slotPlacement(0, slot, piece));
        return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
      });
      const unique = (values) => values.filter((v, i) => values.findIndex((w) => Math.abs(w - v) < 1e-6) === i).sort((a, b) => a - b);
      const xs = unique(centers.map((c) => c[0]));
      const ys = unique(centers.map((c) => c[1]));
      const even = (v) => v.length === 3 && Math.abs((v[1] - v[0]) - (v[2] - v[1])) < 1e-6;
      if (!even(xs) || !even(ys)) failures.push(`${view}: ${side} ${piece} positions are not an evenly spaced 3 by 3 grid`);
    }
  }
}
// Flood Lights hang on the house itself: on its front, clear of each other, its health bar, the fixed guns and every cell.
let mountCases = 0;
for (const [view, setView] of HOME_VIEWS) {
  setView();
  for (let tier = 2; tier <= 10; tier++) {
    const house = houseRect(Math.min(8, tier));
    const barY = houseHealthY(tier, house[1]);
    const health = [house[0] + 12, barY, house[2] - 12, barY + 5];
    const fixed = [["house health bar", health]];
    if (tier >= 4) fixed.push(["roof gun", roofGunRect(roofGunAt(tier))]);
    if (tier >= 7) fixed.push(["second roof gun", roofGunRect(roofGun2At(tier))]);
    const houseGun = ["house gun", houseGunRect(tier)];
    const mounts = HOUSE_SLOTS.map((slot) => [slot, placementRect("floodLight", houseMountPlacement(tier, slot))]);
    mounts.forEach(([slot, box], i) => {
      const where = `${view}, house tier ${tier}: Flood Light on ${slot}`;
      mountCases++;
      if (box[0] < house[0] - EPS || box[2] > house[2] + EPS || box[1] < house[1] - EPS || box[3] > house[3] + EPS) failures.push(`${where} hangs off the house`);
      for (const [other, b] of [...fixed, houseGun, ...mounts.slice(i + 1)]) if (overlaps(box, b)) failures.push(`${where} overlaps ${other}`);
      for (const cell of SLOT_IDS.filter((slot) => !isLawnSlot(slot))) {
        for (const piece of STANDING) {
          const at = slotPlacement(0, cell, piece);
          if (overlaps(box, at.clip ?? placementRect(piece, at))) failures.push(`${where} overlaps ${piece} in ${cell}`);
        }
      }
    });
  }
}

// The held gun sits on the roof: inside the house, on the roof band, clear of the health bar, Flood Lights and roof guns.
// Two-gun houses place it between those guns; one-gun houses place it on the same roof beside that gun.
let houseGunCases = 0;
for (const [view, setView] of HOME_VIEWS) {
  setView();
  for (let tier = 1; tier <= 10; tier++) {
    const house = houseRect(Math.min(8, tier));
    const gun = houseGunRect(tier);
    const at = houseGunAt(tier);
    const barY = houseHealthY(tier, house[1]);
    const health = [house[0] + 12, barY, house[2] - 12, barY + 5];
    const roofBottom = house[1] + (house[3] - house[1]) * 0.55;
    const where = `${view}, house tier ${tier}: house gun`;
    houseGunCases++;
    if (gun[0] < house[0] - EPS || gun[2] > house[2] + EPS || gun[1] < house[1] - EPS || gun[3] > house[3] + EPS)
      failures.push(`${where} is not on the house`);
    if (at.x < house[0] || at.x > house[2] || at.y < house[1] || at.y > house[3]) failures.push(`${where} mount is off the house`);
    if (at.y > roofBottom + EPS) failures.push(`${where} is not on the roof`);
    if (gun[3] > house[1] + (house[3] - house[1]) * 0.62 + EPS) failures.push(`${where} sits below the roof`);
    if (overlaps(gun, health)) failures.push(`${where} overlaps the house health bar`);
    if (tier >= 2) {
      for (const slot of HOUSE_SLOTS) {
        const light = placementRect("floodLight", houseMountPlacement(tier, slot));
        if (overlaps(gun, light)) failures.push(`${where} overlaps Flood Light on ${slot}`);
      }
    }
    if (tier >= 4 && overlaps(gun, roofGunRect(roofGunAt(tier)))) failures.push(`${where} overlaps the roof gun`);
    if (tier >= 7 && overlaps(gun, roofGunRect(roofGun2At(tier)))) failures.push(`${where} overlaps the second roof gun`);
    if (tier >= 4 && tier < 7) {
      const roof = roofGunAt(tier);
      if (Math.abs(at.x - roof.x) < 8) failures.push(`${where} is not beside the roof gun`);
      if (Math.abs(at.y - roof.y) > 12) failures.push(`${where} is not on the same roof as the roof gun`);
    }
    if (tier >= 7) {
      const leftGun = roofGunAt(tier);
      const rightGun = roofGun2At(tier);
      if (!(at.x > leftGun.x + EPS && at.x < rightGun.x - EPS)) failures.push(`${where} is not between the two roof guns`);
      if (at.y + EPS < Math.min(leftGun.y, rightGun.y)) failures.push(`${where} sits above the two roof guns`);
    }
    if (gun[0] < laneLeftX() || gun[2] > laneRightX() || gun[3] > 780) failures.push(`${where} reaches the edge of the yard`);
  }
}

// Fixed defenses outside the grid: both house guns, Fortress searchlights, and the Picnic Decoy.
let fixedCases = 0;
for (const [view, setView] of HOME_VIEWS) {
  setView();
  const wall = [laneLeftX(), FENCE_Y - FENCE_ART.above, laneRightX(), FENCE_Y + HOME_WALL_BELOW * pieceScale()];
  for (let tier = 1; tier <= 10; tier++) {
    const house = houseRect(Math.min(8, tier));
    const fixed = [];
    if (tier >= 4) fixed.push(["roof gun", roofGunRect(roofGunAt(tier))]);
    if (tier >= 7) fixed.push(["second roof gun", roofGunRect(roofGun2At(tier))]);
    if (tier >= 8) {
      for (const side of [-1, 1]) {
        const light = searchlightAt(side);
        fixed.push([`searchlight ${side}`, [light.x - 6, light.y - 5.5, light.x + 6, light.y + 8]]);
      }
    }
    const barY = houseHealthY(tier, house[1]);
    const health = [house[0] + 12, barY, house[2] - 12, barY + 5];
    fixed.forEach(([id, box], i) => {
      const where = `${view}, house tier ${tier}: ${id}`;
      fixedCases++;
      if (box[0] < laneLeftX() || box[2] > laneRightX() || box[3] > 780) failures.push(`${where} reaches the edge of the yard`);
      const onRoof = id === "roof gun" || id === "second roof gun";
      const blockers = [...(onRoof ? [] : [["house", house]]), ["wall", wall], ["house health bar", health], ...fixed.slice(i + 1)];
      if (view === "phone") blockers.push(...Object.entries(PHONE_HUD));
      for (const [other, b] of blockers) if (!separated(box, b)) failures.push(`${where} is too close to or overlaps ${other}`);
      if (onRoof && !overlaps(box, house)) failures.push(`${where} is not on the house`);
      for (let row = 0; row < ROWS.length; row++) {
        for (const slot of SLOT_IDS) {
          for (const piece of ARRANGE_PIECES) {
            if (!slotAllows(slot, piece)) continue;
            const at = slotPlacement(row, slot, piece);
            const b = at.clip ?? placementRect(piece, at);
            if (overlaps(box, b)) failures.push(`${where} overlaps ${piece} in ${slot}`);
          }
        }
      }
    });

    // A decoy aimed anywhere below the wall must end up clear of the house and the fixed defenses.
    for (let row = 0; row < ROWS.length; row++) {
      for (let x = laneLeftX(); x <= laneRightX(); x += 20) {
        for (let y = FENCE_Y; y <= 780; y += 20) {
          const at = decoyPosition(tier, row, x, y);
          const grow = defenseScale();
          const art = PIECE_ART.decoy;
          const ground = at.y + art.foot * grow;
          const box = [at.x - (art.hw + 4) * grow, ground - (art.h + 4) * grow, at.x + (art.hw + 20) * grow, ground + 12 * grow];
          fixedCases++;
          const where = `${view}, house tier ${tier}: decoy aimed at ${x.toFixed(0)},${y}`;
          if (overlaps(box, house)) failures.push(`${where} overlaps the house`);
          for (const [id, b] of fixed) if (overlaps(box, b)) failures.push(`${where} overlaps ${id}`);
          if (at.x !== x || at.y !== y) {
            if (overlaps(box, wall)) failures.push(`${where} moved onto the wall`);
            const again = decoyPosition(tier, row, at.x, at.y);
            if (again.x !== at.x || again.y !== at.y) failures.push(`${where} keeps moving`);
          }
        }
      }
    }
  }
}
configureYard(390, false);

if (failures.length) {
  console.error([...new Set(failures)].slice(0, 60).join("\n"));
  process.exit(1);
}
console.log(`layout ok: ${SLOT_IDS.length} cells on phone and ${[...DESKTOP_VIEWS, ...DUO_VIEWS].map(([w, h]) => `${w}x${h}`).join(", ")}; 1-3 fence rows, house tiers 1-8, every piece in every cell it takes; full yard and ${moves} random moves never overlap; ${homeCases} house-side placements keep clear gaps; ${mountCases} Flood Light mounts sit on the house; ${houseGunCases} house gun mounts sit on the house; ${fixedCases} fixed defense and decoy cases keep roof guns on the roof`);
