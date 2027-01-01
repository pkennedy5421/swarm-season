// Purchase granting, restore, pending purchases, ad caps and interstitial gating, with the RevenueCat and
// AdMob plugins replaced by in-memory fakes. Run: npx tsx scripts/sim-monetization.mjs
import { execFileSync } from "node:child_process";
import { SAVE_VERSION } from "../src/data.ts";
import { allowSaves, blockSaves, loadSave, savesBlocked, writeSave } from "../src/save.ts";
import { buy, migrateSave, newGame } from "../src/game.ts";
import { sellItem, sellQuote, undoPurchase } from "../src/sell.ts";
import {
  MONETIZATION,
  STANDARD_USD_POINTS,
  catalogProblems,
  packBonus,
  packCredits,
  proDailyCredits,
  releaseProblems,
  revenueCatKey,
  seasonOf,
  testStoreProblems,
} from "../src/monetization/config.ts";
import { Monetization, StoreError } from "../src/monetization/controller.ts";
import { usdOf } from "../src/monetization/config.ts";
import { adModeKey, emptyLedger, grantTransaction, interstitialDue, migrateLedger, reconcile, rewardedCredits } from "../src/monetization/ledger.ts";
import { packagedReleaseProblems } from "./apply-monetization-config.mjs";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const warnings = [];
console.warn = (...args) => warnings.push(args.join(" "));

let failures = 0;
function check(ok, label, detail) {
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail ?? "");
  }
}

const SMALL = MONETIZATION.products.creditPacks[0];
const LARGE = MONETIZATION.products.creditPacks[2];
const NO_ADS = MONETIZATION.products.removeAds.productId;
const ENT = MONETIZATION.revenueCat.noAdsEntitlement;
const PRO_ENT = MONETIZATION.revenueCat.proEntitlement;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Fake RevenueCat. Like the real SDK, one purchase has two IDs: the purchase result carries the store's ID
 * (Google order ID / StoreKit ID) while CustomerInfo.nonSubscriptionTransactions uses RevenueCat's own ID.
 * `serverNow` is the store's clock, which can differ from the device clock (`clock.now`).
 */
class FakeStore {
  constructor(clock) {
    this.clock = clock;
    this.serverNow = clock.now;
    this.firstSeen = clock.now;
    this.failStart = false;
    this.starts = 0;
    this.listeners = 0;
    this.txs = [];
    this.noAds = false;
    this.pro = null;
    this.next = null;
    this.listener = null;
    this.seq = 0;
    this.calls = 0;
  }
  info() {
    const active = this.noAds ? { [ENT]: { identifier: ENT } } : {};
    if (this.pro) active[PRO_ENT] = { identifier: PRO_ENT, ...this.pro };
    return {
      entitlements: { active },
      nonSubscriptionTransactions: this.txs.map((tx) => ({ ...tx })),
      firstSeen: new Date(this.firstSeen).toISOString(),
      requestDate: new Date(this.serverNow).toISOString(),
    };
  }
  async refresh() {
    this.refreshes = (this.refreshes ?? 0) + 1;
    return this.info();
  }
  async proOffering() {
    if (this.noOffering) throw new Error("offering not configured");
    const packages = MONETIZATION.pro.plans.map((plan) => ({
      packageId: `$rc_${plan.packageType.toLowerCase()}`,
      productId: plan.plan === "lifetime" ? plan.productId : `${plan.productId}:base`,
      plan: plan.plan,
      priceString: `$${plan.usd}`,
      price: plan.usd,
      currencyCode: "USD",
    }));
    return { packages, paywall: this.paywallPublished ?? true };
  }
  /** Starts Pro the way RevenueCat reports it: subscriptions expire, lifetime is a non-subscription transaction. */
  subscribe(plan, at = this.serverNow) {
    if (plan.plan === "lifetime") {
      this.seq += 1;
      this.txs.push({ transactionIdentifier: `rc_${this.seq}`, productIdentifier: plan.productId, purchaseDate: new Date(at).toISOString() });
      this.pro = { productIdentifier: plan.productId, expirationDate: null, willRenew: false };
    } else {
      const days = plan.plan === "monthly" ? 30 : 365;
      this.pro = { productIdentifier: `${plan.productId}:base`, expirationDate: new Date(at + days * DAY).toISOString(), willRenew: true };
    }
  }
  async purchasePackage(packageId) {
    this.calls += 1;
    const next = this.next;
    this.next = null;
    if (next) throw new StoreError(next);
    const plan = MONETIZATION.pro.plans.find((p) => `$rc_${p.packageType.toLowerCase()}` === packageId);
    this.subscribe(plan);
    return { customerInfo: this.info() };
  }
  async presentPaywall() {
    this.paywalls = (this.paywalls ?? 0) + 1;
    if (this.pro) return "notPresented";
    const outcome = this.paywallOutcome ?? "cancelled";
    if (outcome === "purchased") {
      this.subscribe(MONETIZATION.pro.plans[1]);
      this.listener?.(this.info());
    }
    if (outcome === "restored" && this.restorablePro) this.subscribe(MONETIZATION.pro.plans[2]);
    return outcome;
  }
  async customerCenter() {
    this.centers = (this.centers ?? 0) + 1;
    if (this.cancelInCenter && this.pro) this.pro = { ...this.pro, willRenew: false };
  }
  /** Records a purchase in RevenueCat's history; returns the store-side transaction. */
  record(productId, at = this.serverNow) {
    this.seq += 1;
    this.txs.push({ transactionIdentifier: `rc_${this.seq}`, productIdentifier: productId, purchaseDate: new Date(at).toISOString() });
    if (productId === NO_ADS) this.noAds = true;
    return { transactionIdentifier: `GPA.3301-${this.seq}`, productIdentifier: productId, purchaseDate: new Date(at).toISOString() };
  }
  async start(onInfo) {
    this.starts += 1;
    if (this.failStart) throw new Error("Unable to resolve host api.revenuecat.com");
    if (!this.listener) this.listeners += 1;
    this.listener = onInfo;
    return this.info();
  }
  async products(ids) {
    const usd = (id) => this.usdOverride?.[id] ?? usdOf(id);
    return ids.map((identifier) => ({ identifier, priceString: `$${usd(identifier)}`, price: usd(identifier), currencyCode: "USD" }));
  }
  async purchase(productId) {
    this.calls += 1;
    const next = this.next;
    this.next = null;
    if (next) throw new StoreError(next);
    const tx = this.record(productId);
    return { transaction: tx, customerInfo: this.info() };
  }
  async restore() {
    return this.info();
  }
}

class FakeAds {
  constructor() {
    this.interstitialDelay = 0;
    this.interstitialHangs = false;
    this.consent = { canRequestAds: true, privacyOptionsRequired: false };
    this.prepared = 0;
    this.audiences = [];
    this.rewarded = [];
    this.interstitials = 0;
    this.closeEarly = false;
    this.noFill = false;
  }
  async prepare(audience) {
    if (!audience) throw new Error("prepare needs the audience");
    this.prepared += 1;
    this.audiences.push(audience);
    return this.consent;
  }
  async showPrivacyOptions(audience) {
    if (!audience) throw new Error("showPrivacyOptions needs the audience");
    return this.consent;
  }
  async showRewarded() {
    if (this.noFill) throw new Error("no fill");
    this.rewarded.push(!this.closeEarly);
    return !this.closeEarly;
  }
  async preloadInterstitial() {}
  async showInterstitial() {
    this.interstitials += 1;
    if (this.interstitialHangs) return new Promise(() => {});
    if (this.interstitialDelay) await new Promise((resolve) => setTimeout(resolve, this.interstitialDelay));
  }
}

/** The fake store behind a controller, for replaying its history. */
const stores = new WeakMap();
const store_info = (shop) => stores.get(shop).info();

function setup(options = {}) {
  const clock = { now: Date.UTC(2026, 11, 25, 12) };
  const state = options.state ?? newGame();
  state.store.since = options.since ?? clock.now;
  let saves = 0;
  const notices = [];
  const host = { state: () => state, changed: () => (saves += 1), now: () => clock.now, notify: (text) => notices.push(text), saveStatus: options.saveStatus };
  const store = options.noStore ? null : new FakeStore(clock);
  const ads = options.noAds ? null : new FakeAds();
  const shop = new Monetization(host, store, ads, { beforeWaveTimeoutMs: options.timeoutMs ?? 200 });
  shop.setAudience("13plus");
  if (store) stores.set(shop, store);
  return { clock, state, store, ads, shop, notices, saves: () => saves };
}

// Buying a pack adds its Credits once, persists the transaction ID, and saves.
{
  const { state, store, shop, saves } = setup();
  await shop.start();
  const before = state.credits;
  await shop.buy(SMALL.productId);
  check(state.credits === before + SMALL.baseCredits, "pack adds credits once (store ID and RevenueCat ID differ)", state.credits - before);
  check(state.store.grantedTx.length === 1 && state.store.grantedTx[0].startsWith("rc_"), "RevenueCat tx recorded", state.store.grantedTx);
  check(new RegExp(`\\+${SMALL.baseCredits.toLocaleString("en-US")} Credits`).test(shop.note), "note shows one pack", shop.note);
  check(state.store.boughtCredits === SMALL.baseCredits, "boughtCredits counts the pack");
  check(saves() > 0, "purchase saves");
  check(shop.busy === "", "busy cleared after purchase");
  // RevenueCat re-sends the same history (listener, launch, restore): nothing is added again.
  store.listener(store.info());
  await shop.restore();
  const again = reconcile(state, store.info());
  check(state.credits === before + SMALL.baseCredits, "no double grant on replays", state.credits - before);
  check(again.granted === 0, "reconcile after grant adds nothing");
  // Same transaction offered directly again.
  check(grantTransaction(state, store.txs[0]) === 0, "grantTransaction is idempotent");
}

