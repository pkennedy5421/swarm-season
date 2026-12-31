// Checks the cloud save rules in src/account/sync.ts and the RevenueCat account link in the store controller.
// Usage: npx tsx scripts/sim-account-sync.mjs
import { SAVE_VERSION } from "../src/data.ts";
import { migrateSave, newGame } from "../src/game.ts";
import { decide, fingerprint, hasProgress, mergePurchases, metaFor, moreProgress } from "../src/account/sync.ts";
import { Monetization } from "../src/monetization/controller.ts";
import { dropLatestQuote, emptyLedger, grantTransaction, quotePack, reconcile } from "../src/monetization/ledger.ts";
import { buy } from "../src/game.ts";
import { undoPurchase } from "../src/sell.ts";
import { MONETIZATION } from "../src/monetization/config.ts";

let failures = 0;
let checks = 0;
function check(ok, label, detail) {
  checks += 1;
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail ?? "");
  }
}

const USER = "user-1";
const clone = (value) => JSON.parse(JSON.stringify(value));
function save(edit = () => {}) {
  const state = newGame();
  edit(state);
  return state;
}
const raw = (state) => JSON.stringify(state);
const cloudOf = (state, rev) => ({ exists: true, save: raw(state), rev });
const empty = { exists: false, rev: 0 };

const fresh = save();
const played = save((s) => {
  s.wave = 12;
  s.stars = Array.from({ length: 11 }, () => 3);
  s.credits = 9000;
  s.lastActiveAt = 1_000;
});
const furtherCloud = save((s) => {
  s.wave = 30;
  s.stars = Array.from({ length: 29 }, () => 2);
  s.lastActiveAt = 500;
});

// --- progress and fingerprints -------------------------------------------------------------------------------
check(!hasProgress(fresh), "a new game has no progress");
check(!hasProgress(save((s) => ((s.wave = 2), (s.stars = [3])))), "only wave 1 cleared doesn't count (new devices play it before Sign in)");
check(hasProgress(played), "wave 12 has progress");
check(hasProgress(save((s) => (s.store.boughtCredits = 500))), "a purchase counts as progress");
check(fingerprint(played) === fingerprint({ ...played, lastActiveAt: 99 }), "fingerprint ignores the activity clock");
check(fingerprint(played) !== fingerprint({ ...played, credits: 1 }), "fingerprint sees Credits");
{
  // phaseAfterLoad on another device: Overnight Catch screen, its pending Credits, cleared Undo.
  const reopened = { ...clone(played), phase: "catch", uiReturn: "shed", pendingCatch: 24, undo: [], lastActiveAt: 77 };
  check(fingerprint(played) === fingerprint(reopened), "just opening the game doesn't count as a change");
  check(decide(raw(reopened), cloudOf(furtherCloud, 6), metaFor(USER, 4, played, 0), USER, SAVE_VERSION).kind === "pull", "a device that only reopened the game takes newer cloud progress");
}
check(moreProgress(played, furtherCloud) === "cloud", "more stars wins");
check(moreProgress(save((s) => (s.lastActiveAt = 9)), save((s) => (s.lastActiveAt = 3))) === "local", "a tie goes to the most recent play");

// --- decisions -----------------------------------------------------------------------------------------------
check(decide(null, empty, null, USER, SAVE_VERSION).kind === "none", "nothing anywhere: nothing to do");
check(decide(raw(played), empty, null, USER, SAVE_VERSION).kind === "push", "first sign-in, no cloud save: upload");
check(decide(raw(fresh), cloudOf(played, 3), null, USER, SAVE_VERSION).kind === "pull", "new device: takes the cloud save");
check(decide(null, cloudOf(played, 3), null, USER, SAVE_VERSION).kind === "pull", "no local save: takes the cloud save");
{
  const d = decide(raw(played), cloudOf(furtherCloud, 3), null, USER, SAVE_VERSION);
  check(d.kind === "ask" && d.recommend === "cloud", "both have progress on first sign-in: ask, recommending the one further along", d);
}
check(decide(raw(played), cloudOf({ ...played, lastActiveAt: 5 }, 3), null, USER, SAVE_VERSION).kind === "none", "same yard on both: nothing to do");

