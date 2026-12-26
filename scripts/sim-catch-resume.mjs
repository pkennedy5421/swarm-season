import { buy, migrateSave, newGame, phaseAfterLoad, startWave, tick } from "../src/game.ts";
import { getWavePlan } from "../src/modes.ts";
import { claimOvernight } from "../src/guide.ts";

const HOUR = 3_600_000;
const now = Date.now();
let failed = false;
function check(label, ok, detail) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

function reload(state, at) {
  const loaded = migrateSave(JSON.parse(JSON.stringify(state)));
  phaseAfterLoad(loaded, at);
  return loaded;
}

const wave = newGame();
startWave(wave);
for (let i = 0; i < 60 * 12; i++) tick(wave, 1 / 60);
wave.pending.chitinium = 3;
wave.lastActiveAt = now - 3 * HOUR;
const bugs = wave.bugs.filter((bug) => bug.alive).length;

const first = reload(wave, now);
check("mid-wave load opens the Overnight Catch", first.phase === "catch" && first.uiReturn === "resume" && first.pendingCatch > 0, {
  phase: first.phase,
  uiReturn: first.uiReturn,
  pendingCatch: first.pendingCatch,
});

const second = reload(first, now + 60_000);
check("reloading on the Catch screen keeps the wave resume", second.phase === "catch" && second.uiReturn === "resume", {
  phase: second.phase,
  uiReturn: second.uiReturn,
});
check("wave and pending drops survive the reload", second.bugs.filter((bug) => bug.alive).length === bugs && second.pending.chitinium === 3, {
  bugs,
  pendingChitinium: second.pending.chitinium,
});

const drained = { ...first, lastActiveAt: now + 60_000 };
const third = reload(drained, now + 60_000);
check("Catch save with nothing left waiting goes straight to resume", third.phase === "resume", { phase: third.phase });

const shed = newGame();
shed.phase = "shed";
shed.lastActiveAt = now - 3 * HOUR;
const shedCatch = reload(shed, now);
const shedAgain = reload(shedCatch, now + 60_000);
check("Shed save still returns to the Shed", shedCatch.uiReturn === "shed" && shedAgain.uiReturn === "shed" && shedAgain.phase === "catch", {
  first: shedCatch.uiReturn,
  second: shedAgain.uiReturn,
});

// After an earlier mid-wave catch, a purchase in the next Shed visit survives a reload.
{
  const resumed = reload(first, now);
  claimOvernight(resumed);
  resumed.phase = "play";
  // Saves from before the fix kept this stale return target after resuming.
  resumed.uiReturn = "resume";
  resumed.spawned = getWavePlan(resumed).length;
  resumed.bugs = [];
  resumed.drops = [];
  tick(resumed, 1 / 60, false);
  check("resumed wave finishes", resumed.phase === "result", { phase: resumed.phase });
  resumed.phase = "shed";
  resumed.credits += 10000;
  const bought = buy(resumed, "bugBomb");
  check("Bug Bomb bought after the wave", bought === "Bought" && resumed.undo.length === 1, { bought, undo: resumed.undo.length });
  resumed.lastActiveAt = now;
  const after = reload(resumed, now);
  check("Undo survives reload despite a stale mid-wave return", after.undo.length === 1 && after.bugBombs === resumed.bugBombs, {
    undo: after.undo.length,
    bombs: after.bugBombs,
  });

  for (const phase of ["catch", "guide", "daily", "seasons"]) {
    const suspended = { ...clone(after), phase, uiReturn: "resume" };
    const loaded = migrateSave(suspended);
    check(`Undo is cleared while ${phase} suspends a wave`, loaded.undo.length === 0, { undo: loaded.undo.length });
  }
  for (const phase of ["play", "resume"]) {
    const loaded = migrateSave({ ...clone(after), phase, uiReturn: "shed" });
    check(`Undo is cleared during ${phase}`, loaded.undo.length === 0, { undo: loaded.undo.length });
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

if (failed) {
  console.error("Overnight Catch reload lost the return screen");
  process.exit(1);
}
