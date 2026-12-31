// Every store and ad identifier lives here. All values are placeholders until the accounts in
// docs/monetization.md exist. The AdMob IDs are Google's public test IDs, which always serve test ads.
// After changing the AdMob app IDs run `npm run monetization:apply` (cap:sync runs it too) so the
// Android manifest and iOS Info.plist match.

export interface CreditPack {
  productId: string;
  title: string;
  /** Credits in Season 1; the grant is this times the season multiplier. */
  baseCredits: number;
  /** US list price. The stores own real, localized prices; this drives the price-point checks and the dev demo. */
  usd: number;
}

export interface StarterBundle {
  productId: string;
  title: string;
  usd: number;
  credits: number;
  bugBombs: number;
  patchKits: number;
  cosmetic: string;
  /** Offered from this campaign wave (after wave 3 is cleared)... */
  fromWave: number;
  /** ...until this wave is reached, or `hours` after it was first offered. */
  untilWave: number;
  hours: number;
}

export type ProPlan = "monthly" | "yearly" | "lifetime";

export interface ProProduct {
  /** Store product ID; on Google Play, the subscription ID (RevenueCat adds the base plan after a colon). */
  productId: string;
  plan: ProPlan;
  title: string;
  usd: number;
  /** RevenueCat package type in the default offering. */
  packageType: "MONTHLY" | "ANNUAL" | "LIFETIME";
}

export const MONETIZATION = {
  revenueCat: {
    /** Public SDK keys from RevenueCat > Project settings > API keys (safe to ship in the app). */
    iosApiKey: "appl_REPLACE_WITH_REVENUECAT_IOS_KEY",
    androidApiKey: "goog_REPLACE_WITH_REVENUECAT_ANDROID_KEY",
    /**
     * RevenueCat Test Store key: simulated purchases with no Apple or Google account, for development and
     * test builds only. `monetization:release-check` always fails while it is in use.
     */
    testStoreApiKey: "test_LJNhKAJDXgGhCtHMUWxbcwposUO",
    /** Use the Test Store key on both platforms. Set false (and fill in the keys above) for release. */
    useTestStore: true,
    /** Entitlement attached to the Remove ads product. */
    noAdsEntitlement: "no_ads",
    /** Entitlement attached to every Pro product: no ads plus the daily Credit bonus. */
    proEntitlement: "swarm_season_pro",
    /**
     * Offering metadata key that says a paywall is published for the offering. The SDK can't tell, and
     * without one RevenueCat would show its generic fallback paywall, so the Store uses its own plan rows.
     */
    paywallMetadataKey: "paywall_published",
  },
  pro: {
    /** All three are in RevenueCat's default offering and attached to `proEntitlement`. Prices match the Test Store's. */
    plans: [
      { productId: "monthly", plan: "monthly", title: "Pro Monthly", usd: 9.99, packageType: "MONTHLY" },
      { productId: "yearly", plan: "yearly", title: "Pro Yearly", usd: 79.99, packageType: "ANNUAL" },
      { productId: "lifetime", plan: "lifetime", title: "Pro Lifetime", usd: 99.99, packageType: "LIFETIME" },
    ] as ProProduct[],
    /**
     * Credits per UTC day while Pro is active, times the season multiplier, granted once per day by
     * RevenueCat's clock. A month of claims is about a Crate (14,500), a year about a Silo (180,000).
     */
    dailyBaseCredits: 500,
  },
  /** Linked under the Pro plans, as the stores require for subscriptions. Release needs a privacy policy. */
  legal: {
    termsUrl: "https://swarmseasons.com/terms",
    privacyUrl: "https://swarmseasons.com/privacy",
  },
  products: {
    /** Consumables, cheapest first. Base rate 1,200 Credits for $0.99; bigger packs pay a bonus on that rate. */
    creditPacks: [
      { productId: "swarm_credits_pocket", title: "Pocket of Credits", baseCredits: 1200, usd: 0.99 },
      { productId: "swarm_credits_pouch", title: "Pouch of Credits", baseCredits: 6600, usd: 4.99 },
      { productId: "swarm_credits_crate", title: "Crate of Credits", baseCredits: 14500, usd: 9.99 },
      { productId: "swarm_credits_barrel", title: "Barrel of Credits", baseCredits: 31500, usd: 19.99 },
      { productId: "swarm_credits_barn", title: "Barn of Credits", baseCredits: 85000, usd: 49.99 },
      { productId: "swarm_credits_silo", title: "Silo of Credits", baseCredits: 180000, usd: 99.99 },
    ] as CreditPack[],
    /** Non-consumable (one per store account), offered early in the campaign for a short time. */
    starterBundle: {
      productId: "swarm_starter_bundle",
      title: "Starter Bundle",
      usd: 2.99,
      credits: 5000,
      bugBombs: 3,
      patchKits: 3,
      cosmetic: "gnome",
      fromWave: 4,
      untilWave: 15,
      hours: 72,
    } as StarterBundle,
    removeAds: { productId: "swarm_remove_ads", title: "Remove ads", usd: 2.99 },
    /** Packs at or above this price ask for a second tap before the purchase sheet opens. */
    confirmFromUsd: 19.99,
  },
  /** Pack multiplier per season (index 0 = Season 1 Spring). Seasons arrive in a later PR; until then it is Season 1. */
  seasonMultipliers: [1, 2.5, 5, 8.5],
  seasonNames: ["Spring", "Summer", "Autumn", "Winter"],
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
    /** Floor, times the season multiplier. */
    baseCredits: 300,
    /** Share of the current wave's clear bonus, when that is more. */
    clearShare: 0.1,
    perDay: 5,
  },
  interstitial: {
    /** Finished levels in the mode being played between interstitials. */
    everyWaves: 5,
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
  const { creditPacks, starterBundle, removeAds } = MONETIZATION.products;
  return [...creditPacks.map((pack) => pack.productId), starterBundle.productId, removeAds.productId];
}

