import { MONETIZATION, creditPack } from "./config";

/** Purchase and ad bookkeeping kept in the save. It survives Start over so purchases are never granted twice. */
export interface StoreLedger {
  /**
   * Start of this install's purchase history: the device time when the ledger was made, replaced by
   * RevenueCat's `firstSeen` (server clock) once known. Earlier consumable transactions belong to another install.
   */
  since: number;
  /** True once `since` comes from RevenueCat's `firstSeen`. */
  sinceFromServer: boolean;
  /** RevenueCat transaction IDs (from CustomerInfo) already turned into Credits. */
  grantedTx: string[];
  /** Last known Remove ads entitlement, so an offline launch stays ad-free. */
  adsRemoved: boolean;
  /** UTC day of `adViews`. */
  adDay: string;
  /** Rewarded ads watched on `adDay`. */
  adViews: number;
  wavesSinceInterstitial: number;
  lastInterstitialAt: number;
  /** Credits added by packs, ever. */
  boughtCredits: number;
}

export interface LedgerHolder {
  credits: number;
  store: StoreLedger;
}

export interface TxLike {
  transactionIdentifier: string;
  productIdentifier: string;
  purchaseDate?: string | null;
}

export interface CustomerInfoLike {
  entitlements: { active: Record<string, unknown> };
  nonSubscriptionTransactions: TxLike[];
  /** When RevenueCat first saw this (anonymous, per-install) user, by the server's clock. */
  firstSeen?: string | null;
}

export function emptyLedger(now = Date.now()): StoreLedger {
  return {
    since: now,
    sinceFromServer: false,
    grantedTx: [],
    adsRemoved: false,
    adDay: "",
    adViews: 0,
    wavesSinceInterstitial: 0,
    lastInterstitialAt: 0,
    boughtCredits: 0,
  };
}

/** Fills missing fields of a stored ledger (or makes one for a save that predates it). */
export function migrateLedger(raw: Partial<StoreLedger> | undefined, now = Date.now()): StoreLedger {
  const base = emptyLedger(now);
  if (!raw || typeof raw !== "object") return base;
  return {
    ...base,
    ...raw,
    grantedTx: Array.isArray(raw.grantedTx) ? raw.grantedTx.filter((id) => typeof id === "string") : [],
    since: typeof raw.since === "number" && raw.since > 0 ? raw.since : now,
    sinceFromServer: raw.sinceFromServer === true,
  };
}

/**
 * Credits one consumable transaction from CustomerInfo. Returns the Credits added: 0 when the transaction
 * was already granted, has no ID, or isn't a credit pack. Only pass RevenueCat's IDs (CustomerInfo), never
 * a purchase result's store ID: the same purchase has a different ID there and would be granted twice.
 */
export function grantTransaction(holder: LedgerHolder, tx: TxLike | null | undefined): number {
  if (!tx?.transactionIdentifier) return 0;
  const pack = creditPack(tx.productIdentifier);
  if (!pack) return 0;
  if (holder.store.grantedTx.includes(tx.transactionIdentifier)) return 0;
  holder.store.grantedTx.push(tx.transactionIdentifier);
  holder.credits += pack.credits;
  holder.store.boughtCredits += pack.credits;
  return pack.credits;
}

export interface ReconcileResult {
  granted: number;
  adsRemoved: boolean;
  adsChanged: boolean;
}

/**
 * Applies what RevenueCat knows: the Remove ads entitlement, and every credit pack bought on this install
 * that isn't granted yet. This is the only path that grants packs: new purchases, an app closed
 * mid-purchase, and pending purchases that clear later all arrive here.
 */
export function reconcile(holder: LedgerHolder, info: CustomerInfoLike | null | undefined): ReconcileResult {
  if (!info) return { granted: 0, adsRemoved: holder.store.adsRemoved, adsChanged: false };
  const firstSeen = info.firstSeen ? Date.parse(info.firstSeen) : NaN;
  if (Number.isFinite(firstSeen) && !holder.store.sinceFromServer) {
    holder.store.since = firstSeen;
    holder.store.sinceFromServer = true;
  }
  const owned = Boolean(info.entitlements?.active?.[MONETIZATION.revenueCat.noAdsEntitlement]);
  const adsChanged = owned !== holder.store.adsRemoved;
  holder.store.adsRemoved = owned;
  const cutoff = holder.store.since - MONETIZATION.reconcileSlackMs;
  let granted = 0;
  for (const tx of info.nonSubscriptionTransactions ?? []) {
    const at = tx.purchaseDate ? Date.parse(tx.purchaseDate) : NaN;
    if (!Number.isFinite(at) || at < cutoff) continue;
    granted += grantTransaction(holder, tx);
  }
  return { granted, adsRemoved: owned, adsChanged };
}

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function rewardedLeft(ledger: StoreLedger, now = Date.now()): number {
  const today = dayKey(now);
  // A clock wound back after watching "tomorrow" doesn't reopen the cap.
  if (today < ledger.adDay) return 0;
  const views = ledger.adDay === today ? ledger.adViews : 0;
  return Math.max(0, MONETIZATION.rewarded.perDay - views);
}

/** Records one finished rewarded ad and adds its Credits. Returns 0 once the daily cap is reached. */
export function grantRewarded(holder: LedgerHolder, now = Date.now()): number {
  if (rewardedLeft(holder.store, now) <= 0) return 0;
  const today = dayKey(now);
  if (holder.store.adDay !== today) {
    holder.store.adDay = today;
    holder.store.adViews = 0;
  }
  holder.store.adViews += 1;
  holder.credits += MONETIZATION.rewarded.credits;
  return MONETIZATION.rewarded.credits;
}

/** Counts a finished wave toward the next interstitial. */
export function noteWaveFinished(ledger: StoreLedger, now = Date.now()): void {
  ledger.wavesSinceInterstitial += 1;
  // A clock wound back would otherwise hold off interstitials until real time caught up.
  if (ledger.lastInterstitialAt > now) ledger.lastInterstitialAt = now;
}

/**
 * Whether an interstitial may show now, before the next wave starts. Never with Remove ads, never
 * while a wave is running, and only every few waves after the opening ones.
 */
export function interstitialDue(
  ledger: StoreLedger,
  ctx: { phase: string; wave: number },
  now = Date.now(),
): boolean {
  if (ledger.adsRemoved) return false;
  if (ctx.phase === "play" || ctx.phase === "resume") return false;
  const rule = MONETIZATION.interstitial;
  if (ctx.wave < rule.fromWave) return false;
  if (ledger.wavesSinceInterstitial < rule.everyWaves) return false;
  return now - ledger.lastInterstitialAt >= rule.minGapMs;
}

export function noteInterstitialShown(ledger: StoreLedger, now = Date.now()): void {
  ledger.wavesSinceInterstitial = 0;
  ledger.lastInterstitialAt = now;
}
