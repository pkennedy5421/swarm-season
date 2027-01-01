/** Where the fences, house and every yard piece sit, in 390x780 world units. No DOM, so sims can check it. */

import { W } from "./data";
import { defenseScale, isWideYard, laneCenterX, laneLeftX, laneScale, laneWidth, mapLaneX, pieceScale } from "./yard";

export const FENCE_Y = 548;
export const FENCE2_Y = 500;
export const FENCE3_Y = 452;
/** Reach of fence art around its line y: netting and spikes above, rubble and the health pip below. */
export const FENCE_ART = { above: 52, below: 32 };
/** Where the fence rows start and end, from each side of the yard. */
export const FENCE_INSET = 20;
/** Nothing solid reaches closer to the sides than this (rubble overhangs the fence ends), so phone buttons may. */
export const SIDE_CLEAR = FENCE_INSET - 7;

export const HOUSE_GROUND = 768;
/** Tall houses shrink to stay under the main fence and its HP bar. */
const HOUSE_TOP_LIMIT = FENCE_Y + FENCE_ART.below;

export const HOME_ROWS = 3;
export const HOME_COLS = 3;
/** Home cells: between the phone button stacks (46 wide) and the house. The third column on each side extends toward the house. */
const HOME_CELL_W = 27;
const HOME_INNER = 47 + HOME_COLS * HOME_CELL_W;
/** Extra room between the inner home cells and the house. */
const HOME_HOUSE_GAP = 3;
/** The main wall and its cast shadow reach this far below the wall line (see fence.ts). */
export const HOME_WALL_BELOW = 44;
/** Widest the house can be while leaving three columns clear on each side of the current lane. */
export function houseMaxWidth(): number {
  return (W - 2 * (HOME_INNER + HOME_HOUSE_GAP)) * laneScale();
}

function originalHouseWidth(tier: number, aspect: number): number {
  const wanted = tier >= 7 ? 220 : tier >= 3 ? 196 : 178;
  return Math.min(wanted, (HOUSE_GROUND - HOUSE_TOP_LIMIT) / aspect);
}

/** House art width for a tier; `aspect` is the sprite's height / width. */
export function houseWidth(tier: number, aspect: number): number {
  const width = Math.min(originalHouseWidth(tier, aspect), W - 2 * (HOME_INNER + HOME_HOUSE_GAP));
  return tier < 4 ? width : Math.min(width, (HOUSE_GROUND - armedHouseTop()) / aspect);
}

/** Lawn left between a desktop fence foot and the house roof, so the yard stays open in front of the building. */
const GROWN_HOUSE_GAP = 12;

function originalGrownHouseWidth(tier: number, aspect: number, grow: number): number {
  const base = originalHouseWidth(tier, aspect);
  if (grow <= 1) return base;
  const maxH = HOUSE_GROUND - (FENCE_Y + FENCE_ART.below * grow + GROWN_HOUSE_GAP);
  return Math.min(Math.max(base, base * grow), maxH / aspect);
}

/** Painted bounds of a fixed house gun, including outline and shadow. Searchlights still stand in the strip below the wall. */
export const ROOF_ART = { hw: 20, above: 30, below: 7 };

/** Size of the fixed house guns, as a multiple of the yard's defense scale. */
export function roofScale(_tier?: number): number {
  return (isWideYard() ? 1 : 0.8) / defenseScale();
}

function roofStripTop(): number {
  return FENCE_Y + HOME_WALL_BELOW * pieceScale() + 2;
}

export function roofStripBottom(): number {
  return roofStripTop() + (ROOF_ART.above + ROOF_ART.below) * roofScale() * defenseScale();
}

/** Highest point of a house that owns fixed guns, leaving room for searchlights below the wall on phone. */
export function armedHouseTop(): number {
  return isWideYard() ? -Infinity : roofStripBottom() + 4;
}

/** Desktop house width: grows with the pieces, and stays below the main fence with a strip of lawn. */
export function grownHouseWidth(tier: number, aspect: number, grow: number): number {
  const width = Math.min(originalGrownHouseWidth(tier, aspect, grow), houseMaxWidth());
  if (tier < 4) return width;
  return Math.min(width, (HOUSE_GROUND - armedHouseTop()) / aspect);
}

