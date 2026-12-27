/** Undo and sell for Dot's Shed: what each owned purchase cost, and the purchases made since the last wave started. No DOM. */

import { GUNS, PRICES, type FenceMaterial, type GunId } from "./data";
import { copyPrice, gunLevelOf, rescaleFences, scarecrowMax, syncLiveSlotsFromOwned, type GameState } from "./game";
import { copyKey, parseCopyKey, pieceCount, settleYard, slotOf } from "./arrange";
import { ARRANGE_PIECES, type PieceId } from "./layout";
import { LIVE_SLOT_KEYS, type LiveSlotKey } from "./modes";
import { LINE_IDS, LINES, RETIRED, gunMark, gunName, lineName, lineTier, markName, type LineId, type RetiredItem } from "./tiers";

/** Share of what was paid that a sale gives back. */
export const SELL_SHARE = 0.6;
/** Oldest purchases drop off the undo list past this many. */
export const UNDO_LIMIT = 30;

/** Credits paid for each owned unit of an item, oldest first. Selling refunds a share of the newest. */
export type PaidLedger = Record<string, number[]>;

/** One field a purchase changed, with its value from before. `sub` names a key inside an object field. */
type Change = { key: string; sub?: string; value: unknown };

export interface UndoEntry {
  item: string;
  label: string;
  paid: number;
  gunId: GunId;
  changes: Change[];
  /** Ledger key, when it differs from the item (a level bought for one gun). */
  ledger?: string;
  /** The evolution ledger before this purchase, restored by Undo. */
  ledgerBefore?: number[];
}

const ALL_GUNS = Object.keys(GUNS) as GunId[];
const GUN_IDS: GunId[] = ["salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance", "hail", "drone"];
const MATERIALS: FenceMaterial[] = ["picket", "plank", "stone", "steel", "glowglass"];
const HOUSES = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress", "villa", "lodge"] as const;
const HELPERS = { bugBomb: "bugBombs", patchKit: "patchKits", picnicDecoy: "picnicDecoys" } as const;
/** One-off items owned through a single flag. */
const FLAGS: Record<string, keyof GameState> = {
  fence: "fenceOwned",
  fence2: "fence2Owned",
  fence3: "fence3Owned",
  spikes: "spikesOwned",
};
/** Retired items: still priced while an old save migrates, then refunded and removed. */
const RETIRED_FLAGS: Record<RetiredItem, keyof GameState> = {
  tallNet: "tallNetOwned",
  deepFoot: "deepFootOwned",
  lookoutBell: "lookoutBellOwned",
  repairBench: "repairBenchOwned",
};
const MULTI_FLAG: Partial<Record<PieceId, keyof GameState>> = {
  nail: "nailOwned",
  zapPole: "zapPoleOwned",
  sprinkler: "sprinklerOwned",
  burnerVent: "burnerVentOwned",
  glue: "glueOwned",
  saltRing: "saltRingOwned",
  snap: "snapOwned",
  popPots: "popPotsOwned",
  thumper: "thumperOwned",
  lobPot: "lobPotOwned",
  tower: "towerOwned",
  scarecrow: "scarecrowOwned",
  yardLamp: "yardLampOwned",
  beeBox: "beeBoxOwned",
  floodLight: "floodLightOwned",
};

