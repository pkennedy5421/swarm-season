/** Arrange yard on the canvas: what a tap or drag lands on, and the outlines, spot markers and drag ghost. */

import type { GameState } from "./game";
import { occupantOf, ownedCopies, parseCopyKey, pieceCount, placeKind, placedSpots, placementFor, type PlaceKind } from "./arrange";
import { HOUSE_PIECES, HOUSE_SLOTS, PIECE_ART, SLOT_IDS, fenceRow, homeCellRect, isHouseSlot, placementRect, slotPlacement, type PieceId, type SlotId } from "./layout";
import { defenseScale, pieceScale } from "./yard";
import { LINE_IDS, lineName, type LineId } from "./tiers";

type G = CanvasRenderingContext2D;
type Box = [number, number, number, number];

export interface ArrangeUi {
  /** Copy key picked up, placed or stored. */
  selected: string | null;
  /** Where a drag is, in yard units, while one is under way. */
  drag: { x: number; y: number } | null;
  /** Target slot under the pointer or drag. */
  hover: SlotId | null;
}

export const PIECE_NAMES: Record<PieceId, string> = {
  glue: "Glue Patch",
  saltRing: "Salt Ring",
  snap: "Snap Trap",
  popPots: "Pop Pots",
  thumper: "Thumper",
  sprinkler: "Sprinkler",
  burnerVent: "Burner Vent",
  zapPole: "Zap Pole",
  lobPot: "Lob Pot",
  lookoutBell: "Lookout Bell",
  repairBench: "Repair Bench",
  nail: "Nail Post",
  tower: "Watchtower",
  scarecrow: "Scarecrow",
  yardLamp: "Yard Lamp",
  beeBox: "Bee Box",
  floodLight: "Flood Light",
};

/** Grid cells, then the house mounts. */
const ALL_SLOTS = [...SLOT_IDS, ...HOUSE_SLOTS];

/** A copy's name in the Arrange view, at its line's tier. */
export function copyName(key: string, state?: Pick<GameState, "tiers">): string {
  const { piece, copy } = parseCopyKey(key);
  const name = state && (LINE_IDS as string[]).includes(piece) ? lineName(state, piece as LineId) : PIECE_NAMES[piece];
  return copy > 0 ? `${name} ${copy + 1}` : name;
}

/** Fingers cover more than the art, so taps reach a little past each box. */
function tapPad(touch: boolean): number {
  return (touch ? 10 : 4) * pieceScale();
}

function inBox(box: Box, x: number, y: number, pad: number): boolean {
  return x >= box[0] - pad && x <= box[2] + pad && y >= box[1] - pad && y <= box[3] + pad;
}

function centerDist(box: Box, x: number, y: number): number {
  return Math.hypot((box[0] + box[2]) / 2 - x, (box[1] + box[3]) / 2 - y);
}

/** Art box of a placed copy on the current view. */
function copyBox(state: GameState, key: string): Box | null {
  const { piece, copy } = parseCopyKey(key);
  const at = placedSpots(state, piece)[copy];
  return at ? placementRect(piece, at) : null;
}

/** Box `piece` would fill in `slot` on the current view. */
function slotBox(state: GameState, slot: SlotId, piece: PieceId): Box {
  return placementRect(piece, placementFor(state, slot, piece));
}

/** The placed copy under (x, y): the one standing furthest forward, as it is drawn on top. */
export function copyAt(state: GameState, x: number, y: number, touch: boolean): string | null {
  let best: string | null = null;
  let bestGround = -Infinity;
  for (const key of ownedCopies(state)) {
    const box = copyBox(state, key);
    if (!box || !inBox(box, x, y, tapPad(touch))) continue;
    if (box[3] > bestGround) {
      best = key;
      bestGround = box[3];
    }
  }
  return best;
}

/** Every slot copy `key` could move or swap into. */
export function targetsFor(state: GameState, key: string): { slot: SlotId; kind: PlaceKind }[] {
  return ALL_SLOTS.flatMap((slot) => {
    const kind = placeKind(state, key, slot);
    return kind ? [{ slot, kind }] : [];
  });
}

/** The target slot nearest (x, y) whose box, for the picked-up piece, is under it. */
export function targetAt(state: GameState, key: string, x: number, y: number, touch: boolean): SlotId | null {
  const { piece } = parseCopyKey(key);
  let best: SlotId | null = null;
  let bestD = Infinity;
  for (const { slot } of targetsFor(state, key)) {
    const box = slotBox(state, slot, piece);
    if (!inBox(box, x, y, tapPad(touch) + 6 * pieceScale())) continue;
    const d = centerDist(box, x, y);
    if (d < bestD) {
      best = slot;
      bestD = d;
    }
  }
  return best;
}