const meta = metaFor(USER, 4, played, 0);
check(decide(raw(played), cloudOf(played, 4), meta, USER, SAVE_VERSION).kind === "none", "nothing changed: nothing to do");
{
  const moved = save((s) => Object.assign(s, clone(played), { wave: 13 }));
  const d = decide(raw(moved), cloudOf(played, 4), meta, USER, SAVE_VERSION);
  check(d.kind === "push" && d.baseRev === 4, "only this device changed: upload on top of the matched revision", d);
}
check(decide(raw(played), cloudOf(furtherCloud, 6), meta, USER, SAVE_VERSION).kind === "pull", "only the cloud changed: take it (newer progress)");
{
  const moved = save((s) => Object.assign(s, clone(played), { wave: 14 }));
  check(decide(raw(moved), cloudOf(furtherCloud, 6), meta, USER, SAVE_VERSION).kind === "ask", "both changed since the match: ask");
}
check(decide(raw(played), cloudOf(furtherCloud, 6), metaFor("someone-else", 6, furtherCloud, 0), USER, SAVE_VERSION).kind === "ask", "another account's match is ignored");
{
  const d = decide(raw(played), cloudOf({ ...furtherCloud, version: SAVE_VERSION + 1 }, 6), meta, USER, SAVE_VERSION);
  check(d.kind === "newer", "a cloud save from a newer version is never loaded or replaced", d);
}
{
  const reset = save();
  const d = decide(raw(reset), cloudOf(played, 4), meta, USER, SAVE_VERSION);
  check(d.kind === "push", "Start over on a synced device uploads the new yard", d);
}

