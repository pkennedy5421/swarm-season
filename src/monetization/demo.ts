import { MONETIZATION, allProductIds, creditPack } from "./config";
import type { AdsBackend, StoreBackend } from "./controller";
import type { CustomerInfoLike, TxLike } from "./ledger";

// Dev-server stand-in for the native plugins (`npm run dev`, then open /?store-demo) so the Store tab can be
// tried and screenshotted in a browser. `?store-demo=offline` fails the first store connection, to try the
// retry. Never part of a production build.

export function demoStore(offline = false): StoreBackend {
  const txs: TxLike[] = [];
  const firstSeen = new Date().toISOString();
  let noAds = false;
  let seq = 0;
  let failFirst = offline;
  const info = (): CustomerInfoLike => ({
    entitlements: { active: noAds ? { [MONETIZATION.revenueCat.noAdsEntitlement]: {} } : {} },
    nonSubscriptionTransactions: [...txs],
    firstSeen,
  });
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  return {
    async start() {
      await wait(150);
      if (failFirst) {
        failFirst = false;
        throw new Error("demo: offline");
      }
      return info();
    },
    async products(ids) {
      await wait(150);
      const prices: Record<string, string> = { [MONETIZATION.products.removeAds.productId]: MONETIZATION.products.removeAds.suggestedPrice };
      for (const id of allProductIds()) prices[id] ??= creditPack(id)?.suggestedPrice ?? "";
      return ids.map((identifier) => ({ identifier, priceString: prices[identifier] }));
    },
    async purchase(productId) {
      await wait(300);
      seq += 1;
      const purchaseDate = new Date().toISOString();
      txs.push({ transactionIdentifier: `rc_demo_${seq}`, productIdentifier: productId, purchaseDate });
      if (productId === MONETIZATION.products.removeAds.productId) noAds = true;
      return { transaction: { transactionIdentifier: `GPA.demo-${seq}`, productIdentifier: productId, purchaseDate }, customerInfo: info() };
    },
    async restore() {
      await wait(300);
      return info();
    },
  };
}

export function demoAds(): AdsBackend {
  const consent = { canRequestAds: true, privacyOptionsRequired: true };
  return {
    async prepare() {
      return consent;
    },
    async showPrivacyOptions() {
      return consent;
    },
    async showRewarded() {
      await new Promise((resolve) => setTimeout(resolve, 400));
      return true;
    },
    async preloadInterstitial() {},
    async showInterstitial() {
      await new Promise((resolve) => setTimeout(resolve, 2500));
    },
  };
}