/** Height / width of public/sprites/house1.png … house8.png, so house bounds are known without the DOM. */
const HOUSE_ASPECTS = [251 / 300, 269 / 341, 254 / 356, 255 / 319, 233 / 304, 327 / 386, 345 / 379, 363 / 460];

/** The house's bounds on the current view, [left, top, right, bottom]. */
export function houseBounds(tier: number): [number, number, number, number] {
  const aspect = HOUSE_ASPECTS[Math.max(0, Math.min(7, tier - 1))];
  const w = Math.min(laneWidth() - 36, grownHouseWidth(tier, aspect, pieceScale()));
  return [laneCenterX() - w / 2, HOUSE_GROUND - w * aspect, laneCenterX() + w / 2, HOUSE_GROUND];
}

/** House health bar: above the house when there is room, otherwise on the house. Roof guns sit lower on the roof. */
export function houseHealthY(_tier: number, houseTop: number): number {
  return Math.max(586, houseTop - 10);
}

/** Player house gun: painted reach around its mount on the roof. */
export const HOUSE_GUN_ART = { hw: 14, above: 15, below: 8 };

/** House gun size follows the house, so it stays on the roof of every tier and view. */
export function houseGunScale(tier: number): number {
  const [left, , right] = houseBounds(tier);
  return Math.min(1.2, Math.max(0.7, (right - left) / 168));
}

/**
 * Roof sit points for houses with no fixed roof gun: x from the left, ground from the top.
 * Later houses follow the roof-gun mounts so the held gun stays on the same roof.
 */
const HELD_GUN_ROOF: Record<number, readonly [number, number]> = {
  1: [0.50, 0.32],
  2: [0.48, 0.28],
  3: [0.50, 0.28],
};

/** Keep the held gun's painted body on the roof, below the wall and the health bar. */
function clampHeldGunY(tier: number, y: number): number {
  const houseTier = Math.max(1, Math.min(8, tier));
  const [, top, , bottom] = houseBounds(houseTier);
  const s = houseGunScale(houseTier);
  const height = bottom - top;
  const wallClear = FENCE_Y + HOME_WALL_BELOW * pieceScale() + 2 + HOUSE_GUN_ART.above * s;
  const barClear = houseHealthY(houseTier, top) + 5 + 2 + HOUSE_GUN_ART.above * s;
  y = Math.max(y, wallClear, barClear);
  return Math.min(y, top + height * 0.52);
}

/** Place the held gun on a house roof that has no fixed roof gun. */
function heldGunRoofAt(tier: number, at: readonly [number, number]): { x: number; y: number } {
  const houseTier = Math.max(1, Math.min(8, tier));
  const [left, top, right, bottom] = houseBounds(houseTier);
  return { x: left + at[0] * (right - left), y: clampHeldGunY(houseTier, top + at[1] * (bottom - top)) };
}

/**
 * The held gun's mount and shot origin: on the roof.
 * Two-gun houses put it between the roof guns; one-gun houses put it on the same roof beside that gun.
 * Houses without a roof gun keep it centered on their own roof. Shots leave this mount.
 */
export function houseGunAt(tier: number): { x: number; y: number } {
  const houseTier = Math.max(1, Math.min(8, tier));
  if (houseTier >= 7) {
    const leftGun = roofGunAt(houseTier);
    const rightGun = roofGun2At(houseTier);
    const s = houseGunScale(houseTier);
    // Roof-gun paint is wide, so the held gun sits in the gap and a step down the roof.
    const clearY = Math.max(roofGunRect(leftGun)[3], roofGunRect(rightGun)[3]) + HOUSE_GUN_ART.above * s + 1;
    return { x: (leftGun.x + rightGun.x) / 2, y: clampHeldGunY(houseTier, clearY) };
  }
  if (houseTier >= 4) {
    const roof = roofGunAt(houseTier);
    const [left, , right] = houseBounds(houseTier);
    return { x: left + right - roof.x, y: clampHeldGunY(houseTier, roof.y) };
  }
  return heldGunRoofAt(houseTier, HELD_GUN_ROOF[houseTier] ?? HELD_GUN_ROOF[1]);
}

