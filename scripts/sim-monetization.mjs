// Purchase granting, restore, pending purchases, ad caps and interstitial gating, with the RevenueCat and
// AdMob plugins replaced by in-memory fakes. Run: npx tsx scripts/sim-monetization.mjs
import { execFileSync } from "node:child_process";
import { SAVE_VERSION } from "../src/data.ts";
import { migrateSave, newGame } from "../src/game.ts";
import { MONETIZATION } from "../src/monetization/config.ts";
import { Monetization, StoreError } from "../src/monetization/controller.ts";
import { emptyLedger, grantTransaction, interstitialDue, reconcile } from "../src/monetization/ledger.ts";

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
    this.next = null;
    this.listener = null;
    this.seq = 0;
    this.calls = 0;
  }
  info() {
    return {
      entitlements: { active: this.noAds ? { [ENT]: { identifier: ENT } } : {} },
      nonSubscriptionTransactions: this.txs.map((tx) => ({ ...tx })),
      firstSeen: new Date(this.firstSeen).toISOString(),
    };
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
    return ids.map((identifier) => ({ identifier, priceString: "$X.XX" }));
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
    this.rewarded = [];
    this.interstitials = 0;
    this.closeEarly = false;
    this.noFill = false;
  }
  async prepare() {
    this.prepared += 1;
    return this.consent;
  }
  async showPrivacyOptions() {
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

function setup(options = {}) {
  const clock = { now: Date.UTC(2026, 11, 25, 12) };
  const state = options.state ?? newGame();
  state.store.since = options.since ?? clock.now;
  let saves = 0;
  const host = { state: () => state, changed: () => (saves += 1), now: () => clock.now };
  const store = options.noStore ? null : new FakeStore(clock);
  const ads = options.noAds ? null : new FakeAds();
  const shop = new Monetization(host, store, ads, { beforeWaveTimeoutMs: options.timeoutMs ?? 200 });
  return { clock, state, store, ads, shop, saves: () => saves };
}

// Buying a pack adds its Credits once, persists the transaction ID, and saves.
{
  const { state, store, shop, saves } = setup();
  await shop.start();
  const before = state.credits;
  await shop.buy(SMALL.productId);
  check(state.credits === before + SMALL.credits, "pack adds credits once (store ID and RevenueCat ID differ)", state.credits - before);
  check(state.store.grantedTx.length === 1 && state.store.grantedTx[0].startsWith("rc_"), "RevenueCat tx recorded", state.store.grantedTx);
  check(new RegExp(`\\+${SMALL.credits.toLocaleString("en-US")} Credits`).test(shop.note), "note shows one pack", shop.note);
  check(state.store.boughtCredits === SMALL.credits, "boughtCredits counts the pack");
  check(saves() > 0, "purchase saves");
  check(shop.busy === "", "busy cleared after purchase");
  // RevenueCat re-sends the same history (listener, launch, restore): nothing is added again.
  store.listener(store.info());
  await shop.restore();
  const again = reconcile(state, store.info());
  check(state.credits === before + SMALL.credits, "no double grant on replays", state.credits - before);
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
  check(state.credits === before + LARGE.credits, "listener-first purchase granted once", state.credits - before);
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
  check(state.credits === before + SMALL.credits, "skewed clock: pending purchase still credited", state.credits - before);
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
  check(state.credits === before + SMALL.credits, "unfinished purchase credited on launch", state.credits - before);
  await shop.start();
  check(state.credits === before + SMALL.credits, "second launch does not re-credit");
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
  check(state.credits === before + SMALL.credits, "pending credited when it clears", state.credits - before);
  store.listener(store.info());
  check(state.credits === before + SMALL.credits, "cleared pending credited once");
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
  const capped = before + MONETIZATION.rewarded.perDay * MONETIZATION.rewarded.credits;
  check(state.credits === capped, "rewarded capped per day", state.credits - before);
  check(shop.rewardedLeft() === 0, "none left today");
  clock.now += DAY;
  check(shop.rewardedLeft() === MONETIZATION.rewarded.perDay, "cap resets next day");
  await shop.watchRewarded();
  check(state.credits === capped + MONETIZATION.rewarded.credits, "rewarded works next day");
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
  state.store.wavesSinceInterstitial = 99;
  check(!shop.interstitialDue(), "no interstitial without consent");
}

// Interstitials: never during a wave, not in early waves, every few waves, with a minimum gap.
{
  const { clock, state, ads, shop } = setup();
  await shop.start();
  const rule = MONETIZATION.interstitial;
  state.wave = rule.fromWave - 1;
  state.phase = "result";
  for (let i = 0; i < rule.everyWaves; i++) shop.waveFinished();
  check(!shop.interstitialDue(), "no interstitial before fromWave");
  state.wave = rule.fromWave;
  check(shop.interstitialDue(), "interstitial due after enough waves");
  state.phase = "play";
  check(!shop.interstitialDue(), "never during a wave");
  check(!interstitialDue(state.store, { phase: "resume", wave: 40 }, clock.now), "never on the resume screen");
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

// Wave start from the Shed with a slow interstitial: taps during the ad are ignored, the wave starts once
// after the ad, and not at all if the screen changed meanwhile.
{
  const { state, ads, shop } = setup();
  await shop.start();
  state.wave = 30;
  state.phase = "shed";
  state.store.wavesSinceInterstitial = 99;
  ads.interstitialDelay = 50;
  let starts = 0;
  const start = () => (starts += 1);
  check(shop.gateWaveStart(start, () => state.phase === "shed"), "first tap waits for the ad");
  check(shop.adBeforeWave, "ad pending flag set");
  check(shop.gateWaveStart(start, () => true), "second tap during the ad is swallowed");
  await new Promise((resolve) => setTimeout(resolve, 120));
  check(starts === 1 && !shop.adBeforeWave, "wave starts exactly once after the ad", starts);
  check(ads.interstitials === 1, "one interstitial", ads.interstitials);

  state.store.wavesSinceInterstitial = 99;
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
  state.wave = 30;
  state.phase = "result";
  state.store.wavesSinceInterstitial = 99;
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
  check(state.credits === before + MONETIZATION.rewarded.credits, "rewarded uses consent from Privacy choices", shop.note);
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

// Native files carry the AdMob app IDs from the config file.
const applyScript = new URL("./apply-monetization-config.mjs", import.meta.url).pathname;
try {
  execFileSync(process.execPath, [applyScript, "--check"], { stdio: "pipe" });
} catch (error) {
  check(false, "native AdMob IDs match config", String(error.stderr ?? error));
}

// The release check refuses placeholder keys, test ad IDs and testing mode (the config ships with all three).
{
  const env = { ...process.env };
  delete env.ALLOW_TEST_MONETIZATION;
  let refused = "";
  try {
    execFileSync(process.execPath, [applyScript, "--check", "--release"], { stdio: "pipe", env });
  } catch (error) {
    refused = String(error.stderr);
  }
  check(/iosApiKey is a placeholder/.test(refused) && /test ID/.test(refused) && /testing is true/.test(refused), "release check refuses placeholders", refused);
  try {
    execFileSync(process.execPath, [applyScript, "--check", "--release"], { stdio: "pipe", env: { ...env, ALLOW_TEST_MONETIZATION: "1" } });
  } catch (error) {
    check(false, "ALLOW_TEST_MONETIZATION lets a test build through", String(error.stderr));
  }
}

if (failures) {
  console.error(`${failures} monetization check(s) failed`);
  process.exit(1);
}
console.log("monetization: all checks passed");