/** Outlines every movable piece, rings the targets for the picked-up one, and shows the drag. */
export function drawArrange(ctx: G, state: GameState, ui: ArrangeUi): void {
  const grow = defenseScale();
  const line = pieceScale();
  ctx.save();
  ctx.lineWidth = 1.4 * line;
  ctx.setLineDash([4 * line, 4 * line]);
  ctx.strokeStyle = "rgba(246,240,228,0.75)";
  for (const key of ownedCopies(state)) {
    if (key === ui.selected) continue;
    const box = copyBox(state, key);
    if (box) roundRect(ctx, box, 5 * line, false);
  }
  ctx.setLineDash([]);

  if (!ui.selected) {
    // The empty cells, faintly, so the grid shows before anything is picked up.
    ctx.strokeStyle = "rgba(246,240,228,0.45)";
    ctx.fillStyle = "rgba(246,240,228,0.12)";
    // House mounts show once there is something to hang on them.
    const mounts = HOUSE_PIECES.some((piece) => pieceCount(state, piece) > 0) ? HOUSE_SLOTS : [];
    for (const slot of [...SLOT_IDS, ...mounts]) {
      if (occupantOf(state, slot)) continue;
      const mark = markerAt(state, slot);
      ctx.beginPath();
      ctx.ellipse(mark.x, mark.ground, mark.rx, 7 * grow * mark.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (ui.selected) {
    const { piece } = parseCopyKey(ui.selected);
    for (const { slot, kind } of targetsFor(state, ui.selected)) {
      const box = slotBox(state, slot, piece);
      const hot = slot === ui.hover;
      const mark = markerAt(state, slot);
      ctx.beginPath();
      ctx.ellipse(mark.x, mark.ground, mark.rx, 7 * grow * mark.scale, 0, 0, Math.PI * 2);
      if (kind === "move") {
        ctx.fillStyle = hot ? "rgba(140,230,110,0.75)" : "rgba(140,230,110,0.38)";
        ctx.fill();
        ctx.strokeStyle = "rgba(220,255,200,0.95)";
      } else {
        ctx.fillStyle = hot ? "rgba(242,180,70,0.6)" : "rgba(242,180,70,0.22)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,214,120,0.95)";
      }
      ctx.lineWidth = (hot ? 2.6 : 1.6) * line;
      ctx.stroke();
      if (hot) {
        ctx.setLineDash([5 * line, 3 * line]);
        ctx.strokeStyle = kind === "move" ? "rgba(220,255,200,0.95)" : "rgba(255,214,120,0.95)";
        roundRect(ctx, box, 5 * line, false);
        ctx.setLineDash([]);
      }
    }
    const box = copyBox(state, ui.selected);
    if (box) {
      ctx.strokeStyle = "#f2c94c";
      ctx.lineWidth = 2.6 * line;
      ctx.shadowColor = "#f2c94c";
      ctx.shadowBlur = 10;
      roundRect(ctx, box, 6 * line, false);
      ctx.shadowBlur = 0;
      label(ctx, copyName(ui.selected, state), (box[0] + box[2]) / 2, box[1] - 6 * line);
    }
    if (ui.drag) {
      const art = PIECE_ART[piece];
      const w = art.hw * 2 * grow;
      const h = art.h * grow;
      const ghost: Box = [ui.drag.x - w / 2, ui.drag.y - h / 2, ui.drag.x + w / 2, ui.drag.y + h / 2];
      ctx.fillStyle = ui.hover ? "rgba(140,230,110,0.35)" : "rgba(242,120,90,0.3)";
      roundRect(ctx, ghost, 6 * line, true);
      ctx.strokeStyle = "#fff4d6";
      ctx.lineWidth = 2 * line;
      roundRect(ctx, ghost, 6 * line, false);
      label(ctx, copyName(ui.selected, state), ui.drag.x, ghost[1] - 6 * line);
    }
  }
  ctx.restore();
}

/** A cell's ground marker: as wide as the widest standing piece would be there. */
function markerAt(state: GameState, slot: SlotId): { x: number; ground: number; rx: number; scale: number } {
  if (isHouseSlot(slot)) {
    const at = placementFor(state, slot, "floodLight");
    return { x: at.x, ground: at.y, rx: PIECE_ART.floodLight.hw * defenseScale() * at.scale, scale: 0.8 };
  }
  const at = slotPlacement(fenceRow(state), slot, "sprinkler");
  if (at.clip) {
    const [left, top, right, bottom] = homeCellRect(slot);
    return { x: (left + right) / 2, ground: (top + bottom) / 2, rx: (right - left) * 0.36, scale: 0.6 };
  }
  return { x: at.x, ground: at.ground, rx: PIECE_ART.sprinkler.hw * defenseScale() * at.scale, scale: Math.max(0.6, at.scale) };
}

function roundRect(ctx: G, box: Box, r: number, fill: boolean): void {
  ctx.beginPath();
  ctx.roundRect(box[0], box[1], box[2] - box[0], box[3] - box[1], r);
  if (fill) ctx.fill();
  else ctx.stroke();
}

function label(ctx: G, text: string, x: number, y: number): void {
  const size = Math.round(12 * pieceScale());
  ctx.font = `700 ${size}px "Source Sans 3", "Segoe UI", sans-serif`;
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = "rgba(36,48,28,0.88)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size - 5, w, size + 8, 5);
  ctx.fill();
  ctx.fillStyle = "#fff4d6";
  ctx.textAlign = "center";
  ctx.fillText(text, x, y - 2);
  ctx.textAlign = "start";
}