/** Full painted bounds of the house gun at rest, barrel pointing up the yard. */
export function houseGunRect(tier: number): [number, number, number, number] {
  const at = houseGunAt(tier);
  const s = houseGunScale(tier);
  return [at.x - HOUSE_GUN_ART.hw * s, at.y - HOUSE_GUN_ART.above * s, at.x + HOUSE_GUN_ART.hw * s, at.y + HOUSE_GUN_ART.below * s];
}

export type PieceId =
  | "glue"
  | "saltRing"
  | "snap"
  | "popPots"
  | "thumper"
  | "sprinkler"
  | "zapPole"
  | "lobPot"
  | "burnerVent"
  | "lookoutBell"
  | "nail"
  | "tower"
  | "scarecrow"
  | "yardLamp"
  | "beeBox"
  | "repairBench"
  | "floodLight";

/** Art box around a piece's ground contact, which sits `foot` below its gameplay point. */
export const PIECE_ART: Record<PieceId | "decoy" | "roofGun" | "roofGun2", { hw: number; h: number; foot: number; bar?: boolean }> = {
  glue: { hw: 80, h: 44, foot: 22 },
  saltRing: { hw: 56, h: 48, foot: 24 },
  snap: { hw: 18, h: 30, foot: 10 },
  popPots: { hw: 20, h: 36, foot: 10 },
  thumper: { hw: 17, h: 46, foot: 10 },
  sprinkler: { hw: 22, h: 32, foot: 8 },
  zapPole: { hw: 14, h: 52, foot: 8 },
  lobPot: { hw: 22, h: 40, foot: 12 },
  burnerVent: { hw: 18, h: 54, foot: 8 },
  lookoutBell: { hw: 17, h: 46, foot: 14 },
  nail: { hw: 19, h: 46, foot: 14, bar: true },
  tower: { hw: 19, h: 68, foot: 40 },
  scarecrow: { hw: 15, h: 56, foot: 20, bar: true },
  yardLamp: { hw: 12, h: 46, foot: 10 },
  beeBox: { hw: 15, h: 34, foot: 10 },
  repairBench: { hw: 17, h: 34, foot: 10 },
  floodLight: { hw: 12, h: 22, foot: 15 },
  decoy: { hw: 24, h: 34, foot: 12 },
  roofGun: { hw: 15, h: 27, foot: 10 },
  roofGun2: { hw: 15, h: 27, foot: 10 },
};

/**
 * Full body of each standing piece beside the house, including its outline, aiming barrel, evolution badge and
 * health bar. Measured from the rendered art; shadows and glows are clipped to the same cell.
 */
export const HOME_ART: Partial<Record<PieceId, { hw: number; above: number; below: number }>> = {
  snap: { hw: 19, above: 44, below: 5 },
  popPots: { hw: 20.5, above: 38, below: 5 },
  thumper: { hw: 18, above: 60, below: 5 },
  sprinkler: { hw: 23, above: 46, below: 5 },
  burnerVent: { hw: 19, above: 68, below: 5 },
  zapPole: { hw: 15, above: 66, below: 5 },
  lobPot: { hw: 23, above: 54, below: 5 },
  nail: { hw: 23.5, above: 60, below: 10 },
  tower: { hw: 21, above: 72, below: 6 },
  scarecrow: { hw: 17, above: 70, below: 10 },
  yardLamp: { hw: 12, above: 60, below: 5 },
  beeBox: { hw: 17, above: 48, below: 6 },
};

/** Rect [left, top, right, bottom] a piece can paint into when its gameplay point is (x, y), art grown by `grow`. */
export function pieceRect(id: keyof typeof PIECE_ART, x: number, y: number, grow = 1): [number, number, number, number] {
  const art = PIECE_ART[id];
  const ground = y + art.foot * grow;
  return [x - art.hw * grow, ground - art.h * grow, x + art.hw * grow, ground + (art.bar ? 10 : 4) * grow];
}

/**
 * Roof sit points as fractions of the house art box: x from the left, ground from the top.
 * Homestead and later houses have a central watchtower, so the first gun sits on the left roof slope.
 */