export const ITEM_NAMES: Record<string, string> = {
  fence: "Fence",
  fence2: "Second fence",
  fence3: "Third fence",
  plank: "Plank Rebuild",
  stone: "Stone Rebuild",
  steel: "Steel Rebuild",
  glowglass: "Glowglass Rebuild",
  glue: "Glue Patch",
  spikes: "Spikes",
  snap: "Snap Trap",
  popPots: "Pop Pots",
  thumper: "Thumper",
  sprinkler: "Sprinkler",
  zapPole: "Zap Pole",
  lobPot: "Lob Pot",
  yardLamp: "Yard Lamp",
  scarecrow: "Scarecrow",
  beeBox: "Bee Box",
  burnerVent: "Burner Vent",
  saltRing: "Salt Ring",
  floodLight: "Flood Light",
  nail: "Nail Post",
  gun: "Gun level",
  cabin: "Cabin",
  cottage: "Cottage",
  farmhouse: "Farmhouse",
  brick: "Brick House",
  homestead: "Walled Homestead",
  stronghold: "Stronghold",
  fortress: "Fortress",
  villa: "Summer Villa",
  lodge: "Winter Lodge",
  tower: "Watchtower",
  bugBomb: "Bug Bomb",
  patchKit: "Patch Kit",
  picnicDecoy: "Picnic Decoy",
  repair: "Repairs",
  ...Object.fromEntries(GUN_IDS.map((gun) => [gun, GUNS[gun].name])),
  ...Object.fromEntries(LINE_IDS.map((line) => [`evolve:${line}`, `${LINES[line].names[0]} evolution`])),
  ...Object.fromEntries(ALL_GUNS.map((gun) => [`mark:${gun}`, `${GUNS[gun].name} mark`])),
  ...Object.fromEntries(ALL_GUNS.map((gun) => [`gun:${gun}`, `${GUNS[gun].name} level`])),
};

function isMultiItem(item: string): item is PieceId {
  return (ARRANGE_PIECES as string[]).includes(item);
}
function isLine(item: string): item is LineId {
  return (LINE_IDS as string[]).includes(item);
}
function isGun(item: string): item is GunId {
  return (ALL_GUNS as string[]).includes(item);
}
const sum = (values: number[] | undefined): number => (values ?? []).reduce((a, b) => a + b, 0);

/** The ledger key a purchase is written under. */
function ledgerKey(state: GameState, item: string): string {
  return item === "gun" ? `gun:${state.gunId}` : item;
}

/** How many units of `item` the yard owns, as the ledger counts them. */
function ownedUnits(state: GameState, item: string): number {
  if (isMultiItem(item)) return pieceCount(state, item);
  if (item.startsWith("gun:")) {
    const gun = item.slice(4);
    return isGun(gun) && state.ownedGuns.includes(gun) ? gunLevelOf(state, gun) - 1 : 0;
  }
  if (item.startsWith("evolve:")) {
    const line = item.slice(7);
    return isLine(line) && lineTier(state, line) > 1 ? pieceCount(state, line) : 0;
  }
  if (item.startsWith("mark:")) {
    const gun = item.slice(5);
    return isGun(gun) && state.ownedGuns.includes(gun) ? gunMark(state, gun) - 1 : 0;
  }
  if ((RETIRED as readonly string[]).includes(item)) return state[RETIRED_FLAGS[item as RetiredItem]] ? 1 : 0;
  if ((GUN_IDS as string[]).includes(item)) return state.ownedGuns.includes(item as GunId) ? 1 : 0;
  const material = MATERIALS.indexOf(item as FenceMaterial);
  if (material > 0) return MATERIALS.indexOf(state.fenceMaterial) >= material ? 1 : 0;
  const house = (HOUSES as readonly string[]).indexOf(item);
  if (house >= 0) return state.houseTier >= house + 2 ? 1 : 0;
  if (item in HELPERS) return state[HELPERS[item as keyof typeof HELPERS]];
  if (item in FLAGS) return state[FLAGS[item]] ? 1 : 0;
  return 0;
}

/** Today's Shed price of unit `index` of `item`. */
function listPrice(item: string, index: number): number {
  if (isMultiItem(item)) return copyPrice(item, index);
  if (item.startsWith("gun:")) return PRICES.gunLevel(index + 2);
  if ((GUN_IDS as string[]).includes(item)) return GUNS[item as GunId].price;
  const price = PRICES[item as keyof typeof PRICES];
  return typeof price === "number" ? price : 0;
}

const LEDGER_ITEMS = [...Object.keys(ITEM_NAMES).filter((item) => item !== "repair" && item !== "gun"), ...RETIRED];

