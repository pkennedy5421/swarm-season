import { SAVE_KEY, SAVE_VERSION } from "../src/data.ts";
import { buy, migrateSave, newGame, startWave, tick } from "../src/game.ts";
import {
  BACKUP_PREFIX,
  allowSaves,
  clearSave,
  loadSave,
  savesBlocked,
  writeSave,
} from "../src/save.ts";

class MemoryStorage {
  constructor() {
    this.map = new Map();
    this.failWrites = false;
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
    if (this.failWrites) throw new DOMException("quota", "QuotaExceededError");
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

let failures = 0;
function check(ok, label, detail) {
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail ?? "");
  }
}

function fresh(raw) {
  const store = new MemoryStorage();
  if (raw !== undefined) store.setItem(SAVE_KEY, raw);
  globalThis.localStorage = store;
  allowSaves();
  return store;
}

function backups(store) {
  return [...store.map.keys()].filter((key) => key.startsWith(BACKUP_PREFIX));
}

// Empty storage: new game, saving allowed.
{
  fresh();
  const result = loadSave();
  check(result.status === "empty", "empty status", result);
  check(!savesBlocked(), "empty leaves saves on");
  check(writeSave(newGame()) === "saved", "empty can save");
}

// Valid save round-trips.
{
  const game = newGame();
  game.credits = 4321;
  game.wave = 7;
  fresh(JSON.stringify(game));
  const result = loadSave();
  check(result.status === "ok" && result.state.credits === 4321 && result.state.wave === 7, "valid save loads", result.status);
  check(!savesBlocked(), "valid save leaves saves on");
}

// Renaming the shop keeps saved progress, identifiers and pending undo entries.
{
  const game = newGame();
  game.phase = "shed";
  game.credits = 4321;
  check(buy(game, "fence") === "Bought", "renamed shop: buy fence");
  const credits = game.credits;
  const rest = " was reorganized: Tall Netting is now built in. +100 Credits refunded.";
  game.message = "Dot's Shed" + rest;
  const store = fresh(JSON.stringify(game));
  const result = loadSave();
  check(result.status === "ok", "renamed shop: existing save loads", result.status);
  if (result.status === "ok") {
    const loaded = result.state;
    check(SAVE_KEY === "swarm-season-save" && loaded.phase === "shed", "renamed shop: internal identifiers kept");
    check(loaded.message === "Seed Shed" + rest, "renamed shop: saved message uses new name", loaded.message);
    check(loaded.credits === credits && loaded.fenceOwned && loaded.version === SAVE_VERSION, "renamed shop: progress kept");
    check(JSON.stringify(loaded.undo) === JSON.stringify(game.undo) && loaded.undo.length === 1, "renamed shop: undo kept");
    writeSave(loaded);
    const again = loadSave();
    check(again.status === "ok" && again.state.message === "Seed Shed" + rest && again.state.credits === credits, "renamed shop: renamed save round-trips");
    check(store.getItem(SAVE_KEY) !== null, "renamed shop: save remains under existing key");
  }
  const other = migrateSave({ ...newGame(), message: "Wave 1 done. +20 Credits." });
  check(other.message === "Wave 1 done. +20 Credits.", "renamed shop: other messages kept");
}

// A save from before v12 paused mid-wave restarts that wave under the new plan (every wave now closes with a swarm).
{
  const game = newGame();
  Object.assign(game, { wave: 19, credits: 5000, fenceOwned: true, fenceHp: 40 });
  startWave(game);
  for (let i = 0; i < 60 * 12; i++) tick(game, 1 / 60, false);
  check(game.spawned > 0, "late wave: spawned before save");
  const spent = { ...structuredClone(game), version: 10, phase: "resume", houseHp: 3 };
  const loaded = migrateSave(spent);
  check(loaded.phase === "resume" && loaded.wave === 19, "late wave: still resumes wave 19", loaded.phase);
  check(loaded.spawned === 0 && loaded.bugs.length === 0 && loaded.time === 0, "late wave: restarted", loaded.spawned);
  check(loaded.houseHp === loaded.houseMax && loaded.fenceHp === loaded.fenceMax, "late wave: yard mended");
  check(loaded.credits === 5000 && loaded.fenceOwned, "late wave: keeps credits and gear");

  const early = migrateSave({ ...structuredClone(game), version: 11, phase: "resume", wave: 9 });
  check(early.spawned === 0 && early.wave === 9 && early.phase === "resume", "v11 early wave: restarted", early.spawned);
  const current = { ...structuredClone(game), phase: "resume" };
  check(migrateSave(current).spawned === game.spawned, "current version: left mid-fight");
  const shed = { ...structuredClone(game), version: 10, phase: "shed", houseHp: 3 };
  check(migrateSave(shed).houseHp === 3, "late shed save: untouched");
}

// v11 kept one Nail Post, Zap Pole and Sprinkler as single fields; v12 keeps one entry per copy.
{
  const old = { ...newGame(), version: 11, phase: "shed", nailOwned: true, nailHp: 31, nailCd: 0.2, zapPoleOwned: true, zapPoleCd: 0.1, sprinklerOwned: true };
  delete old.nailHps;
  delete old.nailCds;
  delete old.zapPoleCds;
  delete old.sprinklers;
  const loaded = migrateSave(old);
  check(loaded.nailHps.length === 1 && loaded.nailHps[0] === 31 && loaded.nailCds.length === 1, "v11 nail post: one copy kept with its health", loaded.nailHps);
  check(loaded.zapPoleCds.length === 1 && loaded.sprinklers === 1, "v11 zap pole and sprinkler: one copy each");
  check(!("nailHp" in loaded) && !("zapPoleCd" in loaded), "v11 single fields dropped");
  const none = migrateSave({ ...newGame(), version: 11, nailHps: undefined, zapPoleCds: undefined, sprinklers: undefined });
  check(none.nailHps.length === 0 && none.zapPoleCds.length === 0 && none.sprinklers === 0, "v11 without them: none owned");
}

