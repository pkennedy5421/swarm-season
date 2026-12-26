import { DEFENSE_POWER } from "../src/data.ts";
import { buy, chainHit, newGame, startWave, tick } from "../src/game.ts";
import { spotOf } from "../src/arrange.ts";

let failed = false;
function check(label, ok, detail) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

let nextId = 1000;
function bug(kind, x, y, extra = {}) {
  return {
    id: nextId++,
    kind,
    x,
    y,
    hp: 100,
    maxHp: 100,
    pebble: 0,
    curled: false,
    hop: 0,
    spawnAt: 0,
    alive: true,
    bite: 0,
    charge: 0,
    spitCd: 1.2,
    sipTarget: "none",
    dug: false,
    shielded: false,
    shieldTimer: 0,
    leapPhase: 0,
    buryTimer: 0,
    eggCd: 2.5,
    passenger: false,
    splitOnce: false,
    burnSlow: false,
    fadeTimer: 0,
    faded: false,
    crystalHp: 0,
    splitGen: 0,
    dashTimer: 0,
    healCd: 1.5,
    pounceCd: 1.8,
    rumblePhase: 0,
    lanternStage: 0,
    wingHp: 0,
    ...extra,
  };
}

function yard(bugs) {
  const state = newGame();
  startWave(state);
  state.bugs = bugs;
  return state;
}

{
  const ant = bug("nibbler", 200, 300);
  const state = yard([ant]);
  const hops = chainHit(state, ant, 10, 2, "turret", 200, 400);
  // Yard defenses (turrets) hit at DEFENSE_POWER of their listed damage.
  check("plain chain still damages", Math.abs(ant.hp - (100 - 10 * DEFENSE_POWER)) < 1e-6 && hops.length === 1, { hp: ant.hp });
}

{
  const ant = bug("nibbler", 200, 300);
  const pinch = bug("pinch", 240, 300, { shielded: true, hp: 500, maxHp: 500 });
  const state = yard([ant, pinch]);
  chainHit(state, ant, 10, 2, "turret", 200, 400);
  chainHit(state, pinch, 10, 2, "turret", 200, 400);
  check("shielded Old Pinch takes no chain damage", pinch.hp === 500, { hp: pinch.hp });
}

{
  const ant = bug("nibbler", 200, 300);
  const moth = bug("phase", 230, 300, { faded: true });
  const egg = bug("egg", 220, 320);
  const state = yard([ant, moth, egg]);
  const hops = chainHit(state, ant, 10, 2, "turret", 200, 400);
  check("chain skips faded bugs and eggs", moth.hp === 100 && egg.hp === 100 && hops.length === 1, {
    moth: moth.hp,
    egg: egg.hp,
    hops: hops.length,
  });
}

{
  const lantern = bug("lantern", 200, 300, { lanternStage: 1, wingHp: 120, hp: 600, maxHp: 600 });
  const state = yard([lantern]);
  chainHit(state, lantern, 10, 0, "turret", 200, 400);
  const turretWing = 120 - 10 * DEFENSE_POWER * 0.4;
  check("Zap Pole hits Lantern wings at turret rate", lantern.hp === 600 && Math.abs(lantern.wingHp - turretWing) < 1e-6, {
    hp: lantern.hp,
    wingHp: lantern.wingHp,
  });
  chainHit(state, lantern, 10, 0, "gun", 200, 400);
  check("Zap Wand hits Lantern wings at gun rate", lantern.hp === 600 && Math.abs(lantern.wingHp - (turretWing - 10)) < 1e-6, {
    hp: lantern.hp,
    wingHp: lantern.wingHp,
  });
}

{
  const crystal = bug("crystal", 200, 300, { crystalHp: 40 });
  const state = yard([crystal]);
  chainHit(state, crystal, 10, 0, "turret", 200, 400);
  check("crystal shell absorbs chain damage", crystal.hp === 100 && Math.abs(crystal.crystalHp - (40 - 10 * DEFENSE_POWER)) < 1e-6, {
    hp: crystal.hp,
    crystalHp: crystal.crystalHp,
  });
}

{
  const state = newGame();
  state.credits = 80000;
  state.stars = Array(10).fill(3);
  buy(state, "fence");
  buy(state, "cabin");
  buy(state, "zapPole");
  const pole = spotOf(state, "zapPole");
  state.wave = 10;
  startWave(state);
  state.spawned = 9999;
  const pinch = bug("pinch", pole.x + 40, pole.y - 60, { shielded: true, shieldTimer: 999, hp: 500, maxHp: 500 });
  state.bugs = [pinch];
  let arcs = 0;
  for (let i = 0; i < 60 * 3; i++) {
    pinch.shielded = true;
    pinch.shieldTimer = 999;
    pinch.x = pole.x + 40;
    pinch.y = pole.y - 60;
    tick(state, 1 / 60, false);
    arcs = Math.max(arcs, state.zapFlashes.length);
  }
  check("Zap Pole fires but a shielded Old Pinch keeps full HP", arcs > 0 && pinch.hp === 500, { arcs, hp: pinch.hp });
}

if (failed) {
  console.error("Zap chain damage rules regressed");
  process.exit(1);
}