// --- purchased Credits survive a choice (merged by transaction ID) -------------------------------------------
const POCKET = "swarm_credits_pocket"; // 1,200
const POUCH = "swarm_credits_pouch"; // 6,600
const CRATE = "swarm_credits_crate"; // 14,500
const STARTER = MONETIZATION.products.starterBundle.productId;
const tx = (id, productIdentifier) => ({ transactionIdentifier: id, productIdentifier, purchaseDate: new Date(Date.now()).toISOString() });
/** A save with these purchases granted through the game's own ledger (Spring prices). */
function bought(base, purchases) {
  return save((s) => {
    Object.assign(s, clone(base));
    s.store = emptyLedger(0);
    for (const [id, product] of purchases) grantTransaction(s, tx(id, product));
  });
}
/** Saves the merged yard, reloads it, and replays every transaction through reconcile. */
function reloadAndReplay(merged, ids) {
  const reloaded = migrateSave(JSON.parse(JSON.stringify(merged)));
  const before = reloaded.credits;
  const info = { entitlements: { active: {} }, nonSubscriptionTransactions: ids.map(([id, product]) => tx(id, product)), firstSeen: new Date(0).toISOString() };
  const replay = reconcile(reloaded, info);
  return { reloaded, replayed: replay.granted, before };
}
{
  // The review case: both devices got the same Pocket; one also a Crate, the other a Pouch, with no common ledger.
  const crateSave = bought(furtherCloud, [["pocket-1", POCKET], ["crate-1", CRATE]]);
  const pouchSave = bought(played, [["pocket-1", POCKET], ["pouch-1", POUCH]]);
  check(crateSave.store.grants["crate-1"].credits === 14500 && pouchSave.store.grants["pouch-1"].credits === 6600, "each grant's amount is recorded (v27)");
  for (const [label, keptSave, otherSave] of [
    ["keeping the Crate yard", crateSave, pouchSave],
    ["keeping the Pouch yard", pouchSave, crateSave],
  ]) {
    const kept = clone(keptSave);
    const result = mergePurchases(kept, otherSave);
    const missing = otherSave === pouchSave ? 6600 : 14500;
    check(result.ok && result.credits === missing, `${label} adds exactly the other yard's unique pack`, result);
    check(kept.store.boughtCredits === 1200 + 14500 + 6600, `${label}: 22,300 bought Credits in total`, kept.store.boughtCredits);
    check(kept.credits === keptSave.credits + missing, `${label}: Credits grow by the same amount`);
    check(["pocket-1", "crate-1", "pouch-1"].every((id) => kept.store.grantedTx.includes(id) && kept.store.grants[id]), `${label}: every ID and amount recorded once`);
    check(kept.store.grantedTx.length === 3, `${label}: the shared Pocket isn't duplicated`, kept.store.grantedTx);
    const { reloaded, replayed, before } = reloadAndReplay(kept, [["pocket-1", POCKET], ["crate-1", CRATE], ["pouch-1", POUCH]]);
    check(replayed === 0 && reloaded.credits === before && reloaded.store.boughtCredits === 22300, `${label}: after reload, replaying all three IDs grants nothing more`, { replayed });
  }
}
{
  // v27 migration: an older save keeps its purchase IDs and totals; their per-purchase amounts are unknown.
  const v26 = clone(played);
  v26.version = 26;
  v26.store = { ...emptyLedger(0), grantedTx: ["old-1"], boughtCredits: 1200 };
  delete v26.store.grants;
  const migrated = migrateSave(v26);
  check(migrated.version === SAVE_VERSION && SAVE_VERSION === 29, "saves move to v29", migrated.version);
  check(JSON.stringify(migrated.store.grants) === "{}" && migrated.store.grantedTx[0] === "old-1" && migrated.store.boughtCredits === 1200, "v27 keeps older purchases, with no invented amounts", migrated.store);
  check(JSON.stringify(migrateSave(clone(migrated)).store) === JSON.stringify(migrated.store), "the v27 step runs once (a second load changes nothing)");
}
{
  // v28 runs after v27: a current main save keeps its grants and seeds the per-mode ad count once.
  const v27 = clone(played);
  v27.version = 27;
  v27.mode = "longNight";
  v27.wave = 20;
  v27.store = { ...emptyLedger(0), grantedTx: ["paid-1"], boughtCredits: 1200, grants: { "paid-1": { credits: 1200 } }, wavesSinceInterstitial: 3 };
  delete v27.store.adLevelsByMode;
  const migrated = migrateSave(v27);
  check(migrated.version === 29 && migrated.store.grants["paid-1"].credits === 1200, "v27 grants survive the v28 migration", migrated.store.grants);
  check(migrated.store.adLevelsByMode.longNight === 3, "v28 seeds the legacy ad count after grants", migrated.store.adLevelsByMode);
  check(JSON.stringify(migrateSave(clone(migrated)).store) === JSON.stringify(migrated.store), "the v28 ad-count step runs once");
}
{
  // Ad counters change because a level finished or an ad showed. Opening the game does not rewrite them.
  const counted = clone(played);
  counted.store.adLevelsByMode = { "campaign:1": 2 };
  counted.store.wavesSinceInterstitial = 2;
  counted.store.lastInterstitialAt = 50;
  const reopened = { ...clone(counted), phase: "catch", uiReturn: "shed", pendingCatch: 24, undo: [], lastActiveAt: 77 };
  check(fingerprint(counted) === fingerprint(reopened), "reopening the game leaves the ad counters unchanged");
  const finished = clone(counted);
  finished.store.adLevelsByMode = { "campaign:1": 3 };
  finished.store.wavesSinceInterstitial = 3;
  check(fingerprint(counted) !== fingerprint(finished), "a finished level's ad count is a real save change");
  const shown = clone(counted);
  shown.store.lastInterstitialAt = 90;
  check(fingerprint(counted) !== fingerprint(shown), "showing an interstitial is a real save change");
}
{
  // The Starter Bundle's helpers come along with its Credits.
  const local = bought(played, [["starter-1", STARTER]]);
  const kept = clone(furtherCloud);
  const bombs = kept.bugBombs;
  const result = mergePurchases(kept, local);
  check(result.ok && kept.bugBombs === bombs + MONETIZATION.products.starterBundle.bugBombs && kept.store.starterBought, "Starter Bundle Credits, helpers and ownership carry over");
}
{
  // Pre-v27 purchases (no recorded amounts): a lump only when none of them is also in the kept yard.
  const legacy = (base, ids, total) =>
    save((s) => {
      Object.assign(s, clone(base));
      s.store = { ...emptyLedger(0), grantedTx: [...ids], boughtCredits: total, grants: {} };
      s.credits = (base.credits ?? 0) + total;
    });
  const old = legacy(played, ["old-1", "old-2"], 7800);
  const kept = bought(furtherCloud, [["new-1", POCKET]]);
  const result = mergePurchases(kept, old);
  check(result.ok && result.credits === 7800 && kept.store.boughtCredits === 9000, "older purchases not in the kept yard carry over as one exact lump", result);
  const overlap = bought(furtherCloud, [["new-1", POCKET]]);
  overlap.store.grantedTx.push("old-1");
  const before = JSON.stringify(overlap);
  const refused = mergePurchases(overlap, old);
  check(!refused.ok && JSON.stringify(overlap) === before, "older purchases that overlap can't be told apart: refused, nothing changed", refused);
}
{
  // Ownership-only and cosmetic-only differences still change the kept yard.
  const local = clone(played);
  const cloudOwned = save((s) => Object.assign(s, clone(furtherCloud), { store: { ...emptyLedger(0), removeAdsOwned: true, adsRemoved: true } }));
  const r1 = mergePurchases(local, cloudOwned);
  check(r1.ok && r1.credits === 0 && local.store.removeAdsOwned === true && local.store.adsRemoved === true, "Remove ads alone carries over");
  const local2 = clone(played);
  const cloudGnome = save((s) => Object.assign(s, clone(furtherCloud), { store: { ...emptyLedger(0), cosmetics: ["gnome"] } }));
  mergePurchases(local2, cloudGnome);
  check(local2.store.cosmetics.includes("gnome"), "a cosmetic alone carries over");
  const nothing = clone(played);
  const same = JSON.stringify(nothing);
  mergePurchases(nothing, clone(played));
  check(JSON.stringify(nothing) === same, "identical ledgers change nothing");
}
{
  // Winter Pocket quoted at 10,200 must keep that amount after the Spring yard is kept.
  const pocket = POCKET;
  const winter = save((s) => {
    Object.assign(s, clone(furtherCloud));
    s.season = 4;
    s.store = emptyLedger(0);
    quotePack(s, pocket);
  });
  check(winter.store.quotes[pocket] === 10200, "Winter Pocket quotes 10,200", winter.store.quotes);
  for (const [label, keptSave, otherSave] of [
    ["keeping the Spring yard", played, winter],
    ["keeping the Winter yard", winter, played],
  ]) {
    const kept = clone(keptSave);
    kept.store = kept.store?.quotes ? kept.store : emptyLedger(0);
    if (keptSave === played) kept.store = emptyLedger(0);
    const before = kept.credits;
    const result = mergePurchases(kept, otherSave);
    check(result.ok, `${label}: pending Winter quote can merge`, result);
    check(kept.store.quotes[pocket] === 10200, `${label}: the Winter quote is preserved`, kept.store);
    const loaded = migrateSave(clone(kept));
    const granted = grantTransaction(loaded, tx("winter-pocket", pocket));
    check(granted === 10200 && loaded.credits === before + 10200, `${label}: delivery grants the quoted 10,200`, { granted, credits: loaded.credits, before });
    check(grantTransaction(loaded, tx("winter-pocket", pocket)) === 0, `${label}: replay grants nothing`);
  }
  const queued = clone(winter);
  quotePack(queued, pocket);
  const spring = clone(played);
  spring.store = emptyLedger(0);
  check(mergePurchases(spring, queued).ok && spring.store.quotes[pocket] === 10200 && spring.store.queuedQuotes[pocket]?.[0] === 10200, "queued Winter quotes carry over", spring.store);
  dropLatestQuote(spring, pocket);
  check(spring.store.quotes[pocket] === 10200 && !spring.store.queuedQuotes, "cancelling the newest checkout drops only that quote", spring.store);
  const clashA = clone(played);
  clashA.store = emptyLedger(0);
  quotePack(clashA, pocket);
  const clashB = clone(winter);
  const clashBefore = JSON.stringify(clashA);
  check(!mergePurchases(clashA, clashB).ok && JSON.stringify(clashA) === clashBefore, "two yards with different pending Pocket checkouts defer the choice");
}
{
  // Paid Starter Bundle helpers survive Undo of ordinary Shed purchases after a merge.
  for (const keepLocal of [true, false]) {
    const keptYard = save((s) => {
      Object.assign(s, clone(keepLocal ? played : furtherCloud));
      s.phase = "shed";
      s.credits = 100000;
      s.bugBombs = 0;
      s.patchKits = 0;
      s.undo = [];
      s.store = emptyLedger(0);
    });
    buy(keptYard, "bugBomb");
    buy(keptYard, "patchKit");
    const otherYard = bought(keepLocal ? furtherCloud : played, [["starter-undo", STARTER]]);
    const merged = clone(keptYard);
    const result = mergePurchases(merged, otherYard);
    check(result.ok && merged.bugBombs === 4 && merged.patchKits === 4, `${keepLocal ? "local" : "cloud"} kept: helpers are 4 of each after merge`, { bombs: merged.bugBombs, kits: merged.patchKits });
    const loaded = migrateSave(clone(merged));
    loaded.phase = "shed";
    undoPurchase(loaded);
    undoPurchase(loaded);
    check(loaded.bugBombs === 3 && loaded.patchKits === 3, `${keepLocal ? "local" : "cloud"} kept: Undo leaves the paid 3 of each`, { bombs: loaded.bugBombs, kits: loaded.patchKits, undo: loaded.undo.length });
    check(loaded.store.grantedTx.includes("starter-undo"), "the paid bundle stays recorded after Undo");
  }
}

