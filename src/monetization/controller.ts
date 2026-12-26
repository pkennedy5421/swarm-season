import { MONETIZATION, allProductIds, creditPack, formatUsd, usdOf } from "./config";
import {
  grantRewarded,
  quotePack,
  starterOffered,
  interstitialDue,
  noteInterstitialShown,
  noteWaveFinished,
  reconcile,
  rewardedLeft,
  type CustomerInfoLike,
  type LedgerHolder,
  type StarterWindow,
  type WaveInfo,
  type TxLike,
} from "./ledger";

export interface ProductLike {
  identifier: string;
  priceString: string;
  /** Numeric price and currency from the store, when known. */
  price?: number;
  currencyCode?: string;
}

export type StoreFailure = "cancelled" | "pending" | "network" | "owned" | "notAllowed" | "unavailable" | "error";

export class StoreError extends Error {
  constructor(
    readonly kind: StoreFailure,
    message: string = kind,
  ) {
    super(message);
  }
}

/** RevenueCat, reduced to what the game uses. Purchase and restore reject with StoreError. */
export interface StoreBackend {
  start(onInfo: (info: CustomerInfoLike) => void): Promise<CustomerInfoLike | null>;
  products(ids: string[]): Promise<ProductLike[]>;
  purchase(productId: string): Promise<{ transaction: TxLike | null; customerInfo: CustomerInfoLike }>;
  restore(): Promise<CustomerInfoLike>;
}

export interface AdConsent {
  canRequestAds: boolean;
  privacyOptionsRequired: boolean;
}

/** AdMob with UMP consent and App Tracking Transparency. */
export interface AdsBackend {
  /** Consent form if needed, then the iOS tracking prompt, then SDK start. Safe to call more than once. */
  prepare(): Promise<AdConsent>;
  showPrivacyOptions(): Promise<AdConsent>;
  /** Resolves true only when the player earned the reward. */
  showRewarded(): Promise<boolean>;
  preloadInterstitial(): Promise<void>;
  /** Resolves once the ad is closed (or failed to show). */
  showInterstitial(): Promise<void>;
}

export interface GameHost {
  state(): LedgerHolder & WaveInfo & StarterWindow & { phase: string; wave: number };
  /** Save and redraw after the ledger or Credits changed. */
  changed(): void;
  now?(): number;
}

export type Busy = "" | "restore" | "ad" | "privacy" | string;

export interface MonetizationOptions {
  /** Longest the next wave waits for an interstitial to load, show and close. */
  beforeWaveTimeoutMs?: number;
}

const STORE_DOWN = "The store isn't available right now. Try again later.";

export class Monetization {
  prices: Record<string, string> = {};
  storeState: "off" | "loading" | "ready" | "error" = "off";
  busy: Busy = "";
  note = "";
  consent: AdConsent | null = null;
  /** A pack at or above the confirm price that was tapped once; the next tap on it buys. */
  confirming = "";
  /** Products whose US store price differs from the config's list price (fix in App Store Connect / Play). */
  priceMismatches: string[] = [];
  /** True while an interstitial plays before the next wave; the game ignores input meanwhile. */
  adBeforeWave = false;
  private consentTask: Promise<AdConsent> | null = null;
  private storeTask: Promise<void> | null = null;

  constructor(
    private readonly host: GameHost,
    private readonly store: StoreBackend | null,
    private readonly ads: AdsBackend | null,
    private readonly options: MonetizationOptions = {},
  ) {}

  /** True when the platform has a store (native builds only). The web build hides the Store tab. */
  get enabled(): boolean {
    return Boolean(this.store || this.ads);
  }

  get hasAds(): boolean {
    return Boolean(this.ads);
  }

  get adsRemoved(): boolean {
    return this.host.state().store.adsRemoved;
  }

  rewardedLeft(): number {
    return rewardedLeft(this.host.state().store, this.now());
  }

  async start(): Promise<void> {
    await this.startStore();
    // Players who bought Remove ads only see the consent prompts if they choose a rewarded ad.
    if (this.ads && !this.adsRemoved) void this.prepareAds();
  }

  /** Connects to the store and loads prices. Overlapping calls share one attempt. */
  startStore(): Promise<void> {
    if (!this.store) return Promise.resolve();
    if (!this.storeTask) {
      const store = this.store;
      this.storeTask = (async () => {
        this.storeState = "loading";
        try {
          const info = await store.start((update) => this.applyInfo(update));
          this.applyInfo(info);
          await this.loadPrices();
          if (this.note === STORE_DOWN) this.note = "";
        } catch (error) {
          this.storeState = "error";
          this.note = STORE_DOWN;
          console.warn("Store unavailable:", describe(error));
        } finally {
          this.storeTask = null;
          this.host.changed();
        }
      })();
    }
    return this.storeTask;
  }

