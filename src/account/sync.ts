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
    grants?: Record<string, { credits: number; bugBombs?: number; patchKits?: number }>;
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
}

/** The cloud revision this device last matched: the common ancestor of the local and cloud saves. */
export interface SyncMeta {
  userId: string;
  rev: number;
  fingerprint: string;
  syncedAt: number;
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
 * Ad counters (`adLevelsByMode`, `wavesSinceInterstitial`, `lastInterstitialAt`) are not in this set: finishing a
 * level or showing an ad is a real change, and opening the game leaves those fields alone.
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

import { mergePendingQuotes, rebaseUndoHelpers } from "../monetization/ledger";

export type MergeResult = { ok: true; credits: number } | { ok: false };

interface Grant {
  credits: number;
  bugBombs?: number;
  patchKits?: number;
}

/** Ownership the store reports; the save being replaced may know of one the kept save doesn't yet. */
const OWNED_FLAGS = ["removeAdsOwned", "starterBought"];

/**
 * Carries purchases from the save being replaced into the one being kept, by transaction ID, so a choice never drops
 * a paid pack. Each transaction the kept save lacks is added with what it granted there (Credits, and the Starter
 * Bundle's helpers), and it is never granted again. Remove ads, the Starter Bundle, cosmetics and the last Pro bonus
 * day are combined.
 *
 * Purchases from before v27 have no recorded amount; together they are the part of `boughtCredits` not covered by
 * `grants`. That lump can be carried only when none of those older purchases is also in the kept save. Otherwise the
 * amounts can't be told apart, nothing is changed, and the result is `{ ok: false }`: that choice stays unavailable.
 */
export function mergePurchases(kept: SaveLike, other: SaveLike): MergeResult {
  const keptStore = (kept.store ??= {});
  const otherStore = other.store ?? {};
  const keptLedger = keptStore as typeof keptStore & { quotes?: Record<string, number>; queuedQuotes?: Record<string, number[]>; quoteIds?: Record<string, string[]> };
  const otherLedger = otherStore as typeof otherStore & { quotes?: Record<string, number>; queuedQuotes?: Record<string, number[]>; quoteIds?: Record<string, string[]> };
  const quoteProbe = {
    kept: { quotes: { ...(keptLedger.quotes ?? {}) }, queuedQuotes: keptLedger.queuedQuotes ? { ...keptLedger.queuedQuotes } : undefined, quoteIds: keptLedger.quoteIds ? { ...keptLedger.quoteIds } : undefined },
    other: { quotes: { ...(otherLedger.quotes ?? {}) }, queuedQuotes: otherLedger.queuedQuotes, quoteIds: otherLedger.quoteIds },
  };
  if (!mergePendingQuotes(quoteProbe.kept as never, quoteProbe.other as never)) return { ok: false };
  const keptTx = new Set(keptStore.grantedTx ?? []);
  const otherTx = otherStore.grantedTx ?? [];
  const otherGrants = (otherStore.grants ?? {}) as Record<string, Grant>;
  const missing = otherTx.filter((id) => !keptTx.has(id));
  const missingKnown = missing.filter((id) => Object.hasOwn(otherGrants, id));
  const missingLegacy = missing.filter((id) => !Object.hasOwn(otherGrants, id));
  let legacyCredits = 0;
  if (missingLegacy.length > 0) {
    const otherLegacy = otherTx.filter((id) => !Object.hasOwn(otherGrants, id));
    if (otherLegacy.some((id) => keptTx.has(id))) return { ok: false };
    const recorded = otherTx.reduce((sum, id) => sum + (otherGrants[id]?.credits ?? 0), 0);
    legacyCredits = (otherStore.boughtCredits ?? 0) - recorded;
    if (legacyCredits < 0) return { ok: false };
  }

  for (const key of OWNED_FLAGS) {
    if (otherStore[key] === true) keptStore[key] = true;
  }
  if (keptStore.removeAdsOwned === true) keptStore.adsRemoved = true;
  if (Array.isArray(otherStore.cosmetics)) {
    keptStore.cosmetics = [...new Set([...(keptStore.cosmetics ?? []), ...otherStore.cosmetics])];
  }
  if (typeof otherStore.proBonusDay === "string" && otherStore.proBonusDay > String(keptStore.proBonusDay ?? "")) {
    keptStore.proBonusDay = otherStore.proBonusDay;
  }
  mergePendingQuotes(keptLedger as never, otherLedger as never);
  if (missing.length === 0) return { ok: true, credits: 0 };

  const grants = { ...((keptStore.grants ?? {}) as Record<string, Grant>) };
  let credits = legacyCredits;
  let carriedBombs = 0;
  let carriedKits = 0;
  for (const id of missingKnown) {
    const grant = otherGrants[id];
    grants[id] = { ...grant };
    credits += grant.credits;
    if (grant.bugBombs && typeof kept.bugBombs === "number") {
      kept.bugBombs += grant.bugBombs;
      carriedBombs += grant.bugBombs;
    }
    if (grant.patchKits && typeof kept.patchKits === "number") {
      kept.patchKits += grant.patchKits;
      carriedKits += grant.patchKits;
    }
  }
  rebaseUndoHelpers(kept.undo, carriedBombs, carriedKits);
  keptStore.grants = grants;
  keptStore.grantedTx = [...(keptStore.grantedTx ?? []), ...missing];
  keptStore.boughtCredits = (keptStore.boughtCredits ?? 0) + credits;
  kept.credits = (kept.credits ?? 0) + credits;
  return { ok: true, credits };
}

export function metaFor(userId: string, rev: number, save: SaveLike | null, now: number): SyncMeta {
  return {
    userId,
    rev,
    fingerprint: fingerprint(save),
    syncedAt: now,
  };
}
