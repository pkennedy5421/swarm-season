import { SAVE_KEY, SAVE_VERSION } from "./data";
import { migrateSave, type GameState } from "./game";
import { isNativeApp, readMirror, writeMirror } from "./native";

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

// In the app, iOS may evict WebView storage, so the save is also kept in native
// preferences (UserDefaults / SharedPreferences). The web never uses the mirror.
let mirrored: string | null | undefined;

function mirror(raw: string | null): void {
  if (!isNativeApp || raw === mirrored) return;
  mirrored = raw;
  writeMirror(SAVE_KEY, raw).catch(() => {
    mirrored = undefined;
  });
}

/** In the app, puts the mirrored save back into localStorage when the WebView lost it. Call before loadSave. */
export async function restoreSaveMirror(): Promise<void> {
  if (!isNativeApp) return;
  try {
    const current = localStorage.getItem(SAVE_KEY);
    if (current) {
      mirrored = undefined;
      return;
    }
    const raw = await readMirror(SAVE_KEY);
    if (raw) {
      localStorage.setItem(SAVE_KEY, raw);
      mirrored = raw;
    }
  } catch {
    // Storage or the native bridge is unavailable: loadSave reports it.
  }
}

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
  const raw = JSON.stringify(state);
  mirror(raw);
  try {
    localStorage.setItem(SAVE_KEY, raw);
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

/** The stored save exactly as written, or null when there is none or storage is blocked. */
export function readRawSave(): string | null {
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

/**
 * Puts another save (from the cloud) in the save slot for the next page load. Backs up the current save, stops
 * this page from saving over it, and waits for the app's native mirror. Returns false, changing nothing, when this
 * page may not save (another tab owns the slot, or the save couldn't be read) or storage refused the write.
 */
export async function replaceSave(raw: string): Promise<boolean> {
  if (writesBlocked) return false;
  const current = readRawSave();
  if (current && current !== raw) backupRaw(current);
  try {
    localStorage.setItem(SAVE_KEY, raw);
  } catch {
    return false;
  }
  writesBlocked = true;
  mirrored = raw;
  await writeMirror(SAVE_KEY, raw).catch(() => {
    mirrored = undefined;
  });
  return true;
}

/** Backs up the current save, then removes it. Returns the backup key, if one was made. */
export function clearSave(): string | null {
  let backupKey: string | null = null;
  mirror(null);
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) backupKey = backupRaw(raw);
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
  return backupKey;
}
