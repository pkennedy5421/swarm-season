/** Arrange yard: which grid cell every owned defense copy stands in, or none while it sits in the shed. No DOM. */

import type { GameState } from "./game";
import {
  ARRANGE_PIECES,
  FENCE_ART,
  FENCE_Y,
  FLAT_PIECES,
  HOME_ROWS,
  HOUSE_SLOTS,
  LAWN_COLS,
  LAWN_ROWS,
  SLOT_IDS,
  cellBox,
  fenceRow,
  houseMountPlacement,
  isHouseSlot,
  slotAllows,
  slotPlacement,
  slotRect,
  type Placement,
  type PieceId,
  type SlotId,
} from "./layout";
import { LEGACY_SLOTS, legacyDefaultSlot } from "./legacySlots";
import { defenseScale, laneLeftX, laneWidth, pieceScale } from "./yard";

/** Copy key ("nail:2") to the cell it stands in, or null while stored. Saved as is: cells are view-free. */
export type YardLayout = Record<string, SlotId | null>;
type Box = [number, number, number, number];

/** Pieces whose copies the game keeps per-copy state for in arrays of their own. The rest count in `copyCounts`. */
const ARRAY_COUNT: Partial<Record<PieceId, (state: GameState) => number>> = {
  nail: (state) => state.nailHps.length,
  zapPole: (state) => state.zapPoleCds.length,
  sprinkler: (state) => state.sprinklers,
  burnerVent: (state) => state.burnerVents,
};

export function copyKey(piece: PieceId, copy: number): string {
  return `${piece}:${copy}`;
}

export function parseCopyKey(key: string): { piece: PieceId; copy: number } {
  const [piece, copy] = key.split(":");
  return { piece: piece as PieceId, copy: Number(copy) || 0 };
}

export function pieceCount(state: GameState, piece: PieceId): number {
  const fromArray = ARRAY_COUNT[piece];
  return fromArray ? fromArray(state) : state.copyCounts[piece] ?? 0;
}

/** Every owned copy, in Shed order. */
export function ownedCopies(state: GameState): string[] {
  return ARRANGE_PIECES.flatMap((piece) => Array.from({ length: pieceCount(state, piece) }, (_, copy) => copyKey(piece, copy)));
}

/** Where a copy stands, or null while it is in the shed (or not yet settled). */
export function slotOf(state: GameState, key: string): SlotId | null {
  return state.yardLayout[key] ?? null;
}

export function storedCopies(state: GameState): string[] {
  return ownedCopies(state).filter((key) => slotOf(state, key) === null);
}

export function occupantOf(state: GameState, slot: SlotId): string | null {
  return Object.keys(state.yardLayout).find((key) => state.yardLayout[key] === slot) ?? null;
}

const overlaps = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * True if `piece` can't go in `slot` beside the copies in `layout` (other than those in `ignore`): a cell holds
 * one piece, and two ground marks may not overlap. Standing pieces fit their cells, so they never touch.
 */
function clashes(state: GameState, layout: YardLayout, piece: PieceId, slot: SlotId, ignore: string[]): boolean {
  const flat = FLAT_PIECES.includes(piece);
  const row = fenceRow(state);
  const box = flat ? slotRect(row, slot, piece) : null;
  for (const [key, at] of Object.entries(layout)) {
    if (!at || ignore.includes(key)) continue;
    if (at === slot) return true;
    const other = parseCopyKey(key).piece;
    if (box && FLAT_PIECES.includes(other) && overlaps(box, slotRect(row, at, other))) return true;
  }
  return false;
}

export type PlaceKind = "move" | "swap";

/** What dropping copy `key` on `slot` would do: move into a free cell, swap with the copy there, or nothing. */
export function placeKind(state: GameState, key: string, slot: SlotId): PlaceKind | null {
  const { piece } = parseCopyKey(key);
  if (!slotAllows(slot, piece)) return null;
  const layout = state.yardLayout;
  const from = layout[key] ?? null;
  if (from === slot) return null;
  const other = occupantOf(state, slot);
  if (!other) return clashes(state, layout, piece, slot, [key]) ? null : "move";
  if (!from) return null;
  const otherPiece = parseCopyKey(other).piece;
  if (!slotAllows(from, otherPiece)) return null;
  const ignore = [key, other];
  if (clashes(state, layout, piece, slot, ignore) || clashes(state, layout, otherPiece, from, ignore)) return null;
  if (FLAT_PIECES.includes(piece) && FLAT_PIECES.includes(otherPiece)) {
    const row = fenceRow(state);
    if (overlaps(slotRect(row, slot, piece), slotRect(row, from, otherPiece))) return null;
  }
  return "swap";
}

