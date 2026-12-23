import {
  BUGS,
  ELEMENTS,
  GUNS,
  H,
  MAX_WAVE,
  PRICES,
  SAVE_KEY,
  SAVE_VERSION,
  STEP,
  W,
  fenceMaxFor,
  type BugKind,
  type ElementId,
  type FenceMaterial,
  type GunId,
} from "./data";
import {
  BEE,
  BELL,
  BURNER,
  EMERGENCY_PATCH,
  FENCE2_Y,
  FENCE3_Y,
  FENCE_Y,
  HOUSE_Y,
  LAMP,
  LOB_POT,
  NAIL,
  PAD,
  POP_POTS,
  SALT_RING,
  SCARECROW,
  SNAP,
  SPRINKLER,
  THUMPER,
  TOWER,
  ZAP_FLASH_LIFE,
  ZAP_POLE,
  ZAP_POLE_RANGE,
  buy,
  defenseActive,
  enterLongNight,
  enterYearTwo,
  leaveLongNight,
  liveYardActive,
  livingBugs,
  longNightUnlocked,
  newGame,
  ownedDefense,
  phaseAfterLoad,
  repairCost,
  startWave,
  tick,
  toggleLiveSlot,
  useBugBomb,
  usePatchKit,
  usePicnicDecoy,
  yearTwoUnlocked,
  type GameState,
} from "./game";
import {
  CAMPAIGN_MAX,
  LIVE_SLOT_KEYS,
  YEAR_TWO_MAX,
  chapterTitle,
  chapterWave,
  modeLabel,
  waveCapLabel,
  type LiveSlotKey,
} from "./modes";
import {
  BUG_FAMILIES,
  GUIDE_TIPS,
  claimDailyCrate,
  claimDailyGoal,
  claimOvernight,
  computeOvernight,
  creditValue,
  dailyLabel,
  discoveredCount,
  ensureDaily,
  overnightRate,
  stampLabel,
  stampTier,
  threatNote,
  touchActivity,
} from "./guide";
import { allowSaves, blockSaves, clearSave, loadSave, savesBlocked, writeSave, type WriteResult } from "./save";
import {
  drawPaintedBug,
  drawPaintedFence,
  drawPaintedHouse,
  drawPaintedYardExtras,
  getPaintKit,
  softShadow,
  yardTextureForWave,
} from "./paint";
import { castShadow } from "./depth";
import { drawFenceChips, drawSpritePad, drawSpriteTurret, loadSprites } from "./sprites";

const canvas = document.querySelector<HTMLCanvasElement>("#yard")!;
const hud = document.querySelector<HTMLDivElement>("#hud")!;
const overlay = document.querySelector<HTMLDivElement>("#overlay")!;
const ctx = canvas.getContext("2d")!;
getPaintKit();
void loadSprites();

const GUN_KEYS: GunId[] = ["pellet", "salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance"];
const GUN_SHORT: Record<GunId, string> = {
  pellet: "Pellet",
  salt: "Salt",
  nailGun: "Nail",
  soaker: "Soaker",
  spud: "Spud",
  zap: "Zap",
  torch: "Torch",
  firework: "Firework",
  lance: "Lance",
};

type Notice = "confirm-reset" | "unreadable" | "confirm-replace" | "other-tab";

const load = loadSave();
const saved = load.status === "ok" ? load.state : null;
const loadProblem = load.status === "unreadable" ? load : null;
let notice: Notice | null = loadProblem ? "unreadable" : null;
let lastWrite: WriteResult = "saved";
let state = saved ?? newGame();
ensureDaily(state);
if (saved) phaseAfterLoad(state);
else touchActivity(state);
let paused = false;
let countdown = 0;
let acc = 0;
let last = performance.now();
let saveTimer = 0;
let pointerId: number | null = null;
let lastPointer = { x: 0, y: 0 };
let dragging = false;
let touchPlay = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
let toast = "";
let toastLife = 0;
let hudSig = "";

resize();
window.addEventListener("resize", resize);
canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerUp);
window.addEventListener("keydown", (event) => {
  if (notice) return;
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) togglePause();
  }
  // A held key auto-repeats; one press should spend one helper.
  if (event.repeat) return;
  if (event.key === "b" || event.key === "B") useHelper("bomb");
  if (event.key === "p" || event.key === "P") useHelper("kit");
  if (event.key === "o" || event.key === "O") useHelper("decoy");
  const gunIndex = Number(event.key) - 1;
  if (gunIndex >= 0 && gunIndex < GUN_KEYS.length) {
    switchGun(GUN_KEYS[gunIndex]);
  }
});
// Act on pointerdown so a tap lands even if the button changes before the finger lifts.
hud.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  if (onHudPress(event.target as HTMLElement | null)) event.preventDefault();
});
hud.addEventListener("click", (event) => {
  const target = event.target as HTMLElement | null;
  if (!target?.closest("[data-helper], [data-gun], [data-live], [data-pause]")) return;
  event.preventDefault();
  event.stopPropagation();
  // detail 0 is keyboard activation; pointer presses were handled on pointerdown.
  if (event.detail === 0) onHudPress(target);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  pauseGame();
  persist();
});
window.addEventListener("pagehide", () => {
  pauseGame();
  persist();
});
// Another tab wrote or cleared the save; stop autosaving here so the tabs don't revert each other.
window.addEventListener("storage", (event) => {
  if (event.key !== SAVE_KEY && event.key !== null) return;
  if (savesBlocked()) return;
  blockSaves();
  notice = "other-tab";
  pointerId = null;
  dragging = false;
  renderUi();
});

// The newest tab claims the save at once, so any older tab gets a storage event and stops saving.
persist();
renderUi();
requestAnimationFrame(frame);

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (toastLife > 0) toastLife -= dt;
  if (notice) {
    // Yard stays frozen while a save notice or confirm is open.
  } else if (countdown > 0) {
    countdown -= dt;
    if (countdown <= 0) {
      countdown = 0;
      state.phase = "play";
      renderUi();
    }
  } else if (!paused && state.phase === "play") {
    acc += dt;
    while (acc >= STEP) {
      tick(state, STEP, gunShouldFire());
      acc -= STEP;
    }
    if (state.phase !== "play") {
      persist();
      renderUi();
    }
  }
  saveTimer += dt;
  if (saveTimer >= 2) {
    saveTimer = 0;
    persist();
  }
  draw();
  drawHud();
  requestAnimationFrame(frame);
}

function persist(): void {
  // Keep the overnight window intact until Collect is pressed.
  if (!(state.phase === "catch" && state.pendingCatch > 0)) {
    touchActivity(state);
  }
  const result = writeSave(state);
  if (result === "failed" && lastWrite !== "failed") {
    toast = "Save failed";
    toastLife = 2.5;
  }
  if (result !== lastWrite) {
    lastWrite = result;
    if (state.phase === "shed") renderUi();
  }
}

function onPointerDown(event: PointerEvent): void {
  if (notice) return;
  if (state.phase === "resume") {
    beginResume();
    return;
  }
  if (state.phase !== "play" || paused) return;
  const point = toWorld(event);
  if (event.pointerType === "mouse") {
    setTouchPlay(false);
    state.aimX = point.x;
    state.aimY = point.y;
    return;
  }
  setTouchPlay(true);
  pointerId = event.pointerId;
  dragging = true;
  lastPointer = point;
  canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent): void {
  if (state.phase !== "play" || paused) return;
  const point = toWorld(event);
  if (event.pointerType === "mouse") {
    if (touchPlay && event.movementX === 0 && event.movementY === 0) return;
    setTouchPlay(false);
    state.aimX = point.x;
    state.aimY = point.y;
    return;
  }
  if (!dragging || event.pointerId !== pointerId) return;
  state.aimX = clamp(state.aimX + (point.x - lastPointer.x) * 1.4, 16, W - 16);
  state.aimY = clamp(state.aimY + (point.y - lastPointer.y) * 1.4, 16, H - 80);
  lastPointer = point;
}

function onPointerUp(event: PointerEvent): void {
  if (event.pointerId === pointerId) {
    dragging = false;
    pointerId = null;
  }
}

function gunShouldFire(): boolean {
  if (touchPlay) return dragging;
  return true;
}

function touchUi(): boolean {
  return touchPlay;
}

// Follow the last input used, so a touchscreen laptop or an iPad trackpad can switch back to the mouse.
function setTouchPlay(on: boolean): void {
  if (touchPlay === on) return;
  touchPlay = on;
  dragging = false;
  pointerId = null;
  hudSig = "";
  if (state.phase !== "play") renderUi();
}

function pauseGame(): void {
  if (state.phase !== "play" || paused) return;
  paused = true;
  countdown = 0;
  dragging = false;
  pointerId = null;
  updateHud();
}

function resumeGame(): void {
  if (state.phase !== "play" || !paused) return;
  paused = false;
  countdown = 3;
  updateHud();
}

function togglePause(): void {
  if (paused) resumeGame();
  else pauseGame();
}

function onHudPress(target: HTMLElement | null): boolean {
  const button = target?.closest<HTMLElement>("[data-helper], [data-gun], [data-live], [data-pause]");
  if (!button) return false;
  if (notice) return true;
  if (button.hasAttribute("data-pause")) {
    togglePause();
    return true;
  }
  const helper = button.getAttribute("data-helper");
  if (helper === "bomb" || helper === "kit" || helper === "decoy") {
    useHelper(helper);
    return true;
  }
  const gun = button.getAttribute("data-gun");
  if (gun) {
    switchGun(gun as GunId);
    return true;
  }
  onLiveAction(button.getAttribute("data-live") || "");
  return true;
}

function ownedGunDetail(id: GunId, key: number): string {
  if (!touchUi()) return `Owned · press ${key}`;
  return `Owned · tap ${GUN_SHORT[id]} in a wave`;
}

function helperDetail(count: number, key: string, tapName: string): string {
  if (!touchUi()) return `Owned ${count} · press ${key} in a wave`;
  return `Owned ${count} · tap ${tapName} in a wave`;
}