const ROOF_MOUNTS: Record<number, { gun: readonly [number, number]; gun2?: readonly [number, number] }> = {
  4: { gun: [0.36, 0.34] },
  5: { gun: [0.38, 0.30] },
  6: { gun: [0.28, 0.40] },
  7: { gun: [0.30, 0.36], gun2: [0.70, 0.36] },
  8: { gun: [0.34, 0.28], gun2: [0.66, 0.28] },
};

function roofMountsFor(tier: number): { gun: readonly [number, number]; gun2?: readonly [number, number] } {
  return ROOF_MOUNTS[Math.max(4, Math.min(8, tier))] ?? ROOF_MOUNTS[8];
}

function lawnLine(frontFence: number): number {
  return frontFence - FENCE_ART.above;
}

function homeLine(fenceGrow: number): number {
  return FENCE_Y + FENCE_ART.below * fenceGrow;
}

/**
 * Desktop ground y for a phone ground y: the phone layout spread by `grow` away from the fence it stands by.
 * Lawn pieces spread up from the phone fence top, so the ones bugs reach at the fence keep their ranges.
 * Home pieces only touch or aim without a range, so they start below the grown fence foot.
 */
function wideGround(ground: number, frontFence: number, grow: number, fenceGrow: number): number {
  if (ground > FENCE_Y) return homeLine(fenceGrow) + (ground - homeLine(1)) * grow;
  return lawnLine(frontFence) - (lawnLine(frontFence) - ground) * grow;
}

const FRONT_FENCES = [FENCE_Y, FENCE2_Y, FENCE3_Y];

function phoneView(): boolean {
  return laneLeftX() === 0 && laneWidth() === W && defenseScale() === 1 && pieceScale() === 1;
}

/** Desktop has no button stacks over the yard, so its outer margins below the wall hold the Fortress searchlights. */
function outerMarginX(side: -1 | 1): number {
  return mapLaneX(side < 0 ? HOME_SPAN.left[0] / 2 : W - HOME_SPAN.left[0] / 2);
}

/** Place a roof gun so its foot sits on the house roof, below the wall and the health bar. */
function roofMountAt(tier: number, at: readonly [number, number]): { x: number; y: number } {
  const houseTier = Math.max(4, tier);
  const [left, top, right, bottom] = houseBounds(houseTier);
  const s = roofScale(houseTier) * defenseScale();
  const height = bottom - top;
  let ground = top + at[1] * height;
  // Desktop roofs tuck under the grown fence; keep the painted gun below that foot and the health bar.
  const wallClear = FENCE_Y + HOME_WALL_BELOW * pieceScale() + 2 + ROOF_ART.above * s;
  const barClear = houseHealthY(houseTier, top) + 5 + 2 + ROOF_ART.above * s;
  ground = Math.max(ground, wallClear, barClear);
  ground = Math.min(ground, top + height * 0.52);
  return { x: left + at[0] * (right - left), y: ground - PIECE_ART.roofGun.foot * s };
}

export function roofGunAt(tier = 4): { x: number; y: number } {
  return roofMountAt(tier, roofMountsFor(tier).gun);
}

export function roofGun2At(tier = 7): { x: number; y: number } {
  return roofMountAt(tier, roofMountsFor(tier).gun2 ?? roofMountsFor(8).gun2!);
}

/** Full painted bounds of a fixed house gun, including its outline and shadow. */
export function roofGunRect(at: { x: number; y: number }): [number, number, number, number] {
  const s = roofScale() * defenseScale();
  const ground = at.y + PIECE_ART.roofGun.foot * s;
  return [at.x - ROOF_ART.hw * s, ground - ROOF_ART.above * s, at.x + ROOF_ART.hw * s, ground + ROOF_ART.below * s];
}

/** Fortress searchlight sources, beside the house on phone and in the outer margins on desktop. */
export function searchlightAt(side: -1 | 1): { x: number; y: number } {
  if (isWideYard()) {
    const s = roofScale() * defenseScale();
    const top = roofStripTop() + 24;
    const ground = top + ROOF_ART.above * s;
    return { x: outerMarginX(side), y: ground + ROOF_ART.below * s + 18 };
  }
  return { x: mapLaneX(195 + side * 57), y: (roofStripTop() + roofStripBottom()) / 2 };
}

