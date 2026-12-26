/** Arrange yard: which slot every owned defense copy stands in, or none while it sits in the shed. No DOM. */

import type { GameState } from "./game";
import {
  ARRANGE_PIECES,
  MAX_COPIES,
  SLOT_IDS,
  defaultSlot,
  fenceRow,
  slotAllows,
  slotPoint,
  slotRect,
  zapReachFor,
  type MultiPiece,
  type PieceId,
  type SlotId,
} from "./layout";
import { defenseScale, laneLeftX, laneWidth, pieceScale } from "./yard";

/** Copy key ("nail:2") to the slot it stands in, or null while stored. Saved as is: slots are view-free. */
export type YardLayout = Record<string, SlotId | null>;
type Spot = { x: number; y: number };
type Box = [number, number, number, number];

const OWNED_FLAG: Record<Exclude<PieceId, MultiPiece>, keyof GameState> = {
  glue: "glueOwned",
  saltRing: "saltRingOwned",
  snap: "snapOwned",
  popPots: "popPotsOwned",
  thumper: "thumperOwned",
  lobPot: "lobPotOwned",
  lookoutBell: "lookoutBellOwned",
  repairBench: "repairBenchOwned",
  tower: "towerOwned",
  scarecrow: "scarecrowOwned",
  yardLamp: "yardLampOwned",
  beeBox: "beeBoxOwned",
};

export function copyKey(piece: PieceId, copy: number): string {
  return `${piece}:${copy}`;
}

export function parseCopyKey(key: string): { piece: PieceId; copy: number } {
  const [piece, copy] = key.split(":");
  return { piece: piece as PieceId, copy: Number(copy) || 0 };
}

export function pieceCount(state: GameState, piece: PieceId): number {
  if (piece === "nail") return state.nailHps.length;
  if (piece === "zapPole") return state.zapPoleCds.length;
  if (piece === "sprinkler") return state.sprinklers;
  if (piece === "burnerVent") return state.burnerVents;
  return state[OWNED_FLAG[piece]] ? 1 : 0;
}

export function isMulti(piece: PieceId): piece is MultiPiece {
  return piece in MAX_COPIES;
}

/** Every owned copy, in Shed order. */
export function ownedCopies(state: GameState): string[] {
  return ARRANGE_PIECES.flatMap((piece) => Array.from({ length: pieceCount(state, piece) }, (_, copy) => copyKey(piece, copy)));
}

/** Where a copy stands. Copies a save never placed stand in their default slot, as before Arrange yard. */
export function slotOf(state: GameState, key: string): SlotId | null {
  const at = state.yardLayout[key];
  if (at !== undefined) return at;
  const { piece, copy } = parseCopyKey(key);
  return defaultSlot(piece, copy);
}

export function storedCopies(state: GameState): string[] {
  return ownedCopies(state).filter((key) => slotOf(state, key) === null);
}

export function occupantOf(state: GameState, slot: SlotId): string | null {
  return ownedCopies(state).find((key) => slotOf(state, key) === slot) ?? null;
}

/** Art boxes include a little padding, so neighbours may share this many phone units of it. */
export const ART_SLACK = 2;
const overlaps = (a: Box, b: Box) =>
  a[0] < b[2] - ART_SLACK && b[0] < a[2] - ART_SLACK && a[1] < b[3] - ART_SLACK && b[1] < a[3] - ART_SLACK;

/** True if `piece` in `slot` would overlap a placed copy other than those in `ignore`. */
function clashes(state: GameState, layout: YardLayout, piece: PieceId, slot: SlotId, ignore: string[]): boolean {
  const row = fenceRow(state);
  const box = slotRect(row, slot, piece);
  for (const [key, at] of Object.entries(layout)) {
    if (!at || ignore.includes(key)) continue;
    if (at === slot || overlaps(box, slotRect(row, at, parseCopyKey(key).piece))) return true;
  }
  return false;
}

