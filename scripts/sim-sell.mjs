// Undo and sell in Dot's Shed: undo refunds exactly what was paid and puts the yard back, selling refunds 60% of what
// the newest unit cost, nothing loops into free Credits, and the ledger and undo list survive a save round trip.
import { GUNS, PRICES, SAVE_KEY, SAVE_VERSION } from "../src/data.ts";
import { buy, copiesOwned, copyPrice, migrateSave, newGame, phaseAfterLoad, startWave, useBugBomb } from "../src/game.ts";
import { copyKey, ownedCopies, placeCopy, slotOf, storeCopy } from "../src/arrange.ts";
import { SLOT_IDS } from "../src/layout.ts";
import { gunLevelOf } from "../src/game.ts";
import { SELL_SHARE, lastPurchase, sellItem, sellQuote, undoPurchase } from "../src/sell.ts";
import { allowSaves, loadSave, writeSave } from "../src/save.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

const HOUSES = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress"];
const GUN_IDS = ["salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance", "hail"];
const MAX_COPIES = { nail: 8, zapPole: 3, sprinkler: 3, burnerVent: 3 };
const SINGLES = ["glue", "spikes", "snap", "popPots", "thumper", "lobPot", "yardLamp", "scarecrow", "beeBox", "saltRing"];
const MATERIALS = ["plank", "stone", "steel", "glowglass"];
const HELPERS = ["bugBomb", "patchKit", "picnicDecoy"];

function unlocked(credits = 1e9) {
  const state = newGame();
  state.phase = "shed";
  state.credits = credits;
  state.stars = Array(50).fill(3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern", "sandQueen"];
  return state;
}

/** Everything a purchase or refund can touch, without the bookkeeping that is meant to change. */
function yardOf(state) {
  const { message, lastActiveAt, undo, paid, yardLayout, ...rest } = structuredClone(state);
  return JSON.stringify({ ...rest, paid: sorted(paid), yardLayout: sorted(yardLayout) });
}

function sorted(object) {
  return Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));
}

/** Every item the Shed sells, in an order each one is unlocked by the ones before. */
function everything() {
  return [
    ...HOUSES,
    "fence", "spikes", "fence2", "fence3", ...MATERIALS, ...SINGLES.filter((id) => id !== "spikes"),
    ...Object.keys(MAX_COPIES).flatMap((id) => Array(MAX_COPIES[id]).fill(id)),
    ...GUN_IDS, "gun", "gun", "gun", ...HELPERS, ...HELPERS,
  ];
}

// 1. Each purchase undone on its own: every Credit back, the yard exactly as before.
{
  const state = unlocked();
  for (const item of everything()) {
    const before = yardOf(state);
    const credits = state.credits;
    const result = buy(state, item);
    check(result === "Bought", `${item}: bought`, result);
    const paid = credits - state.credits;
    check(lastPurchase(state)?.paid === paid, `${item}: undo knows the price`, lastPurchase(state));
    const message = undoPurchase(state);
    check(state.credits === credits, `${item}: undo refunds all ${paid}`, { credits: state.credits, was: credits, message });
    check(yardOf(state) === before, `${item}: undo puts the yard back`);
    buy(state, item);
  }
}

// 2. A whole shopping trip undone, newest first, ends where it began.
{
  const state = unlocked();
  const start = yardOf(state);
  for (const item of everything().slice(0, 12)) buy(state, item);
  while (lastPurchase(state)) undoPurchase(state);
  check(yardOf(state) === start && state.credits === 1e9, "twelve purchases undone in a row restore the yard and Credits");
  for (const item of everything()) buy(state, item);
  check(state.undo.length === 30, "the undo list keeps the newest 30", state.undo.length);
}

// 3. Undo ends when the next wave starts, and nothing is undone or sold mid-wave.
{
  const state = unlocked();
  buy(state, "cabin");
  buy(state, "nail");
  startWave(state);
  check(state.undo.length === 0, "a wave start clears undo", state.undo.length);
  check(undoPurchase(state) === "Nothing to undo", "no undo mid-wave");
  check(!sellQuote(state, "nail").ok && sellItem(state, "nail") === "Only between waves", "no selling mid-wave");
  check(copiesOwned(state, "nail") === 1, "mid-wave sale left the Nail Post");
}

