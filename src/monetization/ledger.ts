import { ECONOMY } from "../data";
import { rematchSeason } from "../modes";
import { SEASONS } from "../seasons";
import { MONETIZATION, creditPack, packCredits, proDailyCredits, seasonMultiplier, seasonOf } from "./config";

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
  /**
   * What each transaction in `grantedTx` granted (v27). Transactions granted before v27 have no entry; their
   * Credits are the part of `boughtCredits` not covered here.
   */
  grants: Record<string, TxGrant>;
  /** No interstitials: the last known Remove ads or Pro entitlement, so an offline launch stays ad-free. */
  adsRemoved: boolean;
  /** Last known Remove ads (`no_ads`) entitlement on its own. */
  removeAdsOwned: boolean;
  /** Last known Swarm Seasons Pro entitlement. */
  pro: boolean;
  /** Store product behind the active Pro entitlement ("" when none). */
  proProduct: string;
  /** When Pro lapses unless renewed (ms; 0 for lifetime or none). */
  proExpiresAt: number;
  proWillRenew: boolean;
  /** UTC day, by RevenueCat's clock, whose Pro bonus was granted. Later days only; at most one grant per day. */
  proBonusDay: string;
  /** Credits added by Pro bonuses, ever. */
  proCredits: number;
  /** UTC day of `adViews`. */
  adDay: string;
  /** Rewarded ads watched on `adDay`. */
  adViews: number;
  wavesSinceInterstitial: number;
  lastInterstitialAt: number;
  /**
   * Finished levels since the last interstitial, counted separately for each switchable mode:
   * campaign seasons, each season's Rematch, The Long Night, and the weekly boss.
   */
  adLevelsByMode: Record<string, number>;
  /** Credits added by packs, ever. */
  boughtCredits: number;
  /**
   * Credits each pack showed when its purchase started, by product ID. A pending purchase that clears later
   * grants what the card said, even if the season moved on meanwhile.
   */
  quotes: Record<string, number>;
  /** Further unresolved quotes for the same pack, oldest first, after the one in `quotes`. */
  queuedQuotes?: Record<string, number[]>;
  /**
   * Checkout IDs for the quotes in `quotes` / `queuedQuotes`, oldest first (v29). Older saves omit this;
   * a cloud-save merge then refuses when both yards still have unresolved quotes for the same pack.
   */
  quoteIds?: Record<string, string[]>;
  /** When the Starter Bundle was first offered (0 = not yet); the offer lasts a few days from then. */
  starterOfferedAt: number;
  /** The Starter Bundle was bought (on this store account); it isn't offered again. */
  starterBought: boolean;
  /** Cosmetics unlocked by purchases, such as the Starter Bundle's garden gnome. */
  cosmetics: string[];
}

export interface TxGrant {
  credits: number;
  bugBombs?: number;
  patchKits?: number;
}

export interface LedgerHolder {
  credits: number;
  store: StoreLedger;
  /** Set once seasons exist; Season 1 until then. */
  season?: number;
  bugBombs?: number;
  patchKits?: number;
  /** Shed purchases that Undo can take back (absolute field values from before each purchase). */
  undo?: unknown[];
}

export interface TxLike {
  transactionIdentifier: string;
  productIdentifier: string;
  purchaseDate?: string | null;
}

export interface EntitlementLike {
  productIdentifier?: string;
  expirationDate?: string | null;
  willRenew?: boolean;
}

export interface CustomerInfoLike {
  entitlements: { active: Record<string, EntitlementLike | undefined> };
  nonSubscriptionTransactions: TxLike[];
  /** When RevenueCat first saw this (anonymous, per-install) user, by the server's clock. */
  firstSeen?: string | null;
  /** When this information was fetched, by the server's clock. */
  requestDate?: string | null;
}

export function emptyLedger(now = Date.now()): StoreLedger {
  return {
    since: now,
    sinceFromServer: false,
    grantedTx: [],
    grants: {},
    adsRemoved: false,
    removeAdsOwned: false,
    pro: false,
    proProduct: "",
    proExpiresAt: 0,
    proWillRenew: false,
    proBonusDay: "",
    proCredits: 0,
    adDay: "",
    adViews: 0,
    wavesSinceInterstitial: 0,
    lastInterstitialAt: 0,
    adLevelsByMode: {},
    boughtCredits: 0,
    quotes: {},
    starterOfferedAt: 0,
    starterBought: false,
    cosmetics: [],
  };
}