// The update listener reports the purchase before purchaseStoreProduct returns: still one grant, right note.
{
  const { state, store, shop } = setup();
  await shop.start();
  const purchase = store.purchase.bind(store);
  store.purchase = async (productId) => {
    const result = await purchase(productId);
    store.listener(store.info());
    return result;
  };
  const before = state.credits;
  await shop.buy(LARGE.productId);
  check(state.credits === before + LARGE.baseCredits, "listener-first purchase granted once", state.credits - before);
  check(/Credits added/.test(shop.note), "listener-first purchase still says added", shop.note);
}

// Device clock far ahead at first launch: the cutoff follows RevenueCat's firstSeen, so a pending
// purchase that clears later still arrives.
{
  const { clock, state, store, shop } = setup();
  clock.now += 5 * 60 * 60 * 1000;
  state.store.since = clock.now;
  await shop.start();
  check(state.store.sinceFromServer && state.store.since === store.firstSeen, "since anchored on firstSeen", state.store);
  store.next = "pending";
  await shop.buy(SMALL.productId);
  const before = state.credits;
  store.serverNow += 60_000;
  store.record(SMALL.productId);
  store.listener(store.info());
  check(state.credits === before + SMALL.baseCredits, "skewed clock: pending purchase still credited", state.credits - before);
}

// Device clock far behind: firstSeen still excludes another install's older history.
{
  const { clock, state, store, shop } = setup();
  store.record(SMALL.productId, store.serverNow - 3 * DAY);
  store.firstSeen = store.serverNow;
  state.store.since = clock.now - 30 * DAY;
  const before = state.credits;
  await shop.start();
  check(state.credits === before, "clock behind: older history not granted", state.credits - before);
}

// Idempotency survives a save round trip, and the save is the new version.
{
  const { state, store, shop } = setup();
  await shop.start();
  await shop.buy(LARGE.productId);
  const raw = JSON.parse(JSON.stringify(state));
  check(raw.version === SAVE_VERSION && SAVE_VERSION >= 15, "save version bumped", raw.version);
  const loaded = migrateSave(raw);
  const credits = loaded.credits;
  reconcile(loaded, store.info());
  check(loaded.credits === credits, "reloaded save keeps grant ledger", loaded.credits - credits);
}

// A v13 save gains an empty ledger; older store purchases (another install) aren't granted to it.
{
  const old = newGame();
  delete old.store;
  old.version = 13;
  old.credits = 777;
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.store && Array.isArray(migrated.store.grantedTx), "v13 save gets a ledger", migrated.store);
  check(migrated.credits === 777 && !migrated.store.adsRemoved, "migration keeps credits, no ads flag");
  const info = {
    entitlements: { active: { [ENT]: {} } },
    nonSubscriptionTransactions: [
      { transactionIdentifier: "old-1", productIdentifier: SMALL.productId, purchaseDate: new Date(migrated.store.since - 30 * DAY).toISOString() },
    ],
  };
  const result = reconcile(migrated, info);
  check(result.granted === 0 && migrated.credits === 777, "old consumables from other installs not granted", result);
  check(migrated.store.adsRemoved, "Remove ads restores onto any save");
}

// App closed mid-purchase: the transaction finished but the grant never ran; next launch credits it once.
{
  const { state, store, shop } = setup();
  store.record(SMALL.productId);
  const before = state.credits;
  await shop.start();
  check(state.credits === before + SMALL.baseCredits, "unfinished purchase credited on launch", state.credits - before);
  await shop.start();
  check(state.credits === before + SMALL.baseCredits, "second launch does not re-credit");
}

// Pending (Ask to Buy / slow card): nothing now, Credits when RevenueCat reports the cleared transaction.
{
  const { state, store, shop } = setup();
  await shop.start();
  const before = state.credits;
  store.next = "pending";
  await shop.buy(SMALL.productId);
  check(state.credits === before, "pending grants nothing yet");
  check(/pending/i.test(shop.note), "pending note shown", shop.note);
  store.record(SMALL.productId);
  store.listener(store.info());
  check(state.credits === before + SMALL.baseCredits, "pending credited when it clears", state.credits - before);
  store.listener(store.info());
  check(state.credits === before + SMALL.baseCredits, "cleared pending credited once");
}

// Cancel, network and generic errors: no Credits, a message, busy cleared.
for (const kind of ["cancelled", "network", "error", "notAllowed"]) {
  const { state, store, shop } = setup();
  await shop.start();
  const before = state.credits;
  store.next = kind;
  await shop.buy(SMALL.productId);
  check(state.credits === before, `${kind}: no credits`);
  check(shop.note.length > 0 && shop.busy === "", `${kind}: note and not busy`, shop.note);
}

// A second tap while a purchase is in flight is ignored.
{
  const { store, shop } = setup();
  await shop.start();
  const first = shop.buy(SMALL.productId);
  const second = shop.buy(SMALL.productId);
  await Promise.all([first, second]);
  check(store.calls === 1, "double tap buys once", store.calls);
}

// Remove ads: entitlement turns ads off; "already owned" falls back to restore; restore on a fresh save.
{
  const { state, store, shop } = setup();
  await shop.start();
  await shop.buy(NO_ADS);
  check(state.store.adsRemoved, "Remove ads sets adsRemoved");
  check(!shop.interstitialDue(), "no interstitial after Remove ads");
  const credits = state.credits;
  check(credits === newGame().credits, "Remove ads adds no credits");

  const fresh = setup();
  fresh.store.noAds = true;
  fresh.store.next = "owned";
  await fresh.shop.buy(NO_ADS);
  check(fresh.state.store.adsRemoved, "already-owned purchase restores", fresh.shop.note);
}
{
  const { state, store, shop } = setup();
  store.noAds = true;
  await shop.restore();
  check(state.store.adsRemoved && /Remove ads/.test(shop.note), "restore turns on Remove ads", shop.note);
  const nothing = setup();
  await nothing.shop.restore();
  check(!nothing.state.store.adsRemoved && /Nothing to restore/.test(nothing.shop.note), "restore with nothing says so", nothing.shop.note);
}

// A v14 save (hudOpen, no ledger) keeps hudOpen and gains a ledger.
{
  const old = newGame();
  delete old.store;
  old.version = 14;
  old.hudOpen = true;
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.version === SAVE_VERSION && migrated.hudOpen === true, "v14 save keeps hudOpen", migrated.hudOpen);
  check(Array.isArray(migrated.store?.grantedTx) && !migrated.store.adsRemoved, "v14 save gets a ledger", migrated.store);
}

// Start over keeps the ledger (main.ts carries state.store across newGame()).
{
  const { state, store, shop } = setup();
  await shop.start();
  await shop.buy(SMALL.productId);
  const ledger = state.store;
  const restarted = newGame();
  restarted.store = ledger;
  reconcile(restarted, store.info());
  check(restarted.credits === newGame().credits, "start over doesn't re-grant packs");
}

// Players who own Remove ads aren't asked for ad consent at launch.
{
  const { state, store, ads, shop } = setup();
  store.noAds = true;
  state.store.adsRemoved = true;
  await shop.start();
  check(ads.prepared === 0, "no consent prompt for ad-free players at launch", ads.prepared);
  await shop.watchRewarded();
  check(ads.prepared === 1, "consent asked when an ad-free player opts into a rewarded ad", ads.prepared);
}

// Rewarded ads: Credits only when earned, capped per UTC day, reset next day.
{
  const { clock, state, ads, shop } = setup();
  await shop.start();
  const before = state.credits;
  ads.closeEarly = true;
  await shop.watchRewarded();
  check(state.credits === before, "closed early: no credits");
  ads.closeEarly = false;
  ads.noFill = true;
  await shop.watchRewarded();
  check(state.credits === before && /No ad/.test(shop.note), "no fill: no credits, note", shop.note);
  ads.noFill = false;
  for (let i = 0; i < MONETIZATION.rewarded.perDay + 2; i++) await shop.watchRewarded();
  const capped = before + MONETIZATION.rewarded.perDay * rewardedCredits(state);
  check(state.credits === capped, "rewarded capped per day", state.credits - before);
  check(shop.rewardedLeft() === 0, "none left today");
  clock.now += DAY;
  check(shop.rewardedLeft() === MONETIZATION.rewarded.perDay, "cap resets next day");
  await shop.watchRewarded();
  check(state.credits === capped + rewardedCredits(state), "rewarded works next day");
}

// Consent refused (UMP): no ads requested at all.
{
  const { state, ads, shop } = setup();
  ads.consent = { canRequestAds: false, privacyOptionsRequired: true };
  await shop.start();
  const before = state.credits;
  await shop.watchRewarded();
  check(state.credits === before && ads.rewarded.length === 0, "no rewarded ad without consent");
  state.wave = 30;
  state.phase = "result";
  state.store.adLevelsByMode = { "campaign:1": 99 };
  check(!shop.interstitialDue(), "no interstitial without consent");
}

function markDue(state, key = adModeKey(state)) {
  state.store.adLevelsByMode = { ...(state.store.adLevelsByMode ?? {}), [key]: 99 };
  state.store.wavesSinceInterstitial = 99;
}