/** Moves copy `key` to `slot`, swapping with the copy there if both fit. */
export function placeCopy(state: GameState, key: string, slot: SlotId): boolean {
  const kind = placeKind(state, key, slot);
  if (!kind) return false;
  const layout = { ...state.yardLayout };
  if (kind === "swap") layout[occupantOf(state, slot)!] = layout[key] ?? null;
  layout[key] = slot;
  state.yardLayout = layout;
  return true;
}

/** Takes a copy out of the yard. It stays owned and can be put back. */
export function storeCopy(state: GameState, key: string): boolean {
  if (slotOf(state, key) === null) return false;
  state.yardLayout = { ...state.yardLayout, [key]: null };
  return true;
}

/** Lawn columns from the middle out, so a few pieces sit centred on the lane. */
const MIDDLE_OUT = Array.from({ length: LAWN_COLS }, (_, i) => (i % 2 === 0 ? LAWN_COLS / 2 - 1 - i / 2 : LAWN_COLS / 2 + (i - 1) / 2));
const lawnRow = (row: number) => MIDDLE_OUT.map((col) => `L${row}-${col}`);
// New copies fill the original two columns beside the house first, as before the third column was added.
const homeRows = [[0, 1], [2]].flatMap((cols) => Array.from({ length: HOME_ROWS }, (_, row) => cols.flatMap((col) => [`HL${row}-${col}`, `HR${row}-${col}`])).flat());
const ALL_LAWN = Array.from({ length: LAWN_ROWS }, (_, row) => row);

/** Where a new copy looks for a free cell: fence pieces by the fence, shooters up the lawn, the rest by the house. */
const PREFERENCE: Record<"fence" | "turret" | "patch" | "home" | "house", SlotId[]> = {
  fence: [...ALL_LAWN.flatMap(lawnRow), ...homeRows],
  turret: [...[...ALL_LAWN].reverse().flatMap(lawnRow), ...homeRows],
  patch: [1, 0, 2].flatMap(lawnRow),
  home: [...homeRows, ...[...ALL_LAWN].reverse().flatMap(lawnRow)],
  house: HOUSE_SLOTS,
};
const PIECE_PREFERENCE: Record<PieceId, keyof typeof PREFERENCE> = {
  snap: "fence",
  popPots: "fence",
  thumper: "fence",
  sprinkler: "fence",
  burnerVent: "fence",
  saltRing: "fence",
  glue: "patch",
  nail: "turret",
  lobPot: "turret",
  // Zap Poles and the Watchtower started beside the house before the grid, where a pole covers the wall.
  zapPole: "home",
  tower: "home",
  scarecrow: "home",
  yardLamp: "home",
  beeBox: "home",
  lookoutBell: "home",
  repairBench: "home",
  floodLight: "house",
};

function firstFree(state: GameState, layout: YardLayout, piece: PieceId, order: SlotId[]): SlotId | null {
  return order.find((slot) => slotAllows(slot, piece) && !clashes(state, layout, piece, slot, [])) ?? null;
}

/** A free cell for a stored copy. */
export function freeSlotFor(state: GameState, key: string): SlotId | null {
  const { piece } = parseCopyKey(key);
  const others = { ...state.yardLayout, [key]: null };
  return firstFree(state, others, piece, PREFERENCE[PIECE_PREFERENCE[piece]]);
}

export function putBack(state: GameState, key: string): SlotId | null {
  const slot = freeSlotFor(state, key);
  if (slot) placeCopy(state, key, slot);
  return slot;
}

/** True while some cell could take one more `piece`. */
export function roomFor(state: GameState, piece: PieceId): boolean {
  return firstFree(state, state.yardLayout, piece, PREFERENCE[PIECE_PREFERENCE[piece]]) !== null;
}

/**
 * Writes a cell (or null) for every owned copy and drops copies no longer owned. Copies keep their cell while
 * it is still free and allowed; new copies take the first free cell for their kind, else wait in the shed.
 * Run after buying and when loading a save.
 */
export function settleYard(state: GameState): void {
  const before = state.yardLayout ?? {};
  const next: YardLayout = {};
  const keys = ownedCopies(state);
  for (const key of keys) {
    const at = before[key];
    if (at === undefined) continue;
    const { piece } = parseCopyKey(key);
    next[key] = at !== null && (SLOT_IDS.includes(at) || isHouseSlot(at)) && slotAllows(at, piece) && !clashes(state, next, piece, at, []) ? at : null;
  }
  for (const key of keys) {
    if (key in next) continue;
    const { piece } = parseCopyKey(key);
    next[key] = firstFree(state, next, piece, PREFERENCE[PIECE_PREFERENCE[piece]]);
  }
  if (JSON.stringify(next) !== JSON.stringify(before)) state.yardLayout = next;
}

