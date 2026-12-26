// Purchase granting, restore, pending purchases, ad caps and interstitial gating, with the RevenueCat and
// AdMob plugins replaced by in-memory fakes. Run: npx tsx scripts/sim-monetization.mjs
import { execFileSync } from "node:child_process";
import { SAVE_VERSION } from "../src/data.ts";
import { migrateSave, newGame } from "../src/game.ts";
import { MONETIZATION } from "../src/monetization/config.ts";
import { Monetization, StoreError } from "../src/monetization/controller.ts";
import { emptyLedger, grantTransaction, interstitialDue, reconcile } from "../src/monetization/ledger.ts";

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

/** Fake RevenueCat: keeps a transaction history like CustomerInfo.nonSubscriptionTransactions. */
class FakeStore {
  constructor(clock) {
    this.clock = clock;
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
    };
  }
  record(productId, at = this.clock.now) {
    this.seq += 1;
    const tx = { transactionIdentifier: `tx-${this.seq}`, productIdentifier: productId, purchaseDate: new Date(at).toISOString() };
    this.txs.push(tx);
    if (productId === NO_ADS) this.noAds = true;
    return tx;
  }
  async start(onInfo) {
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
  const shop = new Monetization(host, store, ads);
  return { clock, state, store, ads, shop, saves: () => saves };
}

// Buying a pack adds its Credits once, persists the transaction ID, and saves.
{
  const { state, store, shop, saves } = setup();
  await shop.start();
  const before = state.credits;
  await shop.buy(SMALL.productId);
  check(state.credits === before + SMALL.credits, "pack adds credits", state.credits - before);
  check(state.store.grantedTx.length === 1, "pack tx recorded", state.store.grantedTx);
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
try {
  execFileSync(process.execPath, [new URL("./apply-monetization-config.mjs", import.meta.url).pathname, "--check"], { stdio: "pipe" });
} catch (error) {
  check(false, "native AdMob IDs match config", String(error.stderr ?? error));
}

if (failures) {
  console.error(`${failures} monetization check(s) failed`);
  process.exit(1);
}
console.log("monetization: all checks passed");
