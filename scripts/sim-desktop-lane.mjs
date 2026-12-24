// Desktop lane: a mid-wave save must reload onto the same spots, and phone ranges must not grow taller.
import { remapYard, saveInPhoneLane, newGame, startWave, zapPoleRange, ZAP_POLE_RANGE } from "../src/game.ts";
import { configureYard, laneDist, laneLeftX, laneRightX, laneScale, laneWidth, mapLaneX } from "../src/yard.ts";
import { W } from "../src/data.ts";

let failed = false;
function check(label, ok, detail) {
  console.log(JSON.stringify({ label, ok, ...detail }));
  if (!ok) failed = true;
}

function reloadOnto(saved, viewW, wide) {
  // Every page load starts on the phone lane, then the first resize maps to the current view.
  configureYard(W, false);
  const loaded = structuredClone(saved);
  const change = configureYard(viewW, wide);
  if (change.changed) remapYard(loaded, change.fromLeft, change.fromW);
  return loaded;
}

// 1440×900: yard view is 1440/900*780 wide.
const viewW = (1440 / 900) * 780;
configureYard(W, false);
configureYard(viewW, true);
const state = newGame();
startWave(state);
state.bugs = [
  { ...state.bugs[0], id: 1, kind: "nibbler", x: mapLaneX(80), y: 300, hp: 10, maxHp: 10, alive: true },
  { ...state.bugs[0], id: 2, kind: "nibbler", x: mapLaneX(200), y: 340, hp: 10, maxHp: 10, alive: true },
  { ...state.bugs[0], id: 3, kind: "nibbler", x: mapLaneX(310), y: 280, hp: 10, maxHp: 10, alive: true },
];
state.aimX = mapLaneX(195);
state.drops = [{ x: mapLaneX(160), y: 400, element: "chitinium", age: 0 }];
state.bridges = [{ x: mapLaneX(90), hp: 40 }];

const before = state.bugs.map((bug) => bug.x);
const saved = saveInPhoneLane(state);
check("save stores phone units", saved.bugs.every((bug) => bug.x >= 0 && bug.x <= W) && saved.aimX > 0 && saved.aimX < W, {
  bugs: saved.bugs.map((bug) => Math.round(bug.x)),
  aim: Math.round(saved.aimX),
});
check("live desktop positions stay on the lane", state.bugs.every((bug) => bug.x >= laneLeftX() && bug.x <= laneRightX()), {
  bugs: before.map((x) => Math.round(x)),
  lane: [Math.round(laneLeftX()), Math.round(laneRightX())],
});

const desktop = reloadOnto(saved, viewW, true);
check("desktop reload keeps bugs on the lane", desktop.bugs.every((bug, i) => Math.abs(bug.x - before[i]) < 0.01), {
  before: before.map((x) => Math.round(x)),
  after: desktop.bugs.map((bug) => Math.round(bug.x)),
});
check("desktop reload keeps aim, drops and bridges", Math.abs(desktop.aimX - state.aimX) < 0.01 && Math.abs(desktop.drops[0].x - state.drops[0].x) < 0.01 && Math.abs(desktop.bridges[0].x - state.bridges[0].x) < 0.01, {
  aim: Math.round(desktop.aimX),
  drop: Math.round(desktop.drops[0].x),
  bridge: Math.round(desktop.bridges[0].x),
});
check("reloaded bugs stay inside the canvas", desktop.bugs.every((bug) => bug.x >= 0 && bug.x <= viewW), {
  viewW: Math.round(viewW),
  bugs: desktop.bugs.map((bug) => Math.round(bug.x)),
});

const phone = reloadOnto(saved, W, false);
check("desktop save opened on a phone lands on the phone lane", phone.bugs.every((bug) => bug.x >= 0 && bug.x <= W), {
  bugs: phone.bugs.map((bug) => Math.round(bug.x)),
});

// Range: sideways coverage stays similar, vertical reach stays the phone number.
configureYard(viewW, true);
const scale = laneScale();
check("wide lane is wider than the phone yard", scale > 1.5, { scale: Number(scale.toFixed(3)), lane: Math.round(laneWidth()) });
check("zap range stays the phone radius", zapPoleRange() === ZAP_POLE_RANGE, { range: zapPoleRange() });
const pole = { x: mapLaneX(100), y: 580 };
const beside = { x: pole.x + 140 * scale, y: pole.y };
const below = { x: pole.x, y: pole.y + 140 };
const farBelow = { x: pole.x, y: pole.y + 160 };
check("zap still reaches a bug 140 phone units to the side", laneDist(pole.x, pole.y, beside.x, beside.y) < ZAP_POLE_RANGE, {
  dist: Number(laneDist(pole.x, pole.y, beside.x, beside.y).toFixed(2)),
});
check("zap still reaches a bug 140 units below", laneDist(pole.x, pole.y, below.x, below.y) < ZAP_POLE_RANGE, {
  dist: Number(laneDist(pole.x, pole.y, below.x, below.y).toFixed(2)),
});
check("zap does not reach a bug 160 units below", laneDist(pole.x, pole.y, farBelow.x, farBelow.y) > ZAP_POLE_RANGE, {
  dist: Number(laneDist(pole.x, pole.y, farBelow.x, farBelow.y).toFixed(2)),
  oldScaled: Math.round(ZAP_POLE_RANGE * scale),
});

configureYard(W, false);

if (failed) {
  console.error("desktop lane sim failed");
  process.exit(1);
}
console.log("desktop lane sim OK: phone-unit saves, reload positions, vertical range");
