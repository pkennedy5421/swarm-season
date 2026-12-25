// Fails if a yard slot, holding any piece it allows, reaches a fence row, the house, the HUD or a side of the
// yard, or if a fully bought yard, or any yard Arrange yard can make, has two pieces overlapping. Phone and the
// wide desktop yard.
import { readFileSync } from "node:fs";
import {
  ARRANGE_PIECES, FENCE_ART, FENCE_Y, FENCE2_Y, FENCE3_Y, HOUSE_GROUND, PIECE_ART, SIDE_CLEAR, SLOT_IDS,
  grownHouseWidth, pieceRect, roofGun2At, roofGunAt, slotAllows, slotPoint,
} from "../src/layout.ts";
import { configureYard, defenseScale, laneCenterX, laneLeftX, laneRightX, laneWidth, pieceScale } from "../src/yard.ts";
import { ART_SLACK, ownedCopies, parseCopyKey, placeKind, placeCopy, slotOf, storeCopy, putBack, storedCopies } from "../src/arrange.ts";
import { buy, newGame } from "../src/game.ts";

// World-unit reach of the phone HUD into the yard. On shorter phones the button stacks move out to the sides.
const PHONE_HUD = {
  topBar: [0, 0, 390, 126],
  gunStack: [0, FENCE_Y + FENCE_ART.below, 46, 780],
  helperStack: [344, 660, 390, 780],
};

// Wide desktop (style.css): side margins hold the buttons, and the open top boxes end 134px down the yard.
const SIDE_PAD = 202;
const TOP_BOXES_PX = 134;
const DESKTOP_VIEWS = [[1024, 659], [1280, 800], [1440, 900], [1920, 1080]];

const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
// Neighbouring pieces may share ART_SLACK phone units of art padding, grown with the pieces on desktop.
// The tiny extra keeps float error on desktop from counting boxes that just touch.
const shareOverlaps = (a, b) => {
  const slack = ART_SLACK * defenseScale() + 1e-6;
  return a[0] < b[2] - slack && b[0] < a[2] - slack && a[1] < b[3] - slack && b[1] < a[3] - slack;
};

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

const failures = [];
const rectAt = (row, slot, piece) => {
  const at = slotPoint(row, slot, piece);
  return pieceRect(piece, at.x, at.y, defenseScale());
};

/** Every slot, with every piece it allows, against the fences, house, roof mounts, HUD and yard sides. */
function checkSlots(view, hud) {
  const fenceGrow = pieceScale();
  const left = laneLeftX();
  const right = laneRightX();
  const roof = [["roofGun", roofGunAt()], ["roofGun2", roofGun2At()]].map(([id, at]) => [id, pieceRect(id, at.x, at.y, defenseScale())]);
  ROWS.forEach((config, row) => {
    const where = `${view}, ${config.lines.length} fence(s)`;
    // Lawn pieces keep their phone ground line so fence-side ranges match the phone. The taller desktop
    // Tall Net may cover their feet, but nothing reaches into the phone-size fence art.
    const fences = config.lines.map((y) => [`fence@${y}`, [left, y - FENCE_ART.above, right, y + FENCE_ART.below * fenceGrow]]);
    const houses = Array.from({ length: 8 }, (_, i) => [`house tier ${i + 1}`, houseRect(i + 1)]);
    for (const slot of SLOT_IDS) {
      for (const piece of ARRANGE_PIECES) {
        if (!slotAllows(slot, piece)) continue;
        const rect = rectAt(row, slot, piece);
        for (const [other, box] of [...fences, ...Object.entries(hud), ...houses, ...roof]) {
          if (overlaps(rect, box)) failures.push(`${where}: ${piece} in slot ${slot} overlaps ${other}`);
        }
        if (rect[0] < left + SIDE_CLEAR || rect[2] > right - SIDE_CLEAR || rect[3] > 780) failures.push(`${where}: ${piece} in slot ${slot} reaches a side of the yard`);
      }
    }
    for (let tier = 1; tier <= 8; tier++) {
      const house = houseRect(tier);
      // Desktop roofs may tuck under the grown fence foot, but never past the fence line.
      const limit = fenceGrow === 1 ? FENCE_Y + FENCE_ART.below : FENCE_Y + 4;
      if (house[1] < limit) failures.push(`${where}: house tier ${tier} reaches into the main fence`);
      if (tier < 4) continue;
      // Roof mounts sit on the house from the Farmhouse (tier 4) up.
      for (const [id, at] of [["roofGun", roofGunAt()], ["roofGun2", roofGun2At()]]) {
        if (id === "roofGun2" && tier < 7) continue;
        const foot = at.y + PIECE_ART[id].foot * defenseScale();
        if (at.x < house[0] || at.x > house[2] || foot < house[1]) failures.push(`${where}: ${id} floats off house tier ${tier}`);
      }
    }
  });
}