// --- RevenueCat account link ---------------------------------------------------------------------------------
async function linkCase() {
  const calls = [];
  const noAds = MONETIZATION.revenueCat.noAdsEntitlement;
  const anonymous = { entitlements: { active: {} }, nonSubscriptionTransactions: [] };
  const account = { entitlements: { active: { [noAds]: {} } }, nonSubscriptionTransactions: [] };
  const state = { credits: 0, store: emptyLedger(0), phase: "shed", wave: 5 };
  const store = {
    async start() {
      calls.push("start");
      return anonymous;
    },
    async products() {
      return [];
    },
    async purchase() {
      throw new Error("not used");
    },
    async restore() {
      return anonymous;
    },
    async logIn(id) {
      calls.push(`logIn:${id}`);
      return account;
    },
    async logOut() {
      calls.push("logOut");
      return anonymous;
    },
  };
  const shop = new Monetization({ state: () => state, changed() {} }, store, null);
  await shop.setUser(USER);
  check(calls.length === 0, "no link before the store starts", calls);
  await shop.startStore();
  check(calls.join() === `start,logIn:${USER}`, "signed-in player is linked once the store starts", calls);
  check(state.store.adsRemoved, "the account's Remove ads applies after logIn");
  await shop.setUser(USER);
  check(calls.filter((c) => c.startsWith("logIn")).length === 1, "the same player isn't linked twice", calls);
  await shop.setUser(null);
  check(calls.at(-1) === "logOut" && !state.store.adsRemoved, "sign-out logs out of RevenueCat and the account's entitlement stops here", calls);
  const credits = state.credits;
  check(credits === 0, "linking never grants Credits by itself");
  await Promise.all([shop.setUser("a"), shop.setUser("b")]);
  check(calls.at(-1) === "logIn:b", "a quick second sign-in ends linked to the latest player", calls);
}
await linkCase();