  /** After an offline launch: tries the store again (Store tab opened, app resumed). */
  retryStore(): void {
    if (this.storeState === "error") void this.startStore();
  }

  async loadPrices(): Promise<void> {
    if (!this.store) return;
    const products = await this.store.products(allProductIds());
    this.priceMismatches = [];
    for (const product of products) {
      this.prices[product.identifier] = product.priceString;
      const usd = usdOf(product.identifier);
      if (usd != null && product.currencyCode === "USD" && product.price != null && Math.abs(product.price - usd) > 0.001) {
        this.priceMismatches.push(product.identifier);
        console.warn(`Store price for ${product.identifier} is ${product.price} USD; config lists ${formatUsd(usd)}.`);
      }
    }
    this.storeState = "ready";
    this.host.changed();
  }

  prepareAds(): Promise<AdConsent> {
    if (!this.ads) return Promise.resolve({ canRequestAds: false, privacyOptionsRequired: false });
    if (!this.consentTask) {
      this.consentTask = this.ads.prepare().then(
        (consent) => {
          this.consent = consent;
          this.host.changed();
          return consent;
        },
        () => {
          // Let the next request try again (for example after a network error).
          this.consentTask = null;
          return { canRequestAds: false, privacyOptionsRequired: false };
        },
      );
    }
    return this.consentTask;
  }

  /** Whether the Starter Bundle shows in the Store now. */
  starterOffered(): boolean {
    return starterOffered(this.host.state(), this.now());
  }

  async buy(productId: string): Promise<void> {
    if (!this.store || this.busy) return;
    const holder = this.host.state();
    const pack = creditPack(productId);
    const starter = productId === MONETIZATION.products.starterBundle.productId;
    if (starter && holder.store.starterBought) return;
    const usd = usdOf(productId) ?? 0;
    // Big packs take a second tap, so a stray tap can't open a $19.99-$99.99 purchase sheet.
    if (pack && usd >= MONETIZATION.products.confirmFromUsd && this.confirming !== productId) {
      this.confirming = productId;
      this.note = `Tap again to buy ${pack.title} for ${this.prices[productId] ?? formatUsd(usd)}.`;
      this.host.changed();
      return;
    }
    this.confirming = "";
    this.busy = productId;
    this.note = "";
    quotePack(holder, productId);
    this.host.changed();
    // The update listener may grant this purchase before the purchase call returns, so count both.
    const boughtBefore = holder.store.boughtCredits;
    try {
      const result = await this.store.purchase(productId);
      reconcile(holder, result.customerInfo);
      const added = holder.store.boughtCredits - boughtBefore;
      if (pack) {
        this.note = added > 0 ? `+${added.toLocaleString("en-US")} Credits added. Thank you!` : "That purchase was already credited.";
      } else if (starter) {
        const bundle = MONETIZATION.products.starterBundle;
        this.note =
          added > 0
            ? `Starter Bundle added: +${bundle.credits.toLocaleString("en-US")} Credits, ${bundle.bugBombs} Bug Bombs, ${bundle.patchKits} Patch Kits and Dot's garden gnome. Thank you!`
            : "That purchase was already credited.";
      } else {
        this.note = holder.store.adsRemoved ? "Ads removed. Thank you for supporting Swarm Season!" : "Purchase went through, but Remove ads isn't active yet. Try Restore purchases.";
      }
    } catch (error) {
      const kind = error instanceof StoreError ? error.kind : "error";
      if (kind === "owned") {
        this.busy = "";
        await this.restore();
        return;
      }
      this.note = failureNote(kind, error, Boolean(pack) || starter);
    } finally {
      if (this.busy === productId) this.busy = "";
      this.host.changed();
    }
  }

  /** Drops a half-finished confirm when the player does something else. */
  cancelConfirm(): void {
    if (!this.confirming) return;
    this.confirming = "";
    this.note = "";
  }

  async restore(): Promise<void> {
    if (!this.store || this.busy) return;
    this.confirming = "";
    this.busy = "restore";
    this.note = "";
    this.host.changed();
    try {
      const info = await this.store.restore();
      const result = reconcile(this.host.state(), info);
      const parts: string[] = [];
      if (result.adsRemoved) parts.push("Remove ads is active");
      if (this.host.state().store.cosmetics.includes(MONETIZATION.products.starterBundle.cosmetic)) parts.push("Dot's garden gnome");
      if (result.granted > 0) parts.push(`+${result.granted.toLocaleString("en-US")} Credits from an unfinished purchase`);
      this.note = parts.length ? `Restored: ${parts.join(", ")}.` : "Nothing to restore for this store account. Credit packs are used up once added.";
    } catch (error) {
      const kind = error instanceof StoreError ? error.kind : "error";
      this.note = kind === "network" ? "No connection to the store. Try again." : "Restore didn't work this time. Try again later.";
      if (kind !== "network") console.warn("Restore failed:", describe(error));
    } finally {
      this.busy = "";
      this.host.changed();
    }
  }

