// Seasons: clearing Spring's wave 50 reaches Summer, which opens Tier II and Mk II and is what Credit packs read as
// `state.season`. Year Two saves become Spring Rematch with their stars kept apart from the campaign's.
import { SAVE_VERSION } from "../src/data.ts";
import { buy, enterRematch, evolveLock, markLock, migrateSave, newGame, rematchUnlocked, startWave, tick, waveStar } from "../src/game.ts";
import { chapterTitle, displayWave, getWavePlan, modeLabel, waveCapLabel } from "../src/modes.ts";
import { interstitialDue, noteWaveFinished } from "../src/monetization/ledger.ts";
import { SEASONS, seasonReached, seasonStatus } from "../src/seasons.ts";
import { tierSeasonLock } from "../src/tiers.ts";

const failures = [];
const check = (ok, label, detail) => {
  if (!ok) failures.push(`${label}${detail === undefined ? "" : ` ${JSON.stringify(detail)}`}`);
};

/** Holds the current wave: every bug spawned and gone, house standing. */
function hold(state) {
  startWave(state);
  state.spawned = getWavePlan(state).length;
  state.bugs = [];
  state.drops = [];
  tick(state, 1 / 60);
}

// Spring: clearing wave 50 reaches Summer.
const state = newGame();
check(state.season === 1 && seasonReached(state) === 1, "a new yard starts in Spring", state.season);
state.credits = 1_000_000;
state.stars = Array(49).fill(3);
state.trophies = ["queen", "pinch", "granny", "rumble"];
for (const item of ["cabin", "nail", "nailGun"]) buy(state, item);
check(evolveLock(state, "nail") === tierSeasonLock(2) && tierSeasonLock(2).includes("Summer"), "Tier II waits for Summer", evolveLock(state, "nail"));
check(!rematchUnlocked(state), "Spring Rematch waits for wave 50");
state.wave = 49;
hold(state);
check(state.season === 1, "wave 49 is still Spring", state.season);
state.wave = 50;
hold(state);
check(state.phase === "won" && state.season === 2, "clearing wave 50 reaches Summer", { phase: state.phase, season: state.season });
check(evolveLock(state, "nail") === null, "Summer opens Tier II", evolveLock(state, "nail"));
check(markLock(state, "nailGun") === "Needs level 12", "Summer opens Mk II (once the gun is level 12)", markLock(state, "nailGun"));
check(rematchUnlocked(state), "Spring Rematch opens with wave 50");
check(seasonStatus(state, SEASONS[0]) === "Cleared" && /^0\/50 waves cleared$/.test(seasonStatus(state, SEASONS[1])) && /Clear Summer/.test(seasonStatus(state, SEASONS[2])), "season cards read right", SEASONS.map((season) => seasonStatus(state, season)));

// Spring Rematch: its own wave count and stars; the campaign's stars stay at 50.
enterRematch(state);
check(state.mode === "rematch" && state.wave === 51 && displayWave(state) === 1 && waveCapLabel(state) === "1/50", "Rematch counts 1-50", { wave: state.wave, cap: waveCapLabel(state) });
check(modeLabel(state.mode) === "Spring Rematch" && chapterTitle(state.wave, state.mode) === "Spring Rematch · The Lawn", "Rematch labels", chapterTitle(state.wave, state.mode));
hold(state);
check(state.rematchStars[0] > 0 && waveStar(state) > 0 && state.stars.length === 50, "Rematch stars go to rematchStars", { rematch: state.rematchStars, stars: state.stars.length });
check(state.season === 2, "the Rematch doesn't move the season", state.season);
check(chapterTitle(12, "campaign") === "Spring · The Creek", "campaign chapters are Spring's");

// A v17 Year Two save becomes Spring Rematch.
{
  const old = { ...newGame(), version: 17, mode: "yearTwo", wave: 63, campaignWave: 63, liveYard: true, stars: Array(62).fill(2) };
  delete old.season;
  delete old.rematchStars;
  old.store.wavesSinceInterstitial = 4;
  delete old.store.adLevelsByMode;
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.version === SAVE_VERSION && migrated.mode === "rematch" && migrated.wave === 63, "v17 Year Two save: now Spring Rematch at the same wave", { mode: migrated.mode, wave: migrated.wave });
  check(migrated.stars.length === 50 && migrated.rematchStars.length === 12 && migrated.rematchStars.every((stars) => stars === 2), "v17 Year Two save: stars split", { stars: migrated.stars.length, rematch: migrated.rematchStars.length });
  check(migrated.season === 2 && typeof migrated.season === "number", "v17 Year Two save: Summer reached (what Credit packs read)", migrated.season);
  check(waveCapLabel(migrated) === "13/50" && displayWave(migrated) === 13, "v17 Year Two save: shows Rematch wave 13", waveCapLabel(migrated));
  check(migrated.store.adLevelsByMode["rematch:1"] === 4 && migrated.store.adLevelsByMode["campaign:2"] == null, "v17 Year Two tally lands on Spring Rematch", migrated.store.adLevelsByMode);
  migrated.phase = "result";
  noteWaveFinished(migrated.store, Date.now(), migrated);
  check(interstitialDue(migrated.store, { phase: "result", wave: migrated.wave, mode: migrated.mode }, Date.now()), "the fifth Spring Rematch level is due", migrated.store.adLevelsByMode);
  const again = migrateSave(JSON.parse(JSON.stringify(migrated)));
  check(JSON.stringify(again.rematchStars) === JSON.stringify(migrated.rematchStars) && again.stars.length === 50, "a v18 save keeps its split");
  check(again.store.adLevelsByMode["rematch:1"] === 5 && again.store.adLevelsByMode["campaign:2"] == null, "reloading does not seed the Year Two tally again", again.store.adLevelsByMode);
}

// A v17 save mid-Spring stays in Spring with Tier II locked.
{
  const old = { ...newGame(), version: 17, wave: 30, campaignWave: 30, stars: Array(29).fill(3) };
  delete old.season;
  delete old.rematchStars;
  const migrated = migrateSave(JSON.parse(JSON.stringify(old)));
  check(migrated.mode === "campaign" && migrated.season === 1 && migrated.rematchStars.length === 0, "v17 mid-Spring save stays in Spring", { mode: migrated.mode, season: migrated.season });
}

// A Long Night from Spring Rematch goes back to the Rematch wave.
{
  const night = migrateSave(JSON.parse(JSON.stringify(state)));
  const { enterLongNight, leaveLongNight } = await import("../src/game.ts");
  const wave = night.wave;
  enterLongNight(night);
  leaveLongNight(night);
  check(night.mode === "rematch" && night.wave === wave, "The Long Night returns to Spring Rematch", { mode: night.mode, wave: night.wave });
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("seasons OK: wave 50 reaches Summer and opens Tier II and Mk II; Spring Rematch keeps its own waves and stars; v17 Year Two saves migrate");