// v14 keeps the wave info choice in the save, hidden by default; older saves start hidden.
{
  check(newGame().hudOpen === false, "new game: wave info hidden");
  const old = { ...newGame(), version: 13 };
  delete old.hudOpen;
  check(migrateSave(old).hudOpen === false, "v13 save: wave info hidden");
  check(migrateSave({ ...newGame(), hudOpen: true }).hudOpen === true, "v14 save: shown choice kept");
}

// Unreadable saves: backed up, never overwritten, reason reported.
const cases = [
  { label: "bad JSON", raw: '{"version":10,"credits":5', reason: "corrupt" },
  { label: "JSON null", raw: "null", reason: "corrupt" },
  { label: "no version", raw: JSON.stringify({ credits: 9000 }), reason: "corrupt" },
  { label: "newer version", raw: JSON.stringify({ ...newGame(), version: SAVE_VERSION + 1, credits: 9000 }), reason: "newer" },
];
for (const { label, raw, reason } of cases) {
  const store = fresh(raw);
  const result = loadSave();
  check(result.status === "unreadable", `${label}: status`, result.status);
  if (result.status !== "unreadable") continue;
  check(result.reason === reason, `${label}: reason`, result.reason);
  check(result.backupKey && store.getItem(result.backupKey) === raw, `${label}: backup holds raw save`, result.backupKey);
  check(savesBlocked(), `${label}: saves blocked`);
  for (let i = 0; i < 3; i++) check(writeSave(newGame()) === "blocked", `${label}: autosave blocked`);
  check(store.getItem(SAVE_KEY) === raw, `${label}: original save untouched`);
  loadSave();
  check(backups(store).length === 1, `${label}: reload reuses the same backup`, backups(store));
}

// Forced migrate failure: a save whose getters throw during the merge.
{
  const game = newGame();
  const raw = JSON.stringify(game);
  const store = fresh(raw);
  const realParse = JSON.parse;
  JSON.parse = (text) => {
    const value = realParse(text);
    if (text === raw) {
      Object.defineProperty(value, "guide", {
        enumerable: true,
        get() {
          throw new Error("bad guide");
        },
      });
    }
    return value;
  };
  const result = loadSave();
  JSON.parse = realParse;
  check(result.status === "unreadable" && result.reason === "migrate", "forced migrate: reason", result);
  check(store.getItem(SAVE_KEY) === raw && writeSave(newGame()) === "blocked", "forced migrate: save untouched");
}

// Player chooses "Start a new save": backup stays, main slot is written.
{
  const raw = "{broken";
  const store = fresh(raw);
  const result = loadSave();
  allowSaves();
  check(writeSave(newGame()) === "saved", "replace: write allowed");
  check(store.getItem(result.backupKey) === raw, "replace: backup kept");
}

// Storage that throws on read blocks saving instead of crashing.
{
  globalThis.localStorage = {
    getItem() {
      throw new DOMException("denied", "SecurityError");
    },
  };
  allowSaves();
  const result = loadSave();
  check(result.status === "unreadable" && result.reason === "storage", "storage denied: reason", result);
  check(writeSave(newGame()) === "blocked", "storage denied: write blocked");
}

// writeSave reports failure instead of throwing (quota / blocked storage).
{
  const store = fresh();
  store.failWrites = true;
  let threw = false;
  let result;
  try {
    result = writeSave(newGame());
  } catch {
    threw = true;
  }
  check(!threw && result === "failed", "quota: no throw", result);
}

// Start over keeps a backup of the old save.
{
  const game = newGame();
  game.credits = 777;
  const raw = JSON.stringify(game);
  const store = fresh(raw);
  const key = clearSave();
  check(store.getItem(SAVE_KEY) === null, "clear: main slot removed");
  check(key && store.getItem(key) === raw, "clear: backup kept", key);
}

// v15 saves had one gun level for every gun; each owned gun keeps it, and nothing else levels.
{
  const old = { ...newGame(), version: 15, ownedGuns: ["pellet", "nailGun", "zap"], gunId: "zap", gunLevel: 7 };
  delete old.gunLevels;
  const migrated = migrateSave(old);
  check(
    migrated.version === SAVE_VERSION && ["pellet", "nailGun", "zap"].every((gun) => migrated.gunLevels[gun] === 7) && !("gunLevel" in migrated),
    "v15 gun level: every owned gun keeps it",
    migrated.gunLevels,
  );
  check(migrated.gunLevels.lance === undefined, "v15 gun level: unowned guns start at 1", migrated.gunLevels);
}

if (failures) {
  console.error(`save sim: ${failures} failure(s)`);
  process.exit(1);
}
console.log("save sim OK: empty, valid, corrupt, newer, v12 mid-wave restart, v12 copies, v14 wave info, v15 gun levels, migrate, storage-denied, quota, replace, clear");
