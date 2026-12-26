/** Undo and sell for Dot's Shed: what each owned purchase cost, and the purchases made since the last wave started. No DOM. */

import { GUNS, PRICES, type FenceMaterial, type GunId } from "./data";
import { copyPrice, rescaleFences, syncLiveSlotsFromOwned, type GameState } from "./game";
import { copyKey, parseCopyKey, pieceCount, settleYard, slotOf } from "./arrange";
import { ARRANGE_PIECES, MAX_COPIES, type MultiPiece, type PieceId } from "./layout";
import type { LiveSlotKey } from "./modes";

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
}

const GUN_IDS: GunId[] = ["salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance"];
const MATERIALS: FenceMaterial[] = ["picket", "plank", "stone", "steel", "glowglass"];
const HOUSES = ["cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress"] as const;
const HELPERS = { bugBomb: "bugBombs", patchKit: "patchKits", picnicDecoy: "picnicDecoys" } as const;
/** Pieces that sit in the yard and can be pulled with Live Yard. */
const SLOT_PIECES: Partial<Record<string, LiveSlotKey>> = {
  glue: "glue",
  snap: "snap",
  popPots: "popPots",
  thumper: "thumper",
  lobPot: "lobPot",
  yardLamp: "yardLamp",
  scarecrow: "scarecrow",
  beeBox: "beeBox",
  saltRing: "saltRing",
};
/** One-off items owned through a single flag. */
const FLAGS: Record<string, keyof GameState> = {
  fence: "fenceOwned",
  fence2: "fence2Owned",
  fence3: "fence3Owned",
  glue: "glueOwned",
  spikes: "spikesOwned",
  tallNet: "tallNetOwned",
  snap: "snapOwned",
  popPots: "popPotsOwned",
  thumper: "thumperOwned",
  lobPot: "lobPotOwned",
  deepFoot: "deepFootOwned",
  yardLamp: "yardLampOwned",
  scarecrow: "scarecrowOwned",
  beeBox: "beeBoxOwned",
  repairBench: "repairBenchOwned",
  lookoutBell: "lookoutBellOwned",
  saltRing: "saltRingOwned",
};
const MULTI_FLAG: Record<MultiPiece, keyof GameState> = {
  nail: "nailOwned",
  zapPole: "zapPoleOwned",
  sprinkler: "sprinklerOwned",
  burnerVent: "burnerVentOwned",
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
  tallNet: "Tall Netting",
  snap: "Snap Trap",
  popPots: "Pop Pots",
  thumper: "Thumper",
  sprinkler: "Sprinkler",
  zapPole: "Zap Pole",
  lobPot: "Lob Pot",
  deepFoot: "Deep Footing",
  yardLamp: "Yard Lamp",
  scarecrow: "Scarecrow",
  beeBox: "Bee Box",
  repairBench: "Repair Bench",
  lookoutBell: "Lookout Bell",
  burnerVent: "Burner Vent",
  saltRing: "Salt Ring",
  nail: "Nail Post",
  gun: "Gun level",
  cabin: "Cabin",
  cottage: "Cottage",
  farmhouse: "Farmhouse",
  brick: "Brick House",
  homestead: "Walled Homestead",
  stronghold: "Stronghold",
  fortress: "Fortress",
  bugBomb: "Bug Bomb",
  patchKit: "Patch Kit",
  picnicDecoy: "Picnic Decoy",
  repair: "Repairs",
  ...Object.fromEntries(GUN_IDS.map((gun) => [gun, GUNS[gun].name])),
};

function isMultiItem(item: string): item is MultiPiece {
  return item in MAX_COPIES;
}

/** How many units of `item` the yard owns, as the ledger counts them. */
function ownedUnits(state: GameState, item: string): number {
  if (isMultiItem(item)) return pieceCount(state, item);
  if (item === "gun") return state.gunLevel - 1;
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
  if (item === "gun") return PRICES.gunLevel(index + 2);
  if ((GUN_IDS as string[]).includes(item)) return GUNS[item as GunId].price;
  const price = PRICES[item as keyof typeof PRICES];
  return typeof price === "number" ? price : 0;
}