/** Fills missing fields of a stored ledger (or makes one for a save that predates it). */
export function migrateLedger(raw: Partial<StoreLedger> | undefined, now = Date.now()): StoreLedger {
  const base = emptyLedger(now);
  if (!raw || typeof raw !== "object") return base;
  const ledger: StoreLedger = {
    ...base,
    ...raw,
    grantedTx: Array.isArray(raw.grantedTx) ? raw.grantedTx.filter((id) => typeof id === "string") : [],
    // v27: older purchases have no recorded amount.
    grants: cleanGrants(raw.grants),
    since: typeof raw.since === "number" && raw.since > 0 ? raw.since : now,
    sinceFromServer: raw.sinceFromServer === true,
    quotes: cleanQuotes(raw.quotes),
    cosmetics: Array.isArray(raw.cosmetics) ? raw.cosmetics.filter((id) => typeof id === "string") : [],
    // v26: before Pro, adsRemoved was the Remove ads entitlement alone.
    removeAdsOwned: typeof raw.removeAdsOwned === "boolean" ? raw.removeAdsOwned : raw.adsRemoved === true,
    pro: raw.pro === true,
    proProduct: typeof raw.proProduct === "string" ? raw.proProduct : "",
    proExpiresAt: typeof raw.proExpiresAt === "number" && raw.proExpiresAt > 0 ? raw.proExpiresAt : 0,
    proWillRenew: raw.proWillRenew === true,
    proBonusDay: typeof raw.proBonusDay === "string" ? raw.proBonusDay : "",
    proCredits: typeof raw.proCredits === "number" && raw.proCredits >= 0 ? raw.proCredits : 0,
    adLevelsByMode: cleanAdLevels(raw.adLevelsByMode),
  };
  const cleanedIds = cleanQuoteIds(raw.quoteIds);
  if (Object.keys(cleanedIds).length) ledger.quoteIds = cleanedIds;
  else delete ledger.quoteIds;
  if (raw.queuedQuotes !== undefined) {
    delete ledger.queuedQuotes;
    if (raw.queuedQuotes && typeof raw.queuedQuotes === "object") {
      for (const [id, list] of Object.entries(raw.queuedQuotes)) {
        if (!Array.isArray(list)) continue;
        const valid = list.filter((credits) => typeof credits === "number" && Number.isFinite(credits) && credits >= 0);
        if (valid.length) {
          const amounts = [...quoteList(ledger, id), ...valid];
          const savedIds = Array.isArray(raw.quoteIds?.[id]) ? raw.quoteIds[id].map((value) => (typeof value === "string" ? value : "")) : [];
          const ids = amounts.map((_, i) => savedIds[i] ?? "");
          setQuotes(ledger, id, amounts, ids);
        }
      }
    }
  }
  return ledger;
}

/** Every unresolved quote for a pack, oldest first. */
export function quoteList(ledger: StoreLedger, productId: string): number[] {
  const first = ledger.quotes[productId];
  const rest = ledger.queuedQuotes?.[productId] ?? [];
  return first === undefined ? [...rest] : [first, ...rest];
}

/** Checkout IDs for a pack's unresolved quotes, oldest first. Missing IDs are empty strings. */
export function quoteIdList(ledger: StoreLedger, productId: string): string[] {
  const ids = ledger.quoteIds?.[productId] ?? [];
  const amounts = quoteList(ledger, productId);
  return amounts.map((_, i) => (typeof ids[i] === "string" ? ids[i] : ""));
}

function setQuotes(ledger: StoreLedger, productId: string, list: number[], ids: string[] = []): void {
  if (list.length) ledger.quotes[productId] = list[0];
  else delete ledger.quotes[productId];
  if (list.length > 1) {
    ledger.queuedQuotes ??= {};
    ledger.queuedQuotes[productId] = list.slice(1);
  } else if (ledger.queuedQuotes) {
    delete ledger.queuedQuotes[productId];
    if (Object.keys(ledger.queuedQuotes).length === 0) delete ledger.queuedQuotes;
  }
  const keptIds = list.map((_, i) => (typeof ids[i] === "string" ? ids[i] : ""));
  if (keptIds.some((id) => id)) {
    ledger.quoteIds ??= {};
    ledger.quoteIds[productId] = keptIds;
  } else if (ledger.quoteIds) {
    delete ledger.quoteIds[productId];
    if (Object.keys(ledger.quoteIds).length === 0) delete ledger.quoteIds;
  }
}

function newCheckoutId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function cleanQuotes(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, credits] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof credits === "number" && Number.isFinite(credits) && credits >= 0) out[id] = credits;
  }
  return out;
}

