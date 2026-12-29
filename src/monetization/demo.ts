import { MONETIZATION, allProductIds, formatUsd, usdOf } from "./config";
import type { AdsBackend, StoreBackend } from "./controller";
import type { AgeGroup } from "../age";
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
      return ids
        .filter((identifier) => allProductIds().includes(identifier))
        .map((identifier) => ({ identifier, priceString: formatUsd(usdOf(identifier) ?? 0), price: usdOf(identifier), currencyCode: "USD" }));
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
  // Players under 13 get child-directed ads with no consent form, so Privacy choices hides for them.
  const consent = (audience: AgeGroup) => ({ canRequestAds: true, privacyOptionsRequired: audience !== "under13" });
  return {
    async prepare(audience) {
      console.info(`[store-demo] ads prepared for ${audience}`);
      return consent(audience);
    },
    async showPrivacyOptions(audience) {
      return consent(audience);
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