/** No two placed copies overlap on any view, for this yard on every fence row. */
function checkYard(label, state) {
  for (const [view, setView] of VIEWS) {
    setView();
    ROWS.forEach((config, row) => {
      const placed = ownedCopies(state)
        .map((key) => [key, slotOf(state, key)])
        .filter(([, slot]) => slot)
        .map(([key, slot]) => [key, rectAt(row, slot, parseCopyKey(key).piece)]);
      placed.forEach(([key, rect], i) => {
        for (const [other, box] of placed.slice(i + 1)) if (shareOverlaps(rect, box)) failures.push(`${label}, ${view}, ${config.lines.length} fence(s): ${key} overlaps ${other}`);
      });
    });
  }
  configureYard(390, false);
}

for (const [view, setView, hud] of VIEWS) {
  setView();
  checkSlots(view, hud);
}
configureYard(390, false);

// Everything bought, in Shed order. The two later Burner Vents share room with Sprinkler 2 and Nail Post 7,
// so exactly two copies wait in the shed.
const full = newGame();
full.credits = 1e9;
full.stars = Array(50).fill(3);
full.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
for (const item of ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "fence", "fence2", "fence3"]) buy(full, item);
for (const item of ["glue", "saltRing", "snap", "popPots", "thumper", "lobPot", "lookoutBell", "repairBench", "scarecrow", "yardLamp", "beeBox"]) buy(full, item);
for (let i = 0; i < 8; i++) for (const item of ["nail", "sprinkler", "zapPole", "burnerVent"]) buy(full, item);
checkYard("full yard", full);
if (storedCopies(full).length !== 2) failures.push(`full yard: expected 2 copies in the shed, got ${JSON.stringify(storedCopies(full))}`);

// Random rearranging: every move Arrange yard allows on the phone yard stays clear on every view.
let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const keys = ownedCopies(full);
let moves = 0;
for (let step = 0; step < 4000; step++) {
  const key = keys[Math.floor(rand() * keys.length)];
  const roll = rand();
  if (roll < 0.08) storeCopy(full, key);
  else if (roll < 0.16) putBack(full, key);
  else {
    const slot = SLOT_IDS[Math.floor(rand() * SLOT_IDS.length)];
    if (placeKind(full, key, slot) && placeCopy(full, key, slot)) moves++;
  }
  if (step % 200 === 0) checkYard(`after ${step} random steps`, full);
}
checkYard("after random rearranging", full);
if (moves < 200) failures.push(`random rearranging only managed ${moves} moves`);

if (failures.length) {
  console.error([...new Set(failures)].join("\n"));
  process.exit(1);
}
console.log(`layout ok: ${SLOT_IDS.length} slots on phone and ${DESKTOP_VIEWS.map(([w, h]) => `${w}x${h}`).join(", ")}; 1-3 fence rows, house tiers 1-8, every allowed piece in every slot; full yard and ${moves} random moves never overlap`);