/** The layout with every owned copy written out, so overlap checks see copies that sit in default slots. */
function fullLayout(state: GameState): YardLayout {
  return Object.fromEntries(ownedCopies(state).map((key) => [key, slotOf(state, key)]));
}

export type PlaceKind = "move" | "swap";

/** What dropping copy `key` on `slot` would do: move into a free slot, swap with the copy there, or nothing. */
export function placeKind(state: GameState, key: string, slot: SlotId): PlaceKind | null {
  const { piece } = parseCopyKey(key);
  if (!slotAllows(slot, piece)) return null;
  const layout = fullLayout(state);
  const from = layout[key] ?? null;
  if (from === slot) return null;
  const other = Object.keys(layout).find((each) => layout[each] === slot);
  if (!other) return clashes(state, layout, piece, slot, [key]) ? null : "move";
  if (!from) return null;
  const otherPiece = parseCopyKey(other).piece;
  if (!slotAllows(from, otherPiece)) return null;
  const ignore = [key, other];
  if (clashes(state, layout, piece, slot, ignore) || clashes(state, layout, otherPiece, from, ignore)) return null;
  const row = fenceRow(state);
  return overlaps(slotRect(row, slot, piece), slotRect(row, from, otherPiece)) ? null : "swap";
}

/** Moves copy `key` to `slot`, swapping with the copy there if both fit. */
export function placeCopy(state: GameState, key: string, slot: SlotId): boolean {
  const kind = placeKind(state, key, slot);
  if (!kind) return false;
  const layout = fullLayout(state);
  if (kind === "swap") {
    const other = Object.keys(layout).find((each) => layout[each] === slot)!;
    layout[other] = layout[key];
  }
  layout[key] = slot;
  state.yardLayout = layout;
  return true;
}

/** Takes a copy out of the yard. It stays owned and can be put back. */
export function storeCopy(state: GameState, key: string): boolean {
  if (slotOf(state, key) === null) return false;
  state.yardLayout = { ...fullLayout(state), [key]: null };
  return true;
}

/**
 * Slots to try for a copy that needs one: its own default, then slots that keep clear of every unbought
 * copy's default, then the rest, those in the way of copies bought last (high copies) first. It never takes
 * the only slot an unbought piece could use (the Glue Patch's, the Salt Ring's): it waits in the shed instead.
 */
function slotPreference(state: GameState, piece: PieceId, copy: number): SlotId[] {
  const own = defaultSlot(piece, copy);
  const row = fenceRow(state);
  const waiting: { slot: SlotId; piece: PieceId; copy: number }[] = [];
  for (const each of ARRANGE_PIECES) {
    const max = isMulti(each) ? MAX_COPIES[each] : 1;
    for (let n = pieceCount(state, each); n < max; n++) {
      const slot = defaultSlot(each, n);
      if (slot && slot !== own) waiting.push({ slot, piece: each, copy: n });
    }
  }
  const choices = (each: PieceId) => SLOT_IDS.filter((slot) => slotAllows(slot, each)).length;
  /** The unbought copies whose default `slot` would block: the fewest slots any of them has, and the highest copy. */
  const blocks = (slot: SlotId): { fewest: number; worst: number } | null => {
    const box = slotAllows(slot, piece) ? slotRect(row, slot, piece) : null;
    let fewest = Infinity;
    let worst = -1;
    for (const wait of waiting) {
      if (wait.slot !== slot && !(box && overlaps(box, slotRect(row, wait.slot, wait.piece)))) continue;
      fewest = Math.min(fewest, choices(wait.piece));
      worst = Math.max(worst, wait.copy);
    }
    return worst < 0 ? null : { fewest, worst };
  };
  const rest = SLOT_IDS.filter((slot) => slot !== own).map((slot) => ({ slot, hit: blocks(slot) }));
  const open = rest.filter((each) => !each.hit).map((each) => each.slot);
  const later = rest
    .filter((each) => each.hit && each.hit.fewest > 1)
    .sort((a, b) => b.hit!.worst - a.hit!.worst)
    .map((each) => each.slot);
  return [...(own ? [own] : []), ...open, ...later];
}

