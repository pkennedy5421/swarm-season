import { MONETIZATION, proPlan, revenueCatKey, type NativePlatform, type ProPlan } from "./config";
import { consentRequestFlags, sdkTargetingFlags } from "./adTargeting";
import {
  StoreError,
  type AdConsent,
  type AdsBackend,
  type PaywallOutcome,
  type ProductLike,
  type ProOffer,
  type StoreBackend,
  type StoreFailure,
} from "./controller";
import type { AgeGroup } from "../age";
import type { CustomerInfoLike } from "./ledger";

// The plugins load with dynamic imports so the web build never runs their code.

type RevenueCat = typeof import("@revenuecat/purchases-capacitor");
type RevenueCatUI = typeof import("@revenuecat/purchases-capacitor-ui");
type RcPackage = import("@revenuecat/purchases-capacitor").PurchasesPackage;
type AdMobModule = typeof import("@capacitor-community/admob");

const PLAN_BY_PACKAGE: Record<string, ProPlan> = { MONTHLY: "monthly", ANNUAL: "yearly", LIFETIME: "lifetime" };

export function revenueCatBackend(platform: NativePlatform): StoreBackend {
  const apiKey = revenueCatKey(platform);
  let rc: RevenueCat | null = null;
  let setup: Promise<RevenueCat> | null = null;
  let listening = false;
  const products = new Map<string, import("@revenuecat/purchases-capacitor").PurchasesStoreProduct>();
  const packages = new Map<string, RcPackage>();

  /** Configures RevenueCat once per app run; every call shares that one setup. */
  function sdk(): Promise<RevenueCat> {
    if (!setup) {
      setup = (async () => {
        if (!apiKey || apiKey.includes("REPLACE") || apiKey.trim() === "") throw new StoreError("unavailable", "store keys aren't set up yet");
        const module = await import("@revenuecat/purchases-capacitor");
        const { isConfigured } = await module.Purchases.isConfigured();
        if (!isConfigured) {
          if (MONETIZATION.revenueCat.useTestStore) await module.Purchases.setLogLevel({ level: module.LOG_LEVEL.DEBUG });
          await module.Purchases.configure({ apiKey });
        }
        rc = module;
        return module;
      })();
      // A failed setup (offline plugin load) may be retried later.
      setup.catch(() => {
        setup = null;
      });
    }
    return setup;
  }

  async function ui(): Promise<RevenueCatUI> {
    await sdk();
    return import("@revenuecat/purchases-capacitor-ui");
  }

  async function fetchProducts(ids: string[]): Promise<void> {
    const { Purchases, PRODUCT_CATEGORY } = await sdk();
    const { products: found } = await Purchases.getProducts({ productIdentifiers: ids, type: PRODUCT_CATEGORY.NON_SUBSCRIPTION });
    for (const product of found) products.set(product.identifier, product);
  }

  return {
    async start(onInfo) {
      const { Purchases } = await sdk();
      // start() runs again after an offline launch; one listener is enough.
      if (!listening) {
        await Purchases.addCustomerInfoUpdateListener((info) => onInfo(info as CustomerInfoLike));
        listening = true;
      }
      const { customerInfo } = await Purchases.getCustomerInfo();
      return customerInfo as CustomerInfoLike;
    },
    async products(ids): Promise<ProductLike[]> {
      await fetchProducts(ids);
      return [...products.values()].map((product) => ({
        identifier: product.identifier,
        priceString: product.priceString,
        price: product.price,
        currencyCode: product.currencyCode,
      }));
    },
    async purchase(productId) {
      const { Purchases } = await sdk();
      if (!products.has(productId)) await fetchProducts([productId]).catch(() => {});
      const product = products.get(productId);
      if (!product) throw new StoreError("unavailable");
      try {
        const result = await Purchases.purchaseStoreProduct({ product });
        return { transaction: result.transaction ?? null, customerInfo: result.customerInfo as CustomerInfoLike };
      } catch (error) {
        throw toStoreError(rc!, error);
      }
    },
    async restore() {
      const { Purchases } = await sdk();
      try {
        const { customerInfo } = await Purchases.restorePurchases();
        return customerInfo as CustomerInfoLike;
      } catch (error) {
        throw toStoreError(rc!, error);
      }
    },
    async refresh() {
      const { Purchases } = await sdk();
      const { customerInfo } = await Purchases.getCustomerInfo();
      return customerInfo as CustomerInfoLike;
    },
    async proOffering() {
      const { Purchases } = await sdk();
      const offerings = await Purchases.getOfferings();
      const offering = offerings.current ?? offerings.all.default ?? null;
      packages.clear();
      const offers: ProOffer[] = [];
      for (const pkg of offering?.availablePackages ?? []) {
        const plan = PLAN_BY_PACKAGE[pkg.packageType] ?? proPlan(pkg.product.identifier)?.plan;
        if (!plan) continue;
        packages.set(pkg.identifier, pkg);
        offers.push({
          packageId: pkg.identifier,
          productId: pkg.product.identifier,
          plan,
          priceString: pkg.product.priceString,
          price: pkg.product.price,
          currencyCode: pkg.product.currencyCode,
        });
      }
      return { packages: offers, paywall: offering?.metadata?.[MONETIZATION.revenueCat.paywallMetadataKey] === true };
    },
    async purchasePackage(packageId) {
      const { Purchases } = await sdk();
      const aPackage = packages.get(packageId);
      if (!aPackage) throw new StoreError("unavailable");
      try {
        const { customerInfo } = await Purchases.purchasePackage({ aPackage });
        return { customerInfo: customerInfo as CustomerInfoLike };
      } catch (error) {
        throw toStoreError(rc!, error);
      }
    },
    async presentPaywall(): Promise<PaywallOutcome> {
      const { RevenueCatUI, PAYWALL_RESULT } = await ui();
      const { result } = await RevenueCatUI.presentPaywallIfNeeded({
        requiredEntitlementIdentifier: MONETIZATION.revenueCat.proEntitlement,
        displayCloseButton: true,
      });
      switch (result) {
        case PAYWALL_RESULT.PURCHASED:
          return "purchased";
        case PAYWALL_RESULT.RESTORED:
          return "restored";
        case PAYWALL_RESULT.NOT_PRESENTED:
          return "notPresented";
        case PAYWALL_RESULT.ERROR:
          return "error";
        default:
          return "cancelled";
      }
    },
    async customerCenter() {
      const { RevenueCatUI } = await ui();
      try {
        await RevenueCatUI.presentCustomerCenter();
      } catch (error) {
        // Customer Center needs a RevenueCat Pro or Enterprise plan; the store's own page still manages
        // and cancels the subscription. Lifetime has no such page.
        const { Purchases } = await sdk();
        const { customerInfo } = await Purchases.getCustomerInfo();
        if (!customerInfo.managementURL) throw error;
        window.open(customerInfo.managementURL, "_blank");
      }
    },
    async logIn(appUserID) {
      const { Purchases } = await sdk();
      const { customerInfo } = await Purchases.logIn({ appUserID });
      return customerInfo as CustomerInfoLike;
    },
    async logOut() {
      const { Purchases } = await sdk();
      // logOut rejects for an anonymous user.
      if ((await Purchases.isAnonymous()).isAnonymous) return null;
      const { customerInfo } = await Purchases.logOut();
      return customerInfo as CustomerInfoLike;
    },
  };
}

