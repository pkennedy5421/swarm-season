/**
 * The weekly boss: each week (Monday to Sunday, UTC, as the daily goals keep UTC days) features one of the five bosses
 * of the furthest season the player has cleared, on tougher skins. The first win of the week pays three times a normal clear and a
 * blueprint, which halves the price of the next Tier or Mk step. No DOM.
 */

import type { BugKind } from "./data";
import type { GameState } from "./game";
import { bossOfWave } from "./modes";
import { SEASONS } from "./seasons";

/** Clear pay for the week's first win, in normal clears. */
export const WEEKLY_PAY = 3;
/** A blueprint's share off the next Tier or Mk step. */
export const BLUEPRINT_SHARE = 0.5;

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** 1970-01-05, the first Monday of the Unix epoch. */
const FIRST_MONDAY = 4 * DAY;

/** Weeks since the first Monday of 1970, UTC. */
export function weekIndex(now: number): number {
  return Math.floor((now - FIRST_MONDAY) / WEEK);
}

/** The ISO week of `now` in UTC, as "2026-W52": keys sort in time order. */
export function weekKey(now: number): string {
  const date = new Date(now);
  const day = (date.getUTCDay() + 6) % 7;
  const thursday = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day + 3);
  const year = new Date(thursday).getUTCFullYear();
  const week = 1 + Math.floor((thursday - Date.UTC(year, 0, 1)) / WEEK);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Whole days until the next Monday 00:00 UTC, at least 1. */
export function daysToNextWeek(now: number): number {
  const next = FIRST_MONDAY + (weekIndex(now) + 1) * WEEK;
  return Math.max(1, Math.ceil((next - now) / DAY));
}

/** Seasons whose last wave is cleared, in order. */
function clearedSeasons(state: Pick<GameState, "stars">): typeof SEASONS {
  return SEASONS.filter((season) => (state.stars[season.last - 1] ?? 0) > 0);
}

export function weeklyUnlocked(state: Pick<GameState, "stars">): boolean {
  return clearedSeasons(state).length > 0;
}

/** Boss waves the weekly boss picks from: the five bosses of the furthest season cleared. */
export function weeklyPool(state: Pick<GameState, "stars">): number[] {
  const cleared = clearedSeasons(state);
  const season = cleared[cleared.length - 1];
  return season ? [10, 20, 30, 40, 50].map((offset) => season.first - 1 + offset) : [];
}

/** The featured boss's campaign wave this week; the pool is walked in turn so a boss doesn't repeat back to back. */
export function weeklyWave(state: Pick<GameState, "stars">, now: number): number {
  const pool = weeklyPool(state);
  if (!pool.length) return 0;
  const index = weekIndex(now) % pool.length;
  return pool[(index + pool.length) % pool.length];
}

export function weeklyBoss(state: Pick<GameState, "stars">, now: number): BugKind | null {
  const wave = weeklyWave(state, now);
  return wave ? bossOfWave(wave) : null;
}

/** The skins' level: the last wave of the furthest season cleared. */
export function weeklyLevel(state: Pick<GameState, "stars">): number {
  const cleared = clearedSeasons(state);
  return cleared.length ? cleared[cleared.length - 1].last : 0;
}

/** Whether this week's boss is already beaten. A key earlier than the one stored (a clock set back) counts as beaten. */
export function weeklyBeaten(state: Pick<GameState, "weeklyWon">, now: number): boolean {
  return Boolean(state.weeklyWon) && weekKey(now) <= state.weeklyWon;
}

/** What a Tier or Mk step costs with a blueprint banked. */
export function withBlueprint(state: Pick<GameState, "weeklyBlueprints">, price: number): number {
  return state.weeklyBlueprints > 0 ? Math.round((price * (1 - BLUEPRINT_SHARE)) / 50) * 50 : price;
}
