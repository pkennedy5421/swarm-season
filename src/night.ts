/**
 * Night attacks: every 5-7 campaign and Spring Rematch waves the yard goes dark, and bugs stay hidden until they
 * reach the front line of defense. Flood Lights on the house and Yard Lamps light some of the lawn back up. No DOM.
 */

import { defenseActive, type GameState } from "./game";
import { placedSpots, standingSpots } from "./arrange";
import { FENCE_ART, FENCE_Y, FENCE2_Y, FENCE3_Y, fenceRow } from "./layout";
import { laneCenterX, laneDist, laneLeftX, laneRightX, laneScale } from "./yard";

export const NIGHT = {
  /** The first night attack, once the Cabin (and so the Flood Light) can be bought. */
  first: 7,
  /** Waves between night attacks, in turn. Every gap stays within 5-7. */
  gaps: [6, 5, 7],
  /** Bugs show this far above the lawn line of the outermost fence. */
  reveal: 46,
  /** Highest point (smallest y) a Flood Light beam lights. */
  floodTop: 60,
  /** How far past the lane's middle each Flood Light's beam reaches, in phone units. */
  floodOverlap: 40,
  /** Seconds after it arrives that a bug lingering in the dark shows anyway, so one standing off out there can't stall a wave. */
  adjust: 20,
  /** Light around each Yard Lamp at night. */
  lampRadius: 72,
  /** Extra clear pay on a night attack, on top of the usual clear bonus. */
  clearBonus: 0.5,
  /** Last campaign wave the schedule is laid out for; later seasons extend it. */
  through: 400,
};

function buildSchedule(): Set<number> {
  const waves = new Set<number>();
  let wave = NIGHT.first;
  let turn = 0;
  while (wave <= NIGHT.through) {
    waves.add(wave);
    const gap = NIGHT.gaps[turn++ % NIGHT.gaps.length];
    let next = wave + gap;
    // Boss waves stay in daylight; step a day the other way while the gap stays 5-7.
    if (next % 10 === 0) next += gap >= 7 ? -1 : 1;
    wave = next;
  }
  return waves;
}

/** Night attack waves by wave number (Spring Rematch plays its 1-50 as waves 51-100). Sims may edit it to compare. */
export const NIGHT_WAVES = buildSchedule();

export function isNightWave(wave: number): boolean {
  return NIGHT_WAVES.has(wave);
}

/** Night waves from `from` to `to`, inclusive. */
export function nightWaves(from: number, to: number): number[] {
  return [...NIGHT_WAVES].filter((wave) => wave >= from && wave <= to).sort((a, b) => a - b);
}

/** Whether the wave being played (or about to be played) is a night attack. The Long Night and the weekly boss keep their own rules. */
export function nightAttack(state: Pick<GameState, "mode" | "wave">, wave = state.wave): boolean {
  return state.mode !== "longNight" && state.mode !== "weekly" && isNightWave(wave);
}

const FRONT_FENCES = [FENCE_Y, FENCE2_Y, FENCE3_Y];

/** Bugs below this y (closer to the house) can be seen at night: just past the outermost fence. */
export function revealLine(state: Pick<GameState, "fence2Owned" | "fence3Owned">): number {
  return FRONT_FENCES[fenceRow(state)] - FENCE_ART.above - NIGHT.reveal;
}

export interface FloodBeam {
  side: -1 | 1;
  /** Where the beam leaves the lamp. */
  x: number;
  y: number;
  /** The lit lawn, [left, top, right, bottom]. */
  area: [number, number, number, number];
}

/** One beam per Flood Light on the house: each lights its own side of the lane, a little past the middle. */
export function floodBeams(state: GameState): FloodBeam[] {
  const beams: FloodBeam[] = [];
  const reach = NIGHT.floodOverlap * laneScale();
  placedSpots(state, "floodLight").forEach((spot) => {
    if (!spot) return;
    const side: -1 | 1 = spot.x < laneCenterX() ? -1 : 1;
    const left = side < 0 ? laneLeftX() : laneCenterX() - reach;
    const right = side < 0 ? laneCenterX() + reach : laneRightX();
    beams.push({ side, x: spot.x, y: spot.y, area: [left, NIGHT.floodTop, right, spot.y] });
  });
  return beams;
}

/** Yard Lamps light a small pool around themselves at night. */
export function lampPools(state: GameState): { x: number; y: number; r: number }[] {
  if (!defenseActive(state, "yardLamp")) return [];
  return standingSpots(state, "yardLamp").map((spot) => ({ x: spot.x, y: spot.y, r: NIGHT.lampRadius }));
}

type Seen = { x: number; y: number; spawnAt?: number };

/**
 * What the player and the yard's turrets can see on a night attack, as a test of a bug, or null by day when
 * everything shows. Built once per frame or search, since the lights don't move mid-call.
 */
export function sight(state: GameState): ((bug: Seen) => boolean) | null {
  if (!nightAttack(state)) return null;
  const reveal = revealLine(state);
  const areas = floodBeams(state).map((beam) => beam.area);
  const pools = lampPools(state);
  const lingered = state.time - NIGHT.adjust;
  return ({ x, y, spawnAt }) =>
    y >= reveal ||
    (spawnAt !== undefined && spawnAt <= lingered) ||
    areas.some(([left, top, right, bottom]) => x >= left && x <= right && y >= top && y <= bottom) ||
    pools.some((pool) => laneDist(x, y, pool.x, pool.y) <= pool.r);
}

export function bugVisible(state: GameState, bug: Seen): boolean {
  return sight(state)?.(bug) ?? true;
}
