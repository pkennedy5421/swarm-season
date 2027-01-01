// Desktop lane: a mid-wave save must reload onto the same spots, and phone ranges must not grow taller.
import { remapYard, saveInPhoneLane, newGame, startWave, tick, zapPoleRange, ZAP_POLE_RANGE } from "../src/game.ts";
import { configureYard, laneDist, laneLeftX, laneRightX, laneScale, laneWidth, mapLaneX } from "../src/yard.ts";
import { W } from "../src/data.ts";
import { fenceRow, houseGunAt, slotPlacement } from "../src/layout.ts";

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

// Larger desktop defenses spread their layout, but pieces on the fence-line row keep the phone height.
for (const fences of [{ fence2Owned: false, fence3Owned: false }, { fence2Owned: true, fence3Owned: true }]) {
  const row = fenceRow(fences);
  const drift = {};
  for (const id of ["snap", "popPots", "thumper", "sprinkler", "burnerVent", "saltRing"]) {
    for (let col = 1; col < 7; col++) {
      configureYard(W, false);
      const phone = slotPlacement(row, `L0-${col}`, id);
      configureYard(viewW, true);
      const wide = slotPlacement(row, `L0-${col}`, id);
      drift[`${id}@${col}`] = Number((wide.y - phone.y).toFixed(1));
    }
  }
  check(`fence-line defenses keep their phone height (${fences.fence3Owned ? 3 : 1} fence rows)`, Object.values(drift).every((dy) => Math.abs(dy) <= 8), drift);
}

// Held-gun aim has no range cap. It should lock the bug that is closer on screen,
// even when the sideways bug looks closer after the lane stretch is divided out.
const aim = newGame();
startWave(aim);
aim.ownedGuns = ["firework"];
aim.gunId = "firework";
aim.fireCd = 0;
aim.spawned = 999;
const aimX = mapLaneX(195);
const aimY = 360;
aim.aimX = aimX;
aim.aimY = aimY;
const proto = aim.bugs[0] ?? { kind: "nibbler", hp: 30, maxHp: 30, alive: true };
aim.bugs = [
  { ...proto, id: 11, kind: "nibbler", x: aimX + 40, y: aimY, hp: 30, maxHp: 30, alive: true, ironback: false, faded: false },
  { ...proto, id: 12, kind: "nibbler", x: aimX, y: aimY + 30, hp: 30, maxHp: 30, alive: true, ironback: false, faded: false },
];
const screenSide = Math.hypot(40, 0);
const screenDown = Math.hypot(0, 30);
const laneSide = laneDist(aimX, aimY, aimX + 40, aimY);
check("sideways bug is closer only after lane compression", laneSide < screenDown && screenSide > screenDown, {
  laneSide: Number(laneSide.toFixed(2)),
  screenSide,
  screenDown,
});
tick(aim, 0.05, true);
const shot = aim.shots.find((item) => item.from === "gun");
const origin = houseGunAt(aim.houseTier);
const originX = origin.x;
const originY = origin.y;
const shotTravel = shot ? Math.hypot(shot.x - originX, shot.y - originY) : Infinity;
check("desktop shots leave the held roof gun", Boolean(shot) && shotTravel < 30, { shotTravel: Number(shotTravel.toFixed(2)), originX, originY });
const toSide = Math.atan2(aimY - originY, aimX + 40 - originX);
const toDown = Math.atan2(aimY + 30 - originY, aimX - originX);
const shotAng = shot ? Math.atan2(shot.vy, shot.vx) : NaN;
const err = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
check("firework seeks the bug closer on screen", Boolean(shot) && err(shotAng, toDown) < err(shotAng, toSide), {
  shotAng: Number(shotAng.toFixed(3)),
  toDown: Number(toDown.toFixed(3)),
  toSide: Number(toSide.toFixed(3)),
});

configureYard(W, false);
const phoneAim = newGame();
startWave(phoneAim);
phoneAim.ownedGuns = ["firework"];
phoneAim.gunId = "firework";
phoneAim.fireCd = 0;
phoneAim.spawned = 999;
phoneAim.aimX = 195;
phoneAim.aimY = 360;
const phoneProto = phoneAim.bugs[0] ?? proto;
phoneAim.bugs = [
  { ...phoneProto, id: 21, kind: "nibbler", x: 235, y: 360, hp: 30, maxHp: 30, alive: true, ironback: false, faded: false },
  { ...phoneProto, id: 22, kind: "nibbler", x: 195, y: 390, hp: 30, maxHp: 30, alive: true, ironback: false, faded: false },
];
tick(phoneAim, 0.05, true);
const phoneShot = phoneAim.shots.find((item) => item.from === "gun");
const phoneAng = phoneShot ? Math.atan2(phoneShot.vy, phoneShot.vx) : NaN;
const phoneOrigin = houseGunAt(phoneAim.houseTier);
const phoneTravel = phoneShot ? Math.hypot(phoneShot.x - phoneOrigin.x, phoneShot.y - phoneOrigin.y) : Infinity;
check("phone shots leave the held roof gun", Boolean(phoneShot) && phoneTravel < 30, { phoneTravel: Number(phoneTravel.toFixed(2)) });
const phoneDown = Math.atan2(390 - phoneOrigin.y, 195 - phoneOrigin.x);
const phoneSide = Math.atan2(360 - phoneOrigin.y, 235 - phoneOrigin.x);
check("phone firework still seeks the bug closer on screen", Boolean(phoneShot) && err(phoneAng, phoneDown) < err(phoneAng, phoneSide), {
  phoneAng: Number(phoneAng.toFixed(3)),
  phoneDown: Number(phoneDown.toFixed(3)),
  phoneSide: Number(phoneSide.toFixed(3)),
});

if (failed) {
  console.error("desktop lane sim failed");
  process.exit(1);
}
console.log("desktop lane sim OK: phone-unit saves, reload positions, vertical range, screen-closer aim");
