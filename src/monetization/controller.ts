import { allProductIds, creditPack } from "./config";
import {
  grantRewarded,
  grantTransaction,
  interstitialDue,
  noteInterstitialShown,
  noteWaveFinished,
  reconcile,
  rewardedLeft,
  type CustomerInfoLike,
  type LedgerHolder,
  type TxLike,
} from "./ledger";

export interface ProductLike {
  identifier: string;
  priceString: string;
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
  state(): LedgerHolder & { phase: string; wave: number };
  /** Save and redraw after the ledger or Credits changed. */
  changed(): void;
  now?(): number;
}

export type Busy = "" | "restore" | "ad" | "privacy" | string;

export class Monetization {
  prices: Record<string, string> = {};
  storeState: "off" | "loading" | "ready" | "error" = "off";
  busy: Busy = "";
  note = "";
  consent: AdConsent | null = null;
  private consentTask: Promise<AdConsent> | null = null;

  constructor(
    private readonly host: GameHost,
    private readonly store: StoreBackend | null,
    private readonly ads: AdsBackend | null,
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
    if (this.store) {
      this.storeState = "loading";
      try {
        const info = await this.store.start((update) => this.applyInfo(update));
        this.applyInfo(info);
        await this.loadPrices();
      } catch (error) {
        this.storeState = "error";
        this.note = `Store unavailable: ${describe(error)}`;
        this.host.changed();
      }
    }
    // Players who bought Remove ads only see the consent prompts if they choose a rewarded ad.
    if (this.ads && !this.adsRemoved) void this.prepareAds();
  }

  async loadPrices(): Promise<void> {
    if (!this.store) return;
    const products = await this.store.products(allProductIds());
    for (const product of products) this.prices[product.identifier] = product.priceString;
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

  async buy(productId: string): Promise<void> {
    if (!this.store || this.busy) return;
    this.busy = productId;
    this.note = "";
    this.host.changed();
    const holder = this.host.state();
    const pack = creditPack(productId);
    try {
      const result = await this.store.purchase(productId);
      const direct = grantTransaction(holder, result.transaction);
      const later = reconcile(holder, result.customerInfo).granted;
      const added = direct + later;
      if (pack) {
        this.note = added > 0 ? `+${added.toLocaleString("en-US")} Credits added. Thank you!` : "That purchase was already credited.";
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
      this.note = failureNote(kind, error, Boolean(pack));
    } finally {
      if (this.busy === productId) this.busy = "";
      this.host.changed();
    }
  }

  async restore(): Promise<void> {
    if (!this.store || this.busy) return;
    this.busy = "restore";
    this.note = "";
    this.host.changed();
    try {
      const info = await this.store.restore();
      const result = reconcile(this.host.state(), info);
      const parts: string[] = [];
      if (result.adsRemoved) parts.push("Remove ads is active");
      if (result.granted > 0) parts.push(`+${result.granted.toLocaleString("en-US")} Credits from an unfinished purchase`);
      this.note = parts.length ? `Restored: ${parts.join(", ")}.` : "Nothing to restore for this store account. Credit packs are used up once added.";
    } catch (error) {
      const kind = error instanceof StoreError ? error.kind : "error";
      this.note = kind === "network" ? "No connection to the store. Try again." : `Restore failed: ${describe(error)}`;
    } finally {
      this.busy = "";
      this.host.changed();
    }
  }

  async watchRewarded(): Promise<void> {
    if (!this.ads || this.busy) return;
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
      this.consent = await this.ads.showPrivacyOptions();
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
    noteWaveFinished(state.store);
    this.host.changed();
    if (!this.ads || state.store.adsRemoved || !this.consent?.canRequestAds) return;
    if (interstitialDue(state.store, { phase: "result", wave: state.wave }, this.now())) void this.ads.preloadInterstitial().catch(() => {});
  }

  interstitialDue(): boolean {
    if (!this.ads || !this.consent?.canRequestAds) return false;
    return interstitialDue(this.host.state().store, this.host.state(), this.now());
  }

  /** Shows an interstitial between waves when one is due; resolves when the next wave may start. */
  async beforeWave(): Promise<void> {
    if (!this.ads || !this.interstitialDue()) return;
    noteInterstitialShown(this.host.state().store, this.now());
    this.host.changed();
    try {
      await this.ads.showInterstitial();
    } catch {
      // No fill or a load error: the wave just starts.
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
      return `The store had a problem: ${describe(error)}`;
  }
}

function describe(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error ?? "unknown error");
}
