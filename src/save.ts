import { SAVE_KEY, SAVE_VERSION } from "./data";
import { migrateSave, type GameState } from "./game";

export const BACKUP_PREFIX = `${SAVE_KEY}-backup-`;

export type UnreadableReason = "corrupt" | "newer" | "migrate" | "storage";

export type LoadResult =
  | { status: "empty" }
  | { status: "ok"; state: GameState }
  | { status: "unreadable"; reason: UnreadableReason; version: number | null; backupKey: string | null };

export type WriteResult = "saved" | "blocked" | "failed";

// While set, writeSave refuses to touch SAVE_KEY so an unreadable save (or one
// another tab owns) is never replaced by this tab's state.
let writesBlocked = false;

export function loadSave(): LoadResult {
  let raw: string | null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    writesBlocked = true;
    return { status: "unreadable", reason: "storage", version: null, backupKey: null };
  }
  if (!raw) return { status: "empty" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return unreadable(raw, "corrupt", null);
  }
  const version =
    parsed && typeof parsed === "object" && typeof (parsed as GameState).version === "number"
      ? (parsed as GameState).version
      : null;
  if (version === null) return unreadable(raw, "corrupt", null);
  if (version > SAVE_VERSION) return unreadable(raw, "newer", version);
  try {
    return { status: "ok", state: migrateSave(parsed as GameState) };
  } catch {
    return unreadable(raw, "migrate", version);
  }
}

function unreadable(raw: string, reason: UnreadableReason, version: number | null): LoadResult {
  writesBlocked = true;
  return { status: "unreadable", reason, version, backupKey: backupRaw(raw) };
}

/** Copies a raw save string to a timestamped backup key, reusing an identical existing backup. */
export function backupRaw(raw: string): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(BACKUP_PREFIX) && localStorage.getItem(key) === raw) return key;
    }
    const key = `${BACKUP_PREFIX}${Date.now()}`;
    localStorage.setItem(key, raw);
    return key;
  } catch {
    return null;
  }
}

export function writeSave(state: GameState): WriteResult {
  if (writesBlocked) return "blocked";
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return "saved";
  } catch {
    return "failed";
  }
}

export function savesBlocked(): boolean {
  return writesBlocked;
}

export function blockSaves(): void {
  writesBlocked = true;
}

/** Re-enables saving after the player chose to replace an unreadable save (already backed up). */
export function allowSaves(): void {
  writesBlocked = false;
}

/** Backs up the current save, then removes it. Returns the backup key, if one was made. */
export function clearSave(): string | null {
  let backupKey: string | null = null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) backupKey = backupRaw(raw);
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
  return backupKey;
}