/** A Picnic Decoy aimed at the house or the fixed guns goes to the lawn above the front wall. */
export function decoyPosition(tier: number, fenceRowIndex: number, x: number, y: number): { x: number; y: number } {
  const grow = defenseScale();
  const art = PIECE_ART.decoy;
  const ground = y + art.foot * grow;
  // Include the baked outline and shadow.
  const box: [number, number, number, number] = [x - (art.hw + 4) * grow, ground - (art.h + 4) * grow, x + (art.hw + 20) * grow, ground + 12 * grow];
  const hit = (b: [number, number, number, number]) => box[0] < b[2] && b[0] < box[2] && box[1] < b[3] && b[1] < box[3];
  const blockers = [houseBounds(tier)];
  if (tier >= 4) {
    blockers.push(roofGunRect(roofGunAt(tier)));
    if (tier >= 7) blockers.push(roofGunRect(roofGun2At(tier)));
    if (tier >= 8) {
      for (const side of [-1, 1] as const) {
        const light = searchlightAt(side);
        blockers.push([light.x - 6, light.y - 5.5, light.x + 6, light.y + 8]);
      }
    }
  }
  if (!blockers.some(hit)) return { x, y };
  const front = FRONT_FENCES[Math.max(0, Math.min(FRONT_FENCES.length - 1, fenceRowIndex))];
  const left = laneLeftX() + (art.hw + 4) * grow;
  const right = laneLeftX() + laneWidth() - (art.hw + 20) * grow;
  return {
    x: Math.max(left, Math.min(right, x)),
    y: lawnLine(front) - (art.foot + 12) * grow - 2,
  };
}

export function fenceRow(fences: { fence2Owned: boolean; fence3Owned: boolean }): number {
  return fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
}

/* ---------- the yard grid ---------- */

/**
 * Arrange yard is a grid of cells. Above the wall: 3 rows of 8 across the lawn, row 0 on the fence line,
 * following the outermost fence row as more are bought. Below the wall: 3 columns by 3 rows on each side of
 * the house, inset between the phone's gun buttons (left) or helper buttons (right) and the widest house.
 * Saved pieces keep their slot ids; column 2 is nearest the house on both sides.
 * A piece in a cell is drawn shrunk to fit it, so any piece fits any cell and neighbours never touch. The
 * Glue Patch and Salt Ring are flat ground marks: they keep their size, lie under the standing pieces, and
 * need a lawn cell with room for their whole width.
 */
export type SlotId = string;

export const ARRANGE_PIECES: PieceId[] = [
  "glue", "saltRing", "snap", "popPots", "thumper", "sprinkler", "burnerVent", "zapPole", "lobPot",
  "nail", "tower", "scarecrow", "yardLamp", "beeBox", "floodLight",
];

/** Ground marks: never shrunk, drawn under everything, and may share ground with standing pieces. */
export const FLAT_PIECES: PieceId[] = ["glue", "saltRing"];

/** Mounts on the house itself, left and right eave. Kept apart from the grid's cells. */
export const HOUSE_SLOTS: SlotId[] = ["RL", "RR"];
/** Pieces that stand only on a house mount, never in a grid cell. */
export const HOUSE_PIECES: PieceId[] = ["floodLight"];

export function isHouseSlot(slot: SlotId): boolean {
  return HOUSE_SLOTS.includes(slot);
}

/** A house mount on the current view: high on the house's front corner, so its beam clears the wall. */
export function houseMountPlacement(tier: number, slot: SlotId): Placement {
  const [left, top, right, bottom] = houseBounds(Math.max(2, tier));
  const w = right - left;
  const h = bottom - top;
  const x = slot === "RL" ? left + w * 0.13 : right - w * 0.13;
  const y = top + h * 0.56;
  const scale = Math.min(1, w / (178 * defenseScale()));
  return { x, y, ground: y + PIECE_ART.floodLight.foot * defenseScale() * scale, scale };
}

export const LAWN_ROWS = 3;
export const LAWN_COLS = 8;
/** Lawn cells span this much ground, measured from the fence top (row 0's bottom). */
const LAWN_SPAN = { left: SIDE_CLEAR, right: W - SIDE_CLEAR, height: 202 };
const HOME_SPAN = { left: [47, HOME_INNER], right: [W - HOME_INNER, W - 47], top: FENCE_Y + HOME_WALL_BELOW + 1, bottom: 752 };
/** Room left between a cell's edge and the art in it. */
const CELL_MARGIN = 1;
/** Home pieces leave a visible gap around every side of their cell. */
const HOME_MARGIN_X = 2.5;
const HOME_MARGIN_Y = 3;