// 4. Sale refunds: 60% of what the newest unit cost, for everything sellable.
{
  const state = unlocked();
  for (const item of everything()) buy(state, item);
  const sellable = [...SINGLES.filter((id) => id !== "spikes"), "spikes", ...MATERIALS.slice().reverse(), "fence", "fence2", "fence3", ...GUN_IDS, ...HELPERS];
  for (const item of sellable) {
    const paid = state.paid[item].at(-1) + (GUN_IDS.includes(item) ? [...(state.paid[`gun:${item}`] ?? []), ...(state.paid[`mark:${item}`] ?? [])].reduce((a, b) => a + b, 0) : 0);
    const credits = state.credits;
    const result = sellItem(state, item);
    check(state.credits - credits === Math.floor(paid * SELL_SHARE), `${item}: sells for 60% of ${paid}`, { result, got: state.credits - credits });
  }
  check(state.fenceMaterial === "picket", "every rebuild sold back down to picket", state.fenceMaterial);
  check(!state.fenceOwned && !state.glueOwned && !state.scarecrowOwned, "sold pieces are gone");
  check(state.ownedGuns.join() === "pellet" && state.gunId === "pellet", "sold guns are gone and the Pellet is held", state.ownedGuns);
  check(state.bugBombs === 1, "one of two Bug Bombs sold", state.bugBombs);
  for (let i = 0; i < 3; i++) buy(state, "gun");
  while (gunLevelOf(state) > 1) {
    const paid = state.paid[`gun:${state.gunId}`].at(-1);
    check(paid === PRICES.gunLevel(gunLevelOf(state)), `gun level ${gunLevelOf(state)}: ledger holds its price`, paid);
    sellItem(state, "gun");
  }
  check(!sellQuote(state, "gun").ok, "level 1 can't be sold");
  for (const id of Object.keys(MAX_COPIES)) {
    for (let n = MAX_COPIES[id]; n > 0; n--) {
      const credits = state.credits;
      sellItem(state, id);
      check(state.credits - credits === Math.floor(copyPrice(id, n - 1) * SELL_SHARE), `${id} ${n}: refund is 60% of the newest copy's price`, state.credits - credits);
    }
    check(copiesOwned(state, id) === 0 && !sellQuote(state, id).ok, `${id}: all sold`);
  }
  check(ownedCopies(state).every((key) => key.startsWith("tower")) && Object.keys(state.yardLayout).every((key) => key.startsWith("tower")), "only the house's tower is left in the layout", state.yardLayout);
}

// 5. No loop makes Credits: buy then sell, buy then undo then sell, sell then undo.
{
  const state = unlocked(1e6);
  for (const house of HOUSES) buy(state, house);
  for (const item of ["fence", "nail", "nail", "sprinkler", "zapPole", "burnerVent", "salt", "gun", "bugBomb", "glue", "plank"]) {
    if (item === "plank") buy(state, "fence");
    let last = state.credits;
    for (let round = 0; round < 5; round++) {
      buy(state, item);
      sellItem(state, item);
      check(state.credits < last, `${item}: buy and sell loses Credits (round ${round})`, { last, now: state.credits });
      last = state.credits;
    }
    const beforeBuy = state.credits;
    buy(state, item);
    sellItem(state, item);
    check(undoPurchase(state) === "Nothing to undo", `${item}: a sale ends undo`);
    check(state.credits < beforeBuy, `${item}: buy, sell, undo still loses Credits`, { beforeBuy, now: state.credits });
  }
  // Buying twice, selling the cheap copy, and rebuying can't beat the ladder: refunds follow the newest price.
  const ladder = unlocked(1e6);
  buy(ladder, "cabin");
  for (let i = 0; i < 3; i++) buy(ladder, "nail");
  const credits = ladder.credits;
  sellItem(ladder, "nail", 0);
  check(ladder.credits - credits === Math.floor(copyPrice("nail", 2) * SELL_SHARE), "selling copy 1 refunds the newest price", ladder.credits - credits);
  const rebuy = ladder.credits;
  buy(ladder, "nail");
  check(rebuy - ladder.credits === copyPrice("nail", 2), "rebuying costs the third copy's price again", rebuy - ladder.credits);
}