// Interstitials: never during a wave, every 5 finished levels in the mode being played, with a minimum gap.
{
  const { clock, state, ads, shop } = setup();
  await shop.start();
  await shop.prepareAds();
  const rule = MONETIZATION.interstitial;
  check(rule.everyWaves === 5, "interstitial every 5 levels", rule.everyWaves);
  state.wave = 4;
  state.phase = "result";
  for (let i = 0; i < rule.everyWaves - 1; i++) shop.waveFinished();
  check(!shop.interstitialDue(), "no interstitial before the 5th finished level");
  shop.waveFinished();
  check(shop.interstitialDue(), "interstitial due after every 5th finished level");
  check(state.store.adLevelsByMode["campaign:1"] === 5, "Spring campaign counts its own levels", state.store.adLevelsByMode);
  state.phase = "play";
  check(!shop.interstitialDue(), "never during a wave");
  check(!interstitialDue(state.store, { phase: "resume", wave: 40, mode: "campaign" }, clock.now), "never on the resume screen");
  state.phase = "result";
  await shop.beforeWave();
  check(ads.interstitials === 1, "interstitial shown between waves", ads.interstitials);
  check(!shop.interstitialDue(), "counter resets after showing");
  for (let i = 0; i < rule.everyWaves; i++) shop.waveFinished();
  check(!shop.interstitialDue(), "minimum gap holds", clock.now);
  clock.now += rule.minGapMs;
  check(shop.interstitialDue(), "due again after gap");
  state.store.adsRemoved = true;
  check(!shop.interstitialDue(), "Remove ads stops interstitials");
  await shop.beforeWave();
  check(ads.interstitials === 1, "no interstitial shown with Remove ads");
}

// Pro has the same interstitial rule as Remove ads: no ad after five finished levels.
{
  const { state, ads, shop } = setup();
  await shop.start();
  await shop.prepareAds();
  state.phase = "result";
  state.store.pro = true;
  state.store.adsRemoved = true;
  markDue(state);
  check(!shop.interstitialDue(), "Pro stops interstitials");
  await shop.beforeWave();
  check(ads.interstitials === 0, "no interstitial shown with Pro", ads.interstitials);
}

// Each switchable mode counts its own finished levels. Three Spring waves plus two Rematch waves is not five.
{
  const { state, shop } = setup();
  await shop.start();
  await shop.prepareAds();
  state.phase = "result";
  state.mode = "campaign";
  state.wave = 8;
  for (let i = 0; i < 3; i++) shop.waveFinished();
  state.mode = "rematch";
  state.wave = 53;
  for (let i = 0; i < 2; i++) shop.waveFinished();
  check(!shop.interstitialDue(), "counts stay inside the mode being played", state.store.adLevelsByMode);
  check(state.store.adLevelsByMode["campaign:1"] === 3 && state.store.adLevelsByMode["rematch:1"] === 2, "Spring and Spring Rematch keep separate counts", state.store.adLevelsByMode);

  state.mode = "campaign";
  state.wave = 62;
  for (let i = 0; i < 5; i++) shop.waveFinished();
  check(shop.interstitialDue() && state.store.adLevelsByMode["campaign:2"] === 5, "Summer campaign counts separately", state.store.adLevelsByMode);
  await shop.beforeWave();

  const modes = [
    { mode: "rematch", wave: 108, key: "rematch:2" },
    { mode: "longNight", wave: 20, key: "longNight" },
    { mode: "weekly", wave: 50, key: "weekly" },
  ];
  for (const item of modes) {
    state.mode = item.mode;
    state.wave = item.wave;
    state.store.lastInterstitialAt = 0;
    for (let i = 0; i < 5; i++) shop.waveFinished();
    check(shop.interstitialDue() && state.store.adLevelsByMode[item.key] === 5, `${item.key} is due after 5 finished levels`, state.store.adLevelsByMode);
    await shop.beforeWave();
    check(!shop.interstitialDue(), `${item.key} resets after the ad`);
  }
}

// A due Spring count must not fire, or be cleared, while another mode is being played.
{
  const { state, ads, shop, clock } = setup();
  await shop.start();
  await shop.prepareAds();
  state.phase = "result";
  state.mode = "campaign";
  state.wave = 8;
  state.store.adLevelsByMode = { "campaign:1": 5 };
  state.store.lastInterstitialAt = clock.now - 60_000;
  state.mode = "longNight";
  state.wave = 20;
  check(!shop.interstitialDue(), "Spring's five does not make The Long Night due during the cooldown", state.store.adLevelsByMode);
  clock.now += MONETIZATION.interstitial.minGapMs;
  state.store.adLevelsByMode = { "campaign:1": 5, longNight: 1 };
  check(!shop.interstitialDue(), "one finished Long Night after the cooldown does not show Spring's ad", state.store.adLevelsByMode);
  shop.waveFinished();
  check(!shop.interstitialDue() && ads.interstitials === 0, "finishing that Long Night does not preload Spring's ad", {
    counts: state.store.adLevelsByMode,
    shown: ads.interstitials,
  });

  state.store.adLevelsByMode = { "campaign:1": 5, longNight: 5 };
  state.store.lastInterstitialAt = 0;
  state.mode = "longNight";
  check(shop.interstitialDue(), "The Long Night is due on its own five");
  await shop.beforeWave();
  check(state.store.adLevelsByMode.longNight === 0 && state.store.adLevelsByMode["campaign:1"] === 5, "showing one ad leaves the other mode's five", state.store.adLevelsByMode);
  state.mode = "campaign";
  state.wave = 8;
  check(!shop.interstitialDue(), "the global cooldown still holds after that ad", state.store.lastInterstitialAt);
  clock.now += MONETIZATION.interstitial.minGapMs;
  check(shop.interstitialDue() && state.store.adLevelsByMode["campaign:1"] === 5, "Spring stays due after the cooldown", state.store.adLevelsByMode);
}

// Consent still running: no interstitial, even after five finished levels.
{
  const { state, ads, shop } = setup();
  ads.prepare = async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
    return ads.consent;
  };
  const started = shop.start();
  state.phase = "result";
  markDue(state);
  check(!shop.interstitialDue(), "no interstitial while consent is still up");
  await started;
  await shop.prepareAds();
  check(shop.interstitialDue(), "interstitial after consent finishes");
}

// A v26 save keeps its old interstitial tally on the mode it was playing.
{
  const old = newGame();
  old.version = 26;
  old.mode = "longNight";
  old.wave = 20;
  old.store.wavesSinceInterstitial = 3;
  delete old.store.adLevelsByMode;
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.version === SAVE_VERSION, "v26 save migrates to the current version", migrated.version);
  check(migrated.store.adLevelsByMode.longNight === 3, "legacy count lands on The Long Night", migrated.store.adLevelsByMode);
  check(migrated.store.pro === false && migrated.settings && migrated.settings.gameplay, "v26 Pro fields and settings survive the migration to v29", migrated.store);
  const again = migrateSave(JSON.parse(JSON.stringify(migrated)));
  check(again.store.adLevelsByMode.longNight === 3, "v28 ad-count migration runs only once", again.store.adLevelsByMode);
}

// Wave start from the Shed with a slow interstitial: taps during the ad are ignored, the wave starts once
// after the ad, and not at all if the screen changed meanwhile.
{
  const { state, ads, shop } = setup();
  await shop.start();
  await shop.prepareAds();
  state.wave = 30;
  state.phase = "shed";
  markDue(state);
  ads.interstitialDelay = 50;
  let starts = 0;
  const start = () => (starts += 1);
  check(shop.gateWaveStart(start, () => state.phase === "shed"), "first tap waits for the ad");
  check(shop.adBeforeWave, "ad pending flag set");
  check(shop.gateWaveStart(start, () => true), "second tap during the ad is swallowed");
  await new Promise((resolve) => setTimeout(resolve, 120));
  check(starts === 1 && !shop.adBeforeWave, "wave starts exactly once after the ad", starts);
  check(ads.interstitials === 1, "one interstitial", ads.interstitials);

  markDue(state);
  state.store.lastInterstitialAt = 0;
  let late = 0;
  shop.gateWaveStart(() => (late += 1), () => state.phase === "shed");
  state.phase = "result";
  await new Promise((resolve) => setTimeout(resolve, 120));
  check(late === 0, "no wave start if the screen changed during the ad", late);

  check(!shop.gateWaveStart(start, () => true), "no ad due: caller starts the wave itself");
}

// An interstitial that never closes (or never loads) doesn't hold the wave forever.
{
  const { state, ads, shop } = setup({ timeoutMs: 60 });
  await shop.start();
  await shop.prepareAds();
  state.wave = 30;
  state.phase = "result";
  markDue(state);
  ads.interstitialHangs = true;
  let starts = 0;
  shop.gateWaveStart(() => (starts += 1), () => true);
  await new Promise((resolve) => setTimeout(resolve, 150));
  check(starts === 1 && !shop.adBeforeWave, "hung interstitial times out and the wave starts", starts);
}

// Offline launch: the store shows a neutral message, retries when asked, and registers one listener.
{
  const { store, shop } = setup();
  store.failStart = true;
  warnings.length = 0;
  await shop.start();
  check(shop.storeState === "error", "offline launch: store in error");
  check(shop.note === "The store isn't available right now. Try again later.", "offline: neutral player text", shop.note);
  check(warnings.some((line) => line.includes("api.revenuecat.com")), "offline: detail goes to console.warn");
  store.failStart = false;
  shop.retryStore();
  shop.retryStore();
  await new Promise((resolve) => setTimeout(resolve, 20));
  check(shop.storeState === "ready" && shop.note === "", "retry recovers the store", shop.storeState);
  check(store.starts === 2, "overlapping retries share one attempt", store.starts);
  shop.retryStore();
  check(store.starts === 2, "no retry once ready");
  check(store.listeners === 1, "one update listener", store.listeners);
}

// Generic store errors never show developer text.
{
  const { store, shop } = setup();
  await shop.start();
  store.purchase = async () => {
    throw new Error("PurchasesError(code=23, underlyingErrorMessage=BillingClient)");
  };
  await shop.buy(SMALL.productId);
  check(!/BillingClient|code=/.test(shop.note), "purchase error text is neutral", shop.note);
  store.restore = async () => {
    throw new StoreError("error", "Invalid API key");
  };
  await shop.restore();
  check(!/API key/.test(shop.note), "restore error text is neutral", shop.note);
}