export const SLOT_IDS: SlotId[] = [
  ...Array.from({ length: LAWN_ROWS }, (_, r) => Array.from({ length: LAWN_COLS }, (_, c) => `L${r}-${c}`)).flat(),
  ...["HL", "HR"].flatMap((side) => Array.from({ length: HOME_ROWS }, (_, r) => Array.from({ length: HOME_COLS }, (_, c) => `${side}${r}-${c}`)).flat()),
];

const SLOT_SET = new Set(SLOT_IDS);

export function isLawnSlot(slot: SlotId): boolean {
  return slot.startsWith("L");
}

/** Lawn row (0 on the fence line) or home row (0 nearest the wall), and column. */
export function slotCell(slot: SlotId): { lawn: boolean; side: "L" | "R" | null; row: number; col: number } {
  const lawn = isLawnSlot(slot);
  const [row, col] = slot.slice(lawn ? 1 : 2).split("-").map(Number);
  return { lawn, side: lawn ? null : (slot[1] as "L" | "R"), row, col };
}

/** A cell's box on the phone yard, [left, top, right, bottom], with lawn cells measured from `frontFence`. */
export function cellBox(fenceRowIndex: number, slot: SlotId): [number, number, number, number] {
  const { lawn, side, row, col } = slotCell(slot);
  if (lawn) {
    const w = (LAWN_SPAN.right - LAWN_SPAN.left) / LAWN_COLS;
    const h = LAWN_SPAN.height / LAWN_ROWS;
    const bottom = lawnLine(FRONT_FENCES[fenceRowIndex]) - row * h;
    return [LAWN_SPAN.left + col * w, bottom - h, LAWN_SPAN.left + (col + 1) * w, bottom];
  }
  const [left, right] = side === "L" ? HOME_SPAN.left : HOME_SPAN.right;
  const w = (right - left) / HOME_COLS;
  const h = (HOME_SPAN.bottom - HOME_SPAN.top) / HOME_ROWS;
  // The added column (id 2) is nearest the house; existing ids keep their places.
  const across = side === "R" ? (col === 2 ? 0 : col + 1) : col;
  return [left + across * w, HOME_SPAN.top + row * h, left + (across + 1) * w, HOME_SPAN.top + (row + 1) * h];
}

/** True if `piece` can stand in `slot`: anything fits any cell, but a ground mark needs lawn room for its width. */
export function slotAllows(slot: SlotId, piece: PieceId): boolean {
  if (isHouseSlot(slot)) return HOUSE_PIECES.includes(piece);
  if (!SLOT_SET.has(slot) || HOUSE_PIECES.includes(piece)) return false;
  if (!FLAT_PIECES.includes(piece)) return true;
  if (!isLawnSlot(slot)) return false;
  const box = cellBox(0, slot);
  const cx = (box[0] + box[2]) / 2;
  return cx - PIECE_ART[piece].hw >= 0 && cx + PIECE_ART[piece].hw <= W;
}

/** Where a piece stands in a cell on the current view: gameplay point, art ground line, and art scale (times the yard's own grow). */
export interface Placement {
  x: number;
  y: number;
  ground: number;
  scale: number;
  /** Beside the house: everything this piece paints, including shadows and glows, stays inside this box. */
  clip?: [number, number, number, number];
}

/** A home cell on the current view. Rows start below the wall's shadow and are evenly spaced down the yard. */
export function homeCellRect(slot: SlotId): [number, number, number, number] {
  const box = cellBox(0, slot);
  const row = slotCell(slot).row;
  const top = FENCE_Y + HOME_WALL_BELOW * pieceScale() + 1;
  const bottom = phoneView() ? HOME_SPAN.bottom : HOUSE_GROUND;
  const h = (bottom - top) / HOME_ROWS;
  return [mapLaneX(box[0]), top + row * h, mapLaneX(box[2]), top + (row + 1) * h];
}

