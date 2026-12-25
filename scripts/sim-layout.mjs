// Fails if any yard piece, with every extra Nail Post, Zap Pole and Sprinkler bought, overlaps a fence row, the house,
// another piece or the HUD, on the phone and the wide desktop yard.
import { readFileSync } from "node:fs";
import {
  FENCE_ART, FENCE_Y, FENCE2_Y, FENCE3_Y, HOUSE_GROUND, PIECE_ART, SIDE_CLEAR,
  MAX_COPIES, copySpots, defenseSpots, grownHouseWidth, pieceRect, roofGun2At, roofGunAt,
} from "../src/layout.ts";
import { configureYard, defenseScale, laneCenterX, laneLeftX, laneRightX, laneWidth, pieceScale } from "../src/yard.ts";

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

const failures = [];

function checkYard(view, hud) {
  const grow = defenseScale();
  const fenceGrow = pieceScale();
  const left = laneLeftX();
  const right = laneRightX();
  const rows = [
    { fence2Owned: false, fence3Owned: false, lines: [FENCE_Y] },
    { fence2Owned: true, fence3Owned: false, lines: [FENCE_Y, FENCE2_Y] },
    { fence2Owned: true, fence3Owned: true, lines: [FENCE_Y, FENCE2_Y, FENCE3_Y] },
  ];
  for (const config of rows) {
    const spots = defenseSpots(config);
    const pieces = Object.entries(spots)
      .filter(([id]) => !(id in MAX_COPIES))
      .map(([id, at]) => [id, pieceRect(id, at.x, at.y, grow)]);
    for (const [id, count] of Object.entries(MAX_COPIES)) {
      const copies = copySpots(config, id, count);
      if (copies.length !== count) failures.push(`${id}: only ${copies.length} spots`);
      copies.forEach((at, i) => pieces.push([`${id}#${i + 1}`, pieceRect(id, at.x, at.y, grow)]));
    }
    const roofAt = { roofGun: roofGunAt(), roofGun2: roofGun2At() };
    const roof = Object.entries(roofAt).map(([id, at]) => [id, pieceRect(id, at.x, at.y, grow)]);
    // Lawn pieces keep their phone ground line so fence-side ranges match the phone. The taller desktop
    // Tall Net may cover their feet, but nothing reaches into the phone-size fence art.
    const fences = config.lines.map((y) => [`fence@${y}`, [left, y - FENCE_ART.above, right, y + FENCE_ART.below * fenceGrow]]);
    const where = `${view}, ${config.lines.length} fence(s)`;
    const clash = (id, rect, others) => {
      for (const [other, box] of others) if (overlaps(rect, box)) failures.push(`${where}: ${id} overlaps ${other}`);
    };
    [...pieces, ...roof].forEach(([id, rect], i, all) => {
      clash(id, rect, fences);
      clash(id, rect, Object.entries(hud));
      clash(id, rect, all.slice(i + 1));
      if (rect[0] < left + SIDE_CLEAR || rect[2] > right - SIDE_CLEAR || rect[3] > 780) failures.push(`${where}: ${id} reaches a side of the yard`);
    });
    for (let tier = 1; tier <= 8; tier++) {
      const house = houseRect(tier);
      for (const [id, rect] of pieces) clash(id, rect, [[`house tier ${tier}`, house]]);
      // Desktop roofs may tuck under the grown fence foot, but never past the fence line.
      const limit = fenceGrow === 1 ? FENCE_Y + FENCE_ART.below : FENCE_Y + 4;
      if (house[1] < limit) failures.push(`${where}: house tier ${tier} reaches into the main fence`);
    }
    // Roof mounts sit on the house from the Farmhouse (tier 4) up.
    for (let tier = 4; tier <= 8; tier++) {
      const house = houseRect(tier);
      for (const [id, at] of Object.entries(roofAt)) {
        if (id === "roofGun2" && tier < 7) continue;
        const foot = at.y + PIECE_ART[id].foot * grow;
        if (at.x < house[0] || at.x > house[2] || foot < house[1]) failures.push(`${where}: ${id} floats off house tier ${tier}`);
      }
    }
  }
}

configureYard(390, false);
checkYard("phone", PHONE_HUD);

for (const [vw, vh] of DESKTOP_VIEWS) {
  const yardW = Math.min(vw - SIDE_PAD * 2, (vh * 1180) / 780);
  configureYard((yardW / vh) * 780, true);
  checkYard(`${vw}x${vh}`, { topBoxes: [0, 0, 99999, (TOP_BOXES_PX / vh) * 780] });
}
configureYard(390, false);

if (failures.length) {
  console.error([...new Set(failures)].join("\n"));
  process.exit(1);
}
console.log(`layout ok: phone and ${DESKTOP_VIEWS.map(([w, h]) => `${w}x${h}`).join(", ")}; 1-3 fence rows, house tiers 1-8, every copy bought, no overlaps`);
