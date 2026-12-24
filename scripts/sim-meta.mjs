import { SAVE_VERSION } from "../src/data.ts";
import { buy, migrateSave, newGame, startWave, tick } from "../src/game.ts";
import {
  claimOvernight,
  computeOvernight,
  discoveredCount,
  ensureDaily,
  recordGuideKill,
  stampTier,
} from "../src/guide.ts";

const state = newGame();
state.lastActiveAt = Date.now() - 3 * 3600_000;
state.fenceOwned = true;
state.nailOwned = true;
state.houseTier = 3;
const catchInfo = computeOvernight(state);
state.pendingCatch = catchInfo.credits;
const gained = claimOvernight(state);
if (gained < 50) {
  console.error("overnight too low", gained, catchInfo);
  process.exit(1);
}

recordGuideKill(state, "nibbler");
recordGuideKill(state, "dart");
for (let i = 0; i < 12; i++) recordGuideKill(state, "pill");
if (!state.guide.pill.discovered || stampTier(state.guide.pill.kills) < 1) {
  console.error("guide stamps failed", state.guide.pill);
  process.exit(1);
}

ensureDaily(state);
if (state.dailyGoals.length !== 3) {
  console.error("daily goals missing");
  process.exit(1);
}

const raw = JSON.parse(JSON.stringify({ ...state, version: 6, guide: undefined, dailyGoals: undefined, lastActiveAt: undefined }));
const migrated = migrateSave(raw);
if (!migrated.guide.nibbler || migrated.version !== SAVE_VERSION) {
  console.error("migrate failed", migrated.version, migrated.guide?.nibbler);
  process.exit(1);
}

state.credits = 50000;
state.stars = Array(50).fill(3);
buy(state, "fence");
buy(state, "salt");
state.wave = 1;
startWave(state);
for (let i = 0; i < 60 * 90; i++) {
  const bug = state.bugs.filter((b) => b.alive).sort((a, b) => b.y - a.y)[0];
  if (bug) {
    state.aimX = bug.x;
    state.aimY = bug.y;
  }
  tick(state, 1 / 60);
  if (state.phase !== "play") break;
}

console.log(JSON.stringify({
  overnight: gained,
  discovered: discoveredCount(state),
  daily: state.dailyGoals.map((g) => g.kind),
  wavePhase: state.phase,
  kills: state.kills,
  guidePill: state.guide.pill,
  saveVersion: migrated.version,
}));
if (state.phase === "play") process.exit(1);