// Clock tricks: winding back after watching "tomorrow" keeps the cap; a future interstitial time is clamped.
{
  const { clock, state, shop } = setup();
  await shop.start();
  clock.now += DAY;
  for (let i = 0; i < MONETIZATION.rewarded.perDay; i++) await shop.watchRewarded();
  clock.now -= DAY;
  check(shop.rewardedLeft() === 0, "clock wound back: rewarded cap holds", shop.rewardedLeft());
  const before = state.credits;
  await shop.watchRewarded();
  check(state.credits === before, "clock wound back: no extra rewards");

  await shop.prepareAds();
  state.store.lastInterstitialAt = clock.now + 10 * DAY;
  state.wave = 30;
  state.phase = "result";
  for (let i = 0; i < MONETIZATION.interstitial.everyWaves; i++) shop.waveFinished();
  clock.now += MONETIZATION.interstitial.minGapMs;
  check(shop.interstitialDue(), "future interstitial time clamped to now", state.store.lastInterstitialAt);
}

// Privacy choices replace the launch consent for later rewarded ads.
{
  const { state, ads, shop } = setup();
  ads.consent = { canRequestAds: false, privacyOptionsRequired: true };
  await shop.start();
  await new Promise((resolve) => setTimeout(resolve, 0));
  ads.consent = { canRequestAds: true, privacyOptionsRequired: true };
  await shop.privacyChoices();
  const before = state.credits;
  await shop.watchRewarded();
  check(state.credits === before + rewardedCredits(state), "rewarded uses consent from Privacy choices", shop.note);
}

