// Settings in the save: defaults, the v25 migration, sanitizing, and that difficulty only changes bug health.
// npx tsx scripts/sim-settings.mjs
import { readFileSync } from "node:fs";
import { BUGS, SAVE_VERSION } from "../src/data.ts";
import { migrateSave, newGame, startWave, tick } from "../src/game.ts";
import { getWavePlan } from "../src/modes.ts";
import {
  AVATARS,
  DIFFICULTIES,
  GAME_SPEEDS,
  NAME_MAX,
  SETTINGS_VERSION,
  cleanName,
  defaultSettings,
  difficultyHp,
  migrateSettings,
  resolveChoice,
} from "../src/settings.ts";

let failures = 0;
function check(ok, label, detail) {
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail === undefined ? "" : JSON.stringify(detail));
  }
}
const clone = (value) => JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Defaults
{
  const fresh = newGame();
  check(SAVE_VERSION === 27, "save version is 27", SAVE_VERSION);
  check(same(fresh.settings, defaultSettings()), "a new game starts on default settings", fresh.settings);
  check(fresh.settings.version === SETTINGS_VERSION && SETTINGS_VERSION === 1, "settings carry their own version");
  check(fresh.settings.accessibility.reducedMotion === "system", "reduced motion follows the device by default");
  check(fresh.settings.gameplay.difficulty === "normal" && fresh.settings.gameplay.gameSpeed === 1, "Normal difficulty at 1x");
  check(resolveChoice("system", true) && !resolveChoice("system", false), "Match device follows the device");
  check(resolveChoice("on", false) && !resolveChoice("off", true), "On and Off override the device");
}

// v24 and older saves migrate once, keeping their progress
{
  const fixtures = JSON.parse(readFileSync(new URL("./fixtures/saves-v23.json", import.meta.url), "utf8"));
  for (const [name, raw] of Object.entries(fixtures)) {
    if (!raw || typeof raw !== "object" || typeof raw.version !== "number") continue;
    const before = clone(raw);
    const migrated = migrateSave(clone(raw));
    check(migrated.version === SAVE_VERSION, `${name}: moves to v${SAVE_VERSION}`, migrated.version);
    check(same(migrated.settings, defaultSettings()), `${name}: gets default settings`, migrated.settings);
    check(migrated.credits === before.credits && migrated.wave === before.wave, `${name}: keeps Credits and wave`);
    check(same(migrated.yardLayout, migrateSave(clone(before)).yardLayout), `${name}: yard layout is stable`);
  }
  const v24 = { ...migrateSave(clone(Object.values(fixtures).find((raw) => raw?.version))), version: 24 };
  delete v24.settings;
  const up = migrateSave(clone(v24));
  check(up.version === SAVE_VERSION && same(up.settings, defaultSettings()), "a v24 save gains default settings");
}

// v25 saves keep their settings through save and load, every time
{
  const state = newGame();
  state.settings = {
    version: 1,
    updatedAt: 1767000000000,
    profile: { name: "Pat", avatar: "hornet" },
    audio: { sfx: false, sfxVolume: 0.35, music: true, musicVolume: 0.8, vibration: false },
    accessibility: { highContrast: "on", textSize: "larger", reducedMotion: "off" },
    gameplay: { difficulty: "relaxed", gameSpeed: 0.75, hints: false },
  };
  state.credits = 4321;
  const once = migrateSave(clone(state));
  const twice = migrateSave(clone(once));
  check(same(once.settings, state.settings), "v25 settings survive a reload", once.settings);
  check(same(twice.settings, state.settings), "migration runs once: a second load changes nothing");
  check(once.credits === 4321, "Credits are untouched");
}

// Sanitizing bad or partial settings
{
  const partial = migrateSettings({ version: 1, audio: { sfxVolume: 3, music: "yes" }, gameplay: { difficulty: "nightmare", gameSpeed: 4 } });
  check(partial.audio.sfxVolume === 1, "volume clamps to 100%", partial.audio.sfxVolume);
  check(partial.audio.music === true, "a non-boolean toggle falls back to its default");
  check(partial.gameplay.difficulty === "normal" && partial.gameplay.gameSpeed === 1, "unknown difficulty and speed fall back");
  check(same(migrateSettings(null), defaultSettings()) && same(migrateSettings("x"), defaultSettings()), "junk becomes defaults");
  check(migrateSettings({ profile: { avatar: "queen" } }).profile.avatar === "house", "unknown avatar falls back to the house");
  check(cleanName("  Dot \n  the\tGardener  ") === "Dot the Gardener", "names collapse whitespace", cleanName("  Dot \n  the\tGardener  "));
  check(cleanName("x".repeat(50)).length === NAME_MAX, "names cap at the limit");
  check(cleanName(42) === "", "non-string names are dropped");
  check(Array.from(cleanName("🐝".repeat(30))).length === NAME_MAX, "the cap counts characters, not UTF-16 units");
  check(AVATARS.every((avatar) => avatar.sprite), "every avatar points at existing art");
  check(GAME_SPEEDS.some((speed) => speed.value === 1), "1x is offered");
}

