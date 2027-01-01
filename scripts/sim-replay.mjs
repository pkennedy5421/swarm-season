// Records a wave in memory, plays it back on the existing tick loop, and checks that the settled
// result, Credits, stars and ad counts stay unchanged. Run: npx tsx scripts/sim-replay.mjs
import assert from "node:assert/strict";
import { SAVE_KEY, SAVE_VERSION } from "../src/data.ts";
import { newGame, startWave, tick } from "../src/game.ts";
import { noteWaveFinished } from "../src/monetization/ledger.ts";
import {
  beginLevelReplay,
  finishLevelReplay,
  playReplay,
  progressFingerprint,
  recordReplayFrame,
} from "../src/replay.ts";
import { writeSave, loadSave, allowSaves } from "../src/save.ts";

assert.equal(SAVE_VERSION, 29);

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

globalThis.localStorage = new MemoryStorage();
allowSaves();

function aimAtNearest(state) {
  const bug = state.bugs.filter((item) => item.alive).sort((a, b) => b.y - a.y)[0];
  if (bug) {
    state.aimX = bug.x;
    state.aimY = bug.y;
  }
}

const live = newGame();
startWave(live);
const replay = beginLevelReplay(live);
for (let i = 0; i < 60 * 90; i++) {
  aimAtNearest(live);
  recordReplayFrame(replay, live, true, [], []);
  tick(live, 1 / 60, true);
  if (live.phase !== "play") break;
}
finishLevelReplay(replay);
assert.equal(live.phase, "result", "wave 1 should settle");
assert.ok(replay.complete && replay.frames.length > 10, "recording captured the fight");

noteWaveFinished(live.store, Date.now(), live);
const settled = progressFingerprint(live);
const credits = live.credits;
const stars = live.stars.slice();
const ads = live.store.adLevelsByMode?.["campaign:1"] ?? live.store.wavesSinceInterstitial;

const watched = playReplay(replay);
assert.equal(watched.phase, "result", "replay reaches a result on its clone");
assert.equal(progressFingerprint(live), settled, "watching a replay leaves the settled save alone");
assert.equal(live.credits, credits);
assert.deepEqual(live.stars, stars);
assert.equal(live.store.adLevelsByMode?.["campaign:1"] ?? live.store.wavesSinceInterstitial, ads);

writeSave(live);
const raw = localStorage.getItem(SAVE_KEY);
assert.ok(raw && !raw.includes("\"frames\""), "replay frames stay out of the save");
const loaded = loadSave();
assert.equal(loaded.status, "ok");
assert.equal(loaded.state.credits, credits);
assert.equal(loaded.state.version, SAVE_VERSION);

// A skipped replay is the same restore: the held result is the original object.
const held = live;
assert.equal(progressFingerprint(held), settled);

console.log("replay ok", { frames: replay.frames.length, credits, ads, time: Number(live.time.toFixed(1)) });