/** The Pro plan for a store product ID; Google Play subscription IDs may carry `:base-plan`. */
export function proPlan(productId: string): ProProduct | undefined {
  const id = productId.split(":")[0];
  return MONETIZATION.pro.plans.find((plan) => plan.productId === id);
}

export function usdOf(productId: string): number | undefined {
  const { starterBundle, removeAds } = MONETIZATION.products;
  if (productId === starterBundle.productId) return starterBundle.usd;
  if (productId === removeAds.productId) return removeAds.usd;
  return creditPack(productId)?.usd ?? proPlan(productId)?.usd;
}

/** The SDK key a native build configures RevenueCat with. */
export function revenueCatKey(platform: NativePlatform, config = MONETIZATION): string {
  const { revenueCat } = config;
  if (revenueCat.useTestStore) return revenueCat.testStoreApiKey;
  return platform === "ios" ? revenueCat.iosApiKey : revenueCat.androidApiKey;
}

/** Credits one day of Pro grants in a season. */
export function proDailyCredits(season: number): number {
  return Math.round(MONETIZATION.pro.dailyBaseCredits * seasonMultiplier(season));
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`;
}

/** Season 1-4 (clamped); 1 when the save has no season yet. */
export function seasonOf(state: object): number {
  const raw = (state as { season?: unknown }).season;
  const season = typeof raw === "number" && Number.isFinite(raw) ? Math.round(raw) : 1;
  return Math.min(MONETIZATION.seasonMultipliers.length, Math.max(1, season));
}

export function seasonMultiplier(season: number): number {
  return MONETIZATION.seasonMultipliers[Math.min(MONETIZATION.seasonMultipliers.length, Math.max(1, season)) - 1];
}

/** Credits a pack grants in a season; the Store card shows exactly this number. */
export function packCredits(pack: CreditPack, season: number): number {
  return Math.round(pack.baseCredits * seasonMultiplier(season));
}

/** Bonus over the base rate (the cheapest pack's Credits per dollar), as a whole percent. */
export function packBonus(pack: CreditPack): number {
  const base = MONETIZATION.products.creditPacks[0];
  const rate = base.baseCredits / base.usd;
  return Math.round((pack.baseCredits / pack.usd / rate - 1) * 100);
}

/** Price points both stores offer in the US (Apple's list has many more; these are the safe .99 points). */
export const STANDARD_USD_POINTS = [
  0.99, 1.99, 2.99, 3.99, 4.99, 5.99, 6.99, 7.99, 8.99, 9.99, 11.99, 14.99, 19.99, 24.99, 29.99, 39.99, 49.99, 59.99,
  69.99, 79.99, 89.99, 99.99,
];

/** Problems with the product list itself: price points, ladder order and bonuses, duplicate IDs. Empty when fine. */
export function catalogProblems(config = MONETIZATION): string[] {
  const problems: string[] = [];
  const { creditPacks, starterBundle, removeAds, confirmFromUsd } = config.products;
  const plans = config.pro.plans;
  const priced = [...creditPacks, starterBundle, removeAds, ...plans];
  for (const product of priced) {
    if (!STANDARD_USD_POINTS.includes(product.usd)) problems.push(`${product.productId}: ${formatUsd(product.usd)} isn't a standard price point`);
    if (!/^[a-z0-9_.]+$/.test(product.productId)) problems.push(`${product.productId}: product IDs use lowercase letters, digits, _ and .`);
  }
  const ids = priced.map((product) => product.productId);
  if (new Set(ids).size !== ids.length) problems.push("duplicate product IDs");
  if (creditPacks.length !== 6) problems.push(`the ladder has ${creditPacks.length} packs, not 6`);
  if (creditPacks[creditPacks.length - 1]?.usd > 99.99) problems.push("the top pack is above $99.99");
  for (let i = 1; i < creditPacks.length; i++) {
    const [lower, upper] = [creditPacks[i - 1], creditPacks[i]];
    if (upper.usd <= lower.usd) problems.push(`${upper.productId} isn't dearer than ${lower.productId}`);
    if (upper.baseCredits / upper.usd <= lower.baseCredits / lower.usd) problems.push(`${upper.productId} doesn't pay more Credits per dollar than ${lower.productId}`);
  }
  const top = creditPacks[creditPacks.length - 1];
  if (top && (packBonus(top) < 40 || packBonus(top) > 60)) problems.push(`top pack bonus ${packBonus(top)}% is outside 40-60%`);
  if (!creditPacks.some((pack) => pack.usd >= confirmFromUsd)) problems.push("no pack reaches the confirm-step price");
  const mults = config.seasonMultipliers;
  if (mults[0] !== 1 || mults.some((m, i) => i > 0 && m <= mults[i - 1])) problems.push("season multipliers must start at 1 and rise");
  const plan = (name: ProPlan) => plans.find((p) => p.plan === name);
  const [monthly, yearly, lifetime] = [plan("monthly"), plan("yearly"), plan("lifetime")];
  if (plans.length !== 3 || !monthly || !yearly || !lifetime) problems.push("Pro needs exactly one monthly, yearly and lifetime plan");
  else {
    if (yearly.usd >= monthly.usd * 12) problems.push("Pro yearly must cost less than 12 months");
    if (lifetime.usd <= yearly.usd) problems.push("Pro lifetime must cost more than a year");
  }
  // A month of daily Pro bonuses must not out-pay the $19.99 pack, or Pro would undercut the ladder.
  const barrel = creditPacks[3];
  const monthOfBonus = config.pro.dailyBaseCredits * 30;
  if (!(config.pro.dailyBaseCredits > 0) || (barrel && monthOfBonus >= barrel.baseCredits)) {
    problems.push(`Pro daily bonus ${config.pro.dailyBaseCredits} must be positive and pay less than ${barrel?.productId} over 30 days`);
  }
  return problems;
}