// A failed link must stop checkout until the store uses the intended account.
async function linkFailureCase() {
  const calls = [];
  let failLogIn = true;
  let failLogOut = false;
  let slowLogIn = null;
  const empty = { entitlements: { active: {} }, nonSubscriptionTransactions: [] };
  const state = { credits: 0, store: emptyLedger(0), phase: "shed", wave: 5 };
  const store = {
    async start() {
      return empty;
    },
    async products() {
      return [];
    },
    async purchase(productId) {
      calls.push(`purchase:${productId}`);
      return { transaction: null, customerInfo: empty };
    },
    async restore() {
      calls.push("restore");
      return empty;
    },
    async logIn(id) {
      calls.push(`logIn:${id}`);
      if (slowLogIn) await slowLogIn;
      if (failLogIn) throw new Error("offline");
      return empty;
    },
    async logOut() {
      calls.push("logOut");
      if (failLogOut) throw new Error("offline");
      return empty;
    },
  };
  const shop = new Monetization({ state: () => state, changed() {}, saveStatus: () => "saved" }, store, null);
  await shop.startStore();
  await shop.setUser(USER);
  check(shop.linkPending, "a failed logIn leaves the link pending");
  await shop.buy(POCKET);
  check(!calls.some((c) => c.startsWith("purchase")), "no checkout while the store isn't linked to the account", calls);
  check(calls.filter((c) => c.startsWith("logIn")).length === 2, "checkout retried the link once first", calls);
  check(/isn't connected to your account/.test(shop.note), "the player is told why", shop.note);
  await shop.restore();
  check(!calls.includes("restore"), "no restore under the wrong identity either");
  failLogIn = false;
  shop.retryStore();
  await new Promise((r) => setTimeout(r, 0));
  check(!shop.linkPending, "opening the Store (or resuming) retries the link");
  await shop.buy(POCKET);
  check(calls.at(-1) === `purchase:${POCKET}`, "checkout goes ahead once linked", calls.slice(-2));

  failLogOut = true;
  await shop.setUser(null);
  check(shop.linkPending, "a failed logOut leaves the link pending");
  const before = calls.length;
  await shop.buy(POCKET);
  check(!calls.slice(before).some((c) => c.startsWith("purchase")), "no checkout under the signed-out player's old account", calls.slice(before));
  failLogOut = false;
  await shop.buy(POCKET);
  check(calls.at(-1) === `purchase:${POCKET}` && !shop.linkPending, "after logOut succeeds, checkout uses the anonymous user", calls.slice(-3));

  // Switching while a link runs ends on the latest player before checkout.
  let release;
  slowLogIn = new Promise((r) => (release = r));
  const first = shop.setUser("player-a");
  const buying = shop.buy(POCKET);
  void shop.setUser("player-b");
  release();
  slowLogIn = null;
  await first;
  await buying;
  const logins = calls.filter((c) => c.startsWith("logIn:player"));
  check(logins.at(-1) === "logIn:player-b" && !shop.linkPending, "a switch while linking waits for the latest player", logins);
}
await linkFailureCase();

if (failures) {
  console.error(`${failures} account sync check(s) failed`);
  process.exit(1);
}
console.log(`account sync: all ${checks} checks passed`);