function cleanQuoteIds(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const valid = list.map((value) => (typeof value === "string" ? value : ""));
    if (valid.some((value) => value)) out[id] = valid;
  }
  return out;
}

/**
 * Carries unresolved pack quotes from `other` into `kept`. Shared checkout IDs are kept once.
 * Returns false when both yards still have quotes for the same pack and the checkouts cannot be
 * told apart, so the caller can leave that conflict choice unavailable.
 */
export function mergePendingQuotes(kept: StoreLedger, other: StoreLedger): boolean {
  const products = new Set([...Object.keys(kept.quotes ?? {}), ...Object.keys(other.quotes ?? {}), ...Object.keys(kept.queuedQuotes ?? {}), ...Object.keys(other.queuedQuotes ?? {})]);
  const planned: { productId: string; amounts: number[]; ids: string[] }[] = [];
  for (const productId of products) {
    const keptAmounts = quoteList(kept, productId);
    const otherAmounts = quoteList(other, productId);
    if (otherAmounts.length === 0) continue;
    if (keptAmounts.length === 0) {
      planned.push({ productId, amounts: otherAmounts, ids: quoteIdList(other, productId) });
      continue;
    }
    const keptIds = quoteIdList(kept, productId);
    const otherIds = quoteIdList(other, productId);
    if (keptIds.some((id) => !id) || otherIds.some((id) => !id)) return false;
    const keptSet = new Set(keptIds);
    const otherSet = new Set(otherIds);
    const same = keptIds.length === otherIds.length && keptIds.every((id) => otherSet.has(id)) && otherIds.every((id) => keptSet.has(id));
    if (same && keptAmounts.join() === otherAmounts.join()) continue;
    // Two yards with different unresolved checkouts of the same pack cannot be matched to a later grant.
    return false;
  }
  for (const item of planned) setQuotes(kept, item.productId, item.amounts, item.ids);
  return true;
}

/** Raises Undo snapshots so a later Undo cannot roll paid helpers back out of the yard. */
export function rebaseUndoHelpers(undo: unknown, bugBombs: number, patchKits: number): void {
  if (!Array.isArray(undo) || (bugBombs <= 0 && patchKits <= 0)) return;
  for (const entry of undo) {
    if (!entry || typeof entry !== "object") continue;
    const changes = (entry as { changes?: { key?: string; value?: unknown }[] }).changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      if (change.key === "bugBombs" && typeof change.value === "number" && bugBombs) change.value += bugBombs;
      if (change.key === "patchKits" && typeof change.value === "number" && patchKits) change.value += patchKits;
    }
  }
}

/** Credits a pack grants right now for this player: the quote from when its purchase started, else the season amount. */
export function packAmount(holder: LedgerHolder, productId: string): number {
  const pack = creditPack(productId);
  if (!pack) return 0;
  return quoteList(holder.store, productId)[0] ?? packCredits(pack, seasonOf(holder));
}

/** Remembers what the card showed before the purchase sheet opens, keeping earlier unresolved quotes. */
export function quotePack(holder: LedgerHolder, productId: string): void {
  const pack = creditPack(productId);
  if (pack) {
    setQuotes(
      holder.store,
      productId,
      [...quoteList(holder.store, productId), packCredits(pack, seasonOf(holder))],
      [...quoteIdList(holder.store, productId), newCheckoutId()],
    );
  }
}

/** Removes the newest quote: only one checkout is open at a time, and it appended the last one. */
export function dropLatestQuote(holder: LedgerHolder, productId: string): void {
  const list = quoteList(holder.store, productId);
  const ids = quoteIdList(holder.store, productId);
  list.pop();
  ids.pop();
  setQuotes(holder.store, productId, list, ids);
}

/**
 * Grants one transaction from CustomerInfo: a Credit pack or the Starter Bundle. Returns the Credits added:
 * 0 when the transaction was already granted, has no ID, or isn't one of those. Only pass RevenueCat's IDs
 * (CustomerInfo), never a purchase result's store ID: the same purchase has a different ID there and would
 * be granted twice.
 */