function useHelper(kind: "bomb" | "kit" | "decoy"): void {
  if (state.phase !== "play" || paused || countdown > 0) return;
  toast = kind === "bomb" ? useBugBomb(state) : kind === "kit" ? usePatchKit(state) : usePicnicDecoy(state);
  toastLife = 1.4;
  persist();
  drawHud();
}

function beginResume(): void {
  state.phase = "play";
  countdown = 3;
  paused = false;
  renderUi();
}

function toWorld(event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function draw(): void {
  ctx.clearRect(0, 0, W, H);
  drawYard();
  drawHouse();
  for (const bridge of state.bridges) if (bridge.hp > 0) drawBridge(bridge.x, bridge.hp);
  if (defenseActive(state, "glue")) drawGlue();
  if (defenseActive(state, "popPots")) drawPopPots();
  if (defenseActive(state, "thumper")) drawThumper();
  if (defenseActive(state, "snap")) drawSnap();
  if (defenseActive(state, "sprinkler")) drawSprinkler();
  if (defenseActive(state, "zapPole")) drawZapPole();
  if (defenseActive(state, "lobPot")) drawLobPot();
  if (defenseActive(state, "yardLamp")) drawLamp();
  if (defenseActive(state, "scarecrow")) drawScarecrow();
  if (defenseActive(state, "beeBox")) drawBeeBox();
  if (state.lookoutBellOwned) drawBell();
  if (defenseActive(state, "burnerVent")) drawBurner();
  if (defenseActive(state, "saltRing")) drawSaltRing();
  if (state.towerOwned) drawTower();
  for (const trail of state.slimeTrails) drawSlime(trail.x, trail.y, trail.life);
  for (const patch of state.sporePatches) drawSpore(patch.x, patch.y, patch.life);
  for (const mark of state.rumbleMarks) drawRumbleMark(mark.x, mark.y, mark.warn);
  if (state.decoyLife > 0) drawDecoy(state.decoyX, state.decoyY, state.decoyLife);
  if (state.searchlightsOwned) drawSearchlights();
  if (state.fence3Owned) drawFence(FENCE3_Y, state.fence3Hp, state.fence3Max, fenceColor(0.75));
  if (state.fence2Owned) drawFence(FENCE2_Y, state.fence2Hp, state.fence2Max, fenceColor(0.9));
  if (state.fenceOwned) drawFence(FENCE_Y, state.fenceHp, state.fenceMax, fenceColor(1));
  drawFenceChips(ctx, state.fenceChips);
  if (defenseActive(state, "nail")) drawNail();
  for (const cloud of state.clouds) drawCloud(cloud.x, cloud.y, cloud.life);
  for (const drop of state.drops) drawDrop(drop.x, drop.y, drop.element, drop.age);
  for (const bug of state.bugs) if (bug.alive) drawBug(bug);
  for (const shot of state.shots) {
    ctx.fillStyle = shot.from === "turret" ? "#d9d3c4" : shot.from === "roof" ? "#c8a060" : shot.burn > 0 ? "#e87830" : shot.chain > 0 ? "#7ec8ff" : shot.splash > 0 ? "#c9a06a" : shot.slow ? "#7ab0d8" : "#f0d27a";
    ctx.beginPath();
    ctx.arc(shot.x, shot.y, shot.from === "turret" ? 2.2 : shot.splash > 0 ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const flash of state.zapFlashes) drawZapFlash(flash);
  ctx.save();
  ctx.globalAlpha = gunShouldFire() ? 1 : 0.38;
  ctx.strokeStyle = "#f4efe2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(state.aimX, state.aimY, 10, 0, Math.PI * 2);
  ctx.moveTo(state.aimX - 14, state.aimY);
  ctx.lineTo(state.aimX + 14, state.aimY);
  ctx.moveTo(state.aimX, state.aimY - 14);
  ctx.lineTo(state.aimX, state.aimY + 14);
  ctx.stroke();
  ctx.restore();

  if (toastLife > 0 && toast) {
    const parchment = getPaintKit().parchment;
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.drawImage(parchment, 90, 120, 210, 36);
    ctx.strokeStyle = "#5a4834";
    ctx.lineWidth = 2;
    ctx.strokeRect(90.5, 120.5, 209, 35);
    ctx.restore();
    ctx.fillStyle = "#2a2112";
    ctx.font = "600 15px Georgia, 'Times New Roman', serif";
    ctx.fillText(toast, 108, 143);
  }

  if (paused && state.phase === "play") {
    ctx.fillStyle = "#1a221488";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f6f0e4";
    ctx.font = "600 28px Georgia, 'Times New Roman', serif";
    ctx.fillText("Paused", 148, 380);
    ctx.font = "600 14px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.fillText(touchUi() ? "Tap ▶ to resume" : "Press Space to resume", W / 2, 408);
    ctx.textAlign = "start";
  }
  if (countdown > 0) {
    ctx.fillStyle = "#1a221488";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#f6f0e4";
    ctx.font = "700 42px Georgia, 'Times New Roman', serif";
    ctx.fillText(String(Math.ceil(countdown)), 180, 390);
  }
}

function chapterLabel(): string {
  const wave = state.mode === "longNight" ? state.longNightWave : state.wave;
  return chapterTitle(wave, state.mode);
}

function artWave(): number {
  const wave = state.mode === "longNight" ? state.longNightWave : state.wave;
  return chapterWave(wave, state.mode);
}

function fenceColor(tint: number): string {
  if (state.fenceMaterial === "glowglass") return tint > 0.9 ? "#9ad0c8" : tint > 0.8 ? "#7ab8b0" : "#5a9890";
  if (state.fenceMaterial === "steel") return tint > 0.9 ? "#9aa4b0" : tint > 0.8 ? "#8a94a0" : "#7a8490";
  if (state.fenceMaterial === "stone") return tint > 0.9 ? "#8a8e96" : tint > 0.8 ? "#7a7e86" : "#6a6e76";
  if (state.fenceMaterial === "plank") return tint > 0.9 ? "#b08a4a" : tint > 0.8 ? "#a07a3a" : "#906a30";
  return tint > 0.9 ? "#c4a46a" : tint > 0.8 ? "#b8965a" : "#a8864a";
}

function drawYard(): void {
  ctx.drawImage(yardTextureForWave(artWave()), 0, 0, W, H);
  drawPaintedYardExtras(ctx, artWave());

  // Chapter banner — painted wood strip
  const wood = getPaintKit().wood;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.drawImage(wood, 0, 0, W, 34);
  ctx.restore();
  ctx.fillStyle = "#5a403088";
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = "#8a7350";
  ctx.fillRect(0, 30, W, 8);
  ctx.fillStyle = "#f4efe2";
  ctx.font = "600 12px Georgia, 'Times New Roman', serif";
  ctx.fillText(chapterLabel(), 12, 20);

  // Worn dirt path toward the house (muted — must not read as a beam)
  ctx.fillStyle = "#8a735533";
  ctx.beginPath();
  ctx.moveTo(172, 360);
  ctx.quadraticCurveTo(195, 500, 175, 650);
  ctx.lineTo(215, 650);
  ctx.quadraticCurveTo(200, 500, 218, 360);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? "#a0906033" : "#6a584033";
    ctx.beginPath();
    ctx.arc(168 + (i * 37) % 54, 400 + i * 18, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHouse(): void {
  drawPaintedHouse(ctx, state.houseTier, state.houseHp, state.houseMax, bar);
}

function drawBridge(x: number, hp: number): void {
  ctx.fillStyle = "#6a5a40";
  ctx.fillRect(x - 18, 100, 36, 70);
  ctx.fillStyle = "#8a7a58";
  for (let i = 0; i < 4; i++) ctx.fillRect(x - 16, 108 + i * 16, 32, 4);
  bar(x - 20, 94, 40, hp / 80, "#c8a060");
}

function drawFence(y: number, hp: number, max: number, color: string): void {
  drawPaintedFence(
    ctx,
    y,
    hp,
    max,
    color,
    {
      material: state.fenceMaterial,
      tallNet: state.tallNetOwned,
      spikes: state.spikesOwned,
      deepFoot: state.deepFootOwned,
      isMain: y === FENCE_Y,
      width: W,
    },
    bar,
  );
}

function drawGlue(): void {
  drawSpritePad(ctx, PAD.x, PAD.y + 18);
  softShadow(ctx, PAD.x, PAD.y, 78, 22, 0.12);
  const glue = ctx.createRadialGradient(PAD.x - 20, PAD.y - 6, 4, PAD.x, PAD.y, 78);
  glue.addColorStop(0, "#efe08aee");
  glue.addColorStop(0.6, "#d7c15acc");
  glue.addColorStop(1, "#a8903044");
  ctx.fillStyle = glue;
  ctx.beginPath();
  ctx.ellipse(PAD.x, PAD.y, 78, 22, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Horizontal light-left / dark-right gradient for posts, poles and box fronts. */
function sideLit(x: number, w: number, light: string, mid: string, dark: string): CanvasGradient {
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, light);
  grad.addColorStop(0.4, mid);
  grad.addColorStop(1, dark);
  return grad;
}

function drawSnap(): void {
  castShadow(ctx, SNAP.x, SNAP.y + 4, 32, 16, 0.3);
  const armed = state.snapReady <= 0;
  ctx.fillStyle = sideLit(SNAP.x - 16, 32, armed ? "#b07850" : "#7a7266", armed ? "#8d5a3a" : "#5c5348", armed ? "#5a3420" : "#3a342c");
  ctx.beginPath();
  ctx.roundRect(SNAP.x - 16, SNAP.y - 8, 32, 12, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,240,210,0.28)";
  ctx.fillRect(SNAP.x - 14, SNAP.y - 7.5, 28, 2);
  ctx.fillStyle = sideLit(SNAP.x - 4, 8, "#f4efe4", "#d9d3c4", "#8a8478");
  ctx.fillRect(SNAP.x - 4, SNAP.y - 16, 8, 10);
  ctx.strokeStyle = "#3a2a20";
  ctx.strokeRect(SNAP.x - 4, SNAP.y - 16, 8, 10);
}

function drawPopPots(): void {
  castShadow(ctx, POP_POTS.x, POP_POTS.y + 8, 30, 24, 0.28);
  for (const ox of [-8, 8]) {
    const used = state.popPotsUsed;
    ctx.fillStyle = sideLit(POP_POTS.x + ox - 7, 14, used ? "#948a78" : "#e08a68", used ? "#7a7060" : "#c86848", used ? "#4a4238" : "#6a2818");
    ctx.beginPath();
    ctx.moveTo(POP_POTS.x + ox - 7, POP_POTS.y - 10);
    ctx.lineTo(POP_POTS.x + ox - 5, POP_POTS.y + 8);
    ctx.lineTo(POP_POTS.x + ox + 5, POP_POTS.y + 8);
    ctx.lineTo(POP_POTS.x + ox + 7, POP_POTS.y - 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(20,10,4,0.35)";
    ctx.fillRect(POP_POTS.x + ox - 7, POP_POTS.y - 10, 14, 2.5);
    ctx.fillStyle = sideLit(POP_POTS.x + ox - 4, 8, "#f4efe4", "#d9d3c4", "#8a8478");
    ctx.fillRect(POP_POTS.x + ox - 4, POP_POTS.y - 16, 8, 6);
  }
}

function drawThumper(): void {
  castShadow(ctx, THUMPER.x, THUMPER.y + 8, 20, 30, 0.3);
  ctx.fillStyle = sideLit(THUMPER.x - 10, 20, "#8a907e", "#6a7060", "#3e4238");
  ctx.beginPath();
  ctx.roundRect(THUMPER.x - 10, THUMPER.y - 8, 20, 16, 3);
  ctx.fill();
  ctx.fillStyle = "rgba(255,250,230,0.25)";
  ctx.fillRect(THUMPER.x - 8, THUMPER.y - 7.5, 16, 2);
  const head = ctx.createRadialGradient(THUMPER.x - 3, THUMPER.y - 17, 1, THUMPER.x, THUMPER.y - 14, 8);
  head.addColorStop(0, "#fff8e4");
  head.addColorStop(0.5, "#d4ccb0");
  head.addColorStop(1, "#7a7258");
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(THUMPER.x, THUMPER.y - 14, 8, 0, Math.PI * 2);
  ctx.fill();
}

function drawSprinkler(): void {
  castShadow(ctx, SPRINKLER.x, SPRINKLER.y + 10, 12, 20, 0.28);
  ctx.fillStyle = sideLit(SPRINKLER.x - 6, 12, "#9ab8d4", "#6a8aaa", "#3a5470");
  ctx.beginPath();
  ctx.roundRect(SPRINKLER.x - 6, SPRINKLER.y - 10, 12, 20, 2);
  ctx.fill();
  ctx.fillStyle = "#c8dcec";
  ctx.beginPath();
  ctx.ellipse(SPRINKLER.x, SPRINKLER.y - 10, 6, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#9ad0e888";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(SPRINKLER.x, SPRINKLER.y, 68, 0, Math.PI * 2);
  ctx.stroke();
}

function drawZapPole(): void {
  castShadow(ctx, ZAP_POLE.x, ZAP_POLE.y + 8, 8, 40, 0.32);
  ctx.fillStyle = sideLit(ZAP_POLE.x - 4, 8, "#a8b8c6", "#6a7a88", "#34404c");
  ctx.fillRect(ZAP_POLE.x - 4, ZAP_POLE.y - 28, 8, 36);
  ctx.fillStyle = sideLit(ZAP_POLE.x - 6, 12, "#e0f0ff", "#8ab8d8", "#3a5a78");
  ctx.beginPath();
  ctx.roundRect(ZAP_POLE.x - 6, ZAP_POLE.y - 33, 12, 7, 2);
  ctx.fill();
  ctx.fillStyle = "#eef8ff";
  ctx.beginPath();
  ctx.ellipse(ZAP_POLE.x, ZAP_POLE.y - 33, 6, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  const sparking = state.zapFlashes.length > 0;
  ctx.strokeStyle = sparking ? "#d8f4ffee" : "#7ec8ff88";
  ctx.lineWidth = sparking ? 3 : 2;
  ctx.beginPath();
  ctx.arc(ZAP_POLE.x, ZAP_POLE.y, ZAP_POLE_RANGE, 0, Math.PI * 2);
  ctx.stroke();
}

function drawZapFlash(flash: GameState["zapFlashes"][number]): void {
  const fade = Math.max(0.45, flash.life / ZAP_FLASH_LIFE);
  const dx = flash.x2 - flash.x;
  const dy = flash.y2 - flash.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(flash.x, flash.y);
  const segs = 7;
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const jitter = (i % 2 === 0 ? 1 : -1) * (11 + (i % 3) * 3);
    ctx.lineTo(flash.x + dx * t + nx * jitter, flash.y + dy * t + ny * jitter);
  }
  ctx.lineTo(flash.x2, flash.y2);
  ctx.shadowColor = "#7af0ff";
  ctx.shadowBlur = 22;
  ctx.strokeStyle = "#4ad4ff";
  ctx.lineWidth = 11;
  ctx.stroke();
  ctx.shadowBlur = 10;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#f4feff";
  ctx.beginPath();
  ctx.arc(flash.x2, flash.y2, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLobPot(): void {
  castShadow(ctx, LOB_POT.x, LOB_POT.y + 11, 30, 30, 0.28);
  const pot = ctx.createRadialGradient(LOB_POT.x - 6, LOB_POT.y - 5, 2, LOB_POT.x, LOB_POT.y, 17);
  pot.addColorStop(0, "#d8a878");
  pot.addColorStop(0.45, "#a87848");
  pot.addColorStop(1, "#4a2818");
  ctx.fillStyle = pot;
  ctx.beginPath();
  ctx.ellipse(LOB_POT.x, LOB_POT.y, 16, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sideLit(LOB_POT.x - 4, 8, "#e8d0a8", "#c8a878", "#7a6040");
  ctx.fillRect(LOB_POT.x - 4, LOB_POT.y - 22, 8, 14);
}

function drawLamp(): void {
  castShadow(ctx, LAMP.x, LAMP.y + 8, 6, 34, 0.3);
  ctx.fillStyle = sideLit(LAMP.x - 3, 6, "#7a6c54", "#4a4030", "#221c14");
  ctx.fillRect(LAMP.x - 3, LAMP.y - 20, 6, 28);
  ctx.fillStyle = "#2a241a";
  ctx.fillRect(LAMP.x - 5, LAMP.y + 5, 10, 3);
  const glow = ctx.createRadialGradient(LAMP.x, LAMP.y - 24, 1, LAMP.x, LAMP.y - 24, 14);
  glow.addColorStop(0, "#fff0a0ee");
  glow.addColorStop(0.5, "#f0d070aa");
  glow.addColorStop(1, "#f0d07000");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(LAMP.x, LAMP.y - 24, 14, 0, Math.PI * 2);
  ctx.fill();
}

function drawScarecrow(): void {
  const dead = state.scarecrowHp <= 0;
  castShadow(ctx, SCARECROW.x, SCARECROW.y + 10, 8, 54, 0.3);
  castShadow(ctx, SCARECROW.x, SCARECROW.y + 10, 30, 6, 0.14);
  ctx.fillStyle = dead ? "#5c5348" : sideLit(SCARECROW.x - 3, 6, "#b08a58", "#8a6a40", "#4a3420");
  ctx.fillRect(SCARECROW.x - 3, SCARECROW.y - 30, 6, 40);
  ctx.fillStyle = dead ? "#6a6050" : "#c8a060";
  ctx.fillRect(SCARECROW.x - 16, SCARECROW.y - 22, 32, 10);
  ctx.fillStyle = "rgba(255,244,210,0.3)";
  ctx.fillRect(SCARECROW.x - 16, SCARECROW.y - 22, 32, 2);
  ctx.fillStyle = "rgba(30,18,6,0.35)";
  ctx.fillRect(SCARECROW.x - 16, SCARECROW.y - 14.5, 32, 2.5);
  const head = ctx.createRadialGradient(SCARECROW.x - 4, SCARECROW.y - 38, 1, SCARECROW.x, SCARECROW.y - 34, 11);
  head.addColorStop(0, dead ? "#8a8070" : "#f4dca0");
  head.addColorStop(0.5, dead ? "#7a7060" : "#d0a868");
  head.addColorStop(1, dead ? "#5a5040" : "#7a5828");
  ctx.fillStyle = head;
  ctx.beginPath();
  ctx.arc(SCARECROW.x, SCARECROW.y - 34, 10, 0, Math.PI * 2);
  ctx.fill();
  if (!dead) bar(SCARECROW.x - 18, SCARECROW.y + 14, 36, state.scarecrowHp / 90, "#c8a060");
}

function drawBeeBox(): void {
  castShadow(ctx, BEE.x, BEE.y + 8, 28, 22, 0.3);
  ctx.fillStyle = sideLit(BEE.x - 14, 28, "#f0d478", "#d0a848", "#7a5418");
  ctx.beginPath();
  ctx.roundRect(BEE.x - 14, BEE.y - 12, 28, 20, 3);
  ctx.fill();
  ctx.fillStyle = "#f8e8a8";
  ctx.fillRect(BEE.x - 15, BEE.y - 14, 30, 3);
  ctx.fillStyle = "rgba(40,24,4,0.35)";
  ctx.fillRect(BEE.x - 13, BEE.y - 11, 26, 1.5);
  ctx.fillRect(BEE.x - 13, BEE.y - 2, 26, 1.2);
  ctx.fillStyle = "#3a2a10";
  ctx.fillRect(BEE.x - 4, BEE.y - 4, 8, 8);
}

function drawBell(): void {
  castShadow(ctx, BELL.x, BELL.y + 14, 10, 30, 0.28);
  const bell = ctx.createRadialGradient(BELL.x - 2, BELL.y - 12, 1, BELL.x, BELL.y - 4, 12);
  bell.addColorStop(0, "#efe0a0");
  bell.addColorStop(1, "#a89040");
  ctx.fillStyle = bell;
  ctx.beginPath();
  ctx.arc(BELL.x, BELL.y - 8, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(BELL.x - 8, BELL.y - 8, 16, 10);
  ctx.fillStyle = sideLit(BELL.x - 2, 4, "#7a6c54", "#4a4030", "#221c14");
  ctx.fillRect(BELL.x - 2, BELL.y + 2, 4, 12);
}

function drawBurner(): void {
  castShadow(ctx, BURNER.x, BURNER.y + 8, 20, 16, 0.3);
  ctx.fillStyle = sideLit(BURNER.x - 10, 20, "#86746a", "#5a4a40", "#2a2018");
  ctx.beginPath();
  ctx.roundRect(BURNER.x - 10, BURNER.y - 8, 20, 16, 2);
  ctx.fill();
  const flame = ctx.createLinearGradient(BURNER.x, BURNER.y - 70, BURNER.x, BURNER.y - 8);
  flame.addColorStop(0, "#f0e08088");
  flame.addColorStop(0.5, "#e8783088");
  flame.addColorStop(1, "#a0302088");
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(BURNER.x - 18, BURNER.y - 8);
  ctx.lineTo(BURNER.x, BURNER.y - 70);
  ctx.lineTo(BURNER.x + 18, BURNER.y - 8);
  ctx.closePath();
  ctx.fill();
}

function drawSaltRing(): void {
  ctx.strokeStyle = "#e8e0d0aa";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(SALT_RING.x, SALT_RING.y, 52, 22, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f4f0e044";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(SALT_RING.x + Math.cos(a) * 48, SALT_RING.y + Math.sin(a) * 18, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTower(): void {
  castShadow(ctx, TOWER.x, TOWER.y + 8, 20, 66, 0.32);
  const wood = getPaintKit().wood;
  ctx.save();
  ctx.beginPath();
  ctx.rect(TOWER.x - 10, TOWER.y - 40, 20, 48);
  ctx.clip();
  ctx.drawImage(wood, TOWER.x - 10, TOWER.y - 40, 20, 48);
  ctx.restore();
  ctx.fillStyle = "#6a5a4888";
  ctx.fillRect(TOWER.x - 10, TOWER.y - 40, 20, 48);
  ctx.fillStyle = sideLit(TOWER.x - 10, 20, "rgba(255,236,200,0.22)", "rgba(0,0,0,0)", "rgba(16,10,4,0.45)");
  ctx.fillRect(TOWER.x - 10, TOWER.y - 40, 20, 48);
  ctx.fillStyle = "#6a5438";
  ctx.beginPath();
  ctx.moveTo(TOWER.x - 14, TOWER.y - 40);
  ctx.lineTo(TOWER.x, TOWER.y - 58);
  ctx.lineTo(TOWER.x, TOWER.y - 40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#33261a";
  ctx.beginPath();
  ctx.moveTo(TOWER.x, TOWER.y - 58);
  ctx.lineTo(TOWER.x + 14, TOWER.y - 40);
  ctx.lineTo(TOWER.x, TOWER.y - 40);
  ctx.closePath();
  ctx.fill();
}

function drawSlime(x: number, y: number, life: number): void {
  ctx.globalAlpha = Math.min(0.35, life / 6);
  ctx.fillStyle = "#d8c040";
  ctx.beginPath();
  ctx.ellipse(x, y, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawRumbleMark(x: number, y: number, warn: number): void {
  ctx.strokeStyle = warn < 0.6 ? "#e05040" : "#c8a060";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 22 + Math.sin(warn * 8) * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#c8a060aa";
  ctx.font = "11px Trebuchet MS";
  ctx.fillText("!", x - 3, y + 4);
}

function drawSpore(x: number, y: number, life: number): void {
  ctx.globalAlpha = Math.min(0.4, life / 7);
  ctx.fillStyle = "#90a868";
  ctx.beginPath();
  ctx.ellipse(x, y, 28, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawDecoy(x: number, y: number, life: number): void {
  ctx.globalAlpha = Math.min(0.9, life / 3);
  ctx.fillStyle = "#d8c090";
  ctx.fillRect(x - 14, y - 8, 28, 16);
  ctx.fillStyle = "#8a5040";
  ctx.fillRect(x - 8, y - 14, 16, 8);
  ctx.globalAlpha = 1;
}

function drawSearchlights(): void {
  ctx.fillStyle = "#f0e8c022";
  ctx.beginPath();
  ctx.moveTo(120, 640);
  ctx.lineTo(60, 80);
  ctx.lineTo(140, 80);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(270, 640);
  ctx.lineTo(250, 80);
  ctx.lineTo(330, 80);
  ctx.closePath();
  ctx.fill();
}

function drawNail(): void {
  if (drawSpriteTurret(ctx, NAIL.x, NAIL.y, state.nailHp <= 0)) {
    bar(NAIL.x - 18, NAIL.y + 14, 36, state.nailHp / state.nailMax, "#d9d3c4");
    return;
  }
  castShadow(ctx, NAIL.x, NAIL.y + 10, 16, 38, 0.3);
  const wood = getPaintKit().wood;
  ctx.save();
  ctx.beginPath();
  ctx.rect(NAIL.x - 8, NAIL.y - 18, 16, 28);
  ctx.clip();
  ctx.drawImage(wood, NAIL.x - 8, NAIL.y - 18, 16, 28);
  ctx.restore();
  const metal = state.nailHp > 0 ? (state.nailWebbed > 0 ? "#6a8a6a" : "#8d9096") : "#5c5348";
  ctx.fillStyle = `${metal}99`;
  ctx.fillRect(NAIL.x - 8, NAIL.y - 18, 16, 28);
  const barrel = ctx.createLinearGradient(NAIL.x - 3, NAIL.y - 28, NAIL.x + 3, NAIL.y - 16);
  barrel.addColorStop(0, "#efe8d8");
  barrel.addColorStop(1, metal);
  ctx.fillStyle = barrel;
  ctx.fillRect(NAIL.x - 3, NAIL.y - 28, 6, 12);
  bar(NAIL.x - 18, NAIL.y + 14, 36, state.nailHp / state.nailMax, "#d9d3c4");
}

function drawCloud(x: number, y: number, life: number): void {
  ctx.globalAlpha = Math.min(0.45, life / 4);
  ctx.fillStyle = "#6a8a3a";
  ctx.beginPath();
  ctx.ellipse(x, y, 52, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBug(bug: GameState["bugs"][number]): void {
  drawPaintedBug(ctx, bug, bar);
}

function drawDrop(x: number, y: number, element: ElementId, age: number): void {
  const t = age / 0.7;
  ctx.globalAlpha = 1 - t;
  ctx.fillStyle = ELEMENTS[element].color;
  ctx.beginPath();
  ctx.arc(x, y - t * 40, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function bar(x: number, y: number, w: number, ratio: number, color: string): void {
  ctx.fillStyle = "#1a2214aa";
  ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, ratio)), 5);
}

function drawHud(): void {
  if (state.phase !== "play") {
    hud.innerHTML = "";
    hudSig = "";
    return;
  }
  const live = liveYardActive(state);
  const touch = touchUi();
  const slots = live ? LIVE_SLOT_KEYS.filter((key) => ownedDefense(state, key)) : [];
  // Only what can't change mid-wave goes in the signature; counts and on/off states update in place
  // so buttons under a finger are never replaced during a fight.
  const sig = [state.ownedGuns.join(","), live ? 1 : 0, slots.join(","), touch ? 1 : 0].join("|");
  if (sig !== hudSig) {
    hudSig = sig;
    buildHud(live, touch, slots);
  }
  updateHud();
}

function buildHud(live: boolean, touch: boolean, slots: LiveSlotKey[]): void {
  const gunStrip = `<div class="gun-switcher" role="toolbar" aria-label="Owned guns">${state.ownedGuns
    .map((gun) => `<button type="button" class="gun-btn" data-gun="${gun}">${GUN_SHORT[gun as GunId]}</button>`)
    .join("")}</div>`;
  const slotStrip = live
    ? `<div class="live-strip slots">${slots
        .map((key) => `<button type="button" class="live-chip" data-live="slot:${key}" data-slot="${key}"></button>`)
        .join("")}</div>`
    : "";
  const helperHud = touch
    ? `<div class="helper-strip">
        <button type="button" class="helper-btn" data-helper="bomb" hidden></button>
        <button type="button" class="helper-btn" data-helper="kit" hidden></button>
        <button type="button" class="helper-btn" data-helper="decoy" hidden></button>
      </div>`
    : "";
  hud.innerHTML = `<div class="hud-frame${touch ? " touch-sides" : ""}${live ? " has-live" : ""}">
    <div class="topbar">
      <div class="pill" data-hud="wave"></div>
      <div class="pill" data-hud="credits"></div>
      <div class="pill" data-hud="house"></div>
    </div>
    <div class="bounty"><span data-hud="bounty"></span></div>
    <div class="topbar topbar-secondary">
      <div class="pill" data-hud="pending"></div>
      <div class="pill" data-hud="gun"></div>
      ${touch ? "" : `<div class="pill" data-hud="helpers"></div>`}
      ${touch ? `<button type="button" class="pause-btn" data-pause aria-label="Pause"></button>` : ""}
    </div>
    ${touch ? gunStrip : ""}
    ${helperHud}
    <div class="play-bottom">
      ${live ? `<div class="live-yard-hud"><div class="live-tag">Live Yard</div>${slotStrip}</div>` : ""}
      ${touch ? "" : gunStrip}
    </div>
  </div>`;
}

function setText(el: Element | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

function updateHud(): void {
  if (state.phase !== "play" || !hud.firstElementChild) return;
  const pending = (Object.keys(state.pending) as ElementId[])
    .filter((id) => state.pending[id] > 0)
    .map((id) => `${ELEMENTS[id].name} ${state.pending[id]}`)
    .join(" · ");
  const field = (name: string) => hud.querySelector(`[data-hud="${name}"]`);
  setText(field("wave"), `${modeLabel(state.mode)} ${waveCapLabel(state)}`);
  setText(field("credits"), `${state.credits} Credits`);
  setText(field("house"), `House ${Math.floor(state.houseHp)}`);
  setText(field("pending"), pending || "No drops yet");
  setText(field("gun"), `${GUNS[state.gunId].name} · ${livingBugs(state)} bugs`);
  setText(field("helpers"), `B ${state.bugBombs} · P ${state.patchKits} · O ${state.picnicDecoys}`);
  const bounty = field("bounty") as HTMLElement | null;
  const width = `${(state.bounty / 50) * 100}%`;
  if (bounty && bounty.style.width !== width) bounty.style.width = width;
  hud.querySelectorAll<HTMLElement>("[data-gun]").forEach((button) => {
    button.classList.toggle("on", button.dataset.gun === state.gunId);
  });
  hud.querySelectorAll<HTMLElement>("[data-slot]").forEach((button) => {
    const key = button.dataset.slot as LiveSlotKey;
    const on = defenseActive(state, key);
    button.classList.toggle("on", on);
    setText(button, `${slotLabel(key)}${on ? "" : " ·"}`);
  });
  const helpers: Array<["bomb" | "kit" | "decoy", string, number]> = [
    ["bomb", "Bomb", state.bugBombs],
    ["kit", "Kit", state.patchKits],
    ["decoy", "Decoy", state.picnicDecoys],
  ];
  for (const [kind, name, count] of helpers) {
    const button = hud.querySelector<HTMLElement>(`[data-helper="${kind}"]`);
    if (!button) continue;
    button.hidden = count <= 0;
    setText(button, `${name} ${count}`);
  }
  const pause = hud.querySelector<HTMLElement>("[data-pause]");
  if (pause) {
    setText(pause, paused ? "▶" : "II");
    pause.setAttribute("aria-label", paused ? "Resume" : "Pause");
    pause.classList.toggle("on", paused);
  }
}

function slotLabel(key: LiveSlotKey): string {
  const labels: Record<LiveSlotKey, string> = {
    glue: "Glue",
    snap: "Snap",
    popPots: "Pots",
    thumper: "Thump",
    nail: "Nail",
    sprinkler: "Spray",
    zapPole: "Zap",
    lobPot: "Lob",
    yardLamp: "Lamp",
    scarecrow: "Scare",
    beeBox: "Bees",
    burnerVent: "Burn",
    saltRing: "Salt",
  };
  return labels[key];
}

function switchGun(gun: GunId): void {
  if (state.phase !== "play") return;
  if (!state.ownedGuns.includes(gun)) return;
  if (state.gunId === gun) return;
  state.gunId = gun;
  toast = GUNS[gun].name;
  toastLife = 1;
  persist();
  drawHud();
}

function onLiveAction(act: string): void {
  if (!liveYardActive(state) || state.phase !== "play") return;
  if (act.startsWith("gun:")) {
    switchGun(act.slice(4) as GunId);
    return;
  }
  if (act.startsWith("slot:")) {
    toast = toggleLiveSlot(state, act.slice(5) as LiveSlotKey);
    toastLife = 1.2;
    persist();
    drawHud();
  }
}

function renderUi(): void {
  if (notice) {
    overlay.innerHTML = noticeHtml(notice);
  } else if (state.phase === "play") {
    overlay.innerHTML = "";
    return;
  } else if (state.phase === "catch") {
    const rate = Math.round(overnightRate(state));
    const hours = computeOvernight(state).hours;
    overlay.innerHTML = `<div class="panel">
      <h1>Overnight Catch</h1>
      <p>Your traps worked while you were away.</p>
      <p><strong>+${state.pendingCatch} Credits</strong></p>
      <p class="muted">${hours.toFixed(1)} h · ${rate}/h from house tier ${state.houseTier} and fortifications · cap 8 h</p>
      <p class="muted">Streak day ${Math.max(1, state.streak || 1)}</p>
      <button data-act="claim-catch">Collect</button>
    </div>`;
  } else if (state.phase === "resume") {
    overlay.innerHTML = `<div class="panel"><h1>Swarm Season</h1><p>Tap to continue</p><p class="muted">${modeLabel(state.mode)} · ${waveCapLabel(state)}. The yard is paused.</p>
      <div class="row meta-row">
        <button class="secondary" data-act="guide">Field Guide</button>
        <button class="secondary" data-act="daily">Daily</button>
      </div>
    </div>`;
    overlay.querySelector(".panel")?.addEventListener("pointerdown", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      beginResume();
    });
  } else if (state.phase === "result") {
    const lost = state.message.startsWith("The house fell") || state.message.startsWith("The Long Night ends");
    const night = state.mode === "longNight";
    const news = state.guideNews.length
      ? `<p class="guide-news">New: ${state.guideNews.map((kind) => BUGS[kind].name).join(", ")}</p>`
      : "";
    const nextLabel = lost
      ? night
        ? "Retry night"
        : "Retry"
      : night
        ? "Next night"
        : "Next wave";
    overlay.innerHTML = `<div class="panel">
      <h1>${lost ? (night ? "Night broken" : "Hold the house") : night ? `Night ${state.longNightWave} held` : `Wave ${state.wave} done`}</h1>
      <p>${lost ? state.message : `+${state.lastGain} Credits from this wave.`}</p>
      ${news}
      <p class="muted">${state.credits} Credits · Guide ${discoveredCount(state)}/${Object.keys(BUGS).length}${night ? ` · Best ${state.longNightBest}` : ""}</p>
      <div class="panel-actions">
        <div class="row">
          <button data-act="${lost ? "retry" : "next"}">${nextLabel}</button>
          <button class="secondary" data-act="shed">Dot's Shed</button>
        </div>
        <div class="row meta-row">
          <button class="secondary" data-act="guide">Field Guide</button>
          <button class="secondary" data-act="daily">Daily</button>
          ${night ? `<button class="secondary" data-act="leave-night">Leave Long Night</button>` : ""}
        </div>
      </div>
    </div>`;
  } else if (state.phase === "won") {
    const yearTwoDone = state.mode === "yearTwo" && state.wave >= YEAR_TWO_MAX;
    overlay.innerHTML = `<div class="panel">
      <h1>${yearTwoDone ? "Year Two held" : "The Lantern Moth is down"}</h1>
      <p>${
        yearTwoDone
          ? `Waves ${CAMPAIGN_MAX + 1}–${YEAR_TWO_MAX} are clear. The house still stands under glow pressure.`
          : `All five chapters are clear through wave ${MAX_WAVE}. The house still stands.`
      }</p>
      <p class="muted">${state.credits} Credits · Guide ${discoveredCount(state)}/${Object.keys(BUGS).length}</p>
      <div class="row panel-actions">
        ${
          !yearTwoDone
            ? `<button data-act="year-two">Enter Year Two</button>`
            : `<button data-act="long-night">The Long Night</button>`
        }
        <button class="secondary" data-act="shed">Dot's Shed</button>
        <button class="secondary" data-act="guide">Field Guide</button>
      </div>
    </div>`;
  } else if (state.phase === "shed") {
    overlay.innerHTML = shedHtml();
  } else if (state.phase === "guide") {
    overlay.innerHTML = guideHtml();
  } else if (state.phase === "daily") {
    overlay.innerHTML = dailyHtml();
  }
  overlay.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => onAction(button.getAttribute("data-act") || ""));
  });
  // Destructive buttons arm after a beat so a double tap on the button underneath can't hit them.
  overlay.querySelectorAll<HTMLButtonElement>("button[data-arm]").forEach((button) => {
    window.setTimeout(() => {
      button.disabled = false;
    }, 700);
  });
}

function noticeHtml(kind: Notice): string {
  if (kind === "confirm-reset") {
    const keep = savesBlocked()
      ? `<p class="muted">Saving is off in this tab, so the save on this device stays as it is.</p>`
      : `<p class="muted">This can't be undone in the game.</p>`;
    return `<div class="panel notice">
      <h1>Start over?</h1>
      <p>This deletes your whole yard: <strong>${state.credits} Credits</strong>, wave ${state.wave}, house tier ${state.houseTier}, every gun and defense, and your Field Guide (${discoveredCount(state)}/${Object.keys(BUGS).length}).</p>
      ${keep}
      <div class="panel-actions">
        <button class="danger" data-act="reset-confirm" data-arm disabled>Delete and start over</button>
        <button data-act="notice-close">Keep my yard</button>
      </div>
    </div>`;
  }
  if (kind === "other-tab") {
    return `<div class="panel notice">
      <h1>Open in another tab</h1>
      <p>Swarm Season saved from another tab or window. This tab stopped saving so the two don't overwrite each other's progress.</p>
      <p class="muted">Close this tab, or play here instead to load the newest save.</p>
      <div class="panel-actions">
        <button data-act="reload">Play here instead</button>
      </div>
    </div>`;
  }
  const problem = loadProblem!;
  if (kind === "confirm-replace") {
    return `<div class="panel notice">
      <h1>Start a new save?</h1>
      <p>The game will start saving a new yard in the main save slot.</p>
      <p class="muted">The save that couldn't be read stays in a backup copy on this device.</p>
      <div class="panel-actions">
        <button class="danger" data-act="replace-confirm" data-arm disabled>Start a new save</button>
        <button data-act="notice-unreadable">Go back</button>
      </div>
    </div>`;
  }
  const why =
    problem.reason === "newer"
      ? `Your save is from a newer version of Swarm Season (save v${problem.version}, this page reads up to v${SAVE_VERSION}). This page is probably an old cached copy.`
      : problem.reason === "migrate"
        ? `Your save (v${problem.version}) couldn't be upgraded to this version of the game.`
        : problem.reason === "storage"
          ? "This browser isn't letting the game use storage (private browsing or blocked site data)."
          : "Your save is damaged and couldn't be read.";
  const kept =
    problem.reason === "storage"
      ? "You can still play, but progress won't be saved."
      : problem.backupKey
        ? "Your save hasn't been changed, and a backup copy is kept on this device."
        : "Your save hasn't been changed.";
  return `<div class="panel notice">
    <h1>Save couldn't load</h1>
    <p>${why}</p>
    <p class="muted">${kept}</p>
    <div class="panel-actions">
      ${problem.reason === "newer" || problem.reason === "storage" ? `<button data-act="reload">Reload</button>` : ""}
      <button class="secondary" data-act="notice-close">Play without saving</button>
      ${problem.reason !== "storage" && problem.backupKey ? `<button class="secondary" data-act="replace-save">Start a new save</button>` : ""}
    </div>
  </div>`;
}

function shedHtml(): string {
  const tab = state.shedTab;
  const gunCost = state.gunLevel < 12 ? PRICES.gunLevel(state.gunLevel + 1) : 0;
  const repair = repairCost(state);
  const liveForced = state.mode === "yearTwo" || state.mode === "longNight";
  const backLabel =
    state.houseHp <= 0
      ? "Repair first"
      : state.mode === "longNight"
        ? "Resume night"
        : state.mode === "yearTwo" && state.wave >= YEAR_TWO_MAX && (state.stars[YEAR_TWO_MAX - 1] ?? 0) > 0
          ? "Done"
          : state.mode === "campaign" && state.wave >= MAX_WAVE && (state.stars[MAX_WAVE - 1] ?? 0) > 0
            ? "Done"
            : (state.stars[state.wave - 1] ?? 0) > 0
              ? "Next wave"
              : "Retry wave";
  const modeButtons = [
    longNightUnlocked(state)
      ? state.mode === "longNight"
        ? `<button class="secondary" data-act="leave-night">Leave Long Night</button>`
        : `<button class="secondary" data-act="long-night">The Long Night</button>`
      : "",
    yearTwoUnlocked(state) && state.mode === "campaign"
      ? `<button class="secondary" data-act="year-two">Year Two</button>`
      : "",
  ]
    .filter(Boolean)
    .join("");
  return `<div class="panel">
    <h1>Dot's Shed</h1>
    <p>${state.credits} Credits · House tier ${state.houseTier} · ${state.fenceMaterial} fence</p>
    <p class="muted">${modeLabel(state.mode)} · ${waveCapLabel(state)} · Guide ${discoveredCount(state)}/${Object.keys(BUGS).length} · Streak ${state.streak || 0}</p>
    <p class="muted">Live Yard ${liveYardActive(state) ? (liveForced ? "forced on" : "on") : "off"}${state.houseTier < 3 && !liveForced ? " · unlocks at Cottage" : ""}</p>
    ${state.message ? `<p class="muted">${state.message}</p>` : ""}
    ${saveStatusHtml()}
    <div class="row">
      <button class="${tab === "offense" ? "" : "secondary"}" data-act="tab:offense">Offense</button>
      <button class="${tab === "defense" ? "" : "secondary"}" data-act="tab:defense">Defense</button>
      <button class="${tab === "repairs" ? "" : "secondary"}" data-act="tab:repairs">Repairs</button>
      <button class="${tab === "helpers" ? "" : "secondary"}" data-act="tab:helpers">Helpers</button>
    </div>
    <div class="shop">
      ${tab === "offense" ? offenseItems(gunCost) : ""}
      ${tab === "defense" ? defenseItems() : ""}
      ${tab === "repairs" ? repairItems(repair) : ""}
      ${tab === "helpers" ? helperItems() : ""}
    </div>
    <div class="row panel-actions">
      <button data-act="back">${backLabel}</button>
      <button class="secondary" data-act="guide">Field Guide</button>
      <button class="secondary" data-act="daily">Daily</button>
      ${modeButtons}
      <button class="secondary" data-act="reset">Start over</button>
    </div>
  </div>`;
}

function saveStatusHtml(): string {
  if (savesBlocked()) return `<p class="save-warn">Saving is off in this tab. Your saved yard on this device is untouched.</p>`;
  if (lastWrite === "failed") return `<p class="save-warn">Last save failed: storage is full or blocked.</p>`;
  return "";
}

function guideHtml(): string {
  const focus = state.guideFocus;
  if (focus && BUGS[focus]) {
    const def = BUGS[focus];
    const entry = state.guide[focus];
    const tier = stampTier(entry.kills);
    return `<div class="panel">
      <h1>${entry.discovered ? def.name : "Unknown bug"}</h1>
      <div class="guide-swatch" style="background:${entry.discovered ? def.color : "#24301c"};border-color:${entry.discovered ? def.accent : "#5a4834"}"></div>
      <p>${entry.discovered ? GUIDE_TIPS[focus] : "Fight this bug to open its page."}</p>
      <p class="muted">${entry.discovered ? `${threatNote(focus)} · ${creditValue(focus)}` : "Silhouette only"}</p>
      <p class="muted">Kills ${entry.kills} · Stamp ${stampLabel(tier)} · +${tier * 2}% damage</p>
      <button data-act="guide-back">Back to roster</button>
    </div>`;
  }
  const families = BUG_FAMILIES.map((family) => {
    const cells = family.members
      .map((kind) => {
        const entry = state.guide[kind];
        const def = BUGS[kind];
        const known = entry?.discovered;
        return `<button class="guide-cell ${known ? "" : "locked"}" data-act="guide:${kind}" style="--bug:${known ? def.color : "#2a3622"}">
          <span class="dot"></span>
          <small>${known ? def.name.split(" ").slice(-1)[0] : "???"}</small>
        </button>`;
      })
      .join("");
    const done = state.familyBonus.includes(family.id);
    return `<div class="guide-family"><strong>${family.name}${done ? " ✓" : ""}</strong><div class="guide-grid">${cells}</div></div>`;
  }).join("");
  return `<div class="panel">
    <h1>Field Guide</h1>
    <p class="muted">${discoveredCount(state)} / ${Object.keys(BUGS).length} bugs · stamps add damage</p>
    <div class="shop guide-scroll">${families}</div>
    <div class="row panel-actions">
      <button data-act="meta-back">Back</button>
    </div>
  </div>`;
}

function dailyHtml(): string {
  ensureDaily(state);
  const goals = state.dailyGoals
    .map((goal) => {
      const label = dailyLabel(goal);
      const status = goal.claimed ? "Claimed" : goal.done ? `${goal.reward}` : `${goal.progress}/${goal.target}`;
      return `<div class="item"><div><strong>${label}</strong><small>${goal.done && !goal.claimed ? "Ready to claim" : goal.claimed ? "Done" : "In progress"}</small></div>
        <button data-act="daily-claim:${goal.id}" ${goal.done && !goal.claimed ? "" : "disabled"}>${status}</button></div>`;
    })
    .join("");
  const crateReady = state.dailyGoals.every((goal) => goal.claimed) && !state.dailyCrateClaimed;
  return `<div class="panel">
    <h1>Daily goals</h1>
    <p class="muted">Streak ${state.streak || 0} · finish all three for a crate</p>
    <div class="shop">${goals}
      <div class="item"><div><strong>Daily crate</strong><small>${state.dailyCrateClaimed ? "Opened" : "Claim all goals first"}</small></div>
        <button data-act="daily-crate" ${crateReady ? "" : "disabled"}>${state.dailyCrateClaimed ? "Open" : "500+"}</button></div>
    </div>
    <div class="row panel-actions">
      <button data-act="meta-back">Back</button>
    </div>
  </div>`;
}

function gunItem(id: GunId, label: string, needWaveClear: number, key: number): string {
  const owned = state.ownedGuns.includes(id);
  const unlocked = (state.stars[needWaveClear - 1] ?? 0) > 0;
  return item(
    id,
    label,
    owned ? ownedGunDetail(id, key) : unlocked ? GUNS[id].name : `Clear wave ${needWaveClear} first`,
    owned ? "Owned" : unlocked ? `${GUNS[id].price}` : "Locked",
    owned || !unlocked,
  );
}

function offenseItems(gunCost: number): string {
  return [
    item("gun", `Gun level ${Math.min(12, state.gunLevel + 1)}`, state.gunLevel >= 12 ? "Top level for this build" : "More damage for the held gun", state.gunLevel >= 12 ? "Max" : `${gunCost}`, state.gunLevel >= 12),
    gunItem("salt", "Salt Scatter", 5, 2),
    gunItem("nailGun", "Nail Driver", 7, 3),
    gunItem("soaker", "Garden Soaker", 12, 4),
    gunItem("spud", "Spud Lobber", 16, 5),
    gunItem("zap", "Zap Wand", 22, 6),
    gunItem("torch", "Weed Torch", 27, 7),
    gunItem("firework", "Firework Rack", 33, 8),
    item(
      "lance",
      "Glow Lance",
      state.ownedGuns.includes("lance")
        ? ownedGunDetail("lance", 9)
        : !state.trophies.includes("rumble")
          ? "Needs Rumblegut Trophy"
          : (state.stars[40] ?? 0) === 0
            ? "Clear wave 41 first"
            : "Beam grows on one target",
      state.ownedGuns.includes("lance") ? "Owned" : !state.trophies.includes("rumble") || (state.stars[40] ?? 0) === 0 ? "Locked" : `${GUNS.lance.price}`,
      state.ownedGuns.includes("lance") || !state.trophies.includes("rumble") || (state.stars[40] ?? 0) === 0,
    ),
    ...state.ownedGuns.map((gun) => item(`equip:${gun}`, `Equip ${GUNS[gun as GunId].name}`, state.gunId === gun ? "Currently held" : "Switch held gun", state.gunId === gun ? "Equipped" : "Equip", state.gunId === gun)),
  ].join("");
}

function defenseItems(): string {
  const liveForced = state.mode === "yearTwo" || state.mode === "longNight";
  const liveLocked = state.houseTier < 3 && !liveForced;
  return [
    item(
      "liveYard",
      "Live Yard",
      liveForced
        ? "Forced on in Year Two and The Long Night"
        : liveLocked
          ? "Unlocks at house tier 3 (Cottage)"
          : state.liveYard
            ? "Place and swap defenses during a wave"
            : "Optional: change the yard while bugs run",
      liveForced ? "Forced" : liveLocked ? "Locked" : state.liveYard ? "On" : "Off",
      liveForced || liveLocked,
    ),
    item("fence", "Fence", state.fenceOwned ? "Owned" : "Blocks bugs that walk", state.fenceOwned ? "Owned" : `${PRICES.fence}`, state.fenceOwned),
    item("fence2", "Second fence", state.fence2Owned ? "Owned" : state.houseTier < 3 ? "Needs the cottage" : "Outer row", state.fence2Owned ? "Owned" : state.houseTier < 3 ? "Locked" : `${PRICES.fence2}`, state.fence2Owned || state.houseTier < 3),
    item("fence3", "Third fence", state.fence3Owned ? "Owned" : state.houseTier < 5 ? "Needs the brick house" : "Front row", state.fence3Owned ? "Owned" : state.houseTier < 5 ? "Locked" : `${PRICES.fence3}`, state.fence3Owned || state.houseTier < 5),
    item("plank", "Plank Rebuild", state.fenceMaterial !== "picket" ? "Done" : !state.fenceOwned ? "Needs fence" : "Stronger wood fences", state.fenceMaterial !== "picket" ? "Owned" : !state.fenceOwned ? "Locked" : `${PRICES.plank}`, state.fenceMaterial !== "picket" || !state.fenceOwned),
    item("stone", "Stone Rebuild", state.fenceMaterial === "stone" || state.fenceMaterial === "steel" ? "Done" : state.fenceMaterial !== "plank" ? "Needs plank first" : "Hard stone fences", state.fenceMaterial === "stone" || state.fenceMaterial === "steel" ? "Owned" : state.fenceMaterial !== "plank" ? "Locked" : `${PRICES.stone}`, state.fenceMaterial === "stone" || state.fenceMaterial === "steel" || state.fenceMaterial !== "plank"),
    item("steel", "Steel Rebuild", state.fenceMaterial === "steel" || state.fenceMaterial === "glowglass" ? "Done" : state.fenceMaterial !== "stone" ? "Needs stone first" : "Steel fences", state.fenceMaterial === "steel" || state.fenceMaterial === "glowglass" ? "Owned" : state.fenceMaterial !== "stone" ? "Locked" : `${PRICES.steel}`, state.fenceMaterial === "steel" || state.fenceMaterial === "glowglass" || state.fenceMaterial !== "stone"),
    item("glowglass", "Glowglass Rebuild", state.fenceMaterial === "glowglass" ? "Done" : state.fenceMaterial !== "steel" ? "Needs steel first" : "Glowglass fences", state.fenceMaterial === "glowglass" ? "Owned" : state.fenceMaterial !== "steel" ? "Locked" : `${PRICES.glowglass}`, state.fenceMaterial === "glowglass" || state.fenceMaterial !== "steel"),
    item("glue", "Glue Patch", state.glueOwned ? "Owned" : "Slows bugs and stops a roll", state.glueOwned ? "Owned" : `${PRICES.glue}`, state.glueOwned),
    item("spikes", "Spikes", state.spikesOwned ? "Owned" : "Hurts bugs while they chew", state.spikesOwned ? "Owned" : state.fenceOwned ? `${PRICES.spikes}` : "Needs fence", state.spikesOwned || !state.fenceOwned),
    item("tallNet", "Tall Netting", state.tallNetOwned ? "Owned" : "Stops Pogo Fleas", state.tallNetOwned ? "Owned" : state.fenceOwned ? `${PRICES.tallNet}` : "Needs fence", state.tallNetOwned || !state.fenceOwned),
    item("snap", "Snap Trap", state.snapOwned ? "Owned" : "One hard hit, then resets", state.snapOwned ? "Owned" : `${PRICES.snap}`, state.snapOwned),
    item("popPots", "Pop Pots", state.popPotsOwned ? "Owned" : "Burst when jumpers land", state.popPotsOwned ? "Owned" : `${PRICES.popPots}`, state.popPotsOwned),
    item("thumper", "Thumper", state.thumperOwned ? "Owned" : "Shakes diggers and sleepers", state.thumperOwned ? "Owned" : `${PRICES.thumper}`, state.thumperOwned),
    item("deepFoot", "Deep Footing", state.deepFootOwned ? "Owned" : "Stops Tunnelers", state.deepFootOwned ? "Owned" : state.fenceOwned ? `${PRICES.deepFoot}` : "Needs fence", state.deepFootOwned || !state.fenceOwned),
    item("nail", "Nail Post", state.nailOwned ? "Owned" : state.houseTier < 2 ? "Needs the cabin" : "Shoots the nearest bug", state.nailOwned ? "Owned" : state.houseTier < 2 ? "Locked" : `${PRICES.nail}`, state.nailOwned || state.houseTier < 2),
    item("sprinkler", "Sprinkler", state.sprinklerOwned ? "Owned" : state.houseTier < 2 ? "Needs the cabin" : "Slows and hurts nearby bugs", state.sprinklerOwned ? "Owned" : state.houseTier < 2 ? "Locked" : `${PRICES.sprinkler}`, state.sprinklerOwned || state.houseTier < 2),
    item("zapPole", "Zap Pole", state.zapPoleOwned ? "Owned" : state.houseTier < 2 ? "Needs the cabin" : "Chips nearby bugs", state.zapPoleOwned ? "Owned" : state.houseTier < 2 ? "Locked" : `${PRICES.zapPole}`, state.zapPoleOwned || state.houseTier < 2),
    item("lobPot", "Lob Pot", state.lobPotOwned ? "Owned" : state.houseTier < 3 ? "Needs the cottage" : "Lobs splash damage", state.lobPotOwned ? "Owned" : state.houseTier < 3 ? "Locked" : `${PRICES.lobPot}`, state.lobPotOwned || state.houseTier < 3),
    item("yardLamp", "Yard Lamp", state.yardLampOwned ? "Owned" : "Pulls moths and gnats", state.yardLampOwned ? "Owned" : `${PRICES.yardLamp}`, state.yardLampOwned),
    item("scarecrow", "Scarecrow", state.scarecrowOwned ? "Owned" : "Absorbs hits near the house", state.scarecrowOwned ? "Owned" : `${PRICES.scarecrow}`, state.scarecrowOwned),
    item("beeBox", "Bee Box", state.beeBoxOwned ? "Owned" : (state.stars[21] ?? 0) === 0 ? "Clear wave 22 first" : "Friendly bees sting bugs", state.beeBoxOwned ? "Owned" : (state.stars[21] ?? 0) === 0 ? "Locked" : `${PRICES.beeBox}`, state.beeBoxOwned || (state.stars[21] ?? 0) === 0),
    item("repairBench", "Repair Bench", state.repairBenchOwned ? "Owned" : (state.stars[24] ?? 0) === 0 ? "Clear wave 25 first" : "Mends fences during a wave", state.repairBenchOwned ? "Owned" : (state.stars[24] ?? 0) === 0 ? "Locked" : `${PRICES.repairBench}`, state.repairBenchOwned || (state.stars[24] ?? 0) === 0),
    item("lookoutBell", "Lookout Bell", state.lookoutBellOwned ? "Owned" : (state.stars[25] ?? 0) === 0 ? "Clear wave 26 first" : "Earlier digger warnings", state.lookoutBellOwned ? "Owned" : (state.stars[25] ?? 0) === 0 ? "Locked" : `${PRICES.lookoutBell}`, state.lookoutBellOwned || (state.stars[25] ?? 0) === 0),
    item("burnerVent", "Burner Vent", state.burnerVentOwned ? "Owned" : (state.stars[26] ?? 0) === 0 ? "Clear wave 27 first" : "Cone of flame", state.burnerVentOwned ? "Owned" : (state.stars[26] ?? 0) === 0 ? "Locked" : `${PRICES.burnerVent}`, state.burnerVentOwned || (state.stars[26] ?? 0) === 0),
    item("saltRing", "Salt Ring", state.saltRingOwned ? "Owned" : (state.stars[29] ?? 0) === 0 ? "Clear wave 30 first" : "Hurts soft bugs, dries slime", state.saltRingOwned ? "Owned" : (state.stars[29] ?? 0) === 0 ? "Locked" : `${PRICES.saltRing}`, state.saltRingOwned || (state.stars[29] ?? 0) === 0),
    item("cabin", "Cabin", state.houseTier >= 2 ? "Built" : (state.stars[4] ?? 0) === 0 ? "Clear wave 5 first" : "Turret post and more health", state.houseTier >= 2 ? "Built" : `${PRICES.cabin}`, state.houseTier >= 2 || (state.stars[4] ?? 0) === 0),
    item("cottage", "Cottage", state.houseTier >= 3 ? "Built" : !state.trophies.includes("queen") ? "Needs Queen Crumb Trophy" : "Second fence row", state.houseTier >= 3 ? "Built" : !state.trophies.includes("queen") ? "Locked" : `${PRICES.cottage}`, state.houseTier >= 3 || !state.trophies.includes("queen")),
    item("farmhouse", "Farmhouse", state.houseTier >= 4 ? "Built" : (state.stars[15] ?? 0) === 0 ? "Clear wave 16 first" : "Roof gun and more health", state.houseTier >= 4 ? "Built" : (state.stars[15] ?? 0) === 0 ? "Locked" : `${PRICES.farmhouse}`, state.houseTier >= 4 || (state.stars[15] ?? 0) === 0),
    item("brick", "Brick House", state.houseTier >= 5 ? "Built" : !state.trophies.includes("pinch") ? "Needs Old Pinch Trophy" : "Third fence row", state.houseTier >= 5 ? "Built" : !state.trophies.includes("pinch") ? "Locked" : `${PRICES.brick}`, state.houseTier >= 5 || !state.trophies.includes("pinch")),
    item("homestead", "Walled Homestead", state.houseTier >= 6 ? "Built" : !state.trophies.includes("granny") ? "Needs Granny Longlegs Trophy" : "Watchtower and more health", state.houseTier >= 6 ? "Built" : !state.trophies.includes("granny") ? "Locked" : `${PRICES.homestead}`, state.houseTier >= 6 || !state.trophies.includes("granny")),
    item("stronghold", "Stronghold", state.houseTier >= 7 ? "Built" : !state.trophies.includes("rumble") ? "Needs Rumblegut Trophy" : "Second roof mount", state.houseTier >= 7 ? "Built" : !state.trophies.includes("rumble") ? "Locked" : `${PRICES.stronghold}`, state.houseTier >= 7 || !state.trophies.includes("rumble")),
    item("fortress", "Fortress", state.houseTier >= 8 ? "Built" : !state.trophies.includes("lantern") ? "Needs Lantern Moth Trophy" : "Searchlights", state.houseTier >= 8 ? "Built" : !state.trophies.includes("lantern") ? "Locked" : `${PRICES.fortress}`, state.houseTier >= 8 || !state.trophies.includes("lantern")),
  ].join("");
}

function repairItems(repair: number): string {
  const patch =
    state.houseHp <= 0
      ? item("patch", "Emergency patch", `House back to ${Math.round(EMERGENCY_PATCH * 100)}%. Fences stay broken.`, "Free", false)
      : "";
  return patch + item("repair", "Repair everything", repair > 0 ? "Mend fences, turret, scarecrow, and house" : "Nothing damaged", repair > 0 ? `${repair}` : "None", repair <= 0);
}

function helperItems(): string {
  return [
    item("bugBomb", "Bug Bomb", helperDetail(state.bugBombs, "B", "Bomb"), `${PRICES.bugBomb}`, false),
    item("patchKit", "Patch Kit", helperDetail(state.patchKits, "P", "Kit"), `${PRICES.patchKit}`, false),
    item("picnicDecoy", "Picnic Decoy", helperDetail(state.picnicDecoys, "O", "Decoy"), `${PRICES.picnicDecoy}`, false),
  ].join("");
}

function item(id: string, title: string, detail: string, label: string, disabled: boolean): string {
  return `<div class="item"><div><strong>${title}</strong><small>${detail}</small></div>
    <button data-act="buy:${id}" ${disabled ? "disabled" : ""}>${label}</button></div>`;
}

function onAction(act: string): void {
  if (act.startsWith("tab:")) {
    state.shedTab = act.slice(4) as GameState["shedTab"];
    renderUi();
    return;
  }
  if (act.startsWith("buy:")) {
    const result = buy(state, act.slice(4));
    state.message = result;
    persist();
    renderUi();
    return;
  }
  if (act === "claim-catch") {
    const gained = claimOvernight(state);
    state.message = gained > 0 ? `Collected ${gained} Credits` : "Nothing waiting";
    const next = state.uiReturn === "catch" ? "shed" : state.uiReturn;
    state.phase = next === "play" ? "resume" : next;
    if (state.phase === "guide" || state.phase === "daily") state.phase = "shed";
    persist();
    renderUi();
    return;
  }
  if (act === "guide") {
    state.uiReturn = state.phase === "guide" ? state.uiReturn : state.phase;
    state.guideFocus = "";
    state.phase = "guide";
    persist();
    renderUi();
    return;
  }
  if (act.startsWith("guide:")) {
    state.guideFocus = act.slice(6) as BugKind;
    renderUi();
    return;
  }
  if (act === "guide-back") {
    state.guideFocus = "";
    renderUi();
    return;
  }
  if (act === "daily") {
    state.uiReturn = state.phase === "daily" ? state.uiReturn : state.phase;
    ensureDaily(state);
    state.phase = "daily";
    persist();
    renderUi();
    return;
  }
  if (act.startsWith("daily-claim:")) {
    state.message = claimDailyGoal(state, act.slice(12));
    persist();
    renderUi();
    return;
  }
  if (act === "daily-crate") {
    state.message = claimDailyCrate(state);
    persist();
    renderUi();
    return;
  }
  if (act === "meta-back") {
    const back = state.uiReturn;
    state.phase = back === "play" || back === "catch" ? "shed" : back;
    if (state.phase === "guide" || state.phase === "daily") state.phase = "shed";
    persist();
    renderUi();
    return;
  }
  if (act === "shed") {
    state.phase = "shed";
    persist();
    renderUi();
    return;
  }
  if (act === "year-two") {
    if (!yearTwoUnlocked(state) && (state.stars[MAX_WAVE - 1] ?? 0) === 0) {
      state.message = "Clear wave 50 first";
      persist();
      renderUi();
      return;
    }
    enterYearTwo(state);
    persist();
    renderUi();
    return;
  }
  if (act === "long-night") {
    if (!longNightUnlocked(state)) {
      state.message = "Clear wave 20 to open The Long Night";
      persist();
      renderUi();
      return;
    }
    if (state.houseHp <= 0) {
      state.phase = "shed";
      state.shedTab = "repairs";
      state.message = "Repair the house first, or take the free patch.";
      persist();
      renderUi();
      return;
    }
    enterLongNight(state);
    persist();
    renderUi();
    return;
  }
  if (act === "leave-night") {
    leaveLongNight(state);
    persist();
    renderUi();
    return;
  }
  if (act === "next") {
    if (state.mode === "longNight") {
      if (!state.message.startsWith("The Long Night ends") && !state.message.startsWith("The house fell")) {
        state.longNightWave += 1;
        state.longNightBest = Math.max(state.longNightBest, state.longNightWave - 1);
      }
      startWave(state);
      persist();
      renderUi();
      return;
    }
    state.wave += 1;
    if (state.mode === "campaign" && state.wave > CAMPAIGN_MAX) {
      state.mode = "yearTwo";
      state.liveYard = true;
    }
    state.campaignWave = state.wave;
    startWave(state);
    persist();
    renderUi();
    return;
  }
  if (act === "retry" || act === "back") {
    if (
      state.mode === "campaign" &&
      state.wave >= MAX_WAVE &&
      (state.stars[MAX_WAVE - 1] ?? 0) > 0 &&
      state.houseHp > 0 &&
      act === "back"
    ) {
      state.phase = "won";
      renderUi();
      return;
    }
    if (
      state.mode === "yearTwo" &&
      state.wave >= YEAR_TWO_MAX &&
      (state.stars[YEAR_TWO_MAX - 1] ?? 0) > 0 &&
      state.houseHp > 0 &&
      act === "back"
    ) {
      state.phase = "won";
      renderUi();
      return;
    }
    if (state.houseHp <= 0) {
      state.phase = "shed";
      state.shedTab = "repairs";
      state.message = "Repair the house before the retry, or take the free patch.";
      persist();
      renderUi();
      return;
    }
    if (state.mode === "longNight") {
      startWave(state);
      persist();
      renderUi();
      return;
    }
    if (act === "back" && (state.stars[state.wave - 1] ?? 0) > 0) {
      state.wave += 1;
      if (state.mode === "campaign" && state.wave > CAMPAIGN_MAX) {
        state.mode = "yearTwo";
        state.liveYard = true;
      }
      state.campaignWave = state.wave;
    }
    startWave(state);
    persist();
    renderUi();
    return;
  }
  if (act === "reset") {
    notice = "confirm-reset";
    renderUi();
    return;
  }
  if (act === "reset-confirm") {
    if (!savesBlocked()) clearSave();
    state = newGame();
    notice = null;
    persist();
    renderUi();
    return;
  }
  if (act === "notice-close") {
    if (notice === "unreadable") {
      toast = "Saving is off";
      toastLife = 3;
    }
    notice = null;
    renderUi();
    return;
  }
  if (act === "notice-unreadable") {
    notice = "unreadable";
    renderUi();
    return;
  }
  if (act === "replace-save") {
    notice = "confirm-replace";
    renderUi();
    return;
  }
  if (act === "replace-confirm") {
    allowSaves();
    notice = null;
    persist();
    renderUi();
    return;
  }
  if (act === "reload") {
    window.location.reload();
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

void HOUSE_Y;

if (typeof window !== "undefined" && new URLSearchParams(location.search).has("capture")) {
  const setupFenceScene = (material: FenceMaterial, hpRatio: number, wave = 4) => {
    state = newGame();
    state.fenceOwned = true;
    state.fenceMaterial = material;
    state.fenceMax = fenceMaxFor(material, 230);
    state.fenceHp = hpRatio <= 0 ? 0 : Math.max(1, state.fenceMax * hpRatio);
    state.phase = "play";
    state.wave = wave;
    state.campaignWave = wave;
    state.bugs = [];
    state.fenceChips = [];
    paused = true;
    draw();
  };
  (window as unknown as { __swarmCapture: object }).__swarmCapture = {
    ready: () => loadSprites(),
    setupFenceScene,
    redraw: () => draw(),
    getState: () => state,
    startFenceGameplay: (material: FenceMaterial) => {
      state = newGame();
      state.credits = 800;
      state.stars[5] = 3;
      state.fenceOwned = true;
      state.fenceMaterial = material;
      state.fenceMax = fenceMaxFor(material, 230);
      state.fenceHp = state.fenceMax;
      buy(state, "fence");
      state.fenceMaterial = material;
      state.fenceHp = state.fenceMax;
      state.wave = 6;
      state.campaignWave = 6;
      startWave(state);
      paused = false;
    },
    tick: (dt: number) => {
      tick(state, dt, false);
      draw();
    },
  };
}
