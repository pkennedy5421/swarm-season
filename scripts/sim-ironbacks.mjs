// Ironbacks are gun-only on campaign wave 8, the first round they appear, and yard defenses can hurt them after that.
// npx tsx scripts/sim-ironbacks.mjs
import { CAMPAIGN_WAVES } from "../src/data.ts";
import { buy, ironbacksGunOnly, newGame, startWave, tick } from "../src/game.ts";
import { getWavePlan } from "../src/modes.ts";

let failed = false;
function check(label, ok, detail = {}) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

check("wave 8 plan has Ironbacks", CAMPAIGN_WAVES[7].some((spawn) => spawn.ironback));
check("wave 9 plan has Ironbacks", CAMPAIGN_WAVES[8].some((spawn) => spawn.ironback));
check("wave 7 plan has no Ironbacks", !CAMPAIGN_WAVES[6].some((spawn) => spawn.ironback));
check("campaign wave 8 is gun-only", ironbacksGunOnly({ mode: "campaign", wave: 8 }));
check("campaign wave 9 is not gun-only", !ironbacksGunOnly({ mode: "campaign", wave: 9 }));
check("later campaign waves are not gun-only", !ironbacksGunOnly({ mode: "campaign", wave: 16 }));
check("Spring Rematch is not gun-only", !ironbacksGunOnly({ mode: "rematch", wave: 51 }));
check("The Long Night is not gun-only", !ironbacksGunOnly({ mode: "longNight", wave: 20 }));
check("the weekly boss is not gun-only", !ironbacksGunOnly({ mode: "weekly", wave: 50 }));

function yard() {
  const state = newGame();
  state.credits = 1_000_000;
  state.stars = Array.from({ length: 20 }, () => 3);
  for (const item of ["fence", "cabin", "nail"]) buy(state, item);
  return state;
}

function holdIronback(wave) {
  const state = yard();
  state.wave = wave;
  startWave(state);
  state.time = 999;
  state.spawned = Number.MAX_SAFE_INTEGER;
  const template = (() => {
    const probe = yard();
    probe.wave = 1;
    startWave(probe);
    for (let i = 0; i < 600 && !probe.bugs.length; i++) tick(probe, 1 / 60, false);
    return structuredClone(probe.bugs[0]);
  })();
  state.bugs = [{
    ...template,
    id: 1,
    kind: "nibbler",
    x: 195,
    y: 220,
    hp: 400,
    maxHp: 400,
    alive: true,
    bonus: true,
    ironback: true,
    dug: false,
    faded: false,
    spawnAt: 0,
  }];
  const start = state.bugs[0].hp;
  for (let i = 0; i < 90; i++) {
    state.bugs[0].x = 195;
    state.bugs[0].y = 220;
    tick(state, 1 / 60, false);
  }
  return { start, hp: state.bugs[0].hp, alive: state.bugs[0].alive };
}

const first = holdIronback(8);
check("wave 8 Nail Posts leave an Ironback unhurt", first.hp === first.start, first);

const next = holdIronback(9);
check("wave 9 Nail Posts hurt an Ironback", next.hp < next.start, next);

const rematchPlan = getWavePlan({ mode: "rematch", wave: 51, longNightWave: 1, rng: 1 });
check("Spring Rematch still fields Ironbacks", rematchPlan.some((spawn) => spawn.ironback));

if (failed) process.exit(1);
console.log("ironbacks ok: gun-only on wave 8, yard defenses hurt them from wave 9");
