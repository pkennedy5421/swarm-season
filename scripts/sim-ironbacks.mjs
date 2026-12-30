// Ironbacks ignore yard defenses in every mode. Only the gun and Bug Bombs hurt them.
// npx tsx scripts/sim-ironbacks.mjs
import { CAMPAIGN_WAVES } from "../src/data.ts";
import { buy, ironbacksGunOnly, newGame, startWave, tick, useBugBomb } from "../src/game.ts";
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
check("campaign wave 9 is gun-only", ironbacksGunOnly({ mode: "campaign", wave: 9 }));
check("later campaign waves are gun-only", ironbacksGunOnly({ mode: "campaign", wave: 16 }));
check("Spring Rematch is gun-only", ironbacksGunOnly({ mode: "rematch", wave: 51 }));
check("The Long Night is gun-only", ironbacksGunOnly({ mode: "longNight", wave: 20 }));
check("the weekly boss is gun-only", ironbacksGunOnly({ mode: "weekly", wave: 50 }));

function yard() {
  const state = newGame();
  state.credits = 1_000_000;
  state.stars = Array.from({ length: 50 }, () => 3);
  state.trophies = ["queen", "pinch", "granny", "rumble", "lantern"];
  for (const item of ["fence", "cabin", "nail"]) buy(state, item);
  return state;
}

function holdIronback(setup) {
  const state = yard();
  setup(state);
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
  return { state, start, hp: state.bugs[0].hp, alive: state.bugs[0].alive, mode: state.mode, wave: state.wave };
}

const campaign = [
  ["wave 8", (state) => { state.mode = "campaign"; state.wave = 8; }],
  ["wave 9", (state) => { state.mode = "campaign"; state.wave = 9; }],
  ["wave 42", (state) => { state.mode = "campaign"; state.wave = 42; }],
  ["Spring Rematch", (state) => { state.mode = "rematch"; state.wave = 51; }],
  ["The Long Night", (state) => { state.mode = "longNight"; state.wave = 20; state.longNightWave = 8; }],
  ["weekly boss", (state) => { state.mode = "weekly"; state.wave = 50; }],
];

for (const [label, setup] of campaign) {
  const held = holdIronback(setup);
  check(`${label} Nail Posts leave an Ironback unhurt`, held.hp === held.start, { start: held.start, hp: held.hp, alive: held.alive, mode: held.mode, wave: held.wave });
}

const gunShot = holdIronback((state) => { state.mode = "campaign"; state.wave = 9; });
gunShot.state.aimX = 195;
gunShot.state.aimY = 220;
for (let i = 0; i < 90; i++) {
  gunShot.state.bugs[0].x = 195;
  gunShot.state.bugs[0].y = 220;
  tick(gunShot.state, 1 / 60, true);
}
check("the gun still hurts a wave 9 Ironback", gunShot.state.bugs[0].hp < gunShot.start, { start: gunShot.start, hp: gunShot.state.bugs[0].hp });

const bomb = holdIronback((state) => { state.mode = "campaign"; state.wave = 42; });
bomb.state.bugBombs = 1;
useBugBomb(bomb.state);
check("a Bug Bomb still hurts a late-wave Ironback", bomb.state.bugs[0].hp < bomb.start, { start: bomb.start, hp: bomb.state.bugs[0].hp });

const rematchPlan = getWavePlan({ mode: "rematch", wave: 51, longNightWave: 1, rng: 1 });
check("Spring Rematch still fields Ironbacks", rematchPlan.some((spawn) => spawn.ironback));
const nightPlan = getWavePlan({ mode: "longNight", wave: 20, longNightWave: 8, rng: 1 });
check("The Long Night still fields Ironbacks", nightPlan.some((spawn) => spawn.ironback));

if (failed) process.exit(1);
console.log("ironbacks ok: yard defenses leave Ironbacks unhurt; the gun and Bug Bombs still hurt them");