export function grantTransaction(holder: LedgerHolder, tx: TxLike | null | undefined, latestQuote = false): number {
  if (!tx?.transactionIdentifier) return 0;
  const starter = MONETIZATION.products.starterBundle;
  const pack = creditPack(tx.productIdentifier);
  if (!pack && tx.productIdentifier !== starter.productId) return 0;
  if (holder.store.grantedTx.includes(tx.transactionIdentifier)) return 0;
  holder.store.grantedTx.push(tx.transactionIdentifier);
  if (!pack) {
    holder.credits += starter.credits;
    holder.store.boughtCredits += starter.credits;
    const grant: TxGrant = { credits: starter.credits };
    if (holder.bugBombs != null) {
      holder.bugBombs += starter.bugBombs;
      grant.bugBombs = starter.bugBombs;
    }
    if (holder.patchKits != null) {
      holder.patchKits += starter.patchKits;
      grant.patchKits = starter.patchKits;
    }
    holder.store.grants[tx.transactionIdentifier] = grant;
    // Undo puts fields back to their values before a Shed purchase, which would take these paid helpers with it.
    if (Array.isArray(holder.undo)) holder.undo = [];
    unlockStarter(holder.store);
    return starter.credits;
  }
  const list = quoteList(holder.store, tx.productIdentifier);
  const ids = quoteIdList(holder.store, tx.productIdentifier);
  const quoted = latestQuote ? list.pop() : list.shift();
  if (latestQuote) ids.pop();
  else ids.shift();
  const credits = quoted ?? packCredits(pack, seasonOf(holder));
  setQuotes(holder.store, tx.productIdentifier, list, ids);
  holder.credits += credits;
  holder.store.boughtCredits += credits;
  holder.store.grants[tx.transactionIdentifier] = { credits };
  return credits;
}

function cleanGrants(raw: unknown): Record<string, TxGrant> {
  const out: Record<string, TxGrant> = {};
  if (!raw || typeof raw !== "object") return out;
  const count = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : undefined);
  for (const [id, value] of Object.entries(raw as Record<string, Partial<TxGrant>>)) {
    const credits = count(value?.credits);
    if (credits === undefined) continue;
    const grant: TxGrant = { credits };
    const bombs = count(value.bugBombs);
    const kits = count(value.patchKits);
    if (bombs !== undefined) grant.bugBombs = bombs;
    if (kits !== undefined) grant.patchKits = kits;
    out[id] = grant;
  }
  return out;
}

function unlockStarter(ledger: StoreLedger): void {
  ledger.starterBought = true;
  const cosmetic = MONETIZATION.products.starterBundle.cosmetic;
  if (!ledger.cosmetics.includes(cosmetic)) ledger.cosmetics.push(cosmetic);
}

export interface ReconcileResult {
  granted: number;
  adsRemoved: boolean;
  adsChanged: boolean;
  pro: boolean;
  /** Pro turned on or off. */
  proChanged: boolean;
  /** Anything saved about Pro changed: on/off, product, expiry or renewal. */
  proUpdated: boolean;
  /** Credits from today's Pro bonus, granted by this call. */
  proBonus: number;
}

/** Copies the Pro entitlement into the ledger; reports whether Pro turned on or off, and whether anything changed. */
function applyPro(ledger: StoreLedger, entitlement: EntitlementLike | undefined): { changed: boolean; updated: boolean } {
  const before = [ledger.pro, ledger.proProduct, ledger.proExpiresAt, ledger.proWillRenew].join("|");
  const pro = Boolean(entitlement);
  const changed = pro !== ledger.pro;
  ledger.pro = pro;
  if (!entitlement) {
    ledger.proProduct = "";
    ledger.proExpiresAt = 0;
    ledger.proWillRenew = false;
  } else {
    const expires = entitlement.expirationDate ? Date.parse(entitlement.expirationDate) : NaN;
    ledger.proProduct = entitlement.productIdentifier ?? "";
    ledger.proExpiresAt = Number.isFinite(expires) ? expires : 0;
    ledger.proWillRenew = entitlement.willRenew === true;
  }
  const after = [ledger.pro, ledger.proProduct, ledger.proExpiresAt, ledger.proWillRenew].join("|");
  return { changed, updated: before !== after };
}

/**
 * Today's Pro bonus, at most once per UTC day. The day comes from RevenueCat's `requestDate`, so a device
 * clock moved forward can't claim future days, and days already granted (or earlier ones) add nothing.
 * Missed days aren't paid later.
 */
export function grantProBonus(holder: LedgerHolder, info: CustomerInfoLike): number {
  if (!holder.store.pro) return 0;
  const at = info.requestDate ? Date.parse(info.requestDate) : NaN;
  if (!Number.isFinite(at)) return 0;
  const day = dayKey(at);
  if (day <= holder.store.proBonusDay) return 0;
  holder.store.proBonusDay = day;
  const credits = proDailyCredits(seasonOf(holder));
  holder.credits += credits;
  holder.store.proCredits += credits;
  return credits;
}


