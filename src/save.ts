import { SAVE_KEY, SAVE_VERSION } from "./data";
import { migrateSave, type GameState } from "./game";

export function loadSave(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed.version || parsed.version > SAVE_VERSION) return null;
    return migrateSave(parsed);
  } catch {
    return null;
  }
}

export function writeSave(state: GameState): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
}

export function clearSave(): void {
  localStorage.removeItem(SAVE_KEY);
}