// 6. Selling a placed copy takes it out of the yard and keeps the other copies where they stood.
{
  const state = unlocked();
  for (const item of ["cabin", "cottage", "fence"]) buy(state, item);
  for (let i = 0; i < 4; i++) buy(state, "nail");
  const free = SLOT_IDS.find((slot) => placeCopy(structuredClone(state), copyKey("nail", 3), slot) && slot !== slotOf(state, copyKey("nail", 3)));
  if (free) placeCopy(state, copyKey("nail", 3), free);
  const spots = [0, 1, 2, 3].map((n) => slotOf(state, copyKey("nail", n)));
  state.nailHps[2] = 30;
  check(!sellQuote(state, "nail", 2).ok, "a damaged Nail Post must be mended first", sellQuote(state, "nail", 2));
  state.nailHps[2] = state.nailMax;
  const quote = sellQuote(state, "nail", 1);
  check(quote.ok && quote.placed && quote.label === "Nail Post 2", "quote names the copy and says it leaves the yard", quote);
  sellItem(state, "nail", 1);
  const after = [0, 1, 2].map((n) => slotOf(state, copyKey("nail", n)));
  check(JSON.stringify(after) === JSON.stringify([spots[0], spots[2], spots[3]]), "later copies keep their spots", { spots, after });
  check(!(copyKey("nail", 3) in state.yardLayout), "the sold copy's key is gone", state.yardLayout);
  // A Shed-card sale takes a copy waiting in the shed before one in the yard.
  storeCopy(state, copyKey("nail", 0));
  const stored = sellQuote(state, "nail");
  check(stored.copy === 0 && !stored.placed, "shed-card sale picks the stored copy", stored);
}

// 7. Things that can't be sold.
{
  const state = unlocked();
  for (const item of ["cabin", "fence", "spikes", "plank", "stone", "salt"]) buy(state, item);
  check(!sellQuote(state, "pellet").ok, "the starter Pellet can't be sold");
  check(!sellQuote(state, "cabin").ok, "a house can't be sold");
  check(sellQuote(state, "fence").reason.includes("Stone"), "the fence waits for its rebuilds", sellQuote(state, "fence"));
  check(sellQuote(state, "plank").reason.includes("Stone"), "only the newest rebuild sells", sellQuote(state, "plank"));
  check(!sellQuote(state, "repair").ok, "repairs can't be sold");
  sellItem(state, "stone");
  sellItem(state, "plank");
  check(sellQuote(state, "fence").reason.includes("Spikes"), "the fence waits for its add-ons", sellQuote(state, "fence"));
  state.fenceHp -= 100;
  sellItem(state, "spikes");
  check(sellQuote(state, "fence").reason.includes("Mend"), "a damaged fence must be mended first", sellQuote(state, "fence"));
  // Owned but never paid for (a future reward, a debug save): nothing to refund.
  state.glueOwned = true;
  state.copyCounts.glue = 1;
  check(sellQuote(state, "glue").reason === "Not bought in the Shed" && sellItem(state, "glue") === "Not bought in the Shed", "an unpaid item can't be sold", sellQuote(state, "glue"));
  state.gunId = "salt";
  sellItem(state, "salt");
  check(state.gunId === "pellet", "selling the held gun switches back to the Pellet", state.gunId);
}

// 7b. Selling the fence and buying it back never stacks a rebuild's bonus.
{
  for (const material of MATERIALS) {
    const state = unlocked();
    buy(state, "fence");
    for (const step of MATERIALS.slice(0, MATERIALS.indexOf(material) + 1)) buy(state, step);
    const max = state.fenceMax;
    check(!sellQuote(state, "fence").ok && sellItem(state, "fence").includes("first"), `${material}: the fence can't be sold under a rebuild`);
    check(state.fenceOwned && state.fenceMax === max, `${material}: the fence is untouched`);
    for (let loop = 0; loop < 4; loop++) {
      for (const step of MATERIALS.slice(0, MATERIALS.indexOf(material) + 1).reverse()) sellItem(state, step);
      sellItem(state, "fence");
      buy(state, "fence");
      check(state.fenceMax === 230 && state.fenceHp === 230, `${material} loop ${loop}: a rebought fence is a picket fence`, state.fenceMax);
      for (const step of MATERIALS.slice(0, MATERIALS.indexOf(material) + 1)) buy(state, step);
      check(state.fenceMax === max, `${material} loop ${loop}: rebuilding gives the same fence as before`, { max, now: state.fenceMax });
    }
  }
  // Bought with a rebuild already on record and a scaled max (how the loop used to compound), the fence still starts from its base.
  const scaled = unlocked();
  Object.assign(scaled, { fenceMaterial: "plank", fenceMax: 437, fenceHp: 0 });
  buy(scaled, "fence");
  check(scaled.fenceMax === 437 && scaled.fenceHp === 437, "a fence bought on Plank gets Plank health, not Plank twice", scaled.fenceMax);
  // The other rows were already built from their base; a rebuilt yard rebuys them at the material's health.
  const state = unlocked();
  for (const item of ["cabin", "cottage", "farmhouse", "brick", "fence", "fence2", "fence3", "plank"]) buy(state, item);
  const rows = [state.fence2Max, state.fence3Max];
  for (let loop = 0; loop < 3; loop++) {
    sellItem(state, "fence2");
    sellItem(state, "fence3");
    buy(state, "fence2");
    buy(state, "fence3");
  }
  check(state.fence2Max === rows[0] && state.fence3Max === rows[1], "outer rows don't grow from selling and rebuying", { rows, now: [state.fence2Max, state.fence3Max] });
}

