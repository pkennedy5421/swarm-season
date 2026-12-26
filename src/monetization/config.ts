// Every store and ad identifier lives here. All values are placeholders until the accounts in
// docs/monetization.md exist. The AdMob IDs are Google's public test IDs, which always serve test ads.
// After changing the AdMob app IDs run `npm run monetization:apply` (cap:sync runs it too) so the
// Android manifest and iOS Info.plist match.

export interface CreditPack {
  productId: string;
  title: string;
  credits: number;
  /** Shown only in docs and the dev demo; the stores own real, localized prices. */
  suggestedPrice: string;
}

export const MONETIZATION = {
  revenueCat: {
    /** Public SDK keys from RevenueCat > Project settings > API keys (safe to ship in the app). */
    iosApiKey: "appl_REPLACE_WITH_REVENUECAT_IOS_KEY",
    androidApiKey: "goog_REPLACE_WITH_REVENUECAT_ANDROID_KEY",
    /** Entitlement attached to the Remove ads product. */
    noAdsEntitlement: "no_ads",
  },
  products: {
    creditPacks: [
      { productId: "swarm_credits_small", title: "Pocket of Credits", credits: 2500, suggestedPrice: "$0.99" },
      { productId: "swarm_credits_medium", title: "Crate of Credits", credits: 15000, suggestedPrice: "$4.99" },
      { productId: "swarm_credits_large", title: "Barn of Credits", credits: 40000, suggestedPrice: "$9.99" },
    ] as CreditPack[],
    removeAds: { productId: "swarm_remove_ads", title: "Remove ads", suggestedPrice: "$2.99" },
  },
  admob: {
    appId: {
      android: "ca-app-pub-3940256099942544~3347511713",
      ios: "ca-app-pub-3940256099942544~1458002511",
    },
    rewardedUnit: {
      android: "ca-app-pub-3940256099942544/5224354917",
      ios: "ca-app-pub-3940256099942544/1712485313",
    },
    interstitialUnit: {
      android: "ca-app-pub-3940256099942544/1033173712",
      ios: "ca-app-pub-3940256099942544/4411468910",
    },
    /** Marks requests as test traffic. Set false only with real unit IDs in a release build. */
    testing: true,
    /** Test device IDs printed in the device log on first ad request. */
    testDevices: [] as string[],
  },
  rewarded: {
    credits: 300,
    perDay: 5,
  },
  interstitial: {
    /** First wave whose end can show one, so new players get a clean start. */
    fromWave: 6,
    /** Waves finished between interstitials. */
    everyWaves: 4,
    minGapMs: 4 * 60 * 1000,
    /** Longest the next wave waits for one to load, show and close; then it starts anyway. */
    maxWaitMs: 135 * 1000,
  },
  /**
   * Consumable purchases RevenueCat reports that are older than the save's ledger (minus this slack for
   * clock skew) came from another install and are not re-granted.
   */
  reconcileSlackMs: 60 * 60 * 1000,
} as const;

export type NativePlatform = "ios" | "android";

export function creditPack(productId: string): CreditPack | undefined {
  return MONETIZATION.products.creditPacks.find((pack) => pack.productId === productId);
}

export function allProductIds(): string[] {
  return [...MONETIZATION.products.creditPacks.map((pack) => pack.productId), MONETIZATION.products.removeAds.productId];
}
