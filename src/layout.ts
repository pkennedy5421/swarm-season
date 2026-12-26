/** Where the fences, house and every yard piece sit, in 390x780 world units. No DOM, so sims can check it. */

import { W } from "./data";
import { defenseScale, laneCenterX, laneLeftX, laneWidth, mapLaneX, pieceScale } from "./yard";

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

/** Tallest desktop house: its roof may tuck under the grown fence foot, but stops short of the fence line. */
const GROWN_HOUSE_MAX_H = HOUSE_GROUND - FENCE_Y - 4;

/** Desktop house width: grows with the pieces, but tall houses already fill the room under the main fence. */
export function grownHouseWidth(tier: number, aspect: number, grow: number): number {
  const base = houseWidth(tier, aspect);
  if (grow <= 1) return base;
  return Math.max(base, Math.min(base * grow, GROWN_HOUSE_MAX_H / aspect));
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

/** Where the Zap Pole measures range from. There's no clear ground here, so its art stands just down and left. */
export const ZAP_POLE_REACH = { x: 100, y: 580 };

export type Spots = Record<PieceId, { x: number; y: number }>;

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

function spotsFor(frontFence: number): Spots {
  // Lawn pieces stand just clear of the outermost fence, where bugs stop to chew.
  const near = lawnLine(frontFence) - 10;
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

const FRONT_FENCES = [FENCE_Y, FENCE2_Y, FENCE3_Y];
const SPOTS = FRONT_FENCES.map(spotsFor);

/** Pieces the Shed sells more than one of, and how many. */
export type MultiPiece = "nail" | "zapPole" | "sprinkler" | "burnerVent";
export const MAX_COPIES: Record<MultiPiece, number> = { nail: 8, zapPole: 3, sprinkler: 3, burnerVent: 3 };

/**
 * Where the second and later copies stand. The home yard is full, so they go out on the lawn: a row of posts
 * above the Glue Patch, spaced evenly so seven fit between the Repair Bench and the right side, then the gaps
 * either side of it. Nothing here reaches more than 200 units above the front lawn row, or the desktop yard's
 * spread would push it under the top boxes at 1024x659.
 */
function extrasFor(frontFence: number): Record<MultiPiece, { x: number; y: number }[]> {
  const near = frontFence - FENCE_ART.above - 10;
  const postRow = near - 160;
  return {
    nail: [
      { x: 85, y: postRow },
      { x: 301, y: postRow },
      { x: 132, y: postRow },
      { x: 217, y: postRow },
      { x: 349, y: postRow },
      { x: 86, y: near - 62 },
      { x: 298, y: near - 86 },
    ],
    zapPole: [
      { x: 175, y: near - 155 },
      { x: 259, y: near - 155 },
    ],
    sprinkler: [
      { x: 38, y: near - 40 },
      { x: 86, y: near - 110 },
    ],
    // The lawn has no free ground left once every other copy is bought, so these share room with
    // Sprinkler 2 and Nail Post 7: a slot only takes a piece while nothing placed overlaps it.
    burnerVent: [
      { x: 38, y: near - 8 },
      { x: 86, y: near - 48 },
    ],
  };
}

const EXTRAS = [extrasFor(FENCE_Y), extrasFor(FENCE2_Y), extrasFor(FENCE3_Y)];

/** Every copy's gameplay point, first copy first, for `count` owned copies. */
export function copySpots(fences: { fence2Owned: boolean; fence3Owned: boolean }, id: MultiPiece, count: number): { x: number; y: number }[] {
  const row = fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
  const first = defenseSpots(fences)[id];
  const extras = EXTRAS[row][id].slice(0, Math.max(0, count - 1)).map((spot) => (phoneView() ? spot : toView(id, spot, row)));
  return count > 0 ? [first, ...extras] : [];
}

let spotCache: { key: string; spots: Spots } | null = null;

function phoneView(): boolean {
  return laneLeftX() === 0 && laneWidth() === W && defenseScale() === 1 && pieceScale() === 1;
}

/** A phone-yard gameplay point for piece `id` moved onto the current lane, spread like the rest of the yard. */
function toView(id: PieceId, spot: { x: number; y: number }, row: number): { x: number; y: number } {
  const grow = defenseScale();
  const foot = PIECE_ART[id].foot;
  const ground = wideGround(spot.y + foot, FRONT_FENCES[row], grow, pieceScale());
  return { x: mapLaneX(spot.x), y: ground - foot * grow };
}

export function defenseSpots(fences: { fence2Owned: boolean; fence3Owned: boolean }): Spots {
  const row = fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
  const grow = defenseScale();
  const fenceGrow = pieceScale();
  const key = `${row}|${laneLeftX()}|${laneWidth()}|${grow}|${fenceGrow}`;
  if (spotCache?.key === key) return spotCache.spots;
  const spots = SPOTS[row];
  let next = spots;
  if (!phoneView()) {
    const mapped = { ...spots };
    for (const id of Object.keys(mapped) as (keyof Spots)[]) mapped[id] = toView(id, spots[id], row);
    next = mapped;
  }
  spotCache = { key, spots: next };
  return next;
}

/** Roof mounts follow the house, which stays centered on the current lane and grows up from its ground line. */
function roofMountAt(at: { x: number; y: number }): { x: number; y: number } {
  const grow = defenseScale();
  return { x: laneCenterX() + (at.x - 195) * grow, y: HOUSE_GROUND - (HOUSE_GROUND - at.y) * grow };
}

export function roofGunAt(): { x: number; y: number } {
  return roofMountAt(ROOF_GUN);
}

export function roofGun2At(): { x: number; y: number } {
  return roofMountAt(ROOF_GUN2);
}

export function zapPoleReachAt(): { x: number; y: number } {
  return { x: mapLaneX(ZAP_POLE_REACH.x), y: ZAP_POLE_REACH.y };
}

/** Where each Zap Pole measures range from: the first from its reach point, later ones from where they stand. */
export function zapPoleReaches(fences: { fence2Owned: boolean; fence3Owned: boolean }, count: number): { x: number; y: number }[] {
  return copySpots(fences, "zapPole", count).map((spot, i) => (i === 0 ? zapPoleReachAt() : spot));
}

/* ---------- arrange slots ---------- */

/**
 * Every default spot above is a slot, named for the piece (and copy) that stands there out of the box:
 * "snap", "nail3", "burnerVent2". Arrange yard moves pieces between slots, so the yard stays a set of
 * spots checked against the fences, house and HUD on every view (sim-layout.mjs), and lawn slots keep
 * following the outermost fence row when another row is bought.
 */
export type SlotId = string;
export type SlotZone = "front" | "lawn" | "home" | "glue" | "salt" | "fenceLawn" | "raised";

export const ARRANGE_PIECES: PieceId[] = [
  "glue", "saltRing", "snap", "popPots", "thumper", "sprinkler", "burnerVent", "zapPole", "lobPot",
  "lookoutBell", "repairBench", "nail", "tower", "scarecrow", "yardLamp", "beeBox",
];

/**
 * Open spots no piece starts on, measured like the rest of the lawn: `near` is ground units from the line
 * just clear of the outermost fence. They share ground with the Glue Patch, Salt Ring and fence-line slots,
 * so each takes a piece only while nothing placed overlaps it.
 */
const OPEN_SLOTS: Record<SlotId, { x: number; near: number; zone: SlotZone }> = {
  // Across the Glue Patch's band.
  open1: { x: 138, near: -76, zone: "lawn" },
  open2: { x: 176, near: -76, zone: "lawn" },
  open3: { x: 214, near: -76, zone: "lawn" },
  open4: { x: 252, near: -76, zone: "lawn" },
  // On the fence line, either side of the Salt Ring's middle.
  open5: { x: 168, near: -2, zone: "fenceLawn" },
  open6: { x: 222, near: -2, zone: "fenceLawn" },
  // Just above the right-hand fence-line slots, for pieces too tall for them.
  open7: { x: 272, near: -4, zone: "raised" },
  open8: { x: 311, near: -4, zone: "raised" },
  open9: { x: 352, near: -4, zone: "raised" },
};

export const SLOT_IDS: SlotId[] = [
  ...ARRANGE_PIECES,
  ...(Object.keys(MAX_COPIES) as MultiPiece[]).flatMap((id) => EXTRAS[0][id].map((_, i) => `${id}${i + 2}`)),
  ...Object.keys(OPEN_SLOTS),
];

const FRONT_SLOTS = ["snap", "popPots", "thumper", "sprinkler", "burnerVent", "burnerVent2"];
const HOME_SLOTS = ["zapPole", "tower", "nail", "scarecrow", "yardLamp", "beeBox"];

const SLOT_ZONE: Record<SlotId, SlotZone> = Object.fromEntries(
  SLOT_IDS.map((slot): [SlotId, SlotZone] => {
    if (slot in OPEN_SLOTS) return [slot, OPEN_SLOTS[slot].zone];
    if (slot === "glue") return [slot, "glue"];
    if (slot === "saltRing") return [slot, "salt"];
    if (FRONT_SLOTS.includes(slot)) return [slot, "front"];
    return [slot, HOME_SLOTS.includes(slot) ? "home" : "lawn"];
  }),
);

/**
 * What may stand in each zone. The fence line (front) keeps Snap Trap on bugs chewing the outer fence.
 * Pop Pots, Thumper, Sprinkler and Burner Vent work on bugs walking past, so any lawn slot in front of the
 * outer fence keeps them working, but never the home yard behind the fences. Glue and Salt Ring are too wide
 * for any other slot, and the Salt Ring only hurts bugs chewing the fence from its own slot.
 */
const ZONE_PIECES: Record<SlotZone, PieceId[]> = {
  front: ["snap", "popPots", "thumper", "sprinkler", "burnerVent"],
  lawn: ["popPots", "thumper", "sprinkler", "burnerVent", "zapPole", "nail", "lobPot", "lookoutBell", "repairBench", "tower", "scarecrow", "yardLamp", "beeBox"],
  home: ["zapPole", "nail", "lookoutBell", "repairBench", "tower", "scarecrow", "yardLamp", "beeBox"],
  glue: ["glue"],
  salt: ["saltRing"],
  // Fence-line ground with room for lawn pieces too.
  fenceLawn: ["snap", "popPots", "thumper", "sprinkler", "burnerVent", "zapPole", "nail", "lobPot", "lookoutBell", "repairBench", "tower", "scarecrow", "yardLamp", "beeBox"],
  // Over fence-line slots, which already take the fence-line pieces.
  raised: ["zapPole", "nail", "lobPot", "lookoutBell", "repairBench", "tower", "scarecrow", "yardLamp", "beeBox"],
};

/**
 * Slot and piece pairs that would reach a fence, the house, the HUD or a side of the yard on some view, or,
 * for Zap Poles low in the home yard, leave the outer fence out of reach.
 */
const TOP_ROW_DENY: PieceId[] = ["burnerVent", "scarecrow", "tower"];
const SLOT_DENY: Partial<Record<SlotId, PieceId[]>> = {
  nail: ["zapPole", "scarecrow", "tower"],
  zapPole: ["scarecrow", "tower"],
  nail2: TOP_ROW_DENY,
  nail3: TOP_ROW_DENY,
  nail4: TOP_ROW_DENY,
  nail5: TOP_ROW_DENY,
  nail6: TOP_ROW_DENY,
  zapPole2: TOP_ROW_DENY,
  zapPole3: TOP_ROW_DENY,
  repairBench: ["scarecrow", "tower"],
  scarecrow: ["zapPole"],
  yardLamp: ["zapPole"],
  beeBox: ["zapPole"],
};

function parseSlot(slot: SlotId): { owner: PieceId; copy: number } {
  const match = /^([a-zA-Z]+)(\d*)$/.exec(slot);
  const owner = (match?.[1] ?? slot) as PieceId;
  return { owner, copy: match?.[2] ? Number(match[2]) - 1 : 0 };
}

export function slotZone(slot: SlotId): SlotZone {
  return SLOT_ZONE[slot];
}

export function slotAllows(slot: SlotId, piece: PieceId): boolean {
  const zone = SLOT_ZONE[slot];
  return Boolean(zone) && ZONE_PIECES[zone].includes(piece) && !SLOT_DENY[slot]?.includes(piece);
}

/** The slot copy `copy` of `piece` stands in out of the box, if it has one. */
export function defaultSlot(piece: PieceId, copy: number): SlotId | null {
  const slot = copy === 0 ? piece : `${piece}${copy + 1}`;
  return slot in SLOT_ZONE ? slot : null;
}

export function fenceRow(fences: { fence2Owned: boolean; fence3Owned: boolean }): number {
  return fences.fence3Owned ? 2 : fences.fence2Owned ? 1 : 0;
}

/** A slot's spot on the phone yard: its x and the ground line its owner's art stands on. */
function slotBase(row: number, slot: SlotId): { x: number; ground: number } {
  const open = OPEN_SLOTS[slot];
  if (open) return { x: open.x, ground: FRONT_FENCES[row] - FENCE_ART.above - 10 + open.near };
  const { owner, copy } = parseSlot(slot);
  const spot = copy === 0 ? SPOTS[row][owner] : EXTRAS[row][owner as MultiPiece][copy - 1];
  return { x: spot.x, ground: spot.y + PIECE_ART[owner].foot };
}

/** Gameplay point, in phone units, of `piece` standing in `slot`. Every piece keeps its feet on the slot's ground. */
export function slotPhonePoint(row: number, slot: SlotId, piece: PieceId): { x: number; y: number } {
  const base = slotBase(row, slot);
  return { x: base.x, y: base.ground - PIECE_ART[piece].foot };
}

/** Gameplay point of `piece` standing in `slot` on the current lane. */
export function slotPoint(row: number, slot: SlotId, piece: PieceId): { x: number; y: number } {
  const at = slotPhonePoint(row, slot, piece);
  return phoneView() ? at : toView(piece, at, row);
}

/** Phone-yard art box of `piece` in `slot`. Desktop boxes are spread copies, so a clash shows here first. */
export function slotRect(row: number, slot: SlotId, piece: PieceId): [number, number, number, number] {
  const at = slotPhonePoint(row, slot, piece);
  return pieceRect(piece, at.x, at.y);
}

/** Where a Zap Pole in `slot` measures range from: the home slot keeps its reach point, others use the pole. */
export function zapReachFor(slot: SlotId, at: { x: number; y: number }): { x: number; y: number } {
  return slot === "zapPole" ? zapPoleReachAt() : at;
}