/**
 * Applies what RevenueCat knows: the Remove ads entitlement, and every credit pack bought on this install
 * that isn't granted yet. This is the only path that grants packs: new purchases, an app closed
 * mid-purchase, and pending purchases that clear later all arrive here.
 */
/** The checkout that just succeeded: its newest transaction takes the quote that checkout saved. */
export interface CompletedCheckout {
  productId: string;
  onGranted(): void;
}

export function reconcile(holder: LedgerHolder, info: CustomerInfoLike | null | undefined, completed?: CompletedCheckout): ReconcileResult {
  if (!info) return { granted: 0, adsRemoved: holder.store.adsRemoved, adsChanged: false, pro: holder.store.pro, proChanged: false, proUpdated: false, proBonus: 0 };
  const firstSeen = info.firstSeen ? Date.parse(info.firstSeen) : NaN;
  if (Number.isFinite(firstSeen) && !holder.store.sinceFromServer) {
    holder.store.since = firstSeen;
    holder.store.sinceFromServer = true;
  }
  const active = info.entitlements?.active ?? {};
  holder.store.removeAdsOwned = Boolean(active[MONETIZATION.revenueCat.noAdsEntitlement]);
  const { changed: proChanged, updated: proUpdated } = applyPro(holder.store, active[MONETIZATION.revenueCat.proEntitlement]);
  const owned = holder.store.removeAdsOwned || holder.store.pro;
  const adsChanged = owned !== holder.store.adsRemoved;
  holder.store.adsRemoved = owned;
  const cutoff = holder.store.since - MONETIZATION.reconcileSlackMs;
  let granted = 0;
  let current: TxLike | undefined;
  if (completed && creditPack(completed.productId)) {
    let latest = -Infinity;
    for (const tx of info.nonSubscriptionTransactions ?? []) {
      const at = tx.purchaseDate ? Date.parse(tx.purchaseDate) : NaN;
      if (tx.productIdentifier !== completed.productId || !tx.transactionIdentifier || holder.store.grantedTx.includes(tx.transactionIdentifier)) continue;
      if (!Number.isFinite(at) || at < cutoff) continue;
      if (at >= latest) {
        latest = at;
        current = tx;
      }
    }
  }
  // Grant earlier transactions first so they take the earlier quotes.
  const transactions = info.nonSubscriptionTransactions ?? [];
  const ordered = current ? [...transactions.filter((tx) => tx !== current), current] : transactions;
  for (const tx of ordered) {
    // The Starter Bundle is non-consumable: its cosmetic and "already bought" follow the store account on
    // any install, while its Credits and helpers come only with a purchase made on this install.
    if (tx.productIdentifier === MONETIZATION.products.starterBundle.productId) unlockStarter(holder.store);
    const at = tx.purchaseDate ? Date.parse(tx.purchaseDate) : NaN;
    if (!Number.isFinite(at) || at < cutoff) continue;
    granted += grantTransaction(holder, tx, tx === current);
    if (tx === current) completed?.onGranted();
  }
  const proBonus = grantProBonus(holder, info);
  return { granted, adsRemoved: owned, adsChanged, pro: holder.store.pro, proChanged, proUpdated, proBonus };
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

export interface WaveInfo {
  wave?: number;
  mode?: string;
  longNightWave?: number;
}

/**
 * Credits one rewarded ad pays: a share of the current wave's clear bonus, or the base amount times the
 * season multiplier when that is more, rounded to 50.
 */
export function rewardedCredits(holder: LedgerHolder & WaveInfo): number {
  const rule = MONETIZATION.rewarded;
  const wave = Math.max(1, (holder.mode === "longNight" ? holder.longNightWave : holder.wave) ?? 1);
  const clear = ECONOMY.clearBase + ECONOMY.clearPerWave * wave;
  const credits = Math.max(rule.baseCredits * seasonMultiplier(seasonOf(holder)), clear * rule.clearShare);
  return Math.round(credits / 50) * 50;
}

/** Records one finished rewarded ad and adds its Credits. Returns 0 once the daily cap is reached. */
export function grantRewarded(holder: LedgerHolder & WaveInfo, now = Date.now()): number {
  if (rewardedLeft(holder.store, now) <= 0) return 0;
  const today = dayKey(now);
  if (holder.store.adDay !== today) {
    holder.store.adDay = today;
    holder.store.adViews = 0;
  }
  holder.store.adViews += 1;
  const credits = rewardedCredits(holder);
  holder.credits += credits;
  return credits;
}

export interface StarterWindow {
  wave?: number;
  campaignWave?: number;
}

/**
 * Whether the Starter Bundle is on offer: not bought, the campaign past `fromWave - 1`, before `untilWave`,
 * and within `hours` of the first offer. Records the first offer time.
 */
export function starterOffered(holder: LedgerHolder & StarterWindow, now = Date.now()): boolean {
  const rule = MONETIZATION.products.starterBundle;
  const ledger = holder.store;
  if (ledger.starterBought) return false;
  const wave = holder.campaignWave ?? holder.wave ?? 1;
  if (ledger.starterOfferedAt > 0) {
    // A clock wound back can't make the offer start later.
    if (ledger.starterOfferedAt > now) ledger.starterOfferedAt = now;
    return wave < rule.untilWave && now - ledger.starterOfferedAt < rule.hours * 60 * 60 * 1000;
  }
  if (wave < rule.fromWave || wave >= rule.untilWave) return false;
  ledger.starterOfferedAt = now;
  return true;
}

/** The switchable play track whose finished levels count toward the next interstitial. */
export function adModeKey(ctx: { mode?: string; wave?: number } = {}): string {
  const mode = ctx.mode ?? "campaign";
  const wave = Math.max(1, ctx.wave ?? 1);
  if (mode === "longNight" || mode === "weekly") return mode;
  if (mode === "rematch") return `rematch:${rematchSeason(wave)}`;
  const season = SEASONS.find((item) => wave >= item.first && wave <= item.last) ?? SEASONS[0];
  return `campaign:${season.id}`;
}

function cleanAdLevels(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const levels: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === "number" && Number.isFinite(value) && value > 0) levels[key] = Math.floor(value);
  }
  return levels;
}

