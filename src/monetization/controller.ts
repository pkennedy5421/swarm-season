import type { AgeGroup } from "../age";
import { MONETIZATION, allProductIds, creditPack, formatUsd, proPlan, usdOf, type ProPlan } from "./config";
import {
  dropLatestQuote,
  grantRewarded,
  quoteList,
  quotePack,
  starterOffered,
  interstitialDue,
  noteInterstitialShown,
  noteWaveFinished,
  reconcile,
  rewardedLeft,
  type CustomerInfoLike,
  type LedgerHolder,
  type ReconcileResult,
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

/** A Pro package from RevenueCat's current offering. */
export interface ProOffer {
  packageId: string;
  productId: string;
  plan: ProPlan;
  priceString: string;
  price?: number;
  currencyCode?: string;
}

/** What the RevenueCat Paywall reported when it closed. */
export type PaywallOutcome = "purchased" | "restored" | "cancelled" | "notPresented" | "error";

/** RevenueCat, reduced to what the game uses. Purchases and restore reject with StoreError. */
export interface StoreBackend {
  start(onInfo: (info: CustomerInfoLike) => void): Promise<CustomerInfoLike | null>;
  products(ids: string[]): Promise<ProductLike[]>;
  purchase(productId: string): Promise<{ transaction: TxLike | null; customerInfo: CustomerInfoLike }>;
  restore(): Promise<CustomerInfoLike>;
  /** Current CustomerInfo (the SDK's cache while fresh). */
  refresh?(): Promise<CustomerInfoLike>;
  /** Pro packages in the current (default) offering, and whether a paywall is published for it. */
  proOffering?(): Promise<{ packages: ProOffer[]; paywall: boolean }>;
  purchasePackage?(packageId: string): Promise<{ customerInfo: CustomerInfoLike }>;
  /** RevenueCat Paywall for Pro, shown only while the entitlement isn't active (presentPaywallIfNeeded). */
  presentPaywall?(): Promise<PaywallOutcome>;
  /**
   * RevenueCat Customer Center: manage or cancel the subscription, restore, get help. Falls back to the
   * store's subscription page where Customer Center can't open; rejects when neither can.
   */
  customerCenter?(): Promise<void>;
  /** Links purchases to a signed-in player's account (RevenueCat `logIn`), so they restore on other devices. */
  logIn?(appUserId: string): Promise<CustomerInfoLike>;
  /** Back to an anonymous user after sign-out (RevenueCat `logOut`). Null when already anonymous. */
  logOut?(): Promise<CustomerInfoLike | null>;
}

export interface AdConsent {
  canRequestAds: boolean;
  privacyOptionsRequired: boolean;
}

/**
 * AdMob with UMP consent and App Tracking Transparency. Under 13, ads are child-directed and
 * non-personalized, and neither the consent form nor the tracking prompt is shown.
 */
export interface AdsBackend {
  /**
   * Consent form if needed, then the iOS tracking prompt, then SDK start with the age group's ad settings.
   * Safe to call more than once, including after the age group changes.
   */
  prepare(audience: AgeGroup): Promise<AdConsent>;
  showPrivacyOptions(audience: AgeGroup): Promise<AdConsent>;
  /** Resolves true only when the player earned the reward. */
  showRewarded(): Promise<boolean>;
  preloadInterstitial(): Promise<void>;
  /** Resolves once the ad is closed (or failed to show). */
  showInterstitial(): Promise<void>;
}

export type StoreSaveResult = "saved" | "blocked" | "failed";

export interface GameHost {
  state(): LedgerHolder & WaveInfo & StarterWindow & { phase: string; wave: number };
  /** Save and redraw after the ledger or Credits changed. */
  changed(): void;
  /** Current save status, checked before checkout and read after `changed()`. */
  saveStatus?(): StoreSaveResult;
  /** Redraw without saving, after a store status changes. */
  redraw?(): void;
  /** A short message for the player wherever they are, such as the daily Pro bonus arriving. */
  notify?(text: string): void;
  now?(): number;
}

export type Busy = "" | "restore" | "ad" | "privacy" | "paywall" | "center" | string;

/** Shortest gap between CustomerInfo refreshes made to look for a new day's Pro bonus. */
const PRO_CHECK_GAP_MS = 60_000;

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
  /** Shown while a delivered purchase hasn't been saved on this device. */
  saveRecovery = "";
  /** The player's age group. No consent prompt or ad request happens until it is known. */
  audience: AgeGroup | null = null;
  private started = false;
  /** Pro packages from the default offering, monthly first; empty until loaded or when none are set up. */
  proOffers: ProOffer[] = [];
  /** A paywall is published for the offering (offering metadata); otherwise the plan rows are the way to buy. */
  proPaywall = false;
  private lastProCheck = -Infinity;
  /** The Pro offering failed to load; the next Store open or resume tries again. */
  private proOffersFailed = false;
  private proOffersTask: Promise<void> | null = null;
  /** Whether ads were off at the last save, so a lapsed Pro can bring the ad consent flow back. */
  private adsWereOff: boolean | null = null;
  private consentTask: Promise<AdConsent> | null = null;
  private storeTask: Promise<void> | null = null;
  private checkout: { productId: string; consumed: boolean; deferred: CustomerInfoLike[] } | null = null;
  /** The signed-in player's ID for the store (null when signed out); undefined until the game says. */
  private user: string | null | undefined;
  /** The user the store is linked to; undefined until linked after the store starts. */
  private linkedUser: string | null | undefined;
  private storeStarted = false;
  private linking: Promise<void> | null = null;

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

  get pro(): boolean {
    return this.host.state().store.pro;
  }

  /** The RevenueCat Paywall can show: native builds (or the dev demo) and a published paywall. */
  get hasPaywall(): boolean {
    return Boolean(this.store?.presentPaywall) && this.proPaywall;
  }

  get hasCustomerCenter(): boolean {
    return Boolean(this.store?.customerCenter);
  }

  rewardedLeft(): number {
    return rewardedLeft(this.host.state().store, this.now());
  }

  async start(): Promise<void> {
    this.adsWereOff = this.adsRemoved;
    await this.startStore();
    this.started = true;
    // Players who bought Remove ads only see the consent prompts if they choose a rewarded ad.
    if (this.ads && !this.adsRemoved) void this.prepareAds();
  }

  /**
   * Sets or corrects the age group. Consent is asked again for the new group, and the ad SDK is
   * reconfigured before the next ad.
   */
  setAudience(audience: AgeGroup): void {
    if (audience === this.audience) return;
    this.audience = audience;
    this.consent = null;
    this.consentTask = null;
    this.host.redraw?.();
    if (this.started && this.ads && !this.adsRemoved) void this.prepareAds();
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
          this.storeStarted = true;
          this.applyInfo(info);
          await this.linkUser();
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

  /**
   * Links store purchases to the signed-in player (null after sign-out), so Remove ads, Pro and the purchase history
   * follow the account to other devices. Applied once the store has started.
   */
  setUser(userId: string | null): Promise<void> {
    this.user = userId;
    return this.linkUser();
  }

  /** The store isn't linked to the player the game says is signed in (or out) yet. */
  get linkPending(): boolean {
    return Boolean(this.store?.logIn && this.store.logOut && this.user !== undefined && this.user !== this.linkedUser);
  }

  /**
   * Waits for the store to use the intended account before a purchase or restore, retrying a failed link once.
   * False (with a note) when it still can't, so nothing is bought under another or an anonymous identity.
   */
  private async identityReady(): Promise<boolean> {
    if (!this.linkPending) return true;
    this.busy = "link";
    this.host.changed();
    try {
      await this.linkUser();
    } finally {
      this.busy = "";
    }
    if (!this.linkPending) return true;
    this.note = "The store isn't connected to your account yet. Check your connection and try again.";
    this.host.changed();
    return false;
  }

  private linkUser(): Promise<void> {
    if (!this.linking) {
      this.linking = this.runLink().finally(() => {
        this.linking = null;
      });
    }
    return this.linking;
  }

  private async runLink(): Promise<void> {
    // Loops when the player signs in or out again while a request runs.
    for (;;) {
      const store = this.store;
      const target = this.user;
      if (!store?.logIn || !store.logOut || !this.storeStarted || target === undefined || target === this.linkedUser) return;
      try {
        const info = target ? await store.logIn(target) : await store.logOut();
        this.linkedUser = target;
        this.applyInfo(info);
      } catch (error) {
        console.warn("Store account link failed:", describe(error));
        return;
      }
    }
  }

  /**
   * Store tab opened or app resumed: after an offline launch tries the store again; otherwise retries a
   * failed Pro offering and refreshes Pro's status.
   */
  retryStore(): void {
    if (this.storeState === "error") {
      void this.startStore();
      return;
    }
    // A failed account link (offline at sign-in) is retried here, before anything is bought.
    if (this.linkPending) void this.linkUser().then(() => this.host.changed());
    if (this.storeState === "ready" && this.proOffersFailed && !this.proOffersTask) {
      this.proOffersTask = this.loadProOffers().finally(() => {
        this.proOffersTask = null;
        this.host.changed();
      });
    }
    this.refreshPro();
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
    await this.loadProOffers();
    this.storeState = "ready";
    this.host.changed();
  }

  /** Pro packages from the default offering. A missing offering hides the plan rows but leaves packs working. */
  private async loadProOffers(): Promise<void> {
    if (!this.store?.proOffering) return;
    const order: ProPlan[] = ["monthly", "yearly", "lifetime"];
    try {
      const offering = await this.store.proOffering();
      this.proOffersFailed = false;
      this.proPaywall = offering.paywall;
      const offers = offering.packages.filter((offer) => order.includes(offer.plan));
      offers.sort((a, b) => order.indexOf(a.plan) - order.indexOf(b.plan));
      this.proOffers = offers;
      for (const offer of offers) {
        const usd = proPlan(offer.productId)?.usd;
        if (usd != null && offer.currencyCode === "USD" && offer.price != null && Math.abs(offer.price - usd) > 0.001) {
          this.priceMismatches.push(offer.productId);
          console.warn(`Store price for ${offer.productId} is ${offer.price} USD; config lists ${formatUsd(usd)}.`);
        }
      }
    } catch (error) {
      this.proOffersFailed = true;
      this.proOffers = [];
      this.proPaywall = false;
      console.warn("Pro offering unavailable:", describe(error));
    }
  }

  prepareAds(): Promise<AdConsent> {
    const audience = this.audience;
    if (!this.ads || !audience) return Promise.resolve({ canRequestAds: false, privacyOptionsRequired: false });
    if (!this.consentTask) {
      const task: Promise<AdConsent> = this.ads.prepare(audience).then(
        (consent) => {
          // The age group was corrected meanwhile: this answer is for the old one.
          if (this.consentTask !== task) return this.prepareAds();
          this.consent = consent;
          this.host.changed();
          return consent;
        },
        () => {
          if (this.consentTask !== task) return this.prepareAds();
          // Let the next request try again (for example after a network error).
          this.consentTask = null;
          return { canRequestAds: false, privacyOptionsRequired: false };
        },
      );
      this.consentTask = task;
    }
    return this.consentTask;
  }

  /** Whether the Starter Bundle shows in the Store now. */
  starterOffered(): boolean {
    return starterOffered(this.host.state(), this.now());
  }

  async buy(productId: string): Promise<void> {
    if (!this.store || this.busy) return;
    if (this.linkPending && !(await this.identityReady())) return;
    const holder = this.host.state();
    const pack = creditPack(productId);
    const starter = productId === MONETIZATION.products.starterBundle.productId;
    if (starter && holder.store.starterBought) return;
    const status = this.host.saveStatus?.() ?? "saved";
    if (status !== "saved") {
      this.confirming = "";
      this.note = unavailableSaveNote(status);
      this.host.changed();
      return;
    }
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
    const saved = this.host.saveStatus?.() ?? "saved";
    if (saved !== "saved") {
      if (pack) dropLatestQuote(holder, productId);
      this.busy = "";
      this.note = unavailableSaveNote(saved);
      this.host.changed();
      return;
    }
    // The update listener may grant this purchase before the purchase call returns, so count both.
    const boughtBefore = holder.store.boughtCredits;
    const checkout = { productId, consumed: false, deferred: [] as CustomerInfoLike[] };
    this.checkout = checkout;
    let delivered = false;
    try {
      const result = await this.store.purchase(productId);
      delivered = true;
      const current = this.host.state();
      const info = mergeDeferred(result.customerInfo, checkout.deferred);
      reconcile(
        current,
        info,
        pack && !checkout.consumed
          ? {
              productId,
              onGranted: () => {
                checkout.consumed = true;
              },
            }
          : undefined,
      );
      const added = current.store.boughtCredits - boughtBefore;
      if (pack) {
        this.note = added > 0 ? `+${added.toLocaleString("en-US")} Credits added. Thank you!` : "That purchase was already credited.";
      } else if (starter) {
        const bundle = MONETIZATION.products.starterBundle;
        this.note =
          added > 0
            ? `Starter Bundle added: +${bundle.credits.toLocaleString("en-US")} Credits, ${bundle.bugBombs} Bug Bombs, ${bundle.patchKits} Patch Kits and Dot's garden gnome. Thank you!`
            : "That purchase was already credited.";
      } else {
        this.note = current.store.adsRemoved ? "Ads removed. Thank you for supporting Swarm Seasons!" : "Purchase went through, but Remove ads isn't active yet. Try Restore purchases.";
      }
    } catch (error) {
      const kind = error instanceof StoreError ? error.kind : "error";
      // These end the checkout without a charge. Pending, network and unknown errors may still clear later.
      if (pack && !checkout.consumed && (kind === "cancelled" || kind === "notAllowed" || kind === "unavailable" || kind === "owned")) {
        dropLatestQuote(this.host.state(), productId);
      }
      this.checkout = null;
      for (const info of checkout.deferred) {
        const result = reconcile(this.host.state(), info);
        if (result.granted > 0) delivered = true;
      }
      if (kind === "owned") {
        this.busy = "";
        await this.restore();
        return;
      }
      this.note = failureNote(kind, error, pack || starter ? "credits" : "ads");
    } finally {
      this.checkout = null;
      if (this.busy === productId) this.busy = "";
      this.saveChanges(delivered);
    }
  }

  /** Saves the game; after a purchase, retries a failed write and reports anything still unsaved. */
  private saveChanges(purchase: boolean): void {
    this.syncAds();
    this.host.changed();
    let result = this.host.saveStatus?.() ?? "saved";
    if ((purchase || this.saveRecovery) && result === "failed") {
      this.host.changed();
      result = this.host.saveStatus?.() ?? "saved";
    }
    const before = this.saveRecovery;
    if (purchase && result !== "saved") {
      this.saveRecovery =
        result === "blocked"
          ? "Your purchase arrived, but saving is off in this tab. Open the tab that saves your game and use Restore purchases."
          : "Your purchase arrived, but this device couldn't save it. Keep the game open; saving will be retried automatically.";
    } else if (result === "saved") {
      this.saveRecovery = "";
    }
    if (before !== this.saveRecovery) this.host.redraw?.();
  }

  /** When the last ad-free entitlement ends (Pro lapsed), ads need consent and the SDK again. */
  private syncAds(): void {
    const off = this.adsRemoved;
    if (this.adsWereOff && !off && this.ads) void this.prepareAds();
    this.adsWereOff = off;
  }

  /** Called after every save, including autosaves, so a recovered purchase clears its warning. */
  noteSave(result: StoreSaveResult): boolean {
    if (result === "saved" && this.saveRecovery) {
      this.saveRecovery = "";
      return true;
    }
    return false;
  }

  /** Drops a half-finished confirm when the player does something else. */
  cancelConfirm(): void {
    if (!this.confirming) return;
    this.confirming = "";
    this.note = "";
  }

  async restore(): Promise<void> {
    if (!this.store || this.busy) return;
    if (this.linkPending && !(await this.identityReady())) return;
    this.confirming = "";
    this.busy = "restore";
    this.note = "";
    this.host.changed();
    let delivered = false;
    try {
      const info = await this.store.restore();
      const result = reconcile(this.host.state(), info);
      delivered = changedByReconcile(result);
      const ledger = this.host.state().store;
      const parts: string[] = [];
      if (result.pro) parts.push("Swarm Seasons Pro is active");
      if (ledger.removeAdsOwned) parts.push("Remove ads is active");
      if (ledger.cosmetics.includes(MONETIZATION.products.starterBundle.cosmetic)) parts.push("Dot's garden gnome");
      if (result.granted > 0) parts.push(`+${result.granted.toLocaleString("en-US")} Credits from an unfinished purchase`);
      if (result.proBonus > 0) parts.push(`+${result.proBonus.toLocaleString("en-US")} Credits Pro bonus for today`);
      this.note = parts.length ? `Restored: ${parts.join(", ")}.` : "Nothing to restore for this store account. Credit packs are used up once added.";
    } catch (error) {
      const kind = error instanceof StoreError ? error.kind : "error";
      this.note = kind === "network" ? "No connection to the store. Try again." : "Restore didn't work this time. Try again later.";
      if (kind !== "network") console.warn("Restore failed:", describe(error));
    } finally {
      this.busy = "";
      this.saveChanges(delivered);
    }
  }

  /** Buys a Pro package from the default offering. */
  async buyPro(packageId: string): Promise<void> {
    if (!this.store?.purchasePackage || this.busy || this.pro) return;
    if (!this.proOffers.some((offer) => offer.packageId === packageId)) return;
    if (!this.readyToSave()) return;
    if (this.linkPending && !(await this.identityReady())) return;
    this.confirming = "";
    const busy = `pro:${packageId}`;
    this.busy = busy;
    this.note = "";
    this.host.changed();
    let delivered = false;
    // The listener may grant today's bonus before the purchase call returns; the note counts both.
    const bonusBefore = this.host.state().store.proCredits;
    try {
      const { customerInfo } = await this.store.purchasePackage(packageId);
      delivered = true;
      const result = reconcile(this.host.state(), customerInfo);
      const bonus = this.host.state().store.proCredits - bonusBefore;
      this.note = result.pro ? proWelcome(bonus) : "Purchase went through, but Pro isn't active yet. Try Restore purchases.";
    } catch (error) {
      const kind = error instanceof StoreError ? error.kind : "error";
      if (kind === "owned") {
        this.busy = "";
        await this.restore();
        return;
      }
      this.note = failureNote(kind, error, "pro");
    } finally {
      if (this.busy === busy) this.busy = "";
      this.saveChanges(delivered);
    }
  }

  /** Opens the RevenueCat Paywall unless Pro is already active (presentPaywallIfNeeded). */
  async showPaywall(): Promise<void> {
    if (!this.hasPaywall || this.busy) return;
    if (!this.readyToSave()) return;
    if (this.linkPending && !(await this.identityReady())) return;
    this.confirming = "";
    this.busy = "paywall";
    this.note = "";
    this.host.changed();
    let delivered = false;
    const bonusBefore = this.host.state().store.proCredits;
    try {
      const outcome = await this.store!.presentPaywall!();
      // The listener usually reports the change first; a fresh read covers the case where it hasn't yet.
      const result = reconcile(this.host.state(), await this.freshInfo());
      delivered = changedByReconcile(result);
      const pro = this.pro;
      switch (outcome) {
        case "purchased":
          this.note = pro ? proWelcome(this.host.state().store.proCredits - bonusBefore) : "Purchase received. Pro turns on as soon as the store confirms it.";
          break;
        case "restored":
          this.note = pro ? "Restored: Swarm Seasons Pro is active." : "No Pro purchase found for this store account.";
          break;
        case "notPresented":
          this.note = "Swarm Seasons Pro is already active.";
          break;
        case "error":
          this.note = this.proOffers.length ? "The Pro offer couldn't open. Pick a plan below instead." : "The Pro offer couldn't open. Try again later.";
          break;
        default:
          this.note = "";
      }
    } catch (error) {
      this.note = "The Pro offer couldn't open. Try again later.";
      console.warn("Paywall failed:", describe(error));
    } finally {
      if (this.busy === "paywall") this.busy = "";
      this.saveChanges(delivered);
    }
  }

  /** Opens RevenueCat's Customer Center, where subscribers manage, cancel or restore Pro. */
  async manageSubscription(): Promise<void> {
    if (!this.store?.customerCenter || this.busy) return;
    this.confirming = "";
    this.busy = "center";
    this.note = "";
    this.host.changed();
    let delivered = false;
    const wasPro = this.pro;
    try {
      await this.store.customerCenter();
      // The listener may have applied the change already, so compare with Pro before the Center opened.
      const result = reconcile(this.host.state(), await this.freshInfo());
      delivered = changedByReconcile(result);
      if (this.pro !== wasPro) this.note = this.pro ? "Swarm Seasons Pro is active." : "Swarm Seasons Pro has ended. Thanks for your support!";
      else if (result.proBonus > 0) this.note = proBonusNote(result.proBonus);
    } catch (error) {
      this.note = "Subscription settings couldn't open. Manage Pro in your App Store or Google Play account, or use Restore purchases.";
      console.warn("Customer Center failed:", describe(error));
    } finally {
      if (this.busy === "center") this.busy = "";
      this.saveChanges(delivered);
    }
  }

  /**
   * While Pro is active, asks RevenueCat for fresh CustomerInfo (Store tab opened, app resumed, wave
   * finished), at most once a minute: a lapse, cancellation or renewal shows up, and on a new day the
   * bonus arrives. RevenueCat's clock decides the day, so extra refreshes never pay twice.
   */
  refreshPro(): void {
    if (!this.store?.refresh || this.busy || this.storeState !== "ready") return;
    const now = this.now();
    if (!this.host.state().store.pro || now - this.lastProCheck < PRO_CHECK_GAP_MS) return;
    this.lastProCheck = now;
    this.store.refresh().then(
      (info) => this.applyInfo(info),
      (error) => console.warn("Pro check failed:", describe(error)),
    );
  }

  private async freshInfo(): Promise<CustomerInfoLike | null> {
    if (!this.store?.refresh) return null;
    try {
      return await this.store.refresh();
    } catch {
      return null;
    }
  }

  /** Purchases need a working save first; otherwise explains why and returns false. */
  private readyToSave(): boolean {
    const status = this.host.saveStatus?.() ?? "saved";
    if (status === "saved") return true;
    this.confirming = "";
    this.note = unavailableSaveNote(status);
    this.host.changed();
    return false;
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
    if (!this.ads || !this.audience || this.busy) return;
    this.busy = "privacy";
    this.host.changed();
    try {
      const consent = await this.ads.showPrivacyOptions(this.audience);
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
    noteWaveFinished(state.store, this.now(), state);
    this.host.changed();
    this.refreshPro();
    if (!this.ads || state.store.adsRemoved || !this.consent?.canRequestAds) return;
    if (this.consentTask && !this.consent) return;
    if (interstitialDue(state.store, { phase: "result", wave: state.wave, mode: state.mode }, this.now())) {
      void this.ads.preloadInterstitial().catch(() => {});
    }
  }

  interstitialDue(): boolean {
    // No age answer yet: consent and ads have not started.
    if (!this.ads || !this.audience || !this.consent?.canRequestAds) return false;
    // Consent is still on screen: don't cover it with an ad.
    if (!this.consent) return false;
    const state = this.host.state();
    return interstitialDue(state.store, { phase: state.phase, wave: state.wave, mode: state.mode }, this.now());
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
    noteInterstitialShown(this.host.state().store, this.now(), this.host.state());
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
    const current = this.host.state();
    const checkout = this.checkout;
    if (checkout && creditPack(checkout.productId)) {
      const incoming = (info.nonSubscriptionTransactions ?? []).some(
        (tx) => tx.productIdentifier === checkout.productId && !current.store.grantedTx.includes(tx.transactionIdentifier),
      );
      // With an earlier unresolved purchase, wait for this checkout's result to tell which quote each transaction uses.
      if ((incoming && !checkout.consumed && quoteList(current.store, checkout.productId).length > 1) || checkout.deferred.length > 0) {
        checkout.deferred.push(info);
        return;
      }
    }
    const before = new Set(current.store.grantedTx);
    const result = reconcile(current, info);
    if (checkout && creditPack(checkout.productId)) {
      const grantedNow = (info.nonSubscriptionTransactions ?? []).some(
        (tx) => tx.productIdentifier === checkout.productId && !before.has(tx.transactionIdentifier) && current.store.grantedTx.includes(tx.transactionIdentifier),
      );
      if (grantedNow) checkout.consumed = true;
    }
    if (result.granted > 0) this.note = `+${result.granted.toLocaleString("en-US")} Credits from a purchase that just cleared.`;
    if (result.proBonus > 0) {
      const note = proBonusNote(result.proBonus);
      if (!result.granted) this.note = note;
      this.host.notify?.(note);
    }
    if (changedByReconcile(result)) this.saveChanges(true);
  }

  private now(): number {
    return this.host.now?.() ?? Date.now();
  }
}

export function unavailableSaveNote(status: StoreSaveResult): string {
  return status === "blocked"
    ? "Purchases are unavailable because saving is off in this tab. Restore purchases is still available."
    : "Purchases are unavailable because the game couldn't save. Free up storage or try again once saving works. Restore purchases is still available.";
}

/** Combines the purchase response with listener updates held during checkout. */
function mergeDeferred(info: CustomerInfoLike, deferred: CustomerInfoLike[]): CustomerInfoLike {
  if (deferred.length === 0) return info;
  const transactions = [...(info?.nonSubscriptionTransactions ?? [])];
  const ids = new Set(transactions.map((tx) => tx.transactionIdentifier));
  for (const update of deferred) {
    for (const tx of update.nonSubscriptionTransactions ?? []) {
      if (!ids.has(tx.transactionIdentifier)) {
        ids.add(tx.transactionIdentifier);
        transactions.push(tx);
      }
    }
  }
  const base = info ?? deferred[deferred.length - 1];
  // Entitlements a listener update saw stay, with the purchase response's details winning.
  const active = Object.assign({}, ...deferred.map((update) => update.entitlements?.active ?? {}), base.entitlements?.active ?? {});
  return { ...base, entitlements: { active }, nonSubscriptionTransactions: transactions };
}

function changedByReconcile(result: ReconcileResult): boolean {
  return result.granted > 0 || result.adsChanged || result.proUpdated || result.proBonus > 0;
}

function proBonusNote(credits: number): string {
  return `+${credits.toLocaleString("en-US")} Credits: today's Swarm Seasons Pro bonus.`;
}

function proWelcome(bonus: number): string {
  return bonus > 0
    ? `Welcome to Swarm Seasons Pro! Ads are off, and today's bonus added +${bonus.toLocaleString("en-US")} Credits.`
    : "Welcome to Swarm Seasons Pro! Ads are off, and a Credit bonus arrives every day.";
}

function failureNote(kind: StoreFailure, error: unknown, what: "credits" | "ads" | "pro"): string {
  switch (kind) {
    case "cancelled":
      return "Purchase cancelled.";
    case "pending":
      if (what === "pro") return "Purchase pending approval. Pro turns on as soon as it clears.";
      return what === "credits"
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
