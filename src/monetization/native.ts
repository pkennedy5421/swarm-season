import { MONETIZATION, type NativePlatform } from "./config";
import { StoreError, type AdConsent, type AdsBackend, type ProductLike, type StoreBackend, type StoreFailure } from "./controller";
import type { CustomerInfoLike } from "./ledger";

// The plugins load with dynamic imports so the web build never runs their code.

type RevenueCat = typeof import("@revenuecat/purchases-capacitor");
type AdMobModule = typeof import("@capacitor-community/admob");

export function revenueCatBackend(platform: NativePlatform): StoreBackend {
  const apiKey = platform === "ios" ? MONETIZATION.revenueCat.iosApiKey : MONETIZATION.revenueCat.androidApiKey;
  let rc: RevenueCat | null = null;
  const products = new Map<string, import("@revenuecat/purchases-capacitor").PurchasesStoreProduct>();

  async function sdk(): Promise<RevenueCat> {
    if (rc) return rc;
    if (apiKey.includes("REPLACE")) throw new StoreError("unavailable", "store keys aren't set up yet");
    const module = await import("@revenuecat/purchases-capacitor");
    await module.Purchases.configure({ apiKey });
    rc = module;
    return module;
  }

  async function fetchProducts(ids: string[]): Promise<void> {
    const { Purchases, PRODUCT_CATEGORY } = await sdk();
    const { products: found } = await Purchases.getProducts({ productIdentifiers: ids, type: PRODUCT_CATEGORY.NON_SUBSCRIPTION });
    for (const product of found) products.set(product.identifier, product);
  }

  return {
    async start(onInfo) {
      const { Purchases } = await sdk();
      await Purchases.addCustomerInfoUpdateListener((info) => onInfo(info as CustomerInfoLike));
      const { customerInfo } = await Purchases.getCustomerInfo();
      return customerInfo as CustomerInfoLike;
    },
    async products(ids): Promise<ProductLike[]> {
      await fetchProducts(ids);
      return [...products.values()].map((product) => ({ identifier: product.identifier, priceString: product.priceString }));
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

export function admobBackend(platform: NativePlatform): AdsBackend {
  const ids = MONETIZATION.admob;
  let started = false;
  let interstitialLoaded = false;

  const load = (): Promise<AdMobModule> => import("@capacitor-community/admob");

  function toConsent(info: { canRequestAds: boolean; privacyOptionsRequirementStatus?: string }): AdConsent {
    return { canRequestAds: info.canRequestAds, privacyOptionsRequired: info.privacyOptionsRequirementStatus === "REQUIRED" };
  }

  async function startSdk(admob: AdMobModule, consent: AdConsent): Promise<void> {
    if (started || !consent.canRequestAds) return;
    await admob.AdMob.initialize({ initializeForTesting: ids.testing, testingDevices: [...ids.testDevices] });
    started = true;
  }

  return {
    async prepare() {
      const admob = await load();
      const { AdMob, AdmobConsentStatus } = admob;
      let info = await AdMob.requestConsentInfo({ testDeviceIdentifiers: [...ids.testDevices] });
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) info = await AdMob.showConsentForm();
      // Apple's prompt comes after Google's consent message, which can explain why it's asked.
      if (platform === "ios") {
        const tracking = await AdMob.trackingAuthorizationStatus();
        if (tracking.status === "notDetermined") await AdMob.requestTrackingAuthorization();
      }
      const consent = toConsent(info);
      await startSdk(admob, consent);
      return consent;
    },
    async showPrivacyOptions() {
      const admob = await load();
      await admob.AdMob.showPrivacyOptionsForm();
      const consent = toConsent(await admob.AdMob.requestConsentInfo({ testDeviceIdentifiers: [...ids.testDevices] }));
      await startSdk(admob, consent);
      return consent;
    },
    async showRewarded() {
      const { AdMob } = await load();
      await AdMob.prepareRewardVideoAd({ adId: ids.rewardedUnit[platform], isTesting: ids.testing });
      try {
        await AdMob.showRewardVideoAd();
        return true;
      } catch (error) {
        if ((error as { code?: string })?.code === "REWARDED_AD_CANCELLED") return false;
        throw error;
      }
    },
    async preloadInterstitial() {
      if (interstitialLoaded) return;
      const { AdMob } = await load();
      await AdMob.prepareInterstitial({ adId: ids.interstitialUnit[platform], isTesting: ids.testing });
      interstitialLoaded = true;
    },
    async showInterstitial() {
      const { AdMob, InterstitialAdPluginEvents } = await load();
      if (!interstitialLoaded) await AdMob.prepareInterstitial({ adId: ids.interstitialUnit[platform], isTesting: ids.testing });
      interstitialLoaded = false;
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
