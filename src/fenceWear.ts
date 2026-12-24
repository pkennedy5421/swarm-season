/** Where along a fence row the damage shows. Visual only: each row still has a single HP pool. */

import { W } from "./data";
import { FENCE_INSET } from "./layout";
import { laneLeftX, laneWidth } from "./yard";

export type FenceRowId = "fence" | "fence2" | "fence3";

export const FENCE_SEGMENTS = 5;
export const FENCE_LEFT = FENCE_INSET;
export const FENCE_SEG_W = (W - FENCE_LEFT * 2) / FENCE_SEGMENTS;

/** Keeps evenly damaged segments from breaking in lockstep. */
const UNEVEN = [0.03, -0.05, 0.05, -0.02, -0.01];

export function emptyWear(): Record<FenceRowId, number[]> {
  const row = () => Array<number>(FENCE_SEGMENTS).fill(0);
  return { fence: row(), fence2: row(), fence3: row() };
}

function laneFenceLeft(): number {
  return laneLeftX() + FENCE_LEFT;
}

function laneSegW(): number {
  return (laneWidth() - FENCE_LEFT * 2) / FENCE_SEGMENTS;
}

export function segmentAt(x: number): number {
  return Math.max(0, Math.min(FENCE_SEGMENTS - 1, Math.floor((x - laneFenceLeft()) / laneSegW())));
}

export function segmentCenter(i: number): number {
  return laneFenceLeft() + (i + 0.5) * laneSegW();
}

/**
 * Damage stage per segment: -1 rubble, 0 intact, 1 chipped, 2 cracked, 3 nearly gone.
 * `wear` is the HP chewed off at each segment. Damage with no known spot is spread evenly,
 * and repairs shrink the recorded wear in proportion.
 */
export function fenceStages(hp: number, max: number, wear?: number[]): number[] {
  if (hp <= 0) return Array<number>(FENCE_SEGMENTS).fill(-1);
  const lost = Math.max(0, max - hp);
  const hurt = lost / Math.max(1, max);
  const tracked = wear?.reduce((sum, v) => sum + v, 0) ?? 0;
  const keep = tracked > lost ? lost / tracked : 1;
  const spread = Math.max(0, lost - tracked * keep) / FENCE_SEGMENTS;
  return Array.from({ length: FENCE_SEGMENTS }, (_, i) => {
    const local = (((wear?.[i] ?? 0) * keep + spread) * FENCE_SEGMENTS) / Math.max(1, max);
    const d = 0.6 * hurt + 0.4 * Math.min(2.2, local) + (hurt > 0.1 ? UNEVEN[i]! : 0);
    return d < 0.12 ? 0 : d < 0.45 ? 1 : d < 0.72 ? 2 : 3;
  });
}