/** The prices on record for `item`, newest last, never more than are owned. Evolutions keep one amount per copy. */
function ledgerOf(state: GameState, item: string): number[] {
  const owned = ownedUnits(state, item);
  if (owned <= 0) return [];
  const values = state.paid?.[item];
  if (!Array.isArray(values)) return [];
  if (item.startsWith("evolve:")) {
    const aligned = Array.from({ length: owned }, (_, i) => {
      const price = values[i];
      return Number.isFinite(price) && price >= 0 ? price : 0;
    });
    return sum(aligned) > 0 ? aligned : [];
  }
  return values.filter((price) => Number.isFinite(price) && price >= 0).slice(0, owned);
}

/**
 * Drops prices of units used up or gone. A unit with no price on record was never paid for, so it stays unsellable:
 * only `backfillLedger` adds prices, and only while migrating a save from before the ledger.
 */
export function reconcileLedger(state: GameState): void {
  const paid: PaidLedger = {};
  const estimated: Record<string, number> = {};
  for (const item of LEDGER_ITEMS) {
    const prices = ledgerOf(state, item);
    if (!prices.length) continue;
    paid[item] = prices;
    const guessed = Math.min(state.paidEstimated?.[item] ?? 0, prices.length);
    if (guessed > 0) estimated[item] = guessed;
  }
  state.paid = paid;
  state.paidEstimated = estimated;
}

/** Shed prices have gone up to 3x over time, so half of today's covers what any old save paid: a sale then never beats the price. */
export const LEGACY_PRICE_SHARE = 0.5;

/** Before v17 one gun level was shared by every gun. Its payments go to one gun only, so they can't be refunded twice. */
export function migrateGunLedger(state: GameState): void {
  const old = state.paid?.gun;
  const gun = state.ownedGuns.includes(state.gunId) ? state.gunId : "pellet";
  state.paid = { ...state.paid };
  state.paidEstimated = { ...state.paidEstimated };
  if (Array.isArray(old) && old.length) {
    state.paid[`gun:${gun}`] = [...old];
    if (state.paidEstimated.gun) state.paidEstimated[`gun:${gun}`] = state.paidEstimated.gun;
  }
  delete state.paid.gun;
  delete state.paidEstimated.gun;
}

/** For a save from before the ledger, prices every owned unit at `LEGACY_PRICE_SHARE` of today's list, marked as estimates. */
export function backfillLedger(state: GameState, legacy: boolean): void {
  if (legacy) {
    const paid: PaidLedger = {};
    const estimated: Record<string, number> = {};
    const sharedGun = state.ownedGuns.includes(state.gunId) ? state.gunId : "pellet";
    for (const item of LEDGER_ITEMS) {
      // The first Watchtower came free with the Homestead; older saves had no other Watchtowers.
      if (item === "tower" || item.startsWith("evolve:") || item.startsWith("mark:")) continue;
      if (item.startsWith("gun:") && item !== `gun:${sharedGun}`) continue;
      const owned = ownedUnits(state, item);
      if (owned <= 0) continue;
      paid[item] = Array.from({ length: owned }, (_, i) => Math.round(listPrice(item, i) * LEGACY_PRICE_SHARE));
      estimated[item] = owned;
    }
    state.paid = paid;
    state.paidEstimated = estimated;
  }
  reconcileLedger(state);
}

/** What a retired item really cost. Items with no payment on record refund nothing. */
export function retiredRefund(state: GameState, item: RetiredItem): number {
  const values = state.paid?.[item];
  return Array.isArray(values) ? sum(values.filter((price) => Number.isFinite(price) && price >= 0)) : 0;
}

/** Removes every receipt and undo entry of the retired items. */
export function dropRetiredLedger(state: GameState): void {
  const retired = (item: string): boolean => (RETIRED as readonly string[]).includes(item);
  state.paid = Object.fromEntries(Object.entries(state.paid ?? {}).filter(([item]) => !retired(item)));
  state.paidEstimated = Object.fromEntries(Object.entries(state.paidEstimated ?? {}).filter(([item]) => !retired(item)));
  if (Array.isArray(state.undo)) {
    state.undo = state.undo.filter(
      (entry) =>
        !entry ||
        typeof entry !== "object" ||
        !(
          retired(entry.item) ||
          (Array.isArray(entry.changes) &&
            entry.changes.some((change) => change && (RETIRED.some((item) => change.key === RETIRED_FLAGS[item]) || (change.key === "copyCounts" && retired(change.sub ?? "")))))
        ),
    );
  }
}