function modeCount(ledger: StoreLedger, key: string): number {
  return ledger.adLevelsByMode?.[key] ?? 0;
}

/** Seeds per-mode counts from the old global wave counter, once, for saves made before v27. */
export function seedAdLevelsFromLegacy(ledger: StoreLedger, ctx: { mode?: string; wave?: number } = {}): void {
  ledger.adLevelsByMode = cleanAdLevels(ledger.adLevelsByMode);
  if (Object.keys(ledger.adLevelsByMode).length > 0) return;
  const legacy = typeof ledger.wavesSinceInterstitial === "number" && ledger.wavesSinceInterstitial > 0 ? Math.floor(ledger.wavesSinceInterstitial) : 0;
  if (legacy > 0) ledger.adLevelsByMode[adModeKey(ctx)] = legacy;
}

/** Counts a finished level toward the next interstitial, in the mode being played. */
export function noteWaveFinished(ledger: StoreLedger, now = Date.now(), ctx: { mode?: string; wave?: number } = {}): void {
  const key = adModeKey(ctx);
  ledger.adLevelsByMode ??= {};
  ledger.adLevelsByMode[key] = modeCount(ledger, key) + 1;
  ledger.wavesSinceInterstitial = ledger.adLevelsByMode[key];
  // A clock wound back would otherwise hold off interstitials until real time caught up.
  if (ledger.lastInterstitialAt > now) ledger.lastInterstitialAt = now;
}

/**
 * Whether an interstitial may show now, before the next wave starts. Never with Remove ads or Pro, never
 * while a wave is running, and only after every fifth finished level in a switchable mode.
 */
export function interstitialDue(
  ledger: StoreLedger,
  ctx: { phase: string; wave: number; mode?: string },
  now = Date.now(),
): boolean {
  if (ledger.adsRemoved) return false;
  if (ctx.phase === "play" || ctx.phase === "resume") return false;
  const rule = MONETIZATION.interstitial;
  // Only the mode being left can be due. Another mode's unfinished five stays on that mode.
  if (modeCount(ledger, adModeKey(ctx)) < rule.everyWaves) return false;
  return now - ledger.lastInterstitialAt >= rule.minGapMs;
}

export function noteInterstitialShown(ledger: StoreLedger, now = Date.now(), ctx: { mode?: string; wave?: number } = {}): void {
  const key = adModeKey(ctx);
  ledger.adLevelsByMode ??= {};
  if (modeCount(ledger, key) >= MONETIZATION.interstitial.everyWaves) ledger.adLevelsByMode[key] = 0;
  ledger.wavesSinceInterstitial = modeCount(ledger, key);
  ledger.lastInterstitialAt = now;
}
