import {
  buy,
  enterLongNight,
  enterRematch,
  leaveLongNight,
  liveYardActive,
  migrateSave,
  newGame,
  startWave,
  tick,
  toggleLiveSlot,
  rematchUnlocked,
} from "../src/game.ts";
import { getWavePlan, rematchPlan, longNightPlan, CAMPAIGN_MAX, REMATCH_MAX } from "../src/modes.ts";
import { SAVE_VERSION } from "../src/data.ts";

function runWave(state, seconds = 180) {
  startWave(state);
  for (let i = 0; i < 60 * seconds; i++) {
    const bug = state.bugs.filter((b) => b.alive).sort((a, b) => b.y - a.y)[0];
    if (bug) {
      state.aimX = bug.x;
      state.aimY = bug.y;
    }
    tick(state, 1 / 60);
    if (state.phase !== "play") break;
  }
}

const state = newGame();
state.credits = 200000;
state.stars = Array(50).fill(3);
state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
state.houseTier = 8;
for (const gun of ["salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance"]) {
  buy(state, gun);
}
for (const item of [
  "fence", "glue", "nail", "snap", "sprinkler", "zapPole", "yardLamp", "scarecrow",
  "popPots", "thumper", "lobPot", "cabin", "cottage", "farmhouse", "brick", "homestead", "stronghold", "fortress",
]) {
  buy(state, item);
}
for (const gun of state.ownedGuns) state.gunLevels[gun] = 12;

if (!rematchUnlocked(state)) {
  console.error("Spring Rematch should unlock after wave 50 stars");
  process.exit(1);
}

const y51 = rematchPlan(51);
const y1 = getWavePlan({ mode: "campaign", wave: 1, longNightWave: 1, rng: 1 });
if (y51.length < y1.length) {
  console.error("Spring Rematch remix too short", y51.length, y1.length);
  process.exit(1);
}
const glowish = y51.some((s) => String(s.kind).startsWith("glow") || s.kind === "spore" || s.kind === "magnet");
if (!glowish) {
  console.error("Spring Rematch remix missing glow pressure", y51.slice(0, 8));
  process.exit(1);
}

enterRematch(state);
if (state.mode !== "rematch" || state.wave !== 51 || !liveYardActive(state)) {
  console.error("enter Spring Rematch failed", state.mode, state.wave, state.liveYard);
  process.exit(1);
}

const pulled = toggleLiveSlot(state, "nail");
if (pulled !== "Pulled" || state.liveSlots.nail !== false) {
  console.error("live yard toggle failed", pulled, state.liveSlots.nail);
  process.exit(1);
}
toggleLiveSlot(state, "nail");

runWave(state, 240);
if (state.phase === "play") {
  console.error("Spring Rematch wave 51 did not finish", { kills: state.kills, spawned: state.spawned, bugs: state.bugs.filter((b) => b.alive).length });
  process.exit(1);
}

const nightPlan = longNightPlan(1, state.rng);
if (nightPlan.length < 10) {
  console.error("long night plan empty");
  process.exit(1);
}

enterLongNight(state);
if (state.mode !== "longNight" || !liveYardActive(state)) {
  console.error("long night enter failed", state.mode);
  process.exit(1);
}
runWave(state, 200);
if (state.phase === "play") {
  console.error("long night wave did not finish", { kills: state.kills, spawned: state.spawned });
  process.exit(1);
}

const midSave = JSON.parse(JSON.stringify(state));
midSave.phase = "play";
midSave.time = 4;
midSave.spawned = 2;
midSave.version = 8;
const migrated = migrateSave(midSave);
if (migrated.version !== SAVE_VERSION || migrated.mode !== "longNight" || !migrated.liveSlots) {
  console.error("migrate failed", migrated.version, migrated.mode, migrated.liveSlots);
  process.exit(1);
}

leaveLongNight(state);
if (state.mode !== "rematch") {
  console.error("leave night should restore Spring Rematch", state.mode, state.campaignWave);
  process.exit(1);
}

console.log(
  JSON.stringify({
    saveVersion: SAVE_VERSION,
    rematchWave: 51,
    rematchPlan: y51.length,
    rematchPhase: midSave.phase,
    longNightBest: state.longNightBest,
    modeAfterLeave: state.mode,
    campaignMax: CAMPAIGN_MAX,
    rematchMax: REMATCH_MAX,
    liveYard: liveYardActive(state),
    ok: true,
  }),
);