// The product list: six .99 price points from $0.99 to $99.99, cheapest first, bonuses rising to about 49%.
{
  const packs = MONETIZATION.products.creditPacks;
  check(catalogProblems().length === 0, "catalog has no problems", catalogProblems());
  check(packs.map((pack) => pack.usd).join() === "0.99,4.99,9.99,19.99,49.99,99.99", "six-tier ladder prices", packs.map((pack) => pack.usd));
  check(packs.map(packBonus).join() === "0,9,20,30,40,49", "ladder bonuses match the plan", packs.map(packBonus));
  check(packs.map((pack) => pack.baseCredits).join() === "1200,6600,14500,31500,85000,180000", "Season 1 amounts match the plan");
  check(MONETIZATION.products.starterBundle.usd === 2.99 && MONETIZATION.products.removeAds.usd === 2.99, "Starter Bundle and Remove ads at $2.99");
  for (const product of [...packs, MONETIZATION.products.starterBundle, MONETIZATION.products.removeAds]) {
    check(STANDARD_USD_POINTS.includes(product.usd), `${product.productId} on a standard price point`);
  }
  const broken = structuredClone(MONETIZATION);
  broken.products.creditPacks[1].usd = 4.49;
  broken.products.creditPacks[3].baseCredits = 20000;
  const problems = catalogProblems(broken);
  check(problems.some((line) => /4\.49 isn't a standard price point/.test(line)), "catalog check catches an odd price", problems);
  check(problems.some((line) => /Credits per dollar/.test(line)), "catalog check catches a bad bonus order", problems);
}

// Season scaling: cards show base × multiplier, and that is exactly what a purchase grants.
{
  check(seasonOf({}) === 1 && seasonOf({ season: 0 }) === 1 && seasonOf({ season: 9 }) === 4 && seasonOf({ season: 2 }) === 2, "seasonOf defaults and clamps");
  const expected = { 1: 1200, 2: 3000, 3: 6000, 4: 10200 };
  for (const [season, credits] of Object.entries(expected)) {
    const { state, shop } = setup();
    state.season = Number(season);
    await shop.start();
    check(packCredits(SMALL, state.season) === credits, `Season ${season} card amount`, packCredits(SMALL, state.season));
    const before = state.credits;
    await shop.buy(SMALL.productId);
    check(state.credits - before === credits, `Season ${season} grant equals the card`, state.credits - before);
  }
  const top = MONETIZATION.products.creditPacks[5];
  check(packCredits(top, 4) === 1530000, "Silo in Winter is 1.53 million", packCredits(top, 4));
}

// A pending purchase grants what the card showed, even if the season moved on before it cleared.
{
  const { state, store, shop } = setup();
  state.season = 1;
  await shop.start();
  store.next = "pending";
  await shop.buy(SMALL.productId);
  check(state.store.quotes[SMALL.productId] === SMALL.baseCredits, "quote kept while pending", state.store.quotes);
  state.season = 3;
  const before = state.credits;
  store.record(SMALL.productId);
  store.listener(store.info());
  check(state.credits - before === SMALL.baseCredits, "pending pack pays the quoted amount", state.credits - before);
  check(state.store.quotes[SMALL.productId] === undefined, "quote cleared after the grant");
}

// Packs at $19.99 and up take a second tap; cheaper ones buy on the first.
{
  const { state, store, shop } = setup();
  await shop.start();
  const barrel = MONETIZATION.products.creditPacks[3];
  const pouch = MONETIZATION.products.creditPacks[1];
  const before = state.credits;
  await shop.buy(barrel.productId);
  check(store.calls === 0 && shop.confirming === barrel.productId && /Tap again/.test(shop.note), "first tap on $19.99 asks to confirm", shop.note);
  await shop.buy(barrel.productId);
  check(store.calls === 1 && state.credits - before === barrel.baseCredits && shop.confirming === "", "second tap buys", state.credits - before);
  await shop.buy(MONETIZATION.products.creditPacks[5].productId);
  shop.cancelConfirm();
  await shop.buy(MONETIZATION.products.creditPacks[5].productId);
  check(store.calls === 1, "a cancelled confirm needs two taps again", store.calls);
  await shop.buy(pouch.productId);
  check(store.calls === 2, "$4.99 buys on the first tap", store.calls);
}

// Starter Bundle: on offer from wave 4 for 72 hours or until wave 15, once; grants Credits, helpers and the gnome.
{
  const { clock, state, store, shop } = setup();
  const bundle = MONETIZATION.products.starterBundle;
  await shop.start();
  state.campaignWave = 3;
  check(!shop.starterOffered(), "no Starter Bundle before wave 4");
  state.campaignWave = 4;
  check(shop.starterOffered() && state.store.starterOfferedAt === clock.now, "Starter Bundle offered at wave 4");
  clock.now += 71 * 60 * 60 * 1000;
  check(shop.starterOffered(), "still offered at 71 h");
  clock.now += 2 * 60 * 60 * 1000;
  check(!shop.starterOffered(), "gone after 72 h");

  const fresh = setup();
  await fresh.shop.start();
  fresh.state.campaignWave = 15;
  check(!fresh.shop.starterOffered(), "not offered from wave 15");
  fresh.state.campaignWave = 8;
  check(fresh.shop.starterOffered(), "offered at wave 8");
  fresh.state.campaignWave = 15;
  check(!fresh.shop.starterOffered(), "offer ends at wave 15");

  const buyer = setup();
  await buyer.shop.start();
  buyer.state.campaignWave = 5;
  const before = { credits: buyer.state.credits, bombs: buyer.state.bugBombs, kits: buyer.state.patchKits };
  await buyer.shop.buy(bundle.productId);
  check(buyer.state.credits - before.credits === bundle.credits, "bundle Credits", buyer.state.credits - before.credits);
  check(buyer.state.bugBombs - before.bombs === 3 && buyer.state.patchKits - before.kits === 3, "bundle helpers");
  check(buyer.state.store.cosmetics.includes("gnome") && buyer.state.store.starterBought, "bundle gnome and bought flag");
  check(/Starter Bundle added/.test(buyer.shop.note), "bundle note", buyer.shop.note);
  check(!buyer.shop.starterOffered(), "bundle not offered after buying");
  await buyer.shop.restore();
  check(buyer.state.credits - before.credits === bundle.credits, "bundle not granted twice");

  // New install, same store account: the gnome comes back on Restore, the Credits don't.
  const reinstall = setup();
  reinstall.store.record(bundle.productId, reinstall.store.serverNow - 10 * DAY);
  reinstall.store.firstSeen = reinstall.store.serverNow;
  const credits = reinstall.state.credits;
  await reinstall.shop.restore();
  check(reinstall.state.store.cosmetics.includes("gnome") && reinstall.state.store.starterBought, "gnome restored on a new install");
  check(reinstall.state.credits === credits && reinstall.state.bugBombs === 0, "bundle Credits not re-granted on a new install");
}

// Rewarded ads scale with the season and the wave's clear bonus.
{
  const base = { credits: 0, store: emptyLedger(0) };
  check(rewardedCredits({ ...base, wave: 1 }) === 300, "rewarded floor in Season 1", rewardedCredits({ ...base, wave: 1 }));
  check(rewardedCredits({ ...base, wave: 1, season: 4 }) === 2550, "rewarded in Winter", rewardedCredits({ ...base, wave: 1, season: 4 }));
  const late = rewardedCredits({ ...base, wave: 100 });
  check(late > 300 && late % 50 === 0, "late waves pay a share of the clear bonus", late);
  check(rewardedCredits({ ...base, wave: 1, mode: "longNight", longNightWave: 100 }) === late, "Long Night uses its own wave");
  const { state, shop } = setup();
  state.season = 2;
  await shop.start();
  const before = state.credits;
  await shop.watchRewarded();
  check(state.credits - before === 750, "Season 2 rewarded ad pays 750", state.credits - before);
}

// The store's US prices are checked against the config's price points.
{
  const { store, shop } = setup();
  store.usdOverride = { [SMALL.productId]: 1.99 };
  await shop.start();
  check(shop.priceMismatches.join() === SMALL.productId, "price mismatch reported", shop.priceMismatches);
}

// Undo and Sell never take back real-money grants, and the store ledger survives them.
{
  const shedState = () => {
    const state = newGame();
    state.phase = "shed";
    state.credits = 100000;
    return state;
  };
  const bundle = MONETIZATION.products.starterBundle;

  // A Shed Bug Bomb, then the Starter Bundle: Undo can't roll the bundle's helpers back.
  {
    const { state, shop } = setup({ state: shedState() });
    await shop.start();
    state.campaignWave = 5;
    buy(state, "bugBomb");
    check(state.bugBombs === 1 && state.undo.length === 1, "Shed Bug Bomb bought with Undo", state.undo.length);
    await shop.buy(bundle.productId);
    check(state.bugBombs === 1 + bundle.bugBombs && state.patchKits === bundle.patchKits, "bundle helpers added");
    check(state.undo.length === 0, "bundle grant ends Undo", state.undo.length);
    undoPurchase(state);
    check(state.bugBombs === 1 + bundle.bugBombs && state.patchKits === bundle.patchKits, "Undo keeps the bundle helpers", [state.bugBombs, state.patchKits]);
  }

  // A Shed purchase, then a Credit pack, then Undo: the pack's Credits stay and the ledger is untouched.
  {
    const { state, shop } = setup({ state: shedState() });
    await shop.start();
    const start = state.credits;
    buy(state, "bugBomb");
    await shop.buy(SMALL.productId);
    const ledger = JSON.stringify(state.store);
    undoPurchase(state);
    check(state.credits === start + SMALL.baseCredits && state.bugBombs === 0, "Undo refunds the Shed price and keeps the pack", state.credits - start);
    check(JSON.stringify(state.store) === ledger, "Undo leaves the store ledger alone");
    reconcile(state, store_info(shop));
    check(state.credits === start + SMALL.baseCredits, "replayed history after Undo grants nothing");
  }

  // Bundle helpers were never paid for in the Shed, so they can't be sold for Credits.
  {
    const { state, shop } = setup({ state: shedState() });
    await shop.start();
    state.campaignWave = 5;
    await shop.buy(bundle.productId);
    const credits = state.credits;
    const quote = sellQuote(state, "bugBomb");
    sellItem(state, "bugBomb");
    check(state.credits === credits && state.bugBombs === bundle.bugBombs, "bundle Bug Bombs can't be sold", quote);
  }

  // The ledger survives a v16 save round trip next to the undo list.
  {
    const { state, shop } = setup({ state: shedState() });
    await shop.start();
    await shop.buy(SMALL.productId);
    buy(state, "patchKit");
    const loaded = migrateSave(JSON.parse(JSON.stringify(state)));
    check(JSON.stringify(loaded.store) === JSON.stringify(state.store), "store ledger survives the save with Undo", loaded.store);
  }
}

// Web build: no plugins, the store is disabled and every action is a safe no-op.
{
  const { state, shop } = setup({ noStore: true, noAds: true });
  check(!shop.enabled, "web: monetization disabled");
  await shop.start();
  await shop.buy(SMALL.productId);
  await shop.restore();
  await shop.watchRewarded();
  await shop.beforeWave();
  shop.waveFinished();
  check(state.credits === newGame().credits, "web: nothing granted");
  check(!shop.interstitialDue(), "web: no interstitials");
}

// Ledger defaults.
{
  const ledger = emptyLedger(123);
  check(ledger.since === 123 && ledger.grantedTx.length === 0 && !ledger.adsRemoved, "empty ledger");
}

// Malformed pack quotes are dropped the same way queued quotes are.
{
  const ledger = migrateLedger({
    quotes: { good: 1200, nan: Number.NaN, inf: Infinity, neg: -4, str: "900", zero: 0 },
    queuedQuotes: { good: [800, Number.NaN, 400] },
  });
  check(ledger.quotes.good === 1200 && ledger.queuedQuotes?.good?.join() === "800,400", "valid quotes survive migration", ledger);
  check(ledger.quotes.zero === 0, "a zero quote is kept", ledger.quotes);
  check(ledger.quotes.nan === undefined && ledger.quotes.inf === undefined && ledger.quotes.neg === undefined && ledger.quotes.str === undefined, "non-finite or non-numeric quotes are dropped", ledger.quotes);
}

// Native files carry the AdMob app IDs from the config file.
const applyScript = new URL("./apply-monetization-config.mjs", import.meta.url).pathname;
try {
  execFileSync(process.execPath, [applyScript, "--check"], { stdio: "pipe" });
} catch (error) {
  check(false, "native AdMob IDs match config", String(error.stderr ?? error));
}

// The release check refuses the RevenueCat Test Store key (the config ships with it), even with
// ALLOW_TEST_MONETIZATION=1, and placeholder keys, test ad IDs and testing mode unless that is set.
{
  const env = { ...process.env };
  delete env.ALLOW_TEST_MONETIZATION;
  const run = (extra) => {
    try {
      execFileSync(process.execPath, [applyScript, "--check", "--release"], { stdio: "pipe", env: { ...env, ...extra } });
      return "";
    } catch (error) {
      return String(error.stderr);
    }
  };
  check(MONETIZATION.revenueCat.useTestStore && MONETIZATION.revenueCat.testStoreApiKey.startsWith("test_"), "config ships with the Test Store for development");
  check(/useTestStore is true/.test(run({})), "release check refuses the Test Store", run({}));
  check(/useTestStore is true/.test(run({ ALLOW_TEST_MONETIZATION: "1" })), "ALLOW_TEST_MONETIZATION doesn't let the Test Store through");

  const config = (revenueCat, admob = {}) => ({ ...MONETIZATION, revenueCat: { ...MONETIZATION.revenueCat, ...revenueCat }, admob: { ...MONETIZATION.admob, ...admob } });
  const real = { useTestStore: false, iosApiKey: "appl_fixture01", androidApiKey: "goog_fixture01" };
  check(testStoreProblems(config(real)).length === 0, "real keys pass the Test Store check");
  check(/iosApiKey is a RevenueCat Test Store key/.test(testStoreProblems(config({ ...real, iosApiKey: "test_abc" })).join()), "a test_ key in iosApiKey is refused");
  check(/androidApiKey is a RevenueCat Test Store key/.test(testStoreProblems(config({ ...real, androidApiKey: "test_abc" })).join()), "a test_ key in androidApiKey is refused");
  check(MONETIZATION.legal.termsUrl === "https://swarmseasons.com/terms" && MONETIZATION.legal.privacyUrl === "https://swarmseasons.com/privacy", "Terms and Privacy point at swarmseasons.com");
  const placeholders = [...releaseProblems(config({ useTestStore: false })), ...releaseProblems({ ...config({ useTestStore: false }), legal: { termsUrl: "", privacyUrl: "" } })].join();
  check(/iosApiKey is a placeholder/.test(placeholders) && /test ID/.test(placeholders) && /testing is true/.test(placeholders), "release check refuses placeholders", placeholders);
  check(/privacyUrl is missing/.test(placeholders) && /termsUrl is missing/.test(placeholders), "release check wants https Terms and Privacy links", placeholders);
  const blank = releaseProblems({
    ...config({ useTestStore: false, iosApiKey: "", androidApiKey: "   " }, { testing: false, appId: { android: "", ios: "" }, rewardedUnit: { android: "", ios: "" }, interstitialUnit: { android: "", ios: "" } }),
    legal: { termsUrl: "http://example.com/terms", privacyUrl: "not-a-url" },
  }).join();
  check(/iosApiKey is empty/.test(blank) && /androidApiKey is empty/.test(blank), "release check refuses blank platform keys", blank);
  check(/admob.appId.android is empty/.test(blank) && /privacyUrl is missing/.test(blank) && /termsUrl is missing/.test(blank), "release check refuses blank ads and invalid legal URLs", blank);
  const malformed = releaseProblems(config(real, { testing: false, appId: { android: "ca-app-pub-1~1", ios: "goog_wrong" }, rewardedUnit: { android: "unit", ios: "ca-app-pub-1234567890123456~1234567890" }, interstitialUnit: { android: "ca-app-pub-1234567890123456/1234567890", ios: "ca-app-pub-1234567890123456/1234567890" } })).join();
  check(/malformed/.test(malformed), "release check refuses malformed AdMob IDs", malformed);
  check(/same ID on Android and iOS/.test(malformed), "release check refuses the same unit ID on both platforms", malformed);
  const swapped = releaseProblems(config({ useTestStore: false, iosApiKey: "goog_fixture01", androidApiKey: "appl_fixture01" })).join();
  check(/not a valid appl_ key/.test(swapped) && /not a valid goog_ key/.test(swapped), "release check refuses wrong-platform RevenueCat keys", swapped);
  const ready = { ...config(real, { testing: false, appId: { android: "ca-app-pub-1234567890123456~1234567890", ios: "ca-app-pub-1234567890123456~1234567891" }, rewardedUnit: { android: "ca-app-pub-1234567890123456/1234567890", ios: "ca-app-pub-1234567890123456/1234567891" }, interstitialUnit: { android: "ca-app-pub-1234567890123456/1234567892", ios: "ca-app-pub-1234567890123456/1234567893" } }), legal: { termsUrl: "https://example.com/terms", privacyUrl: "https://example.com/privacy" } };
  check(releaseProblems(ready).length === 0 && testStoreProblems(ready).length === 0, "a fully configured release passes", releaseProblems(ready));
  check(revenueCatKey("ios") === MONETIZATION.revenueCat.testStoreApiKey && revenueCatKey("android") === MONETIZATION.revenueCat.testStoreApiKey, "Test Store key used on both platforms in development");
  check(revenueCatKey("ios", config(real)) === "appl_fixture01" && revenueCatKey("android", config(real)) === "goog_fixture01", "platform keys used once the Test Store is off");
}

// Packaged checks inspect dist/ and the Capacitor-synced native web assets, not dist/ alone.
{
  const dir = mkdtempSync(join(tmpdir(), "swarm-packaged-"));
  const dist = join(dir, "dist");
  const android = join(dir, "android");
  const ios = join(dir, "ios");
  mkdirSync(dist);
  mkdirSync(android);
  mkdirSync(ios);
  writeFileSync(join(dist, "index.js"), "console.log('release')");
  writeFileSync(join(android, "index.js"), "const key = 'REPLACE_WITH_REVENUECAT';");
  writeFileSync(join(ios, "index.js"), "const ads = 'ca-app-pub-3940256099942544';");
  const trees = [
    { id: "dist", dir: pathToFileURL(`${dist}/`), missing: "dist/ is missing; run the native web build before packaging" },
    { id: "android", dir: pathToFileURL(`${android}/`), missing: "Android web assets are missing; run `npx cap sync android` so the packaged app matches the native build" },
    { id: "ios", dir: pathToFileURL(`${ios}/`), missing: "iOS web assets are missing; run `npx cap sync ios` so the packaged app matches the native build" },
  ];
  const both = packagedReleaseProblems({ trees }).join("\n");
  check(/synced android web assets still has placeholder RevenueCat keys/.test(both), "packaged check reads synced Android assets", both);
  check(/synced ios web assets still has Google's test AdMob IDs/.test(both), "packaged check reads synced iOS assets", both);
  const androidOnly = packagedReleaseProblems({ requireAndroid: true, trees }).join("\n");
  check(/synced android web assets still has placeholder/.test(androidOnly) && !/synced ios/.test(androidOnly), "Android packaged check stays on the Android assets", androidOnly);
  const missingAndroid = packagedReleaseProblems({
    requireAndroid: true,
    trees: trees.map((tree) => (tree.id === "android" ? { ...tree, dir: pathToFileURL(`${join(dir, "missing-android")}/`) } : tree)),
  }).join("\n");
  check(/Android web assets are missing/.test(missingAndroid), "Android release check requires cap sync", missingAndroid);
  rmSync(dir, { recursive: true, force: true });
}

function memoryStorage() {
  const map = new Map();
  return {
    failWrites: false,
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) {
      if (this.failWrites) throw new DOMException("quota", "QuotaExceededError");
      map.set(key, String(value));
    },
    removeItem(key) { map.delete(key); },
  };
}

// Checkout finishes after the game was replaced: the receipt and Credits go to the active game, in either callback order.
for (const order of ["response-first", "listener-first"]) {
  const clock = { now: Date.UTC(2026, 11, 25, 12) };
  const storage = memoryStorage();
  globalThis.localStorage = storage;
  allowSaves();
  let active = newGame();
  active.phase = "shed";
  active.season = 3;
  active.credits = 100000;
  active.store.since = clock.now;
  const original = active;
  const store = new FakeStore(clock);
  const host = {
    state: () => active,
    changed: () => writeSave(active),
    saveStatus: () => (savesBlocked() ? "blocked" : "saved"),
    now: () => clock.now,
  };
  const shop = new Monetization(host, store, null);
  await shop.start();
  let release;
  const purchase = store.purchase.bind(store);
  store.purchase = async (id) => {
    await new Promise((resolve) => (release = resolve));
    const result = await purchase(id);
    if (order === "listener-first") store.listener(store.info());
    return result;
  };
  const pending = shop.buy(SMALL.productId);
  active = newGame();
  active.phase = "shed";
  active.store = original.store;
  release();
  await pending;
  if (order === "response-first") store.listener(store.info());
  check(original.credits === 100000, `${order}: discarded game gets no Credits`, original.credits);
  check(active.credits === 6000 && active.store.grantedTx.length === 1, `${order}: active game gets one grant`, active.credits);
  const loaded = loadSave();
  check(loaded.status === "ok" && loaded.state.credits === 6000, `${order}: saved game has the Credits`, loaded);
  if (loaded.status === "ok") {
    active = loaded.state;
    await shop.restore();
    store.listener(store.info());
    check(active.credits === 6000 && active.store.grantedTx.length === 1, `${order}: reload and replay grant once`, active.credits);
  }
}

// Blocked or failing saves prevent checkout; Restore remains available.
for (const failure of ["blocked", "failed", "quote-write"]) {
  const clock = { now: Date.UTC(2026, 11, 25, 12) };
  const storage = memoryStorage();
  globalThis.localStorage = storage;
  allowSaves();
  const state = newGame();
  state.phase = "shed";
  state.campaignWave = 5;
  state.store.since = clock.now;
  let last = "saved";
  let failNext = false;
  const host = {
    state: () => state,
    changed: () => {
      if (failNext) {
        failNext = false;
        storage.failWrites = true;
        last = writeSave(state);
        storage.failWrites = false;
        return last;
      }
      last = writeSave(state);
      return last;
    },
    saveStatus: () => (savesBlocked() ? "blocked" : last),
    now: () => clock.now,
  };
  const store = new FakeStore(clock);
  const shop = new Monetization(host, store, null);
  await shop.start();
  if (failure === "blocked") blockSaves();
  if (failure === "failed") {
    storage.failWrites = true;
    host.changed();
  }
  for (const id of [SMALL.productId, MONETIZATION.products.starterBundle.productId]) {
    if (failure === "quote-write") failNext = true;
    await shop.buy(id);
    check(store.calls === 0, `${failure}: ${id} doesn't open checkout`, store.calls);
    check(/couldn't save|saving is off/.test(shop.note), `${failure}: explains why checkout is unavailable`, shop.note);
    check(state.store.quotes[id] === undefined && shop.busy === "", `${failure}: no quote left behind`, state.store.quotes);
  }
  let restored = 0;
  const restore = store.restore.bind(store);
  store.restore = async () => {
    restored += 1;
    return restore();
  };
  await shop.restore();
  check(restored === 1, `${failure}: Restore still works`);
  allowSaves();
  storage.failWrites = false;
  host.changed();
  await shop.buy(SMALL.productId);
  check(store.calls === 1 && state.credits === SMALL.baseCredits, `${failure}: buying works once saving recovers`, state.credits);
}

// A failed write after payment is retried; persistent failure shows a recovery status until saving works.
for (const mode of ["transient", "persistent", "listener"]) {
  const clock = { now: Date.UTC(2026, 11, 25, 12) };
  const storage = memoryStorage();
  globalThis.localStorage = storage;
  allowSaves();
  const state = newGame();
  state.phase = "shed";
  state.store.since = clock.now;
  let failuresLeft = 0;
  let attempts = 0;
  let last = "saved";
  const host = {
    state: () => state,
    changed: () => {
      attempts += 1;
      storage.failWrites = failuresLeft > 0;
      if (failuresLeft > 0) failuresLeft -= 1;
      const result = writeSave(state);
      storage.failWrites = false;
      shop.noteSave(result);
      last = result;
      return result;
    },
    saveStatus: () => last,
    now: () => clock.now,
  };
  const store = new FakeStore(clock);
  const shop = new Monetization(host, store, null);
  await shop.start();
  const purchase = store.purchase.bind(store);
  store.purchase = async (id) => {
    const result = await purchase(id);
    failuresLeft = mode === "transient" ? 1 : 100;
    if (mode === "listener") store.listener(store.info());
    return result;
  };
  const before = attempts;
  await shop.buy(SMALL.productId);
  check(state.credits === SMALL.baseCredits, `${mode}: purchase granted in memory`);
  if (mode === "transient") {
    const loaded = loadSave();
    check(loaded.status === "ok" && loaded.state.credits === SMALL.baseCredits, "transient: retry saves the purchase", loaded);
    check(shop.saveRecovery === "", "transient: no warning after successful retry", shop.saveRecovery);
    check(attempts - before >= 3, "transient: write retried", attempts - before);
  } else {
    check(/couldn't save/.test(shop.saveRecovery), `${mode}: recovery status shown`, shop.saveRecovery);
    const loaded = loadSave();
    check(loaded.status === "ok" && loaded.state.credits === 0, `${mode}: failed writes left the old save`, loaded);
    failuresLeft = 0;
    host.changed();
    const recovered = loadSave();
    check(recovered.status === "ok" && recovered.state.credits === SMALL.baseCredits && recovered.state.store.grantedTx.length === 1, `${mode}: later save keeps one grant`);
    check(shop.saveRecovery === "", `${mode}: recovery clears the warning`, shop.saveRecovery);
    reconcile(recovered.state, store.info());
    check(recovered.state.credits === SMALL.baseCredits, `${mode}: replay doesn't grant twice`);
  }
}

// A later cancelled checkout doesn't change an earlier pending purchase's quote, across reloads.
for (const order of ["listener", "restore"]) {
  const { state, store, shop } = setup();
  state.season = 2;
  await shop.start();
  store.next = "pending";
  await shop.buy(SMALL.productId);
  state.season = 3;
  store.next = "cancelled";
  await shop.buy(SMALL.productId);
  check(state.store.quotes[SMALL.productId] === 3000, "cancelled checkout keeps the earlier quote", state.store);
  const loaded = migrateSave(JSON.parse(JSON.stringify(state)));
  Object.assign(state, loaded);
  // The host still points at `state`; Object.assign copied the reloaded fields into it.
  if (order === "listener") {
    store.record(SMALL.productId);
    store.listener(store.info());
  } else {
    store.record(SMALL.productId);
    await shop.restore();
  }
  check(state.credits === 3000, `${order}: pending purchase pays its original quote`, state.credits);
  check(state.store.quotes[SMALL.productId] === undefined, `${order}: quote cleared`);
}

// Two unresolved purchases of one pack each keep their own quote.
for (const order of ["response", "listener", "both"]) {
  const { state, store, shop } = setup();
  state.season = 2;
  await shop.start();
  store.next = "pending";
  await shop.buy(SMALL.productId);
  state.season = 3;
  const purchase = store.purchase.bind(store);
  store.purchase = async (id) => {
    store.serverNow += 1000;
    if (order === "both") store.record(id, store.serverNow - 500);
    const result = await purchase(id);
    if (order === "listener" || order === "both") store.listener(store.info());
    return result;
  };
  await shop.buy(SMALL.productId);
  if (order === "both") {
    check(state.credits === 9000, "both purchases pay their own quotes", state.credits);
  } else {
    check(state.credits === 6000, `${order}: new purchase pays the current quote`, state.credits);
    const loaded = migrateSave(JSON.parse(JSON.stringify(state)));
    check(loaded.store.quotes[SMALL.productId] === 3000, `${order}: earlier quote survives reload`, loaded.store);
    Object.assign(state, loaded);
    store.record(SMALL.productId);
    store.listener(store.info());
    check(state.credits === 9000, `${order}: earlier purchase pays its original quote`, state.credits);
  }
}

// Cancelling a checkout leaves no quote, so a later purchase in another season pays what its card shows.
{
  const { state, store, shop } = setup();
  await shop.start();
  store.next = "cancelled";
  await shop.buy(SMALL.productId);
  check(state.store.quotes[SMALL.productId] === undefined, "cancelled checkout removes its quote");
  state.season = 2;
  await shop.buy(SMALL.productId);
  check(state.credits === 3000, "purchase after cancellation pays the current amount", state.credits);
}

/* ---------- Swarm Seasons Pro ---------- */

const YEARLY = "$rc_annual";
const MONTHLY = "$rc_monthly";
const LIFETIME = "$rc_lifetime";
const BONUS = MONETIZATION.pro.dailyBaseCredits;

// The Pro catalog and bonus: three plans, the bonus scales with the season, and a month of it stays under the $19.99 pack.
{
  check(MONETIZATION.pro.plans.map((p) => `${p.productId}:${p.plan}`).join() === "monthly:monthly,yearly:yearly,lifetime:lifetime", "Pro products monthly, yearly, lifetime");
  check(MONETIZATION.pro.plans.every((p) => STANDARD_USD_POINTS.includes(p.usd)), "Pro prices are standard points");
  check(proDailyCredits(1) === 500 && proDailyCredits(2) === 1250 && proDailyCredits(4) === 4250, "Pro bonus scales with the season", [1, 2, 3, 4].map(proDailyCredits));
  check(BONUS * 30 < MONETIZATION.products.creditPacks[3].baseCredits, "a month of Pro bonuses pays less than the Barrel");
  const broken = { ...MONETIZATION, pro: { ...MONETIZATION.pro, dailyBaseCredits: 2000 } };
  check(catalogProblems(broken).some((p) => /Pro daily bonus/.test(p)), "an oversized Pro bonus is a catalog problem");
  check(usdOf("monthly") === 9.99 && usdOf("yearly:base") === 79.99 && usdOf("lifetime") === 99.99, "Pro prices match the Test Store, with Play base plans");
}

// Buying Pro: ads off, today's bonus once, and replays (listener, restore, refresh, reload) add nothing.
{
  const { state, store, shop, clock } = setup();
  await shop.start();
  check(shop.proOffers.map((o) => o.plan).join() === "monthly,yearly,lifetime", "Pro offers load from the offering in order", shop.proOffers);
  const before = state.credits;
  await shop.buyPro(YEARLY);
  check(state.store.pro && state.store.adsRemoved && !state.store.removeAdsOwned, "Pro turns ads off without owning Remove ads", state.store);
  check(state.store.proWillRenew && state.store.proExpiresAt > clock.now && state.store.proProduct === "yearly:base", "Pro renewal details cached", state.store);
  check(state.credits === before + BONUS && state.store.proCredits === BONUS, "first day's bonus granted on purchase", state.credits - before);
  check(/Welcome to Swarm Seasons Pro/.test(shop.note) && shop.busy === "", "Pro welcome note", shop.note);
  state.wave = 20;
  state.phase = "result";
  state.store.adLevelsByMode = { "campaign:1": 5 };
  state.store.wavesSinceInterstitial = 5;
  check(!shop.interstitialDue(), "no interstitials with Pro");
  store.listener(store.info());
  await shop.restore();
  check(/Swarm Seasons Pro is active/.test(shop.note), "restore names Pro", shop.note);
  reconcile(state, await store.refresh());
  const reloaded = migrateSave(JSON.parse(JSON.stringify(state)));
  check(reloaded.store.pro && reloaded.store.proBonusDay === state.store.proBonusDay, "Pro survives a reload", reloaded.store);
  check(reconcile(reloaded, store.info()).proBonus === 0, "reloaded save doesn't claim today again");
  check(state.credits === before + BONUS, "replays add no second bonus", state.credits - before);

  // A new day: refreshPro asks RevenueCat, grants once, notifies, and is throttled.
  clock.now += DAY;
  store.serverNow += DAY;
  const refreshes = store.refreshes ?? 0;
  shop.refreshPro();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(state.credits === before + 2 * BONUS, "next day's bonus arrives", state.credits - before);
  check(/today's Swarm Seasons Pro bonus/.test(shop.note), "bonus note", shop.note);
  shop.refreshPro();
  check(store.refreshes === refreshes + 1, "refreshes are throttled to one a minute", store.refreshes);

  // Device clock wound ahead while RevenueCat's day hasn't changed: a refresh, but no grant.
  clock.now += 3 * DAY;
  shop.refreshPro();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(state.credits === before + 2 * BONUS, "device clock ahead claims nothing", state.credits - before);
  shop.refreshPro();
  check(store.refreshes === refreshes + 2, "Pro checks are throttled", store.refreshes);

  // Missed days aren't paid later; the season multiplier applies on the day of the grant.
  store.serverNow += 5 * DAY;
  state.season = 3;
  reconcile(state, store.info());
  check(state.credits === before + 2 * BONUS + proDailyCredits(3), "missed days not back-paid; season scales", state.credits - before);
  check(reconcile(state, { ...store.info(), requestDate: new Date(store.serverNow - 2 * DAY).toISOString() }).proBonus === 0, "an older server date claims nothing");
  check(reconcile(state, { ...store.info(), requestDate: null }).proBonus === 0, "no server date, no grant");

  // Pro lapses: ads come back, no more bonuses.
  store.pro = null;
  store.serverNow += DAY;
  const lapsed = reconcile(state, store.info());
  check(lapsed.proChanged && !state.store.pro && !state.store.adsRemoved && lapsed.proBonus === 0, "lapsed Pro turns ads back on", lapsed);
}

// Review finding 3: a same-day lapse is found on the next Store open, after today's bonus was claimed.
{
  const { state, store, shop, clock } = setup();
  await shop.start();
  await shop.buyPro(MONTHLY);
  const credits = state.credits;
  store.pro = null;
  clock.now += 2 * 60 * 1000;
  const refreshes = store.refreshes ?? 0;
  shop.retryStore();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(store.refreshes === refreshes + 1 && !state.store.pro && !state.store.adsRemoved, "same-day lapse found on Store open", state.store.pro);
  check(state.credits === credits, "the refresh pays no second bonus");
  shop.retryStore();
  check(store.refreshes === refreshes + 1, "no refreshes without Pro");
}

// Review finding 1: when Pro lapses after a launch with Pro, the ad consent flow and interstitials come back.
{
  const { state, store, shop, ads, clock } = setup();
  store.subscribe(MONETIZATION.pro.plans[0]);
  state.store.pro = true;
  state.store.adsRemoved = true;
  await shop.start();
  check(ads.prepared === 0, "launch with Pro skips ad consent");
  store.pro = null;
  store.listener(store.info());
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(ads.prepared === 1 && shop.consent?.canRequestAds, "Pro lapse prepares ads", ads.prepared);
  check(ads.audiences.at(-1) === "13plus", "ads prepared for the player's age group", ads.audiences);
  state.wave = 20;
  state.phase = "result";
  state.store.adLevelsByMode = { "campaign:1": 5 };
  state.store.wavesSinceInterstitial = 5;
  state.store.lastInterstitialAt = clock.now - DAY;
  check(shop.interstitialDue(), "interstitials due again after Pro lapses");

  const owner = setup();
  owner.store.noAds = true;
  owner.store.subscribe(MONETIZATION.pro.plans[0]);
  Object.assign(owner.state.store, { pro: true, adsRemoved: true, removeAdsOwned: true });
  await owner.shop.start();
  owner.store.pro = null;
  owner.store.listener(owner.store.info());
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(owner.ads.prepared === 0 && owner.state.store.adsRemoved, "Remove ads owners still skip ad consent after Pro lapses", owner.ads.prepared);
}

// No age answer yet: a Pro lapse asks for nothing until the age group is known.
{
  const { state, store, shop, ads } = setup();
  shop.audience = null;
  store.subscribe(MONETIZATION.pro.plans[0]);
  Object.assign(state.store, { pro: true, adsRemoved: true });
  await shop.start();
  store.pro = null;
  store.listener(store.info());
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(ads.prepared === 0, "no ad consent before the age answer", ads.prepared);
  shop.setAudience("under13");
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(ads.prepared === 1 && ads.audiences[0] === "under13", "age answer then prepares child-directed ads", ads.audiences);
}

// Review finding 4: a failed offering is retried on Store reopen; packs stay available meanwhile.
{
  const { shop, store } = setup();
  let calls = 0;
  const offering = store.proOffering.bind(store);
  store.proOffering = async () => {
    calls += 1;
    if (calls === 1) throw new Error("timeout");
    return offering();
  };
  await shop.start();
  check(shop.storeState === "ready" && shop.proOffers.length === 0 && shop.prices[SMALL.productId], "packs ready while the offering failed");
  shop.retryStore();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(calls === 2 && shop.proOffers.length === 3, "offering retried on Store reopen", calls);
  shop.retryStore();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(calls === 2, "a loaded offering isn't fetched again", calls);
}

// Review finding 5: a cancellation while Pro stays active is saved and survives reload.
{
  const { state, store, shop, saves } = setup();
  await shop.start();
  await shop.buyPro(YEARLY);
  const before = saves();
  const ends = state.store.proExpiresAt;
  store.pro = { ...store.pro, willRenew: false };
  store.listener(store.info());
  check(saves() > before && state.store.pro && !state.store.proWillRenew, "listener cancellation saves", saves() - before);
  const reloaded = migrateSave(JSON.parse(JSON.stringify(state)));
  check(reloaded.store.pro && !reloaded.store.proWillRenew && reloaded.store.proExpiresAt === ends, "end date and renewal survive reload", reloaded.store);
  const replay = reconcile(state, store.info());
  check(!replay.proUpdated, "an unchanged entitlement reports no update");
}

// Remove ads stays when Pro lapses.
{
  const { state, store, shop } = setup();
  store.noAds = true;
  store.subscribe(MONETIZATION.pro.plans[0]);
  await shop.start();
  check(state.store.pro && state.store.removeAdsOwned, "Pro and Remove ads together");
  store.pro = null;
  reconcile(state, store.info());
  check(state.store.adsRemoved && !state.store.pro, "Remove ads keeps ads off after Pro lapses");
}

// Lifetime: no expiry, its transaction isn't a Credit grant.
{
  const { state, store, shop } = setup();
  await shop.start();
  const before = state.credits;
  await shop.buyPro(LIFETIME);
  check(state.store.pro && state.store.proExpiresAt === 0 && state.store.proProduct === "lifetime", "lifetime Pro has no expiry", state.store);
  check(state.credits === before + BONUS && state.store.grantedTx.length === 0 && state.store.boughtCredits === 0, "lifetime grants only the daily bonus", state.store);
  await shop.buyPro(MONTHLY);
  check(store.calls === 1, "no second Pro purchase while Pro is active", store.calls);
}

// Cancel, network and generic errors; pending clears later through the listener; already owned restores.
for (const [kind, pattern] of [
  ["cancelled", /cancelled/],
  ["network", /No connection/],
  ["error", /Something went wrong/],
  ["notAllowed", /turned off/],
]) {
  const { state, shop, store } = setup();
  await shop.start();
  store.next = kind;
  const before = state.credits;
  await shop.buyPro(MONTHLY);
  check(!state.store.pro && state.credits === before && pattern.test(shop.note) && shop.busy === "", `Pro ${kind}: no change`, shop.note);
}
{
  const { state, shop, store, notices } = setup();
  await shop.start();
  store.next = "pending";
  await shop.buyPro(MONTHLY);
  check(!state.store.pro && /Pro turns on as soon as it clears/.test(shop.note), "Pro pending note", shop.note);
  store.subscribe(MONETIZATION.pro.plans[0]);
  store.listener(store.info());
  check(state.store.pro && state.store.proCredits === BONUS && notices.some((n) => /Pro bonus/.test(n)), "pending Pro clears via the listener", notices);
}
{
  const { state, shop, store } = setup();
  await shop.start();
  store.subscribe(MONETIZATION.pro.plans[1]);
  store.next = "owned";
  await shop.buyPro(YEARLY);
  check(state.store.pro && /Swarm Seasons Pro is active/.test(shop.note), "already-subscribed purchase restores", shop.note);
}

// Purchases need a working save, Pro included.
{
  const { state, shop, store } = setup({ saveStatus: () => "failed" });
  await shop.start();
  await shop.buyPro(YEARLY);
  await shop.showPaywall();
  check(!state.store.pro && store.calls === 0 && !store.paywalls && /couldn't save/.test(shop.note), "no Pro checkout without a save", shop.note);
}

// The Paywall: cancelled changes nothing; purchased grants once even though the listener saw it first;
// restored; shown only while Pro is inactive (presentPaywallIfNeeded); errors get a neutral note.
{
  const { state, shop, store } = setup();
  await shop.start();
  await shop.showPaywall();
  check(!state.store.pro && shop.note === "" && shop.busy === "", "paywall closed: no change", shop.note);
  store.paywallOutcome = "purchased";
  const before = state.credits;
  await shop.showPaywall();
  check(state.store.pro && state.credits === before + BONUS && /Welcome.*\+500 Credits/.test(shop.note), "paywall purchase: Pro and one bonus, named in the note", shop.note);
  await shop.showPaywall();
  check(/already active/.test(shop.note) && state.credits === before + BONUS, "paywall not shown with Pro", shop.note);
}
{
  const { state, shop, store } = setup();
  await shop.start();
  store.paywallOutcome = "restored";
  store.restorablePro = true;
  await shop.showPaywall();
  check(state.store.pro && /Restored/.test(shop.note), "paywall restore", shop.note);
  const failed = setup();
  await failed.shop.start();
  failed.store.paywallOutcome = "error";
  await failed.shop.showPaywall();
  check(/couldn't open/.test(failed.shop.note) && failed.shop.busy === "", "paywall error note", failed.shop.note);
}

// No published paywall (offering metadata unset): no Paywall, the plan rows still sell Pro.
{
  const { state, shop, store } = setup();
  store.paywallPublished = false;
  await shop.start();
  check(!shop.hasPaywall && shop.proOffers.length === 3, "no published paywall: plans only", shop.proOffers.length);
  await shop.showPaywall();
  check(!store.paywalls && shop.busy === "", "no paywall is presented without a published one");
  await shop.buyPro(MONTHLY);
  check(state.store.pro && state.credits === newGame().credits + BONUS, "Pro bought from a plan row without a paywall");
}
{
  const { shop, store } = setup();
  await shop.start();
  check(shop.hasPaywall, "published paywall is offered");
  store.paywallOutcome = "error";
  await shop.showPaywall();
  check(/Pick a plan below/.test(shop.note), "paywall error points at the plans", shop.note);
}

// Customer Center that can't open (and no store page to fall back to) explains where to manage Pro.
{
  const { state, shop, store } = setup();
  store.subscribe(MONETIZATION.pro.plans[2]);
  await shop.start();
  store.customerCenter = async () => {
    throw new Error("Customer Center not available");
  };
  await shop.manageSubscription();
  check(state.store.pro && /App Store or Google Play/.test(shop.note) && shop.busy === "", "Customer Center failure note", shop.note);
}

// Customer Center: cancelling keeps Pro until it expires, and the card learns it won't renew.
{
  const { state, shop, store } = setup();
  store.subscribe(MONETIZATION.pro.plans[0]);
  await shop.start();
  store.cancelInCenter = true;
  await shop.manageSubscription();
  check(store.centers === 1 && state.store.pro && !state.store.proWillRenew && shop.busy === "", "cancel in Customer Center keeps Pro to term", state.store);
  // Pro ends while the Center is open and the listener reports it before the Center closes.
  store.customerCenter = async () => {
    store.pro = null;
    store.listener(store.info());
  };
  await shop.manageSubscription();
  check(!state.store.pro && !state.store.adsRemoved && /has ended/.test(shop.note), "Pro ended in Customer Center says so", shop.note);
}

// No default offering: the plan rows disappear, packs still sell.
{
  const { state, shop, store } = setup();
  store.noOffering = true;
  await shop.start();
  check(shop.storeState === "ready" && shop.proOffers.length === 0, "missing offering leaves the store usable");
  await shop.buy(SMALL.productId);
  check(state.credits === newGame().credits + SMALL.baseCredits, "packs still sell without an offering");
}

// A v25 save with Remove ads keeps it as Remove ads (not Pro) after the v26 migration, and keeps its settings.
{
  const old = newGame();
  old.version = 25;
  old.settings.gameplay.hints = false;
  old.store = { ...old.store, adsRemoved: true };
  for (const key of ["removeAdsOwned", "pro", "proProduct", "proExpiresAt", "proWillRenew", "proBonusDay", "proCredits"]) delete old.store[key];
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.version === SAVE_VERSION && SAVE_VERSION === 29, "save moves to the current version (v29)", migrated.version);
  check(migrated.settings.gameplay.hints === false, "v25 settings survive the v26 migration", migrated.settings);
  check(migrated.store.removeAdsOwned && migrated.store.adsRemoved && !migrated.store.pro && migrated.store.proBonusDay === "", "v25 Remove ads migrates", migrated.store);
  const again = migrateSave(JSON.parse(JSON.stringify({ ...migrated, store: { ...migrated.store, removeAdsOwned: false, adsRemoved: true, pro: true } })));
  check(!again.store.removeAdsOwned, "migration runs once: a v26 Pro-only ledger isn't turned into Remove ads");
}

// Undo after a Pro bonus keeps the bonus.
{
  const { state, store } = setup();
  state.phase = "shed";
  state.credits = 50_000;
  check(buy(state, "bugBomb") === "Bought", "bought a helper");
  store.subscribe(MONETIZATION.pro.plans[0]);
  const credits = state.credits;
  reconcile(state, store.info());
  undoPurchase(state);
  check(state.credits === 50_000 + BONUS && credits + BONUS < state.credits, "Undo keeps the Pro bonus", state.credits);
}

if (failures) {
  console.error(`${failures} monetization check(s) failed`);
  process.exit(1);
}
console.log("monetization: all checks passed");