/** A free slot for a stored copy, in `slotPreference` order. */
export function freeSlotFor(state: GameState, key: string): SlotId | null {
  const { piece, copy } = parseCopyKey(key);
  return slotPreference(state, piece, copy).find((slot) => placeKind(state, key, slot) === "move") ?? null;
}

export function putBack(state: GameState, key: string): SlotId | null {
  const slot = freeSlotFor(state, key);
  if (slot) placeCopy(state, key, slot);
  return slot;
}

/**
 * Writes a slot (or null) for every owned copy and drops copies no longer owned. Copies keep their slot
 * while it is still free and allowed; new copies take their default slot, else the first free one, else
 * wait in the shed. Run after buying and when loading a save.
 */
export function settleYard(state: GameState): void {
  const before = state.yardLayout ?? {};
  const next: YardLayout = {};
  const keys = ownedCopies(state);
  for (const key of keys) {
    const at = before[key];
    if (at === undefined) continue;
    if (at === null) next[key] = null;
    else if (SLOT_IDS.includes(at) && slotAllows(at, parseCopyKey(key).piece) && !clashes(state, next, parseCopyKey(key).piece, at, [])) next[key] = at;
  }
  for (const key of keys) {
    if (key in next) continue;
    const { piece, copy } = parseCopyKey(key);
    next[key] = slotPreference(state, piece, copy).find((slot) => slotAllows(slot, piece) && !clashes(state, next, piece, slot, [])) ?? null;
  }
  if (JSON.stringify(next) !== JSON.stringify(before)) state.yardLayout = next;
}

/* ---------- gameplay spots ---------- */

let cache: {
  layout: YardLayout;
  row: number;
  left: number;
  width: number;
  grow: number;
  fenceGrow: number;
  spots: Partial<Record<PieceId, { count: number; spots: (Spot | null)[] }>>;
} | null = null;

/** Gameplay point of every copy of `piece` on the current lane, by copy; null while that copy is stored. */
export function placedSpots(state: GameState, piece: PieceId): (Spot | null)[] {
  const row = fenceRow(state);
  const left = laneLeftX();
  const width = laneWidth();
  const grow = defenseScale();
  const fenceGrow = pieceScale();
  if (!cache || cache.layout !== state.yardLayout || cache.row !== row || cache.left !== left || cache.width !== width || cache.grow !== grow || cache.fenceGrow !== fenceGrow) {
    cache = { layout: state.yardLayout, row, left, width, grow, fenceGrow, spots: {} };
  }
  const count = pieceCount(state, piece);
  const hit = cache.spots[piece];
  if (hit && hit.count === count) return hit.spots;
  const spots = Array.from({ length: count }, (_, copy) => {
    const slot = slotOf(state, copyKey(piece, copy));
    return slot ? slotPoint(row, slot, piece) : null;
  });
  cache.spots[piece] = { count, spots };
  return spots;
}

/** The first copy's spot, or null if it isn't owned or is stored. */
export function spotOf(state: GameState, piece: PieceId): Spot | null {
  return placedSpots(state, piece)[0] ?? null;
}

/** Spots of the placed copies only. */
export function standingSpots(state: GameState, piece: PieceId): Spot[] {
  return placedSpots(state, piece).filter((spot): spot is Spot => spot !== null);
}

/** Where each Zap Pole measures range from, by copy; null while stored. */
export function zapPoleReachSpots(state: GameState): (Spot | null)[] {
  return placedSpots(state, "zapPole").map((spot, copy) => {
    const slot = slotOf(state, copyKey("zapPole", copy));
    return spot && slot ? zapReachFor(slot, spot) : null;
  });
}
