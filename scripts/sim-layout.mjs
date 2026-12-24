// Fails if any yard piece, with every extra Nail Post, Zap Pole and Sprinkler bought, overlaps a fence row, the house,
// another piece or the phone HUD. Added copies must also stay apart from everything with their art 15% bigger, for larger desktop art.
import { readFileSync } from "node:fs";
import {
  FENCE_ART, FENCE_Y, FENCE2_Y, FENCE3_Y, HOUSE_GROUND, PIECE_ART, ROOF_GUN, ROOF_GUN2, SIDE_CLEAR,
  MAX_COPIES, copySpots, defenseSpots, houseWidth, pieceRect,
} from "../src/layout.ts";

// World-unit reach of the phone HUD into the yard. On shorter phones the button stacks move out to the sides.
const HUD = {
  topBar: [0, 0, 390, 126],
  gunStack: [0, FENCE_Y + FENCE_ART.below, 46, 780],
  helperStack: [344, 660, 390, 780],
};

const overlaps = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
/** The art box 15% bigger around its ground point. */
function grow(id, [left, top, right, bottom]) {
  const foot = bottom - (PIECE_ART[id].bar ? 10 : 4);
  const cx = (left + right) / 2;
  const k = 1.15;
  return [cx - (cx - left) * k, foot - (foot - top) * k, cx + (right - cx) * k, foot + (bottom - foot) * k];
}

function houseRect(tier) {
  const png = readFileSync(new URL(`../public/sprites/house${tier}.png`, import.meta.url));
  const aspect = png.readUInt32BE(20) / png.readUInt32BE(16);
  const w = houseWidth(tier, aspect);
  return [(390 - w) / 2, HOUSE_GROUND - w * aspect, (390 + w) / 2, HOUSE_GROUND];
}

const failures = [];
const rows = [
  { fence2Owned: false, fence3Owned: false, lines: [FENCE_Y] },
  { fence2Owned: true, fence3Owned: false, lines: [FENCE_Y, FENCE2_Y] },
  { fence2Owned: true, fence3Owned: true, lines: [FENCE_Y, FENCE2_Y, FENCE3_Y] },
];
for (const config of rows) {
  const spots = defenseSpots(config);
  const pieces = Object.entries(spots)
    .filter(([id]) => !(id in MAX_COPIES))
    .map(([id, at]) => [id, pieceRect(id, at.x, at.y)]);
  for (const [id, count] of Object.entries(MAX_COPIES)) {
    copySpots(config, id, count).forEach((at, i) => pieces.push([`${id}#${i + 1}`, pieceRect(id, at.x, at.y)]));
    if (copySpots(config, id, count).length !== count) failures.push(`${id}: only ${copySpots(config, id, count).length} spots`);
  }
  const roomy = pieces.map(([id, rect]) => [id, grow(id.split("#")[0], rect)]);
  roomy.forEach(([id, rect], i) => {
    const added = (name) => /#([2-9])$/.test(name);
    for (const [other, box] of roomy.slice(i + 1)) if ((added(id) || added(other)) && overlaps(rect, box)) failures.push(`${config.lines.length} fence(s): ${id} and ${other} touch at 115% art`);
  });
  const roof = [["roofGun", pieceRect("roofGun", ROOF_GUN.x, ROOF_GUN.y)], ["roofGun2", pieceRect("roofGun2", ROOF_GUN2.x, ROOF_GUN2.y)]];
  const fences = config.lines.map((y) => [`fence@${y}`, [0, y - FENCE_ART.above, 390, y + FENCE_ART.below]]);
  const where = `${config.lines.length} fence(s)`;
  const clash = (id, rect, others) => {
    for (const [other, box] of others) if (overlaps(rect, box)) failures.push(`${where}: ${id} overlaps ${other}`);
  };
  [...pieces, ...roof].forEach(([id, rect], i, all) => {
    clash(id, rect, fences);
    clash(id, rect, Object.entries(HUD));
    clash(id, rect, all.slice(i + 1));
    if (rect[0] < SIDE_CLEAR || rect[2] > 390 - SIDE_CLEAR || rect[3] > 780) failures.push(`${where}: ${id} reaches a side of the yard`);
  });
  for (let tier = 1; tier <= 8; tier++) {
    const house = houseRect(tier);
    for (const [id, rect] of pieces) clash(id, rect, [[`house tier ${tier}`, house]]);
    if (house[1] < FENCE_Y + FENCE_ART.below) failures.push(`house tier ${tier} reaches into the main fence`);
  }
  // Roof mounts sit on the house from the Farmhouse (tier 4) up.
  for (let tier = 4; tier <= 8; tier++) {
    const house = houseRect(tier);
    for (const [id, at] of [["roofGun", ROOF_GUN], ["roofGun2", ROOF_GUN2]]) {
      if (id === "roofGun2" && tier < 7) continue;
      const foot = at.y + PIECE_ART[id].foot;
      if (at.x < house[0] || at.x > house[2] || foot < house[1]) failures.push(`${id} floats off house tier ${tier}`);
    }
  }
}

if (failures.length) {
  console.error([...new Set(failures)].join("\n"));
  process.exit(1);
}
console.log("layout ok: 1-3 fence rows, house tiers 1-8, every copy bought, no overlaps even at 115% art");
