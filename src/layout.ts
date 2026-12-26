/** Where the fences, house and every yard piece sit, in 390x780 world units. No DOM, so sims can check it. */

import { W } from "./data";
import { defenseScale, laneCenterX, laneLeftX, laneScale, laneWidth, mapLaneX, pieceScale } from "./yard";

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
const HOME_CELL_W = 49 / 2;
const HOME_INNER = 47 + HOME_COLS * HOME_CELL_W;
/** Widest the house can be while leaving three columns clear on each side of the current lane. */
export function houseMaxWidth(): number {
  return (W - 2 * (HOME_INNER + 1)) * laneScale();
}

function originalHouseWidth(tier: number, aspect: number): number {
  const wanted = tier >= 7 ? 220 : tier >= 3 ? 196 : 178;
  return Math.min(wanted, (HOUSE_GROUND - HOUSE_TOP_LIMIT) / aspect);
}

/** House art width for a tier; `aspect` is the sprite's height / width. */
export function houseWidth(tier: number, aspect: number): number {
  return Math.min(originalHouseWidth(tier, aspect), W - 2 * (HOME_INNER + 1));
}

/** Tallest desktop house: its roof may tuck under the grown fence foot, but stops short of the fence line. */
const GROWN_HOUSE_MAX_H = HOUSE_GROUND - FENCE_Y - 4;

function originalGrownHouseWidth(tier: number, aspect: number, grow: number): number {
  const base = originalHouseWidth(tier, aspect);
  if (grow <= 1) return base;
  return Math.max(base, Math.min(base * grow, GROWN_HOUSE_MAX_H / aspect));
}

/** Desktop house width: grows with the pieces, but tall houses already fill the room under the main fence. */
export function grownHouseWidth(tier: number, aspect: number, grow: number): number {
  return Math.min(originalGrownHouseWidth(tier, aspect, grow), houseMaxWidth());
}

/** Height / width of public/sprites/house1.png … house8.png, so roof mounts follow the house without the DOM. */
const HOUSE_ASPECTS = [251 / 300, 269 / 341, 254 / 356, 255 / 319, 233 / 304, 415 / 386, 401 / 379, 459 / 460];

/** How much the house and its roof mounts shrink to make room for the third column. */
export function roofScale(tier: number): number {
  const aspect = HOUSE_ASPECTS[Math.max(0, Math.min(7, tier - 1))];
  return grownHouseWidth(tier, aspect, pieceScale()) / originalGrownHouseWidth(tier, aspect, pieceScale());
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
  | "repairBench";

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
  decoy: { hw: 24, h: 34, foot: 12 },
  roofGun: { hw: 15, h: 27, foot: 10 },
  roofGun2: { hw: 15, h: 27, foot: 10 },
};

/** Rect [left, top, right, bottom] a piece can paint into when its gameplay point is (x, y), art grown by `grow`. */
export function pieceRect(id: keyof typeof PIECE_ART, x: number, y: number, grow = 1): [number, number, number, number] {
  const art = PIECE_ART[id];
  const ground = y + art.foot * grow;
  return [x - art.hw * grow, ground - art.h * grow, x + art.hw * grow, ground + (art.bar ? 10 : 4) * grow];
}

/** Roof mounts (Farmhouse, Stronghold): art and shot origin, on the house. */
export const ROOF_GUN = { x: 195, y: 632 };
export const ROOF_GUN2 = { x: 252, y: 632 };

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

/** Roof mounts follow the house, which stays centered on the current lane and grows up from its ground line. */
function roofMountAt(at: { x: number; y: number }, tier: number): { x: number; y: number } {
  const grow = defenseScale();
  const ratio = roofScale(tier);
  const x = laneCenterX() + (at.x - 195) * grow;
  const y = HOUSE_GROUND - (HOUSE_GROUND - at.y) * grow;
  if (ratio >= 1) return { x, y };
  const foot = PIECE_ART.roofGun.foot * grow;
  const ground = HOUSE_GROUND - (HOUSE_GROUND - (y + foot)) * ratio;
  return { x: laneCenterX() + (x - laneCenterX()) * ratio, y: ground - foot * ratio };
}

export function roofGunAt(tier: number): { x: number; y: number } {
  return roofMountAt(ROOF_GUN, tier);
}

export function roofGun2At(tier: number): { x: number; y: number } {
  return roofMountAt(ROOF_GUN2, tier);
}

export function fenceRow(fences: { fence2Owned: boolean; fence3Owned: boolean }): number {
  return fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
}

/* ---------- the yard grid ---------- */

/**
 * Arrange yard is a grid of cells. Above the wall: 3 rows of 8 across the lawn, row 0 on the fence line,
 * following the outermost fence row as more are bought. Below the wall: 3 columns by 3 rows on each side of
 * the house, inset between the phone's gun buttons (left) or helper buttons (right) and the widest house.
 * Columns 0 and 1 keep the positions they had before column 2 was added nearest the house, on both sides.
 * A piece in a cell is drawn shrunk to fit it, so any piece fits any cell and neighbours never touch. The
 * Glue Patch and Salt Ring are flat ground marks: they keep their size, lie under the standing pieces, and
 * need a lawn cell with room for their whole width.
 */
export type SlotId = string;

export const ARRANGE_PIECES: PieceId[] = [
  "glue", "saltRing", "snap", "popPots", "thumper", "sprinkler", "burnerVent", "zapPole", "lobPot",
  "nail", "tower", "scarecrow", "yardLamp", "beeBox",
];

/** Ground marks: never shrunk, drawn under everything, and may share ground with standing pieces. */
export const FLAT_PIECES: PieceId[] = ["glue", "saltRing"];

export const LAWN_ROWS = 3;
export const LAWN_COLS = 8;
/** Lawn cells span this much ground, measured from the fence top (row 0's bottom). */
const LAWN_SPAN = { left: SIDE_CLEAR, right: W - SIDE_CLEAR, height: 202 };
const HOME_SPAN = { left: [47, HOME_INNER], right: [W - HOME_INNER, W - 47], top: FENCE_Y + FENCE_ART.below + 1, bottom: 744 };
/** Room left between a cell's edge and the art in it. */
const CELL_MARGIN = 1;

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
  if (!SLOT_SET.has(slot)) return false;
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