// 8. Undo details: a damaged house stays damaged, the held gun comes back, Live Yard needs the Cottage again, layout moves stay.
{
  const state = unlocked();
  buy(state, "cabin");
  state.houseHp = 40;
  buy(state, "cottage");
  check(state.houseHp === state.houseMax, "a new house comes at full health");
  state.liveYard = true;
  undoPurchase(state);
  check(state.houseHp === 40 && state.houseTier === 2, "undoing the Cottage keeps the old damage", { hp: state.houseHp, tier: state.houseTier });
  check(state.liveYard === false, "undoing the Cottage turns campaign Live Yard off");
  buy(state, "nailGun");
  state.gunId = "pellet";
  buy(state, "salt");
  check(state.gunId === "salt", "a new gun is held");
  undoPurchase(state);
  check(state.gunId === "pellet", "undo hands back the gun held before", state.gunId);
  state.fenceHp = 0;
  buy(state, "nail");
  buy(state, "nail");
  const moved = SLOT_IDS.find((slot) => slot !== slotOf(state, copyKey("nail", 0)) && placeCopy(structuredClone(state), copyKey("nail", 0), slot));
  placeCopy(state, copyKey("nail", 0), moved);
  undoPurchase(state);
  check(slotOf(state, copyKey("nail", 0)) === moved && copiesOwned(state, "nail") === 1, "undo keeps a move made after the purchase");
  buy(state, "fence");
  state.fenceHp = 10;
  const repair = state.credits;
  buy(state, "repair");
  const repaired = repair - state.credits;
  undoPurchase(state);
  check(state.fenceHp === 10 && state.credits === repair && repaired > 0, "undoing a repair brings back the damage and the Credits");
}

// 9. Helpers used in a wave leave the ledger.
{
  const state = unlocked();
  buy(state, "bugBomb");
  buy(state, "bugBomb");
  startWave(state);
  useBugBomb(state);
  state.phase = "shed";
  const quote = sellQuote(state, "bugBomb");
  check(quote.ok && quote.refund === Math.floor(PRICES.bugBomb * SELL_SHARE), "one Bug Bomb left to sell", quote);
  sellItem(state, "bugBomb");
  check(state.bugBombs === 0 && !state.paid.bugBomb && !sellQuote(state, "bugBomb").ok, "none left after selling it", state.paid.bugBomb);
}

// 10. Save round trip and the v13 migration.
class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  get length() {
    return this.map.size;
  }
  key(i) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}