/* ---------- undo ---------- */

/**
 * Fields a purchase never rolls back: money is refunded separately, and the layout, held gun, screens and settings are
 * the player's. Undo restores every other field a purchase changed, so a new field that isn't part of the yard
 * (a setting, a counter, a store record) belongs here.
 */
const NOT_UNDONE = new Set<string>([
  "version",
  "credits",
  "paid",
  "paidEstimated",
  "undo",
  "hudOpen",
  "store",
  "yardLayout",
  "gunId",
  "message",
  "waveOutcome",
  "phase",
  "uiReturn",
  "shedTab",
  "guideFocus",
  "lastActiveAt",
  "pendingCatch",
]);

type Snapshot = Map<string, string>;

function plainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Every field a purchase could change, as JSON, before the purchase. Object fields are kept per key. */
export function purchaseSnapshot(state: GameState): Snapshot {
  const snap: Snapshot = new Map();
  for (const [key, value] of Object.entries(state)) {
    if (NOT_UNDONE.has(key)) continue;
    if (plainObject(value)) for (const [sub, inner] of Object.entries(value)) snap.set(`${key}.${sub}`, JSON.stringify(inner) ?? "null");
    else snap.set(key, JSON.stringify(value) ?? "null");
  }
  return snap;
}

function changesSince(state: GameState, before: Snapshot): Change[] {
  const after = purchaseSnapshot(state);
  const changes: Change[] = [];
  for (const [path, json] of after) {
    const was = before.get(path);
    if (was === json) continue;
    const [key, sub] = path.split(".");
    changes.push({ key, sub, value: was === undefined ? undefined : JSON.parse(was) });
  }
  for (const [path, was] of before) {
    if (after.has(path)) continue;
    const [key, sub] = path.split(".");
    changes.push({ key, sub, value: JSON.parse(was) });
  }
  return changes;
}

function unitLabel(state: GameState, item: string): string {
  if (isMultiItem(item)) return `${isLine(item) ? lineName(state, item) : ITEM_NAMES[item]} ${pieceCount(state, item)}`;
  if (item === "gun") return `${gunName(state, state.gunId)} level ${gunLevelOf(state)}`;
  if (item.startsWith("evolve:")) {
    const line = item.slice(7) as LineId;
    return lineName(state, line);
  }
  if (item.startsWith("mark:")) return gunName(state, item.slice(5) as GunId);
  return ITEM_NAMES[item] ?? item;
}

/** Called by `buy` after a purchase went through. */
export function recordPurchase(state: GameState, item: string, paid: number, before: Snapshot, gunBefore: GunId): void {
  const key = ledgerKey(state, item);
  const entry: UndoEntry = { item, label: unitLabel(state, item), paid, gunId: gunBefore, changes: changesSince(state, before) };
  if (key !== item) entry.ledger = key;
  if (item.startsWith("evolve:")) {
    const line = item.slice(7) as LineId;
    const count = pieceCount(state, line);
    const previous = state.paid[key] ?? [];
    entry.ledgerBefore = [...previous];
    // Split the payment evenly over the copies that evolved; the last copy takes any rounding remainder.
    const each = Math.floor(paid / Math.max(1, count));
    state.paid[key] = Array.from({ length: count }, (_, i) => (previous[i] ?? 0) + each + (i === count - 1 ? paid - each * count : 0));
  } else if (item !== "repair") {
    state.paid[key] = [...(state.paid[key] ?? []), paid];
  }
  // A copy bought after its line evolved paid for that tier in its own price.
  if (isLine(item) && state.paid[`evolve:${item}`]) {
    const evolved = [...state.paid[`evolve:${item}`]];
    while (evolved.length < pieceCount(state, item)) evolved.push(0);
    state.paid[`evolve:${item}`] = evolved;
  }
  state.undo.push(entry);
  if (state.undo.length > UNDO_LIMIT) state.undo.splice(0, state.undo.length - UNDO_LIMIT);
}

