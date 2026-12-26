import { MONETIZATION, creditPack } from "./config";

/** Purchase and ad bookkeeping kept in the save. It survives Start over so purchases are never granted twice. */
export interface StoreLedger {
  /** When this save first had a ledger; earlier consumable transactions belong to another install. */
  since: number;
  /** Store transaction IDs already turned into Credits. */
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
}

export function emptyLedger(now = Date.now()): StoreLedger {
  return {
    since: now,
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
  };
}

/**
 * Credits one consumable transaction. Returns the Credits added: 0 when the transaction was already
 * granted, has no ID, or isn't a credit pack.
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
 * Applies what RevenueCat knows: the Remove ads entitlement, and any credit pack bought on this install
 * that never got granted (app closed mid-purchase, or a pending purchase that cleared later).
 */
export function reconcile(holder: LedgerHolder, info: CustomerInfoLike | null | undefined): ReconcileResult {
  if (!info) return { granted: 0, adsRemoved: holder.store.adsRemoved, adsChanged: false };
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
  const views = ledger.adDay === dayKey(now) ? ledger.adViews : 0;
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
export function noteWaveFinished(ledger: StoreLedger): void {
  ledger.wavesSinceInterstitial += 1;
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