function roundTrip(state) {
  globalThis.localStorage = new MemoryStorage();
  allowSaves();
  writeSave(state);
  const loaded = loadSave();
  if (loaded.status !== "ok") throw new Error(`load failed: ${JSON.stringify(loaded)}`);
  return loaded.state;
}
{
  const state = unlocked(50_000);
  for (const item of ["cabin", "fence", "nail", "nail", "salt", "gun"]) buy(state, item);
  const loaded = roundTrip(state);
  check(loaded.version === SAVE_VERSION && SAVE_VERSION === 22, "saves are v22", loaded.version);
  check(JSON.stringify(sorted(loaded.paid)) === JSON.stringify(sorted(state.paid)), "the ledger survives a save", loaded.paid);
  check(loaded.undo.length === 6, "the undo list survives a save between waves", loaded.undo.length);
  const credits = loaded.credits;
  undoPurchase(loaded);
  undoPurchase(loaded);
  check(loaded.credits === credits + PRICES.gunLevel(2) + GUNS.salt.price && gunLevelOf(loaded, "pellet") === 1, "undo works after a reload", loaded.credits - credits);

  // A save paused mid-wave drops its undo list.
  const mid = structuredClone(state);
  mid.phase = "resume";
  check(roundTrip(mid).undo.length === 0, "a mid-wave save has nothing to undo");

  // Overnight Catch keeps what earned it.
  const away = roundTrip(state);
  away.lastActiveAt = Date.now() - 3 * 3_600_000;
  phaseAfterLoad(away);
  check(away.phase === "catch" && away.undo.length === 0, "an Overnight Catch ends undo", { phase: away.phase, undo: away.undo.length });

  // A v13 save: no ledger, so owned items count at half of today's price, marked as estimates.
  const old = structuredClone(state);
  delete old.paid;
  delete old.paidEstimated;
  delete old.undo;
  delete old.hudOpen;
  old.version = 13;
  const migrated = roundTrip(old);
  const half = (price) => Math.round(price / 2);
  const expected = { salt: [half(GUNS.salt.price)], nail: [half(copyPrice("nail", 0)), half(copyPrice("nail", 1))], "gun:salt": [half(PRICES.gunLevel(2))], cabin: [half(PRICES.cabin)], fence: [half(PRICES.fence)] };
  check(JSON.stringify(sorted(migrated.paid)) === JSON.stringify(sorted(expected)), "v13 ledger at half of list", migrated.paid);
  check(migrated.paidEstimated.nail === 2 && sellQuote({ ...migrated, phase: "shed" }, "nail").estimated, "migrated prices are marked as estimates", migrated.paidEstimated);
  check(migrated.undo.length === 0, "v13 save starts with nothing to undo");
  // Main's v14 save (HUD choice saved, no ledger) migrates the same way and drops any undo list.
  const mainV14 = { ...structuredClone(old), version: 14, hudOpen: true, undo: structuredClone(state.undo) };
  const fromMain = migrateSave(mainV14);
  check(fromMain.paid.nail?.join() === expected.nail.join() && fromMain.hudOpen === true && fromMain.undo.length === 0, "a main v14 save gets a half-price ledger and no undo", { paid: fromMain.paid, undo: fromMain.undo.length });
  // Main's v15 save (store ledger from the app stores, no ledger here) keeps its store record and HUD choice.
  const store = { ...structuredClone(state.store), adsRemoved: true, boughtCredits: 12000, grantedTx: ["tx-1", "tx-2"], since: 1_700_000_000_000 };
  const mainV15 = { ...structuredClone(old), version: 15, hudOpen: true, store, undo: structuredClone(state.undo) };
  const fromV15 = roundTrip(mainV15);
  check(JSON.stringify(fromV15.store) === JSON.stringify(store) && fromV15.hudOpen === true, "a v15 save keeps its store ledger and HUD choice", { store: fromV15.store, hud: fromV15.hudOpen });
  check(fromV15.paid.nail?.join() === expected.nail.join() && fromV15.undo.length === 0 && fromV15.version === SAVE_VERSION, "a v15 save gets a half-price ledger, no undo, and becomes the current version", { paid: fromV15.paid, undo: fromV15.undo.length });
  // An undo entry with the wrong shape is dropped rather than crashing Undo.
  const broken = structuredClone(state);
  broken.undo.push({ item: "glue", paid: "lots" }, null, { item: "x", label: "x", paid: 5, gunId: "pellet", changes: [{ key: 3 }] });
  check(migrateSave(broken).undo.length === state.undo.length, "malformed undo entries are dropped");
  // A fence inflated by the preview build's sell-and-rebuy loop goes back on its base.
  const inflated = structuredClone(state);
  Object.assign(inflated, { version: 14, fenceMaterial: "plank", fenceMax: 1577, fenceHp: 1577 });
  const fixed = migrateSave(inflated);
  check(fixed.fenceMax === 437 && fixed.fenceHp === 437, "an inflated fence is rescaled on load", fixed.fenceMax);
}

// 11. A mid-campaign yard from before the price rises can't sell for more than it paid.
{
  const state = unlocked();
  const yard = ["cabin", "cottage", "fence", "fence2", "plank", "stone", "nail", "nail", "nail", "nail", "zapPole", "sprinkler", "salt", "nailGun", "gun", "gun", "gun", "gun", "gun", "glue", "snap", "popPots", "thumper"];
  for (const item of yard) buy(state, item);
  const list = 1e9 - state.credits;
  const old = structuredClone(state);
  delete old.paid;
  delete old.paidEstimated;
  old.version = 13;
  const migrated = migrateSave(old);
  migrated.phase = "shed";
  const before = migrated.credits;
  for (let pass = 0; pass < 10; pass++) {
    for (const item of [...new Set(yard)].reverse()) while (sellQuote(migrated, item).ok) sellItem(migrated, item);
  }
  const refunded = migrated.credits - before;
  check(refunded > 0 && refunded <= list / 3, "migrated refunds stay under the lowest price ever paid (a third of list)", { refunded, list });
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("sell ok: undo refunds in full and restores the yard, sales refund 60% of the newest price, no Credit loops, ledger and undo survive a save");
