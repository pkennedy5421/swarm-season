import { MONETIZATION, allProductIds, formatUsd, usdOf, type ProProduct } from "./config";
import type { AdsBackend, PaywallOutcome, ProOffer, StoreBackend } from "./controller";
import type { AgeGroup } from "../age";
import type { CustomerInfoLike, EntitlementLike, TxLike } from "./ledger";

// Dev-server stand-in for the native plugins (`npm run dev`, then open /?store-demo) so the Store tab can be
// tried and screenshotted in a browser. `?store-demo=offline` fails the first store connection, to try the
// retry. Like the current RevenueCat project, the offering has no published paywall, so the Store sells Pro
// through its plan rows; `?store-demo=paywall` acts as if one were published. The Paywall and Customer Center
// are browser confirm dialogs here. Never part of a production build.

const PACKAGE_IDS: Record<ProProduct["packageType"], string> = { MONTHLY: "$rc_monthly", ANNUAL: "$rc_annual", LIFETIME: "$rc_lifetime" };
const DAY = 24 * 60 * 60 * 1000;

/** The fake RevenueCat customer lasts for the tab, so a reload keeps purchases like the real SDK does. */
const DEMO_KEY = "swarm-season-store-demo";

interface DemoCustomer {
  txs: TxLike[];
  firstSeen: string;
  noAds: boolean;
  pro: EntitlementLike | null;
  seq: number;
}

function loadCustomer(): DemoCustomer {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DEMO_KEY) ?? "null") as DemoCustomer | null;
    if (saved && Array.isArray(saved.txs)) return saved;
  } catch {
    // Storage unavailable; start fresh.
  }
  return { txs: [], firstSeen: new Date().toISOString(), noAds: false, pro: null, seq: 0 };
}

export function demoStore(offline = false, paywall = false): StoreBackend {
  const customer = loadCustomer();
  const { txs, firstSeen } = customer;
  let { noAds, pro, seq } = customer;
  let failFirst = offline;
  let listener: ((info: CustomerInfoLike) => void) | null = null;
  const persist = () => {
    try {
      sessionStorage.setItem(DEMO_KEY, JSON.stringify({ txs, firstSeen, noAds, pro, seq }));
    } catch {
      // Demo only.
    }
  };
  const info = (): CustomerInfoLike => {
    persist();
    const active: Record<string, EntitlementLike> = {};
    if (noAds) active[MONETIZATION.revenueCat.noAdsEntitlement] = { productIdentifier: MONETIZATION.products.removeAds.productId };
    if (pro) active[MONETIZATION.revenueCat.proEntitlement] = { ...pro };
    return { entitlements: { active }, nonSubscriptionTransactions: [...txs], firstSeen, requestDate: new Date().toISOString() };
  };
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const plans = MONETIZATION.pro.plans;
  function subscribe(plan: ProProduct): void {
    const purchaseDate = new Date().toISOString();
    if (plan.plan === "lifetime") {
      seq += 1;
      txs.push({ transactionIdentifier: `rc_demo_${seq}`, productIdentifier: plan.productId, purchaseDate });
      pro = { productIdentifier: plan.productId, expirationDate: null, willRenew: false };
      return;
    }
    const days = plan.plan === "monthly" ? 30 : 365;
    pro = { productIdentifier: plan.productId, expirationDate: new Date(Date.now() + days * DAY).toISOString(), willRenew: true };
  }
  return {
    async start(onInfo) {
      await wait(150);
      if (failFirst) {
        failFirst = false;
        throw new Error("demo: offline");
      }
      listener = onInfo;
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
    async refresh() {
      return info();
    },
    async proOffering() {
      await wait(100);
      const packages: ProOffer[] = plans.map((plan) => ({
        packageId: PACKAGE_IDS[plan.packageType],
        productId: plan.productId,
        plan: plan.plan,
        priceString: formatUsd(plan.usd),
        price: plan.usd,
        currencyCode: "USD",
      }));
      return { packages, paywall };
    },
    async purchasePackage(packageId) {
      await wait(300);
      const plan = plans.find((p) => PACKAGE_IDS[p.packageType] === packageId);
      if (!plan) throw new Error("demo: unknown package");
      subscribe(plan);
      return { customerInfo: info() };
    },
    async presentPaywall(): Promise<PaywallOutcome> {
      if (pro) return "notPresented";
      await wait(100);
      const yearly = plans.find((plan) => plan.plan === "yearly")!;
      const yes = window.confirm(
        `Demo Paywall (the app shows RevenueCat's Paywall here)\n\nSwarm Seasons Pro: no ads and a daily Credit bonus.\n\nBuy ${yearly.title} for ${formatUsd(yearly.usd)}?`,
      );
      if (!yes) return "cancelled";
      subscribe(yearly);
      listener?.(info());
      return "purchased";
    },
    async customerCenter() {
      await wait(100);
      if (!pro) return;
      const cancel = window.confirm("Demo Customer Center (the app shows RevenueCat's Customer Center here)\n\nEnd Swarm Seasons Pro now?");
      if (!cancel) return;
      pro = null;
      listener?.(info());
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