/** An undo entry from a save is used only if it has the shape this build writes. */
export function validUndoEntry(entry: unknown): entry is UndoEntry {
  if (!plainObject(entry)) return false;
  const { item, label, paid, gunId, changes } = entry as Partial<UndoEntry>;
  const extra = entry as Partial<UndoEntry>;
  return (
    typeof item === "string" &&
    typeof label === "string" &&
    typeof paid === "number" &&
    Number.isFinite(paid) &&
    paid >= 0 &&
    typeof gunId === "string" &&
    Array.isArray(changes) &&
    changes.every((change) => plainObject(change) && typeof change.key === "string" && (change.sub === undefined || typeof change.sub === "string")) &&
    (extra.ledger === undefined || typeof extra.ledger === "string") &&
    (extra.ledgerBefore === undefined || (Array.isArray(extra.ledgerBefore) && extra.ledgerBefore.every((price) => Number.isFinite(price) && price >= 0)))
  );
}

/** Purchases can be undone or sold only from the Shed or Arrange yard, never with a wave under way. */
export function betweenWaves(state: GameState): boolean {
  return state.phase === "shed" || state.phase === "arrange";
}

export function lastPurchase(state: GameState): UndoEntry | null {
  return betweenWaves(state) ? state.undo[state.undo.length - 1] ?? null : null;
}

/** Takes back the newest purchase in full: the yard goes back to how it was, and every Credit paid returns. */
export function undoPurchase(state: GameState): string {
  const entry = lastPurchase(state);
  if (!entry) return "Nothing to undo";
  state.undo.pop();
  const record = state as unknown as Record<string, unknown>;
  for (const change of entry.changes) {
    if (change.sub === undefined) {
      if (change.value === undefined) delete record[change.key];
      else record[change.key] = change.value;
      continue;
    }
    if (!plainObject(record[change.key])) record[change.key] = {};
    const inner = record[change.key] as Record<string, unknown>;
    if (change.value === undefined) delete inner[change.sub];
    else inner[change.sub] = change.value;
  }
  const key = entry.ledger ?? (entry.item === "gun" ? `gun:${entry.gunId}` : entry.item);
  if (entry.ledgerBefore) state.paid[key] = [...entry.ledgerBefore];
  else if (entry.item !== "repair") state.paid[key]?.pop();
  if (!state.ownedGuns.includes(state.gunId)) state.gunId = state.ownedGuns.includes(entry.gunId) ? entry.gunId : "pellet";
  // Live Yard needs the Cottage in the campaign.
  if (state.houseTier < 3 && state.mode === "campaign" && state.liveYard) {
    state.liveYard = false;
    syncLiveSlotsFromOwned(state);
  }
  state.credits += entry.paid;
  settleYard(state);
  reconcileLedger(state);
  return `Undid ${entry.label}: +${entry.paid} Credits`;
}

/** Drops the undo list: a wave started, the yard earned overnight, or something was sold. */
export function clearUndo(state: GameState): void {
  state.undo = [];
}

/* ---------- sell ---------- */

export interface SellQuote {
  ok: boolean;
  /** Why it can't be sold, when `ok` is false. */
  reason: string;
  label: string;
  paid: number;
  /** The price is a migration estimate, not a recorded payment. */
  estimated: boolean;
  refund: number;
  /** The copy that would go, for pieces bought several times. */
  copy: number | null;
  /** The piece stands in the yard now, so the sale takes it out. */
  placed: boolean;
}

function damaged(state: GameState, item: string, copy: number | null): boolean {
  if (item === "fence" || item === "fence2" || item === "fence3") return state[`${item}Hp`] < state[`${item}Max`] - 0.5;
  if (item === "scarecrow" && copy !== null) return (state.scarecrowHps[copy] ?? scarecrowMax(state)) < scarecrowMax(state) - 0.5;
  if (item === "nail" && copy !== null) return (state.nailHps[copy] ?? state.nailMax) < state.nailMax - 0.5;
  return false;
}

