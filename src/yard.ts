/** Desktop yard view: phone stays 390 wide; a wide canvas adds side woods and a broader lane.
 *  No DOM, so the sim keeps the phone lane unless the page sets a view. */

import { W } from "./data";

/** How much bigger bugs, the house, fences and shots read on the wide desktop yard. */
export const DESKTOP_PIECE_SCALE = 1.32;
/** Yard defenses grow less: their phone layout is packed tight under the fixed 780-unit yard height. */
export const DESKTOP_DEFENSE_SCALE = 1.15;

let viewW = W;
let laneLeft = 0;
let laneW = W;
let wide = false;

export function yardViewW(): number {
  return viewW;
}

export function laneLeftX(): number {
  return laneLeft;
}

export function laneWidth(): number {
  return laneW;
}

export function laneRightX(): number {
  return laneLeft + laneW;
}

export function laneCenterX(): number {
  return laneLeft + laneW / 2;
}

export function isWideYard(): boolean {
  return wide;
}

export function pieceScale(): number {
  return wide ? DESKTOP_PIECE_SCALE : 1;
}

/** Never more than the lane widens, so side-by-side defenses keep their phone spacing. */
export function defenseScale(): number {
  return wide ? Math.min(DESKTOP_DEFENSE_SCALE, laneScale()) : 1;
}

/** Lane width relative to the phone yard. Sideways distances use this so coverage stays similar. */
export function laneScale(): number {
  return laneW / W;
}

/**
 * Distance with only the sideways gap divided by the lane ratio.
 * A phone range then covers the same share of the yard across, and the same height.
 */
export function laneDist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot((ax - bx) / laneScale(), ay - by);
}

/** Sideways gap measured in phone units. */
export function laneDx(ax: number, bx: number): number {
  return Math.abs(ax - bx) / laneScale();
}

/** Map a current-lane x back to the phone yard (0..390). Saves always store phone units. */
export function unmapLaneX(x: number): number {
  if (laneW <= 0) return x;
  return ((x - laneLeft) / laneW) * W;
}

/** Map a phone-yard x (0..390) into the current lane. */
export function mapLaneX(phoneX: number): number {
  return laneLeft + (phoneX / W) * laneW;
}

export function remapLaneX(x: number, fromLeft: number, fromW: number): number {
  if (fromW <= 0) return x;
  return laneLeft + ((x - fromLeft) / fromW) * laneW;
}

/** Side woods on a wide canvas. The lane is everything between them, and is wider than the phone yard. */
function sideWoods(nextViewW: number): number {
  return Math.max(100, Math.min(168, nextViewW * 0.13));
}

export function configureYard(nextViewW: number, nextWide: boolean): { changed: boolean; fromLeft: number; fromW: number } {
  const fromLeft = laneLeft;
  const fromW = laneW;
  wide = nextWide;
  viewW = nextWide ? nextViewW : W;
  if (!nextWide) {
    laneLeft = 0;
    laneW = W;
  } else {
    const side = sideWoods(viewW);
    laneLeft = side;
    laneW = Math.max(W + 40, viewW - side * 2);
    // Keep the woods inside the canvas if the minimum lane would otherwise spill out.
    if (laneLeft + laneW > viewW) {
      laneW = Math.max(W, viewW - 48);
      laneLeft = (viewW - laneW) / 2;
    }
  }
  const changed = Math.abs(fromLeft - laneLeft) > 0.01 || Math.abs(fromW - laneW) > 0.01;
  return { changed, fromLeft, fromW };
}
