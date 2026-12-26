/**
 * Seasons: four 50-wave campaigns, each with five ten-wave yards. Spring is today's campaign; later seasons arrive
 * in their own updates. `state.season` is the furthest season reached, which prices Credit packs and opens tiers. No DOM.
 */

import type { GameState } from "./game";

export interface Season {
  id: number;
  name: string;
  /** Campaign waves this season covers. */
  first: number;
  last: number;
  yards: [string, string, string, string, string];
  /** Whether this build has its waves yet. */
  playable: boolean;
}

export const SEASONS: Season[] = [
  { id: 1, name: "Spring", first: 1, last: 50, yards: ["The Lawn", "The Creek", "The Orchard", "Quarry Road", "The Crater"], playable: true },
  { id: 2, name: "Summer", first: 51, last: 100, yards: ["Beach Dunes", "Cornfield", "Pool Deck", "Fairground", "Storm Front"], playable: false },
  { id: 3, name: "Autumn", first: 101, last: 150, yards: ["Pumpkin Patch", "Leaf Pile", "Cider Mill", "Haunted Barn", "First Frost"], playable: false },
  { id: 4, name: "Winter", first: 151, last: 200, yards: ["Snow Drift", "Frozen Pond", "Greenhouse", "Attic", "Hive Core"], playable: false },
];

export const SEASON_COUNT = SEASONS.length;

/** Furthest season reached, 1-4. */
export function seasonReached(state: Pick<GameState, "season">): number {
  const raw = Number(state.season);
  return Number.isFinite(raw) ? Math.max(1, Math.min(SEASON_COUNT, Math.round(raw))) : 1;
}

export function seasonName(id: number): string {
  return SEASONS[Math.max(1, Math.min(SEASON_COUNT, id)) - 1].name;
}

/** Clearing a season's last wave reaches the next season, even before that season's yards ship. */
export function seasonAfterClearing(wave: number): number | null {
  const season = SEASONS.find((item) => item.last === wave);
  return season && season.id < SEASON_COUNT ? season.id + 1 : null;
}

/** How a season card reads on the Seasons screen. */
export function seasonStatus(state: Pick<GameState, "season" | "stars">, season: Season): string {
  const reached = seasonReached(state);
  if (season.id > reached) return `Clear ${seasonName(season.id - 1)} to reach it`;
  if (!season.playable) return "Reached. Its yards arrive in a coming update";
  const cleared = state.stars.slice(season.first - 1, season.last).filter((stars) => stars > 0).length;
  return cleared >= season.last - season.first + 1 ? "Cleared" : `${cleared}/${season.last - season.first + 1} waves cleared`;
}