/** The copy a Shed-card sale takes: one waiting in the shed first, then the newest, skipping damaged pieces. */
function copyToSell(state: GameState, piece: PieceId): number {
  const count = pieceCount(state, piece);
  const order = Array.from({ length: count }, (_, i) => count - 1 - i);
  const stored = order.filter((copy) => slotOf(state, copyKey(piece, copy)) === null);
  const pick = [...stored, ...order].find((copy) => !damaged(state, piece, copy));
  return pick ?? count - 1;
}

function blocked(label: string, reason: string): SellQuote {
  return { ok: false, reason, label, paid: 0, estimated: false, refund: 0, copy: null, placed: false };
}

/** What selling one unit of `item` would pay, or why it can't be sold. `copy` picks a copy of a yard defense. Read-only. */
export function sellQuote(state: GameState, item: string, copy?: number): SellQuote {
  const name = isLine(item) ? lineName(state, item) : isGun(item) ? gunName(state, item) : ITEM_NAMES[item] ?? item;
  if (!betweenWaves(state)) return blocked(name, "Only between waves");
  if (item === "pellet") return blocked(name, "The starter gun stays");
  if ((HOUSES as readonly string[]).includes(item)) return blocked(name, "Houses can only be undone");
  if (item === "repair") return blocked(name, "Repairs can only be undone");
  if (item.startsWith("evolve:")) return blocked(name, "Sell the defense to get back part of its evolution");
  if (item.startsWith("gun:")) return blocked(name, "Can't sell that");
  const key = ledgerKey(state, item);
  if (ownedUnits(state, key) <= 0) return blocked(name, "Not owned");
  const prices = ledgerOf(state, key);
  if (!prices.length) return blocked(name, "Not bought in the Shed");
  let pick: number | null = null;
  let label = name;
  if (isMultiItem(item)) {
    const count = pieceCount(state, item);
    pick = copy !== undefined && copy >= 0 && copy < count ? copy : copyToSell(state, item);
    label = `${name} ${pick + 1}`;
  } else if (item === "gun") {
    label = `${gunName(state, state.gunId)} level ${gunLevelOf(state)}`;
  } else if (item.startsWith("mark:")) {
    const gun = item.slice(5) as GunId;
    label = markName(gun, gunMark(state, gun));
  }
  if ((MATERIALS as string[]).includes(item) && state.fenceMaterial !== item) {
    return blocked(label, `Sell ${ITEM_NAMES[state.fenceMaterial]} first`);
  }
  if (item === "fence" && state.fenceMaterial !== "picket") {
    return blocked(label, `Sell ${ITEM_NAMES[state.fenceMaterial]} first`);
  }
  if (item === "fence" && state.spikesOwned) {
    return blocked(label, "Sell Spikes first");
  }
  if (damaged(state, item, pick)) return blocked(label, "Mend it first in Repairs");
  let paid = prices[prices.length - 1];
  if (isLine(item) && pick !== null) paid += ledgerOf(state, `evolve:${item}`)[pick] ?? 0;
  if ((GUN_IDS as string[]).includes(item)) paid += sum(ledgerOf(state, `gun:${item}`)) + sum(ledgerOf(state, `mark:${item}`));
  const estimated = prices.length <= (state.paidEstimated?.[key] ?? 0);
  const piece = item as PieceId;
  const placed = ARRANGE_PIECES.includes(piece) && slotOf(state, copyKey(piece, pick ?? 0)) !== null;
  return { ok: true, reason: "", label, paid, estimated, refund: Math.floor(paid * SELL_SHARE), copy: pick, placed };
}

function setFlag(state: GameState, key: keyof GameState, on: boolean): void {
  (state as unknown as Record<string, unknown>)[key] = on;
}