  async watchRewarded(): Promise<void> {
    if (!this.ads || this.busy) return;
    this.confirming = "";
    if (this.rewardedLeft() <= 0) {
      this.note = "That's all the ad rewards for today. More tomorrow.";
      this.host.changed();
      return;
    }
    this.busy = "ad";
    this.note = "Loading ad…";
    this.host.changed();
    try {
      const consent = await this.prepareAds();
      if (!consent.canRequestAds) {
        this.note = "Ads are off until you answer the privacy choices.";
        return;
      }
      const earned = await this.ads.showRewarded();
      if (!earned) {
        this.note = "Ad closed early, so no Credits this time.";
        return;
      }
      const added = grantRewarded(this.host.state(), this.now());
      this.note = added > 0 ? `+${added} Credits for watching.` : "That's all the ad rewards for today.";
    } catch {
      this.note = "No ad available right now. Try again in a bit.";
    } finally {
      this.busy = "";
      this.host.changed();
    }
  }

  async privacyChoices(): Promise<void> {
    if (!this.ads || this.busy) return;
    this.busy = "privacy";
    this.host.changed();
    try {
      const consent = await this.ads.showPrivacyOptions();
      this.consent = consent;
      this.consentTask = Promise.resolve(consent);
    } catch {
      this.note = "Privacy choices couldn't open. Try again later.";
    } finally {
      this.busy = "";
      this.host.changed();
    }
  }

  /** Call when a wave ends (won or lost). Loads an interstitial early if one will be due. */
  waveFinished(): void {
    const state = this.host.state();
    noteWaveFinished(state.store, this.now());
    this.host.changed();
    if (!this.ads || state.store.adsRemoved || !this.consent?.canRequestAds) return;
    if (interstitialDue(state.store, { phase: "result", wave: state.wave }, this.now())) void this.ads.preloadInterstitial().catch(() => {});
  }

  interstitialDue(): boolean {
    if (!this.ads || !this.consent?.canRequestAds) return false;
    return interstitialDue(this.host.state().store, this.host.state(), this.now());
  }

  /**
   * Starts the next wave, after an interstitial when one is due. While the ad loads or shows, further
   * calls are ignored; afterwards `start` runs only if `stillValid()` (the screen hasn't changed).
   * Returns true when it took over the tap (ad pending or already running).
   */
  gateWaveStart(start: () => void, stillValid: () => boolean): boolean {
    if (this.adBeforeWave) return true;
    if (!this.interstitialDue()) return false;
    this.adBeforeWave = true;
    void this.beforeWave().finally(() => {
      this.adBeforeWave = false;
      if (stillValid()) start();
      else this.host.changed();
    });
    return true;
  }

  /** Shows an interstitial between waves when one is due; resolves when the next wave may start. */
  async beforeWave(): Promise<void> {
    if (!this.ads || !this.interstitialDue()) return;
    noteInterstitialShown(this.host.state().store, this.now());
    this.host.changed();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, this.options.beforeWaveTimeoutMs ?? MONETIZATION.interstitial.maxWaitMs);
    });
    try {
      await Promise.race([this.ads.showInterstitial(), limit]);
    } catch {
      // No fill or a load error: the wave just starts.
    } finally {
      clearTimeout(timer);
    }
  }

  private applyInfo(info: CustomerInfoLike | null): void {
    if (!info) return;
    const result = reconcile(this.host.state(), info);
    if (result.granted > 0) this.note = `+${result.granted.toLocaleString("en-US")} Credits from a purchase that just cleared.`;
    if (result.granted > 0 || result.adsChanged) this.host.changed();
  }

  private now(): number {
    return this.host.now?.() ?? Date.now();
  }
}

function failureNote(kind: StoreFailure, error: unknown, pack: boolean): string {
  switch (kind) {
    case "cancelled":
      return "Purchase cancelled.";
    case "pending":
      return pack
        ? "Purchase pending approval. Your Credits arrive as soon as it clears."
        : "Purchase pending approval. Ads go away as soon as it clears.";
    case "network":
      return "No connection to the store. Try again.";
    case "notAllowed":
      return "Purchases are turned off on this device.";
    case "unavailable":
      return "That item isn't available in the store yet.";
    default:
      console.warn("Purchase failed:", describe(error));
      return "Something went wrong with the store. Try again later.";
  }
}

function describe(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? "unknown error");
}
