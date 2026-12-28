// Cloud save rules, free of DOM and network code so scripts/sim-account-sync.mjs can run them directly.

/** The parts of a save these rules read. Saves are synced whole, including settings added later. */
export interface SaveLike {
  version: number;
  wave?: number;
  campaignWave?: number;
  mode?: string;
  season?: number;
  credits?: number;
  stars?: number[];
  rematchStars?: number[];
  trophies?: string[];
  lastActiveAt?: number;
  store?: {
    grantedTx?: string[];
    boughtCredits?: number;
    cosmetics?: string[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface CloudSave {
  exists: boolean;
  save?: string;
  rev: number;
  updatedAt?: string;
  deviceId?: string;
  profile?: { displayName?: string };
}

/** The cloud revision this device last matched: the common ancestor of the local and cloud saves. */
export interface SyncMeta {
  userId: string;
  rev: number;
  fingerprint: string;
  /** Purchase ledger of that revision, to tell which purchased Credits each side added since. */
  bought: number;
  tx: string[];
  syncedAt: number;
  /** Set when a cloud save was just put on this device; the first local save after the reload becomes the match. */
  adoptNext?: boolean;
}

export interface SaveSummary {
  season: number;
  wave: number;
  credits: number;
  boughtCredits: number;
  stars: number;
  trophies: number;
  lastActiveAt: number;
  version: number;
}

export type SyncDecision =
  | { kind: "none" }
  | { kind: "push"; baseRev: number }
  | { kind: "pull" }
  | { kind: "ask"; recommend: "local" | "cloud" }
  | { kind: "newer"; version: number };

export function parseSave(raw: string | null | undefined): SaveLike | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as SaveLike;
    return value && typeof value === "object" && typeof value.version === "number" ? value : null;
  } catch {
    return null;
  }
}

const sum = (list: unknown) => (Array.isArray(list) ? list.reduce((total: number, n) => total + (typeof n === "number" ? n : 0), 0) : 0);

export function summarize(save: SaveLike): SaveSummary {
  const campaign = !save.mode || save.mode === "campaign";
  return {
    season: save.season ?? 1,
    wave: (campaign ? save.wave : (save.campaignWave ?? save.wave)) ?? 1,
    credits: save.credits ?? 0,
    boughtCredits: save.store?.boughtCredits ?? 0,
    stars: sum(save.stars) + sum(save.rematchStars),
    trophies: save.trophies?.length ?? 0,
    lastActiveAt: save.lastActiveAt ?? 0,
    version: save.version,
  };
}

/**
 * Anything worth asking about: a purchase, a trophy, or more than the opening wave. A new device plays wave 1 before
 * the player can reach Sign in, so that alone doesn't count (the replaced save is still backed up).
 */
export function hasProgress(save: SaveLike | null): boolean {
  if (!save) return false;
  const s = summarize(save);
  return s.wave > 2 || s.stars > 3 || s.trophies > 0 || s.boughtCredits > 0 || (save.store?.grantedTx?.length ?? 0) > 0;
}

/**
 * Fields that opening the game or moving between screens rewrites without any progress: the activity clock, the
 * screen, an Overnight Catch not yet collected (collecting it changes Credits), and the Undo list the catch clears.
 * They still sync inside the save; they just don't make a save count as changed.
 */
const SESSION_FIELDS = new Set(["lastActiveAt", "phase", "uiReturn", "pendingCatch", "message", "undo", "shedTab", "guideFocus"]);

/** A hash of the save's progress, ignoring SESSION_FIELDS. */
export function fingerprint(save: SaveLike | null): string {
  if (!save) return "";
  const rest = Object.fromEntries(Object.entries(save).filter(([key]) => !SESSION_FIELDS.has(key)));
  const text = JSON.stringify(rest);
  // cyrb53
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Which save shows more progress: stars first, then the furthest wave, trophies, and the most recent play. */
export function moreProgress(local: SaveLike, cloud: SaveLike): "local" | "cloud" {
  const a = summarize(local);
  const b = summarize(cloud);
  const order: (keyof SaveSummary)[] = ["stars", "season", "wave", "trophies", "lastActiveAt"];
  for (const key of order) {
    if (a[key] !== b[key]) return a[key] > b[key] ? "local" : "cloud";
  }
  return "cloud";
}

/**
 * What to do with this device's save and the cloud copy.
 * - Only one side changed since the last match: that side wins (the newer progress).
 * - A fresh game on this device takes the cloud save.
 * - Both sides have different progress: the player chooses, with the one further along recommended.
 * - A cloud save from a newer game version is never replaced or loaded.
 */
export function decide(localRaw: string | null, cloud: CloudSave, meta: SyncMeta | null, userId: string, maxVersion: number): SyncDecision {
  const local = parseSave(localRaw);
  const remote = cloud.exists ? parseSave(cloud.save) : null;
  if (remote && remote.version > maxVersion) return { kind: "newer", version: remote.version };
  const known = meta && meta.userId === userId ? meta : null;
  if (!remote) return local ? { kind: "push", baseRev: cloud.rev } : { kind: "none" };
  const localPrint = fingerprint(local);
  if (known && known.rev === cloud.rev) {
    return local && localPrint !== known.fingerprint ? { kind: "push", baseRev: cloud.rev } : { kind: "none" };
  }
  if (!hasProgress(local)) return { kind: "pull" };
  if (known && localPrint === known.fingerprint) return { kind: "pull" };
  if (localPrint === fingerprint(remote)) return { kind: "none" };
  return { kind: "ask", recommend: moreProgress(local!, remote) };
}

/**
 * Carries purchases from the save being replaced into the one being kept, so a choice never drops paid Credits.
 * Transaction IDs the kept save lacks are added to its ledger (they are never granted again), with the Credits they
 * brought. The ledger records only totals, so the amount comes from `boughtCredits`: what the other save gained since
 * the last match, or, when both saves granted some of the same new purchases, how far it is ahead of the kept save.
 * Ownership flags (Remove ads, the Starter Bundle) and cosmetics are combined. Returns the Credits added.
 */
export function carryPurchases(kept: SaveLike, other: SaveLike, base: Pick<SyncMeta, "bought" | "tx"> | null): number {
  const keptStore = (kept.store ??= {});
  const otherStore = other.store ?? {};
  const keptTx = new Set(keptStore.grantedTx ?? []);
  const otherTx = otherStore.grantedTx ?? [];
  const missing = otherTx.filter((id) => !keptTx.has(id));
  for (const [key, value] of Object.entries(otherStore)) {
    if (value === true && typeof keptStore[key] === "boolean") keptStore[key] = true;
  }
  if (Array.isArray(otherStore.cosmetics)) {
    keptStore.cosmetics = [...new Set([...(keptStore.cosmetics ?? []), ...otherStore.cosmetics])];
  }
  if (missing.length === 0) return 0;
  const baseTx = new Set(base?.tx ?? []);
  const otherBought = otherStore.boughtCredits ?? 0;
  const keptBought = keptStore.boughtCredits ?? 0;
  const shared = otherTx.some((id) => keptTx.has(id) && !baseTx.has(id));
  const extra = Math.max(0, shared ? otherBought - keptBought : otherBought - (base?.bought ?? 0));
  keptStore.grantedTx = [...(keptStore.grantedTx ?? []), ...missing];
  keptStore.boughtCredits = keptBought + extra;
  kept.credits = (kept.credits ?? 0) + extra;
  return extra;
}

export function metaFor(userId: string, rev: number, save: SaveLike | null, now: number): SyncMeta {
  return {
    userId,
    rev,
    fingerprint: fingerprint(save),
    bought: save?.store?.boughtCredits ?? 0,
    tx: [...(save?.store?.grantedTx ?? [])],
    syncedAt: now,
  };
}