/** Removes copy `copy` of a yard defense, shifting the saved spots and per-copy state of later copies down one. */
function removeCopy(state: GameState, piece: PieceId, copy: number): void {
  if (piece === "nail") {
    state.nailHps.splice(copy, 1);
    state.nailCds.splice(copy, 1);
  } else if (piece === "zapPole") state.zapPoleCds.splice(copy, 1);
  else if (piece === "sprinkler") state.sprinklers -= 1;
  else if (piece === "burnerVent") state.burnerVents -= 1;
  else {
    state.copyCounts = { ...state.copyCounts, [piece]: Math.max(0, (state.copyCounts[piece] ?? 0) - 1) };
    if (piece === "snap") state.snapReadys.splice(copy, 1);
    else if (piece === "popPots") state.popPotsSpent.splice(copy, 1);
    else if (piece === "lobPot") state.lobPotCds.splice(copy, 1);
    else if (piece === "tower") state.towerCds.splice(copy, 1);
    else if (piece === "beeBox") state.beeBoxCds.splice(copy, 1);
    else if (piece === "scarecrow") state.scarecrowHps.splice(copy, 1);
  }
  if (isLine(piece)) {
    const evolved = state.paid[`evolve:${piece}`];
    if (evolved) {
      const rest = [...evolved];
      rest.splice(copy, 1);
      state.paid[`evolve:${piece}`] = rest;
    }
  }
  const layout = { ...state.yardLayout };
  const count = pieceCount(state, piece);
  for (let n = copy; n <= count; n++) {
    const key = copyKey(piece, n);
    const next = copyKey(piece, n + 1);
    if (n < count && next in state.yardLayout) layout[key] = state.yardLayout[next];
    else delete layout[key];
  }
  state.yardLayout = layout;
  if (count === 0) {
    const flag = MULTI_FLAG[piece];
    if (flag) setFlag(state, flag, false);
    if ((LIVE_SLOT_KEYS as readonly string[]).includes(piece)) state.liveSlots[piece as LiveSlotKey] = false;
    if (isLine(piece)) {
      state.tiers = { ...state.tiers };
      delete state.tiers[piece];
      delete state.paid[`evolve:${piece}`];
    }
  }
}

/** Sells one unit of `item` for `SELL_SHARE` of what was paid for the newest unit. Ends undo for earlier purchases. */
export function sellItem(state: GameState, item: string, copy?: number): string {
  reconcileLedger(state);
  const quote = sellQuote(state, item, copy);
  if (!quote.ok) return quote.reason;
  const key = ledgerKey(state, item);
  if (isMultiItem(item)) removeCopy(state, item, quote.copy!);
  else if (item === "gun") {
    state.gunLevels = { ...state.gunLevels, [state.gunId]: gunLevelOf(state) - 1 };
  } else if (item.startsWith("mark:")) {
    const gun = item.slice(5) as GunId;
    state.gunMarks = { ...state.gunMarks, [gun]: gunMark(state, gun) - 1 };
  } else if ((GUN_IDS as string[]).includes(item)) {
    const gun = item as GunId;
    state.ownedGuns = state.ownedGuns.filter((owned) => owned !== gun);
    if (state.gunId === gun) state.gunId = "pellet";
    state.gunLevels = { ...state.gunLevels };
    state.gunMarks = { ...state.gunMarks };
    delete state.gunLevels[gun];
    delete state.gunMarks[gun];
    delete state.paid[`gun:${gun}`];
    delete state.paid[`mark:${gun}`];
  } else if ((MATERIALS as string[]).includes(item)) {
    state.fenceMaterial = MATERIALS[MATERIALS.indexOf(item as FenceMaterial) - 1];
    rescaleFences(state);
  } else if (item in HELPERS) {
    state[HELPERS[item as keyof typeof HELPERS]] -= 1;
  } else if (item in FLAGS) {
    setFlag(state, FLAGS[item], false);
    if (item === "fence" || item === "fence2" || item === "fence3") state[`${item}Hp`] = 0;
  } else return "Can't sell that";
  state.paid[key]?.pop();
  state.credits += quote.refund;
  clearUndo(state);
  settleYard(state);
  reconcileLedger(state);
  return `Sold ${quote.label}: +${quote.refund} Credits`;
}

/** The Shed item a placed copy belongs to, and which copy it is. */
export function itemOfCopy(key: string): { item: string; copy: number | undefined } {
  const { piece, copy } = parseCopyKey(key);
  return { item: piece, copy: isMultiItem(piece) ? copy : undefined };
}