/**
 * Saves before the grid (v21 and older) named fixed slots. Each copy moves to the free cell nearest where it
 * stood, on the same side of the wall; a copy with no room left there goes to the shed.
 */
export function migrateLegacyLayout(state: GameState, old: Record<string, string | null>): void {
  const near = FENCE_Y - FENCE_ART.above - 10;
  const next: YardLayout = {};
  const wanted: { key: string; piece: PieceId; x: number; ground: number; home: boolean }[] = [];
  for (const key of ownedCopies(state)) {
    const { piece, copy } = parseCopyKey(key);
    const slot = key in old ? old[key] : legacyDefaultSlot(piece, copy);
    const was = slot ? LEGACY_SLOTS[slot] : undefined;
    if (!was) {
      next[key] = null;
      continue;
    }
    const home = was.home !== undefined;
    wanted.push({ key, piece, x: was.x, ground: home ? was.home! : near + was.near!, home });
  }
  // Cells are compared on the one-fence yard, where the old positions were measured.
  for (const want of wanted) {
    const choices = SLOT_IDS.filter((slot) => slot.startsWith("L") !== want.home).map((slot) => {
      const box = cellBox(0, slot);
      return { slot, d: Math.hypot((box[0] + box[2]) / 2 - want.x, box[3] - want.ground) };
    });
    choices.sort((a, b) => a.d - b.d);
    next[want.key] = choices.map((each) => each.slot).find((slot) => slotAllows(slot, want.piece) && !clashes(state, next, want.piece, slot, [])) ?? null;
  }
  state.yardLayout = next;
}

/* ---------- gameplay spots ---------- */

let cache: {
  layout: YardLayout;
  row: number;
  tier: number;
  left: number;
  width: number;
  grow: number;
  fenceGrow: number;
  spots: Partial<Record<PieceId, { count: number; spots: (Placement | null)[] }>>;
} | null = null;

/** Every copy of `piece` on the current lane, by copy: gameplay point, art ground and scale; null while stored. */
export function placedSpots(state: GameState, piece: PieceId): (Placement | null)[] {
  const row = fenceRow(state);
  const left = laneLeftX();
  const width = laneWidth();
  const grow = defenseScale();
  const fenceGrow = pieceScale();
  if (!cache || cache.layout !== state.yardLayout || cache.row !== row || cache.tier !== state.houseTier || cache.left !== left || cache.width !== width || cache.grow !== grow || cache.fenceGrow !== fenceGrow) {
    cache = { layout: state.yardLayout, row, tier: state.houseTier, left, width, grow, fenceGrow, spots: {} };
  }
  const count = pieceCount(state, piece);
  const hit = cache.spots[piece];
  if (hit && hit.count === count) return hit.spots;
  const spots = Array.from({ length: count }, (_, copy) => {
    const slot = slotOf(state, copyKey(piece, copy));
    return slot ? placementFor(state, slot, piece) : null;
  });
  cache.spots[piece] = { count, spots };
  return spots;
}

/** Where `piece` would stand in `slot` on the current view: a grid cell, or a mount on the house. */
export function placementFor(state: GameState, slot: SlotId, piece: PieceId): Placement {
  return isHouseSlot(slot) ? houseMountPlacement(state.houseTier, slot) : slotPlacement(fenceRow(state), slot, piece);
}

/** Spots of the placed copies only. */
export function standingSpots(state: GameState, piece: PieceId): Placement[] {
  return placedSpots(state, piece).filter((spot): spot is Placement => spot !== null);
}

/** The placed copy of `piece` nearest (x, y) in lane distance, with its copy index, or null. */
export function nearestPlaced(state: GameState, piece: PieceId, x: number, y: number, dist: (ax: number, ay: number, bx: number, by: number) => number, alive?: (copy: number) => boolean): { at: Placement; copy: number } | null {
  let best: { at: Placement; copy: number } | null = null;
  let bestD = Infinity;
  placedSpots(state, piece).forEach((at, copy) => {
    if (!at || (alive && !alive(copy))) return;
    const d = dist(x, y, at.x, at.y);
    if (d < bestD) {
      best = { at, copy };
      bestD = d;
    }
  });
  return best;
}

/** The first placed copy of `piece`, or null if none stands in the yard. */
export function spotOf(state: GameState, piece: PieceId): Placement | null {
  return placedSpots(state, piece).find((spot) => spot !== null) ?? null;
}