function homePlacement(slot: SlotId, piece: PieceId): Placement {
  const [left, top, right, bottom] = homeCellRect(slot);
  const art = PIECE_ART[piece];
  const body = HOME_ART[piece]!;
  const grow = defenseScale();
  const mx = HOME_MARGIN_X * Math.min(laneScale(), 1.5);
  const my = HOME_MARGIN_Y;
  const width = right - left - 2 * mx;
  const height = bottom - top - 2 * my;
  const scale = Math.min(1, width / (2 * body.hw * grow), height / ((body.above + body.below) * grow));
  const s = scale * grow;
  const x = (left + right) / 2;
  const ground = (top + bottom) / 2 + (body.above - body.below) * s / 2;
  return {
    x,
    y: ground - art.foot * s,
    ground,
    scale,
    clip: [left + mx * 0.6, top + my * 0.6, right - mx * 0.6, bottom - my * 0.6],
  };
}

function fitScale(piece: PieceId, w: number, h: number): number {
  if (FLAT_PIECES.includes(piece)) return 1;
  const art = PIECE_ART[piece];
  return Math.min(1, (w - 2 * CELL_MARGIN) / (2 * art.hw), (h - 2 * CELL_MARGIN) / (art.h + (art.bar ? 10 : 4)));
}

/**
 * `piece` in `slot`. The gameplay point is fixed in phone units (the phone fit's foot above the cell floor),
 * spread like the rest of the yard on desktop, so ranges match on every view. The art may grow a little more on
 * desktop, where cells are wider than the pieces.
 */
export function slotPlacement(fenceRowIndex: number, slot: SlotId, piece: PieceId): Placement {
  if (!isLawnSlot(slot) && HOME_ART[piece]) return homePlacement(slot, piece);
  const box = cellBox(fenceRowIndex, slot);
  const art = PIECE_ART[piece];
  const pad = art.bar ? 10 : 4;
  const w = box[2] - box[0];
  const h = box[3] - box[1];
  const phoneScale = fitScale(piece, w, h);
  const floor = box[3] - CELL_MARGIN;
  const cx = (box[0] + box[2]) / 2;
  if (phoneView()) {
    const ground = floor - pad * phoneScale;
    return { x: cx, y: ground - art.foot * phoneScale, ground, scale: phoneScale };
  }
  const grow = defenseScale();
  const across = FLAT_PIECES.includes(piece) ? 1 : (w - 2 * CELL_MARGIN) * (laneWidth() / W) / (2 * art.hw * grow);
  const scale = Math.min(1, across, FLAT_PIECES.includes(piece) ? 1 : (h - 2 * CELL_MARGIN) / (art.h + pad));
  const wideFloor = wideGround(floor, FRONT_FENCES[fenceRowIndex], grow, pieceScale());
  return {
    x: mapLaneX(cx),
    y: wideFloor - (pad + art.foot) * phoneScale * grow,
    ground: wideFloor - pad * scale * grow,
    scale,
  };
}

/** The art box of a placement, [left, top, right, bottom], on the current view. */
export function placementRect(piece: PieceId, at: Placement): [number, number, number, number] {
  const art = PIECE_ART[piece];
  const s = at.scale * defenseScale();
  const body = at.clip ? HOME_ART[piece] : undefined;
  if (body) return [at.x - body.hw * s, at.ground - body.above * s, at.x + body.hw * s, at.ground + body.below * s];
  return [at.x - art.hw * s, at.ground - art.h * s, at.x + art.hw * s, at.ground + (art.bar ? 10 : 4) * s];
}

/** Phone-yard art box of `piece` in `slot`, for overlap checks between ground marks. */
export function slotRect(fenceRowIndex: number, slot: SlotId, piece: PieceId): [number, number, number, number] {
  const box = cellBox(fenceRowIndex, slot);
  const art = PIECE_ART[piece];
  const pad = art.bar ? 10 : 4;
  const s = fitScale(piece, box[2] - box[0], box[3] - box[1]);
  const cx = (box[0] + box[2]) / 2;
  const ground = box[3] - CELL_MARGIN - pad * s;
  return [cx - art.hw * s, ground - art.h * s, cx + art.hw * s, ground + pad * s];
}