/**
 * Settings that must never reach a store build, whatever ALLOW_TEST_MONETIZATION says: a RevenueCat Test
 * Store key only simulates purchases, so a release with one could never charge anyone.
 */
export function testStoreProblems(config = MONETIZATION): string[] {
  const { revenueCat } = config;
  const problems: string[] = [];
  if (revenueCat.useTestStore) problems.push("revenueCat.useTestStore is true (the Test Store key is for development and test builds only)");
  for (const [name, key] of [
    ["iosApiKey", revenueCat.iosApiKey],
    ["androidApiKey", revenueCat.androidApiKey],
  ] as const) {
    if (key.startsWith("test_")) problems.push(`revenueCat.${name} is a RevenueCat Test Store key`);
  }
  return problems;
}

/** Reasons a store build isn't ready to earn money that a test build may accept (ALLOW_TEST_MONETIZATION=1). */
export function releaseProblems(config = MONETIZATION): string[] {
  const problems: string[] = [];
  const { revenueCat, admob } = config;
  for (const [name, key, prefix] of [
    ["iosApiKey", revenueCat.iosApiKey, "appl_"],
    ["androidApiKey", revenueCat.androidApiKey, "goog_"],
  ] as const) {
    const value = key.trim();
    if (!value) problems.push(`revenueCat.${name} is empty`);
    else if (value.includes("REPLACE")) problems.push(`revenueCat.${name} is a placeholder`);
    else if (value.startsWith("test_")) problems.push(`revenueCat.${name} is a RevenueCat Test Store key`);
    else if (!value.startsWith(prefix) || value.length < prefix.length + 8) problems.push(`revenueCat.${name} is not a valid ${prefix} key`);
    else if (name === "iosApiKey" && value.startsWith("goog_")) problems.push("revenueCat.iosApiKey is an Android key");
    else if (name === "androidApiKey" && value.startsWith("appl_")) problems.push("revenueCat.androidApiKey is an iOS key");
  }
  const appId = /^ca-app-pub-\d{16}~\d{10}$/;
  const unitId = /^ca-app-pub-\d{16}\/\d{10}$/;
  for (const platform of ["android", "ios"] as const) {
    const app = admob.appId[platform]?.trim() ?? "";
    if (!app) problems.push(`admob.appId.${platform} is empty`);
    else if (app.startsWith("ca-app-pub-3940256099942544")) problems.push(`admob.appId.${platform} is Google's test ID`);
    else if (!appId.test(app)) problems.push(`admob.appId.${platform} is malformed`);
    for (const group of ["rewardedUnit", "interstitialUnit"] as const) {
      const id = admob[group][platform]?.trim() ?? "";
      const name = `${group}.${platform}`;
      if (!id) problems.push(`admob.${name} is empty`);
      else if (id.startsWith("ca-app-pub-3940256099942544")) problems.push(`admob.${name} is Google's test ID`);
      else if (!unitId.test(id)) problems.push(`admob.${name} is malformed`);
    }
  }
  if (admob.appId.android && String(admob.appId.android) === String(admob.appId.ios)) problems.push("admob.appId uses the same ID on Android and iOS");
  if (admob.rewardedUnit.android && String(admob.rewardedUnit.android) === String(admob.rewardedUnit.ios)) problems.push("admob.rewardedUnit uses the same ID on Android and iOS");
  if (admob.interstitialUnit.android && String(admob.interstitialUnit.android) === String(admob.interstitialUnit.ios)) {
    problems.push("admob.interstitialUnit uses the same ID on Android and iOS");
  }
  if (admob.testing) problems.push("admob.testing is true");
  for (const [name, url] of [
    ["privacyUrl", config.legal.privacyUrl],
    ["termsUrl", config.legal.termsUrl],
  ] as const) {
    if (!isHttpsUrl(url)) problems.push(`legal.${name} is missing or not an https URL`);
  }
  return problems;
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname);
  } catch {
    return false;
  }
}
