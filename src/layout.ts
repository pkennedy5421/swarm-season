/** Where the fences, house and every yard piece sit, in 390x780 world units. No DOM, so sims can check it. */

import { W } from "./data";
import { laneCenterX, laneLeftX, laneWidth, mapLaneX, pieceScale } from "./yard";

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

/** House art width for a tier; `aspect` is the sprite's height / width. */
export function houseWidth(tier: number, aspect: number): number {
  const wanted = tier >= 7 ? 220 : tier >= 3 ? 196 : 178;
  return Math.min(wanted, (HOUSE_GROUND - HOUSE_TOP_LIMIT) / aspect);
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

/** Rect [left, top, right, bottom] a piece can paint into when its gameplay point is (x, y). */
export function pieceRect(id: keyof typeof PIECE_ART, x: number, y: number): [number, number, number, number] {
  const art = PIECE_ART[id];
  const ground = y + art.foot;
  return [x - art.hw, ground - art.h, x + art.hw, ground + (art.bar ? 10 : 4)];
}

/** Roof mounts (Farmhouse, Stronghold): art and shot origin, on the house. */
export const ROOF_GUN = { x: 195, y: 632 };
export const ROOF_GUN2 = { x: 252, y: 632 };

/** Where the Zap Pole measures range from. There's no clear ground here, so its art stands just down and left. */
export const ZAP_POLE_REACH = { x: 100, y: 580 };

export type Spots = Record<PieceId, { x: number; y: number }>;

function spotsFor(frontFence: number): Spots {
  // Lawn pieces stand just clear of the outermost fence, where bugs stop to chew.
  const near = frontFence - FENCE_ART.above - 10;
  return {
    glue: { x: 195, y: near - 98 },
    saltRing: { x: 195, y: near - 18 },
    snap: { x: 120, y: near - 8 },
    popPots: { x: 82, y: near - 8 },
    thumper: { x: 272, y: near - 8 },
    sprinkler: { x: 311, y: near - 8 },
    burnerVent: { x: 352, y: near - 8 },
    lookoutBell: { x: 40, y: near - 104 },
    repairBench: { x: 40, y: near - 154 },
    lobPot: { x: 344, y: near - 86 },
    // Home yard: between the main fence and the screen edge, beside the house.
    zapPole: { x: 78, y: 625 },
    tower: { x: 312, y: 610 },
    nail: { x: 351, y: 612 },
    scarecrow: { x: 314, y: 692 },
    yardLamp: { x: 78, y: 680 },
    beeBox: { x: 78, y: 721 },
  };
}

const SPOTS = [spotsFor(FENCE_Y), spotsFor(FENCE2_Y), spotsFor(FENCE3_Y)];

/** Pieces the Shed sells more than one of, and how many. */
export type MultiPiece = "nail" | "zapPole" | "sprinkler";
export const MAX_COPIES: Record<MultiPiece, number> = { nail: 8, zapPole: 2, sprinkler: 3 };

/**
 * Where the second and later copies stand. The home yard is full, so they go out on the lawn:
 * a row of posts above the Glue Patch, a short row above that, and a sprinkler under the Lookout Bell.
 */
function extrasFor(frontFence: number): Record<MultiPiece, { x: number; y: number }[]> {
  const near = frontFence - FENCE_ART.above - 10;
  const postRow = near - 160;
  const backRow = near - 228;
  return {
    nail: [
      { x: 92, y: postRow },
      { x: 298, y: postRow },
      { x: 147, y: postRow },
      { x: 243, y: postRow },
      { x: 347, y: postRow },
      { x: 110, y: backRow },
      { x: 280, y: backRow },
    ],
    zapPole: [{ x: 195, y: postRow }],
    sprinkler: [
      { x: 50, y: near - 55 },
      { x: 195, y: backRow },
    ],
  };
}

const EXTRAS = [extrasFor(FENCE_Y), extrasFor(FENCE2_Y), extrasFor(FENCE3_Y)];

/** Every copy's gameplay point, first copy first, for `count` owned copies. */
export function copySpots(fences: { fence2Owned: boolean; fence3Owned: boolean }, id: MultiPiece, count: number): { x: number; y: number }[] {
  const row = fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
  const first = defenseSpots(fences)[id];
  const extras = EXTRAS[row][id].slice(0, Math.max(0, count - 1)).map((spot) => ({ x: mapLaneX(spot.x), y: spot.y }));
  return count > 0 ? [first, ...extras] : [];
}

let spotCache: { key: string; spots: Spots } | null = null;

export function defenseSpots(fences: { fence2Owned: boolean; fence3Owned: boolean }): Spots {
  const row = fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
  const key = `${row}|${laneLeftX()}|${laneWidth()}`;
  if (spotCache?.key === key) return spotCache.spots;
  const spots = SPOTS[row];
  let next = spots;
  if (!(laneLeftX() === 0 && laneWidth() === W)) {
    const mapped = { ...spots };
    for (const id of Object.keys(mapped) as (keyof Spots)[]) {
      mapped[id] = { x: mapLaneX(spots[id].x), y: spots[id].y };
    }
    next = mapped;
  }
  spotCache = { key, spots: next };
  return next;
}

/** Roof mounts follow the house, which stays centered on the current lane. */
export function roofGunAt(): { x: number; y: number } {
  return { x: laneCenterX() + (ROOF_GUN.x - 195) * pieceScale(), y: ROOF_GUN.y };
}

export function roofGun2At(): { x: number; y: number } {
  return { x: laneCenterX() + (ROOF_GUN2.x - 195) * pieceScale(), y: ROOF_GUN2.y };
}

export function zapPoleReachAt(): { x: number; y: number } {
  return { x: mapLaneX(ZAP_POLE_REACH.x), y: ZAP_POLE_REACH.y };
}

/** Where each Zap Pole measures range from: the first from its reach point, later ones from where they stand. */
export function zapPoleReaches(fences: { fence2Owned: boolean; fence3Owned: boolean }, count: number): { x: number; y: number }[] {
  return copySpots(fences, "zapPole", count).map((spot, i) => (i === 0 ? zapPoleReachAt() : spot));
}
