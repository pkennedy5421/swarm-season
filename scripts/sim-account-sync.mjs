// Checks the cloud save rules in src/account/sync.ts and the RevenueCat account link in the store controller.
// Usage: npx tsx scripts/sim-account-sync.mjs
import { SAVE_VERSION } from "../src/data.ts";
import { newGame } from "../src/game.ts";
import { carryPurchases, decide, fingerprint, hasProgress, metaFor, moreProgress } from "../src/account/sync.ts";
import { Monetization } from "../src/monetization/controller.ts";
import { emptyLedger } from "../src/monetization/ledger.ts";
import { MONETIZATION } from "../src/monetization/config.ts";

let failures = 0;
function check(ok, label, detail) {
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

// --- purchased Credits survive a choice ----------------------------------------------------------------------
function withPurchases(base, tx, bought) {
  return save((s) => {
    Object.assign(s, clone(base));
    s.store.grantedTx = [...tx];
    s.store.boughtCredits = bought;
    s.credits = (base.credits ?? 0) + bought;
  });
}
{
  // First sign-in: two independent installs, each with its own purchase.
  const local = withPurchases(played, ["tx-a"], 1450);
  const cloud = withPurchases(furtherCloud, ["tx-b"], 6000);
  const keepCloud = clone(cloud);
  const added = carryPurchases(keepCloud, local, null);
  check(added === 1450, "keeping the cloud save adds this device's purchased Credits", added);
  check(keepCloud.credits === cloud.credits + 1450 && keepCloud.store.boughtCredits === 7450, "Credits and bought total grow together", keepCloud.store);
  check(keepCloud.store.grantedTx.includes("tx-a") && keepCloud.store.grantedTx.includes("tx-b"), "both purchases stay recorded, so neither is granted again");
  const keepLocal = clone(local);
  check(carryPurchases(keepLocal, cloud, null) === 6000, "keeping this device's save adds the cloud save's purchased Credits");
}
{
  // Since the last match (both had tx-a, 1450 bought), each device bought one more pack.
  const base = { bought: 1450, tx: ["tx-a"] };
  const local = withPurchases(played, ["tx-a", "tx-b"], 1450 + 3000);
  const cloud = withPurchases(furtherCloud, ["tx-a", "tx-c"], 1450 + 14500);
  const keepCloud = clone(cloud);
  check(carryPurchases(keepCloud, local, base) === 3000, "only purchases made since the match are carried");
  check(keepCloud.store.boughtCredits === 1450 + 14500 + 3000, "nothing counted twice", keepCloud.store.boughtCredits);
}
{
  // RevenueCat delivered the other device's purchase here too (same account): only the difference is new.
  const base = { bought: 0, tx: [] };
  const cloud = withPurchases(furtherCloud, ["tx-a"], 1450);
  const local = withPurchases(played, ["tx-a", "tx-b"], 1450 + 3000);
  const keepCloud = clone(cloud);
  check(carryPurchases(keepCloud, local, base) === 3000, "a purchase both saves granted isn't carried twice");
  const keepLocal = clone(local);
  check(carryPurchases(keepLocal, cloud, base) === 0, "nothing to carry when the kept save has every purchase");
}
{
  const local = save((s) => {
    Object.assign(s, clone(played));
    s.store.starterBought = true;
    s.store.adsRemoved = true;
    s.store.cosmetics = ["gnome"];
  });
  const keep = clone(furtherCloud);
  carryPurchases(keep, local, null);
  check(keep.store.starterBought && keep.store.adsRemoved && keep.store.cosmetics.includes("gnome"), "ownership flags and cosmetics are combined", keep.store);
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

if (failures) {
  console.error(`${failures} account sync check(s) failed`);
  process.exit(1);
}
console.log("account sync: all checks passed");