// Difficulty changes bug health only, and Normal is the tested balance
{
  check(difficultyHp({}) === 1, "no settings means Normal");
  check(DIFFICULTIES.relaxed.hp < 1 && DIFFICULTIES.hard.hp > 1, "Relaxed is softer and Hard tougher");
  const spawnHp = (difficulty) => {
    const state = newGame();
    state.wave = 12;
    state.settings.gameplay.difficulty = difficulty;
    startWave(state);
    for (let i = 0; i < 60 * 30 && state.bugs.length < 5; i++) tick(state, 1 / 60, false);
    return state.bugs.slice(0, 5).map((bug) => bug.maxHp);
  };
  const normal = spawnHp("normal");
  const relaxed = spawnHp("relaxed");
  const hard = spawnHp("hard");
  check(normal.length === 5, "bugs spawned", normal);
  check(relaxed.every((hp, i) => Math.abs(hp - Math.round(normal[i] * 0.8)) <= 1), "Relaxed bugs have 80% health", { normal, relaxed });
  check(hard.every((hp, i) => Math.abs(hp - Math.round(normal[i] * 1.25)) <= 1), "Hard bugs have 125% health", { normal, hard });

  // An unchanged Normal save plays exactly like a state without settings (the simulations' baseline).
  const run = (withSettings) => {
    const state = newGame();
    state.wave = 6;
    if (!withSettings) delete state.settings;
    startWave(state);
    for (let i = 0; i < 60 * 300 && state.phase === "play"; i++) {
      const target = state.bugs.find((bug) => bug.alive);
      if (target) {
        state.aimX = target.x;
        state.aimY = target.y;
      }
      tick(state, 1 / 60, true);
    }
    return { phase: state.phase, house: state.houseHp, kills: state.kills, time: state.time, credits: state.credits };
  };
  check(same(run(true), run(false)), "Normal matches the baseline exactly", [run(true), run(false)]);

  // Same yard, same aim: Relaxed holds at least as much house as Normal, and Hard no more.
  const houseLeft = (difficulty) => {
    let total = 0;
    for (const wave of [4, 6, 8, 10, 12, 14]) {
      const state = newGame();
      state.wave = wave;
      state.settings.gameplay.difficulty = difficulty;
      state.ownedGuns = ["pellet", "salt", "nailGun"];
      state.gunLevels = { pellet: 4, salt: 4, nailGun: 4 };
      state.gunId = "nailGun";
      startWave(state);
      const plan = getWavePlan(state);
      for (let i = 0; i < 60 * 400 && state.phase === "play"; i++) {
        if (i % 20 === 0) {
          const target = state.bugs.filter((bug) => bug.alive).sort((a, b) => b.y - a.y)[0];
          if (target) {
            state.aimX = target.x;
            state.aimY = target.y + BUGS[target.kind].radius * 0.2;
          }
        }
        tick(state, 1 / 60, i % 120 < 90);
      }
      check(state.phase !== "play", `${difficulty} wave ${wave} finishes`, plan.length);
      total += Math.max(0, state.houseHp) / state.houseMax;
    }
    return total / 6;
  };
  const relaxedHouse = houseLeft("relaxed");
  const normalHouse = houseLeft("normal");
  const hardHouse = houseLeft("hard");
  console.log(`house left, waves 4-14 with three level-4 guns: relaxed ${(relaxedHouse * 100).toFixed(0)}% · normal ${(normalHouse * 100).toFixed(0)}% · hard ${(hardHouse * 100).toFixed(0)}%`);
  check(relaxedHouse >= normalHouse && normalHouse >= hardHouse, "difficulty orders Relaxed ≥ Normal ≥ Hard", { relaxedHouse, normalHouse, hardHouse });
  check(relaxedHouse > hardHouse, "the difficulties differ", { relaxedHouse, hardHouse });
}

if (failures) {
  console.error(`${failures} settings check(s) failed`);
  process.exit(1);
}
console.log("settings ok");