function toStoreError(rc: RevenueCat, error: unknown): StoreError {
  const err = error as { code?: string; message?: string; userCancelled?: boolean | null };
  const codes = rc.PURCHASES_ERROR_CODE;
  let kind: StoreFailure = "error";
  if (err?.userCancelled || err?.code === codes.PURCHASE_CANCELLED_ERROR) kind = "cancelled";
  else if (err?.code === codes.PAYMENT_PENDING_ERROR) kind = "pending";
  else if (err?.code === codes.PRODUCT_ALREADY_PURCHASED_ERROR) kind = "owned";
  else if (err?.code === codes.NETWORK_ERROR || err?.code === codes.OFFLINE_CONNECTION_ERROR) kind = "network";
  else if (err?.code === codes.PURCHASE_NOT_ALLOWED_ERROR) kind = "notAllowed";
  else if (err?.code === codes.PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR) kind = "unavailable";
  return new StoreError(kind, err?.message || kind);
}

const INTERSTITIAL_TIMEOUT_MS = 120_000;
const AD_LOAD_TIMEOUT_MS = 10_000;
/** AdMob ads expire an hour after loading. */
const PRELOAD_LIFE_MS = 55 * 60 * 1000;

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timed out")), ms);
    task.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function admobBackend(platform: NativePlatform): AdsBackend {
  const ids = MONETIZATION.admob;
  /** The age group the SDK was last started with; initialize() applies the request configuration again. */
  let configured: AgeGroup | null = null;
  let child = false;
  let interstitialLoadedAt = 0;
  const interstitialFresh = () => interstitialLoadedAt > 0 && Date.now() - interstitialLoadedAt < PRELOAD_LIFE_MS;

  const load = (): Promise<AdMobModule> => import("@capacitor-community/admob");

  function consentRequest(audience: AgeGroup) {
    // Tagged as under the age of consent, Google's consent form isn't shown.
    return { testDeviceIdentifiers: [...ids.testDevices], ...consentRequestFlags(audience) };
  }

  function toConsent(info: { canRequestAds: boolean; privacyOptionsRequirementStatus?: string }, audience: AgeGroup): AdConsent {
    return {
      canRequestAds: info.canRequestAds,
      privacyOptionsRequired: audience !== "under13" && info.privacyOptionsRequirementStatus === "REQUIRED",
    };
  }

  async function startSdk(admob: AdMobModule, consent: AdConsent, audience: AgeGroup): Promise<void> {
    if (configured === audience || !consent.canRequestAds) return;
    const targeting = sdkTargetingFlags(audience);
    await admob.AdMob.initialize({
      initializeForTesting: ids.testing,
      testingDevices: [...ids.testDevices],
      tagForChildDirectedTreatment: targeting.tagForChildDirectedTreatment,
      tagForUnderAgeOfConsent: targeting.tagForUnderAgeOfConsent,
      maxAdContentRating: targeting.childDirected ? admob.MaxAdContentRating.General : admob.MaxAdContentRating.ParentalGuidance,
    });
    configured = audience;
    child = targeting.childDirected;
    // A preloaded ad was requested with the old settings.
    interstitialLoadedAt = 0;
  }

  return {
    async prepare(audience) {
      const admob = await load();
      const { AdMob, AdmobConsentStatus } = admob;
      const under13 = audience === "under13";
      let info = await AdMob.requestConsentInfo(consentRequest(audience));
      if (!under13 && info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) info = await AdMob.showConsentForm();
      // Apple's prompt comes after Google's consent message, which can explain why it's asked,
      // and only when ads may be requested at all. Players under 13 are never asked.
      if (!under13 && platform === "ios" && info.canRequestAds) {
        const tracking = await AdMob.trackingAuthorizationStatus();
        if (tracking.status === "notDetermined") await AdMob.requestTrackingAuthorization();
      }
      const consent = toConsent(info, audience);
      await startSdk(admob, consent, audience);
      return consent;
    },
    async showPrivacyOptions(audience) {
      const admob = await load();
      if (audience !== "under13") await admob.AdMob.showPrivacyOptionsForm();
      const consent = toConsent(await admob.AdMob.requestConsentInfo(consentRequest(audience)), audience);
      await startSdk(admob, consent, audience);
      return consent;
    },
    async showRewarded() {
      const { AdMob } = await load();
      await withTimeout(AdMob.prepareRewardVideoAd({ adId: ids.rewardedUnit[platform], isTesting: ids.testing, npa: child }), AD_LOAD_TIMEOUT_MS);
      try {
        await AdMob.showRewardVideoAd();
        return true;
      } catch (error) {
        if ((error as { code?: string })?.code === "REWARDED_AD_CANCELLED") return false;
        throw error;
      }
    },
    async preloadInterstitial() {
      if (interstitialFresh()) return;
      const { AdMob } = await load();
      await withTimeout(AdMob.prepareInterstitial({ adId: ids.interstitialUnit[platform], isTesting: ids.testing, npa: child }), AD_LOAD_TIMEOUT_MS);
      interstitialLoadedAt = Date.now();
    },
    async showInterstitial() {
      const { AdMob, InterstitialAdPluginEvents } = await load();
      if (!interstitialFresh()) {
        await withTimeout(AdMob.prepareInterstitial({ adId: ids.interstitialUnit[platform], isTesting: ids.testing, npa: child }), AD_LOAD_TIMEOUT_MS);
      }
      interstitialLoadedAt = 0;
      // showInterstitial resolves when the ad appears; the next wave waits until it is closed.
      await new Promise<void>((resolve) => {
        const handles: Promise<{ remove: () => Promise<void> }>[] = [];
        const timer = window.setTimeout(done, INTERSTITIAL_TIMEOUT_MS);
        function done(): void {
          window.clearTimeout(timer);
          for (const handle of handles) void handle.then((h) => h.remove());
          resolve();
        }
        handles.push(AdMob.addListener(InterstitialAdPluginEvents.Dismissed, done));
        handles.push(AdMob.addListener(InterstitialAdPluginEvents.FailedToShow, done));
        AdMob.showInterstitial().catch(done);
      });
    },
  };
}