const LEDGER_ITEMS = [...Object.keys(ITEM_NAMES).filter((item) => item !== "repair")];

/** The prices on record for `item`, newest last, never more than are owned. */
function ledgerOf(state: GameState, item: string): number[] {
  const owned = ownedUnits(state, item);
  if (owned <= 0) return [];
  return (state.paid?.[item] ?? []).filter((price) => Number.isFinite(price) && price >= 0).slice(0, owned);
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

/** For a save from before the ledger, prices every owned unit at `LEGACY_PRICE_SHARE` of today's list, marked as estimates. */
export function backfillLedger(state: GameState, legacy: boolean): void {
  if (legacy) {
    const paid: PaidLedger = {};
    const estimated: Record<string, number> = {};
    for (const item of LEDGER_ITEMS) {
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
  if (isMultiItem(item)) return `${ITEM_NAMES[item]} ${pieceCount(state, item)}`;
  if (item === "gun") return `Gun level ${state.gunLevel}`;
  return ITEM_NAMES[item] ?? item;
}

/** Called by `buy` after a purchase went through. */
export function recordPurchase(state: GameState, item: string, paid: number, before: Snapshot, gunBefore: GunId): void {
  if (item !== "repair") {
    state.paid[item] = [...(state.paid[item] ?? []), paid];
  }
  state.undo.push({ item, label: unitLabel(state, item), paid, gunId: gunBefore, changes: changesSince(state, before) });
  if (state.undo.length > UNDO_LIMIT) state.undo.splice(0, state.undo.length - UNDO_LIMIT);
}

/** An undo entry from a save is used only if it has the shape this build writes. */
export function validUndoEntry(entry: unknown): entry is UndoEntry {
  if (!plainObject(entry)) return false;
  const { item, label, paid, gunId, changes } = entry as Partial<UndoEntry>;
  return (
    typeof item === "string" &&
    typeof label === "string" &&
    typeof paid === "number" &&
    Number.isFinite(paid) &&
    paid >= 0 &&
    typeof gunId === "string" &&
    Array.isArray(changes) &&
    changes.every((change) => plainObject(change) && typeof change.key === "string" && (change.sub === undefined || typeof change.sub === "string"))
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
  if (entry.item !== "repair") state.paid[entry.item]?.pop();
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
  if (item === "scarecrow") return state.scarecrowHp < 89.5;
  if (item === "nail" && copy !== null) return (state.nailHps[copy] ?? state.nailMax) < state.nailMax - 0.5;
  return false;
}

/** The copy a Shed-card sale takes: one waiting in the shed first, then the newest, skipping damaged Nail Posts. */
function copyToSell(state: GameState, piece: MultiPiece): number {
  const count = pieceCount(state, piece);
  const order = Array.from({ length: count }, (_, i) => count - 1 - i);
  const stored = order.filter((copy) => slotOf(state, copyKey(piece, copy)) === null);
  const pick = [...stored, ...order].find((copy) => !damaged(state, piece, copy));
  return pick ?? count - 1;
}

function blocked(label: string, reason: string): SellQuote {
  return { ok: false, reason, label, paid: 0, estimated: false, refund: 0, copy: null, placed: false };
}

/** What selling one unit of `item` would pay, or why it can't be sold. `copy` picks a copy of a multi piece. Read-only. */
export function sellQuote(state: GameState, item: string, copy?: number): SellQuote {
  const name = ITEM_NAMES[item] ?? item;
  if (!betweenWaves(state)) return blocked(name, "Only between waves");
  if (item === "pellet") return blocked(name, "The starter gun stays");
  if ((HOUSES as readonly string[]).includes(item)) return blocked(name, "Houses can only be undone");
  if (item === "repair") return blocked(name, "Repairs can only be undone");
  if (ownedUnits(state, item) <= 0) return blocked(name, "Not owned");
  const prices = ledgerOf(state, item);
  if (!prices.length) return blocked(name, "Not bought in the Shed");
  let pick: number | null = null;
  let label = name;
  if (isMultiItem(item)) {
    const count = pieceCount(state, item);
    pick = copy !== undefined && copy >= 0 && copy < count ? copy : copyToSell(state, item);
    label = `${name} ${pick + 1}`;
  } else if (item === "gun") {
    label = `Gun level ${state.gunLevel}`;
  }
  if ((MATERIALS as string[]).includes(item) && state.fenceMaterial !== item) {
    return blocked(label, `Sell ${ITEM_NAMES[state.fenceMaterial]} first`);
  }
  if (item === "fence" && state.fenceMaterial !== "picket") {
    return blocked(label, `Sell ${ITEM_NAMES[state.fenceMaterial]} first`);
  }
  if (item === "fence" && (state.spikesOwned || state.tallNetOwned || state.deepFootOwned)) {
    return blocked(label, "Sell Spikes, Tall Netting and Deep Footing first");
  }
  if (damaged(state, item, pick)) return blocked(label, "Mend it first in Repairs");
  const paid = prices[prices.length - 1];
  const estimated = prices.length <= (state.paidEstimated?.[item] ?? 0);
  const piece = item as PieceId;
  const placed = ARRANGE_PIECES.includes(piece) && slotOf(state, copyKey(piece, pick ?? 0)) !== null;
  return { ok: true, reason: "", label, paid, estimated, refund: Math.floor(paid * SELL_SHARE), copy: pick, placed };
}

function setFlag(state: GameState, key: keyof GameState, on: boolean): void {
  (state as unknown as Record<string, unknown>)[key] = on;
}

/** Removes copy `copy` of a multi piece, shifting the saved spots of later copies down one. */
function removeCopy(state: GameState, piece: MultiPiece, copy: number): void {
  if (piece === "nail") {
    state.nailHps.splice(copy, 1);
    state.nailCds.splice(copy, 1);
  } else if (piece === "zapPole") state.zapPoleCds.splice(copy, 1);
  else if (piece === "sprinkler") state.sprinklers -= 1;
  else state.burnerVents -= 1;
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
    setFlag(state, MULTI_FLAG[piece], false);
    state.liveSlots[piece] = false;
  }
}

/** Sells one unit of `item` for `SELL_SHARE` of what was paid for the newest unit. Ends undo for earlier purchases. */
export function sellItem(state: GameState, item: string, copy?: number): string {
  reconcileLedger(state);
  const quote = sellQuote(state, item, copy);
  if (!quote.ok) return quote.reason;
  if (isMultiItem(item)) removeCopy(state, item, quote.copy!);
  else if (item === "gun") state.gunLevel -= 1;
  else if ((GUN_IDS as string[]).includes(item)) {
    state.ownedGuns = state.ownedGuns.filter((gun) => gun !== item);
    if (state.gunId === item) state.gunId = "pellet";
  } else if ((MATERIALS as string[]).includes(item)) {
    state.fenceMaterial = MATERIALS[MATERIALS.indexOf(item as FenceMaterial) - 1];
    rescaleFences(state);
  } else if (item in HELPERS) {
    state[HELPERS[item as keyof typeof HELPERS]] -= 1;
  } else if (item in FLAGS) {
    setFlag(state, FLAGS[item], false);
    if (item === "fence" || item === "fence2" || item === "fence3") state[`${item}Hp`] = 0;
    if (item === "scarecrow") state.scarecrowHp = 0;
    const slot = SLOT_PIECES[item];
    if (slot) state.liveSlots[slot] = false;
  } else return "Can't sell that";
  state.paid[item].pop();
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
