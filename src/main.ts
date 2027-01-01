import {
  BUGS,
  ELEMENTS,
  GUNS,
  H,
  MAX_GUN_LEVEL,
  MAX_WAVE,
  PRICES,
  SAVE_KEY,
  SAVE_VERSION,
  STEP,
  W,
  type BugKind,
  type ElementId,
  type GunId,
} from "./data";
import {
  EMERGENCY_PATCH,
  FENCE2_Y,
  FENCE3_Y,
  FENCE_Y,
  HOUSE_Y,
  ZAP_FLASH_LIFE,
  buy,
  canPurchase,
  ironbacksGunOnly,
  copiesOwned,
  evolveLock,
  gunLevelOf,
  gunsByPower,
  lineCopies,
  linePrice,
  markLock,
  defenseLock,
  copyPrice,
  defenseActive,
  enterLongNight,
  enterRematch,
  enterWeekly,
  leaveLongNight,
  leaveWeekly,
  rematchCleared,
  weeklyLock,
  liveYardActive,
  remapYard,
  saveInPhoneLane,
  livingBugs,
  longNightUnlocked,
  newGame,
  ownedDefense,
  phaseAfterLoad,
  repairCost,
  startWave,
  swarmCue,
  tick,
  toggleLiveSlot,
  useBugBomb,
  bombClearedWave,
  usePatchKit,
  usePicnicDecoy,
  rematchUnlocked,
  resumeCampaign,
  campaignResumeWave,
  waveLost,
  waveStar,
  type GameState,
} from "./game";
import {
  CAMPAIGN_MAX,
  LIVE_SLOT_KEYS,
  chapterTitle,
  bossOfWave,
  rematchLast,
  rematchSeason,
  CAMPAIGN_LAST,
  displayWave,
  LONG_NIGHT_UNLOCK_WAVE,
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
import { blastShake, setBlastReducedMotion, bombBlast, holdForBlast, drawBlastAir, drawBlastFlash, drawBlastGround, remapBlasts, stepBlasts } from "./blast";
import { setBugMotionClock } from "./depth";
import { drawShots } from "./projectiles";
import { allowSaves, blockSaves, clearSave, loadSave, savesBlocked, writeSave, type WriteResult } from "./save";
import { leaveApp, nativeDebug, nativePlatform, onBackButton, readNativeAppInfo } from "./native";
import {
  appVersionHtml,
  formatAppVersion,
  isLocalWebHost,
  webBuildCommit,
  webBuildVersion,
  type NativeAppInfo,
} from "./appVersion";
import {
  drawBugPortrait,
  drawIronbackPortrait,
  drawPaintedBug,
  drawPaintedHouse,
  drawPaintedYardExtras,
  getPaintKit,
  yardTextureForWave,
} from "./paint";
import { drawHouseGun, drawRoofMounts, drawSearchlights, drawYardDecals, yardPieces } from "./defenses";
import { sight } from "./night";
import { drawNight, drawNightBanner, nightCue, nightNote } from "./nightView";
import { placeCopy, placeKind, placedSpots, putBack, roomFor, slotOf, storeCopy, storedCopies } from "./arrange";
import { copyAt, copyName, drawArrange, targetAt, type ArrangeUi } from "./arrangeView";
import { SELL_SHARE, itemOfCopy, lastPurchase, sellItem, sellQuote, undoPurchase } from "./sell";
import { FENCE_ART, SIDE_CLEAR, type PieceId } from "./layout";
import { drawBetaLawnMark } from "./betaMark";
import { configureYard, isWideYard, laneCenterX, laneLeftX, laneRightX, mapLaneX, pieceScale, remapLaneX, yardViewW } from "./yard";
import { loadSprites } from "./sprites";
import { drawFenceChips, drawFenceHealth, drawFenceRow } from "./fence";
import { fenceStages, type FenceRowId } from "./fenceWear";
import { decorateShed } from "./shedInfoView";
import { shedPower, shedPowerText } from "./shedPower";
import { suggestPurchase } from "./suggestions";
import { revealSuggestion, suggestionHtml } from "./suggestionView";
import { SEASONS, seasonName, seasonReached, seasonStatus } from "./seasons";
import { WEEKLY_PAY, daysToNextWeek, weeklyBeaten, weeklyBoss, weeklyUnlocked, withBlueprint } from "./weekly";
import {
  MAX_MARK,
  LINES,
  LINE_IDS,
  MAX_TIER,
  evolvePrice,
  fenceFooted,
  fenceSpiked,
  fenceSpikes,
  gunMark,
  gunMarkPrice,
  gunName,
  markName,
  tierNumeral,
  lineName,
  lineTier,
  type LineId,
} from "./tiers";
import {
  applyReplayFrame,
  beginLevelReplay,
  finishLevelReplay,
  playbackState,
  recordReplayFrame,
  type LevelReplay,
  type ReplayHelper,
} from "./replay";
import { Monetization, createMonetization } from "./monetization";
import { MONETIZATION, packBonus, packCredits, proDailyCredits, proPlan, seasonMultiplier, seasonOf } from "./monetization/config";
import { dayKey, migrateLedger, rewardedCredits } from "./monetization/ledger";
import { unavailableSaveNote } from "./monetization/controller";
import { ageGateApplies, ageGateHtml, legalLinksHtml, readAgeGate, restoreAgeGroup, storeAgeGroup, storedAgeGroup, wireAgeGate, type AgeGroup } from "./age";
import { TEXT_SIZES, resolveChoice } from "./settings";
import { avatarSrc, bindSettings, displayName, settingsHtml, type SettingsTab } from "./settingsView";
import { audioSupported, configureAudio, playSfx, setAudioHidden, unlockAudio } from "./audio";
import { buzz, hapticsAvailable } from "./haptics";
import { Accounts } from "./account/service";
import { AccountView } from "./account/view";

const canvas = document.querySelector<HTMLCanvasElement>("#yard")!;
const hud = document.querySelector<HTMLDivElement>("#hud")!;
const overlay = document.querySelector<HTMLDivElement>("#overlay")!;
const ctx = canvas.getContext("2d")!;
getPaintKit();
void loadSprites().then(() => drawGuidePortraits());

/** Keys 1-9, 0 and - pick a gun. */
const GUN_KEYS: GunId[] = ["pellet", "salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance", "hail", "drone"];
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
  hail: "Hail",
  drone: "Drone",
};

/** What each season's last wave unlocks, for its "cleared" screen. */
const SEASON_ENDS: Record<number, { name: string; boss: string; next: string; button?: string; title?: string }> = {
  50: {
    name: "Spring",
    boss: "The Lantern Moth",
    next: "You reached <strong>Summer</strong>: five new yards from the Beach Dunes to the Storm Front, and Tier II defenses and Mk II guns in Seed Shed.",
    button: "Start Summer",
  },
  100: {
    name: "Summer",
    boss: "The Locust King",
    next: "You reached <strong>Autumn</strong>: five new yards from the Pumpkin Patch to the First Frost. Beat the Gourd Golem at wave 110 for the blueprint that opens Tier III.",
    button: "Start Autumn",
  },
  150: {
    name: "Autumn",
    boss: "The Frost Widow",
    next: "You reached <strong>Winter</strong>: five new yards from the Snow Drift to the Hive Core, and a Winter Lodge and Drone Controller in Seed Shed. Beat the Yeti Weevil at wave 160 for the blueprint that opens Tier IV.",
    button: "Start Winter",
  },
  200: {
    name: "Winter",
    title: "The swarm season is over",
    boss: "The Hive Mother",
    next: "Every season is cleared and Dot's yard is safe. Every season's Rematch, The Long Night and the weekly boss stay open for as long as you want to hold the line.",
  },
};

// Where the HUD choice lived before it moved into the save (v14).
const OLD_HUD_PREF_KEY = "swarm-season-hud";
const HUD_BUTTONS = "[data-helper], [data-gun], [data-live], [data-pause], [data-hud-toggle], [data-settings], [data-replay-skip]";

type Notice = "confirm-reset" | "unreadable" | "confirm-replace" | "other-tab" | "confirm-sell" | "age";

const load = loadSave();
const saved = load.status === "ok" ? load.state : null;
const loadProblem = load.status === "unreadable" ? load : null;
let notice: Notice | null = loadProblem ? "unreadable" : null;
/** The player's age group, where ads can run (the apps and the dev Store demo); asked once before play. */
let ageGroup: AgeGroup | null = ageGateApplies() ? storedAgeGroup() : null;
/** A load notice waiting behind the age question. */
let noticeAfterAge: Notice | null = null;
/** The age question was reopened from the Store to correct the answer. */
let ageChanging = false;
if (ageGateApplies() && !ageGroup) {
  noticeAfterAge = notice;
  notice = "age";
  void restoreAgeGroup().then((group) => {
    if (group && notice === "age" && !ageChanging) answerAge(group, false);
  });
}
let lastWrite: WriteResult = "saved";
let state = saved ?? newGame();
ensureDaily(state);
if (saved) phaseAfterLoad(state);
else touchActivity(state);
/** In-memory recording of the wave in progress or the one just finished. Never saved. */
let levelReplay: LevelReplay | null = null;
let replayHelpers: ReplayHelper[] = [];
let replaySlots: LiveSlotKey[] = [];
/** Settled result held aside while a replay plays, so Skip restores progress unchanged. */
let replayHold: GameState | null = null;
let replaying = false;
let replayIndex = 0;
/** Session-only view filter; every new session starts with the whole Shed visible. */
let shedPurchasableOnly = false;
let renderedShed = "";
let shedRefreshTimer = 0;
let paused = false;
/** Native version/build from App.getInfo(); null on the web or until the plugin answers. */
let nativeAppInfo: NativeAppInfo | null = null;
/** The wave a Bug Bomb cleared, before its drops finish and the rewards settle. */
let bombCleared: GameState | null = null;
/** A settled wave whose yard stays on screen until the explosion ends. Rewards are already saved. */
let bombEnding: GameState | null = null;

function showingBombClear(): boolean {
  return bombEnding === state && (state.phase === "result" || state.phase === "won");
}

/** The yard and its HUD are still the active view, including a finishing bomb explosion. */
function inWaveView(): boolean {
  return state.phase === "play" || showingBombClear();
}

function watchingReplay(): boolean {
  return replaying && replayHold !== null;
}

function canWatchReplay(): boolean {
  return Boolean(levelReplay?.complete && levelReplay.frames.length > 0 && !watchingReplay());
}

function noteWaveStarted(): void {
  if (state.phase !== "play" || watchingReplay()) return;
  levelReplay = beginLevelReplay(state);
  replayHelpers = [];
  replaySlots = [];
}

function startWatchingReplay(): void {
  if (!canWatchReplay() || !levelReplay) return;
  replayHold = state;
  state = playbackState(levelReplay);
  state.settings = replayHold.settings;
  state.hudOpen = replayHold.hudOpen;
  replaying = true;
  replayIndex = 0;
  paused = false;
  countdown = 0;
  dragging = false;
  pointerId = null;
  bombCleared = null;
  bombEnding = null;
  hudSig = "";
  renderUi();
}

function stopWatchingReplay(): void {
  if (!replayHold) return;
  const held = replayHold;
  const settings = state.settings;
  const hudOpen = state.hudOpen;
  replayHold = null;
  replaying = false;
  replayIndex = 0;
  paused = false;
  countdown = 0;
  dragging = false;
  pointerId = null;
  bombCleared = null;
  bombEnding = null;
  state = held;
  state.settings = settings;
  state.hudOpen = hudOpen;
  hudSig = "";
  persist();
  renderUi();
}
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
const shopHost = {
  state: () => (watchingReplay() && replayHold ? replayHold : state),
  changed: () => {
    const result = persist();
    // While an interstitial is pending, the screen stays as runAction left it (buttons off).
    if (state.phase === "shed" && !notice && !settingsOpen && !shop.adBeforeWave) renderUi();
    return result;
  },
  saveStatus: (): WriteResult => (savesBlocked() ? "blocked" : lastWrite),
  redraw: () => {
    if (state.phase === "shed" && !notice && !settingsOpen && !shop.adBeforeWave) renderUi();
  },
  notify: (text: string) => {
    toast = text;
    toastLife = 3;
  },
};
// Disabled until the platform check finishes; stays disabled on the web.
let shop = new Monetization(shopHost, null, null);
/** The signed-in player, for linking store purchases; undefined until accounts have loaded. */
let purchasesUser: string | null | undefined;
void createMonetization(shopHost).then((ready) => {
  shop = ready;
  if (!shop.enabled) return;
  if (ageGroup) shop.setAudience(ageGroup);
  if (purchasesUser !== undefined) void shop.setUser(purchasesUser);
  void shop.start();
  if (state.phase === "shed" && !settingsOpen) renderUi();
});
// Optional sign-in and cloud saves; hidden where the host has no account-config.json.
const accounts = new Accounts({
  savesBlocked,
  inWave: inWaveView,
  pause: pauseGame,
  setPurchasesUser: (userId) => {
    purchasesUser = userId;
    void shop.setUser(userId);
  },
  changed: () => {
    if (!notice && !shop.adBeforeWave && (state.phase === "shed" || state.phase === "result" || state.phase === "resume")) renderUi();
  },
  childPlayer: () => storedAgeGroup() === "under13",
});
const accountView = new AccountView(accounts, () => renderUi());
void accounts.init();
/** Buttons that can start the next wave; an interstitial may play before them. */
const WAVE_STARTS = new Set(["next", "retry", "back"]);
/** Mode switches that start a wave; an interstitial due from the mode just played may play first. */
function startsModeWave(act: string): boolean {
  return (
    act === "campaign" ||
    act.startsWith("campaign:") ||
    act === "rematch" ||
    act.startsWith("rematch:") ||
    act === "weekly" ||
    act === "long-night"
  );
}
const arrangeUi: ArrangeUi = { selected: null, drag: null, hover: null };
/** Settings is a view over the current screen, not a saved phase, so a reload never lands in it. */
let settingsOpen = false;
let settingsTab: SettingsTab = "profile";
const reducedMotionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
const moreContrastMedia = window.matchMedia("(prefers-contrast: more)");
let motionReduced = false;
let highContrast = false;
let textScale = 1;
/** A press on the yard in Arrange yard: where it started and the copy under it, if any. */
let arrangePress: { id: number; x: number; y: number; key: string | null; moved: boolean } | null = null;
/** What the open sell confirm would sell. */
let pendingSell: { item: string; copy: number | undefined } | null = null;
try {
  localStorage.removeItem(OLD_HUD_PREF_KEY);
} catch {
  // Storage unavailable; nothing to tidy.
}

// The stylesheet sizes the phone button stacks from these.
document.documentElement.style.setProperty("--side-clear", String(SIDE_CLEAR));
document.documentElement.style.setProperty("--fence-bottom", String(FENCE_Y + FENCE_ART.below));
applySettings();
reducedMotionMedia.addEventListener("change", () => applySettings());
moreContrastMedia.addEventListener("change", () => applySettings());
// Browsers start audio only from a gesture; the first tap or key anywhere unlocks it.
window.addEventListener("pointerdown", () => unlockAudio(), true);
window.addEventListener("keydown", () => unlockAudio(), true);
resize();
if (!saved && state.phase === "play") noteWaveStarted();
window.addEventListener("resize", resize);
new ResizeObserver(() => resize()).observe(canvas);
canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onPointerMove);
canvas.addEventListener("pointerup", onPointerUp);
canvas.addEventListener("pointercancel", onPointerUp);
window.addEventListener("keydown", (event) => {
  if (notice === "confirm-sell" && event.key === "Escape") {
    event.preventDefault();
    onAction("sell-cancel");
    return;
  }
  if (notice) return;
  if (settingsOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSettings();
    }
    return;
  }
  if (event.key === "Escape" && watchingReplay()) {
    event.preventDefault();
    stopWatchingReplay();
    return;
  }
  if (event.code === "Space") {
    if ((event.target as HTMLElement | null)?.id === "shed-purchasable") return;
    event.preventDefault();
    if (!event.repeat) togglePause();
  }
  // A held key auto-repeats; one press should spend one helper.
  if (event.repeat) return;
  if (event.key === "b" || event.key === "B") useHelper("bomb");
  if (event.key === "p" || event.key === "P") useHelper("kit");
  if (event.key === "o" || event.key === "O") useHelper("decoy");
  if ((event.key === "i" || event.key === "I") && inWaveView()) toggleHud();
  const gunIndex = event.key === "0" ? 9 : event.key === "-" ? 10 : Number(event.key) - 1;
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
  if (!target?.closest(HUD_BUTTONS)) return;
  event.preventDefault();
  event.stopPropagation();
  // detail 0 is keyboard activation; pointer presses were handled on pointerdown.
  if (event.detail === 0) onHudPress(target);
});
document.addEventListener("visibilitychange", () => {
  setAudioHidden(document.hidden);
  if (!document.hidden) {
    shop.retryStore();
    accounts.resume();
    return;
  }
  pauseGame();
  persist();
  accounts.flush();
});
window.addEventListener("pagehide", () => {
  pauseGame();
  persist();
  accounts.flush();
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

onBackButton(onBack);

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
      // Resuming a finished wave must keep its settled result.
      if (!showingBombClear()) state.phase = "play";
      renderUi();
    }
  } else if (!paused && state.phase === "play") {
    // Game speed paces real time only; every simulation step stays the same size.
    acc += dt * state.settings.gameplay.gameSpeed;
    const before = { kills: state.kills, shots: state.shots.length, house: state.houseHp };
    while (acc >= STEP) {
      if (watchingReplay() && levelReplay) {
        const recorded = levelReplay.frames[replayIndex];
        if (!recorded) break;
        applyReplayFrame(state, recorded, levelReplay);
        replayIndex += 1;
      } else {
        if (levelReplay && !levelReplay.complete) {
          recordReplayFrame(levelReplay, state, gunShouldFire(), replayHelpers, replaySlots);
          replayHelpers = [];
          replaySlots = [];
        }
        tick(state, STEP, gunShouldFire());
      }
      acc -= STEP;
      // A spore patch can bring new bugs into a yard the bomb had emptied.
      if (bombCleared && state.bugs.some((bug) => bug.alive)) bombCleared = null;
    }
    waveCues(before);
    if (watchingReplay() && (state.phase !== "play" || (levelReplay && replayIndex >= levelReplay.frames.length))) {
      stopWatchingReplay();
    } else if (state.phase !== "play") {
      const waveNum = state.mode === "longNight" ? state.longNightWave : state.wave;
      const lost = state.houseHp <= 0 && waveNum > 3;
      const held = !waveLost(state);
      playSfx(held ? "win" : "lose");
      buzz(held ? "success" : "error", vibrationOn());
      if (
        bombCleared === state &&
        !lost &&
        (state.phase === "result" || state.phase === "won") &&
        holdForBlast()
      ) {
        bombEnding = state;
        dragging = false;
        pointerId = null;
      }
      bombCleared = null;
      if (levelReplay) finishLevelReplay(levelReplay);
      if (state.phase === "result" || state.phase === "won") shop.waveFinished();
      persist();
      renderUi();
    }
  }
  // The blast freezes with the yard while paused, counting down, or behind a notice.
  if (!notice && !paused && countdown <= 0) stepBlasts(dt);
  if (bombEnding && !showingBombClear()) bombEnding = null;
  if (bombEnding && !notice && !paused && countdown <= 0 && !holdForBlast()) {
    bombEnding = null;
    renderUi();
  }
  shedRefreshTimer += dt;
  if (shedRefreshTimer >= 0.25) {
    shedRefreshTimer = 0;
    if (shedPurchasableOnly && !notice && !settingsOpen && state.phase === "shed" && !shop.adBeforeWave && shedHtml() !== renderedShed) {
      const scroll = overlay.querySelector<HTMLElement>(".panel.shed .shop")?.scrollTop ?? 0;
      const filterFocused = document.activeElement?.id === "shed-purchasable";
      renderUi();
      const list = overlay.querySelector<HTMLElement>(".panel.shed .shop");
      if (list) list.scrollTop = scroll;
      if (filterFocused) overlay.querySelector<HTMLInputElement>("#shed-purchasable")?.focus({ preventScroll: true });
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

/** House damage since the last hit sound, so slow chewing still thumps now and then. */
let houseLoss = 0;

/** Sounds and haptics for what changed during this frame's steps. */
function waveCues(before: { kills: number; shots: number; house: number }): void {
  if (state.shots.length > before.shots) playSfx("shot");
  if (state.kills > before.kills) playSfx("kill");
  houseLoss += Math.max(0, before.house - state.houseHp);
  if (houseLoss >= 2) {
    houseLoss = 0;
    playSfx("hurt");
    buzz("light", vibrationOn());
  }
}

function vibrationOn(): boolean {
  return state.settings.audio.vibration;
}

function persist(): WriteResult {
  const savedState = watchingReplay() && replayHold ? replayHold : state;
  if (watchingReplay() && replayHold) {
    replayHold.settings = state.settings;
    replayHold.hudOpen = state.hudOpen;
  }
  // Keep the overnight window intact until Collect is pressed.
  if (!(savedState.phase === "catch" && savedState.pendingCatch > 0)) {
    touchActivity(savedState);
  }
  const result = writeSave(saveInPhoneLane(savedState));
  if (result === "failed" && lastWrite !== "failed") {
    toast = "Save failed";
    toastLife = 2.5;
  }
  const changed = result !== lastWrite;
  lastWrite = result;
  if (result === "saved") accounts.noteSaved();
  const recovered = shop.noteSave(result);
  if ((changed || recovered) && state.phase === "shed") renderUi();
  return result;
}

function onPointerDown(event: PointerEvent): void {
  if (notice) return;
  if (state.phase === "arrange") {
    arrangeDown(event);
    return;
  }
  if (state.phase === "resume") {
    beginResume();
    return;
  }
  if (state.phase !== "play" || paused || watchingReplay()) return;
  const point = toWorld(event);
  if (event.pointerType === "mouse") {
    setTouchPlay(false);
    state.aimX = clamp(point.x, laneLeftX() + 16, laneRightX() - 16);
    state.aimY = clamp(point.y, 16, H - 80);
    return;
  }
  setTouchPlay(true);
  pointerId = event.pointerId;
  dragging = true;
  lastPointer = point;
  canvas.setPointerCapture(event.pointerId);
}

function onPointerMove(event: PointerEvent): void {
  if (state.phase === "arrange") {
    arrangeMove(event);
    return;
  }
  if (state.phase !== "play" || paused || watchingReplay()) return;
  const point = toWorld(event);
  if (event.pointerType === "mouse") {
    if (touchPlay && event.movementX === 0 && event.movementY === 0) return;
    setTouchPlay(false);
    state.aimX = clamp(point.x, laneLeftX() + 16, laneRightX() - 16);
    state.aimY = clamp(point.y, 16, H - 80);
    return;
  }
  if (!dragging || event.pointerId !== pointerId) return;
  state.aimX = clamp(state.aimX + (point.x - lastPointer.x) * 1.4, laneLeftX() + 16, laneRightX() - 16);
  state.aimY = clamp(state.aimY + (point.y - lastPointer.y) * 1.4, 16, H - 80);
  lastPointer = point;
}

function onPointerUp(event: PointerEvent): void {
  if (state.phase === "arrange") {
    arrangeUp(event);
    return;
  }
  if (event.pointerId === pointerId) {
    dragging = false;
    pointerId = null;
  }
}

function gunShouldFire(): boolean {
  if (watchingReplay()) return false;
  if (touchPlay) return dragging;
  return true;
}

function touchUi(): boolean {
  return touchPlay;
}

/** Same breakpoint as the wide-desktop block in style.css. */
const WIDE_HUD_QUERY = "(min-width: 960px) and (min-height: 540px) and (min-aspect-ratio: 6/5)";
const wideHudMedia = window.matchMedia(WIDE_HUD_QUERY);

function wideHud(): boolean {
  return wideHudMedia.matches;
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
  if (!inWaveView() || paused) return;
  paused = true;
  countdown = 0;
  dragging = false;
  pointerId = null;
  updateHud();
}

function resumeGame(): void {
  if (!inWaveView() || !paused) return;
  paused = false;
  countdown = 3;
  updateHud();
}

function togglePause(): void {
  if (paused) resumeGame();
  else pauseGame();
}

/** Android Back: a running wave pauses first, sub-screens go back, and only then the app leaves. */
function onBack(): void {
  if (notice === "confirm-reset") return onAction("notice-close");
  if (notice === "confirm-sell") return onAction("sell-cancel");
  if (notice === "confirm-replace") return onAction("notice-unreadable");
  if (notice === "age" && ageChanging) return onAction("age-cancel");
  if (notice) return leaveApp();
  if (settingsOpen) return closeSettings();
  // A purchase sheet or ad is open natively (it handles its own Back); the game waits for its result.
  if (shop.adBeforeWave || shop.busy) return;
  if (watchingReplay()) {
    stopWatchingReplay();
    return;
  }
  if (inWaveView() && !paused) {
    pauseGame();
    toast = "Paused. Back again to leave";
    toastLife = 2.5;
    return;
  }
  if (state.phase === "arrange") return onAction("arrange-done");
  if (state.phase === "guide" && state.guideFocus) return onAction("guide-back");
  if (state.phase === "guide" || state.phase === "daily" || state.phase === "seasons") return onAction("meta-back");
  if (state.phase === "shed" && state.shedTab === "store") return onAction("tab:offense");
  persist();
  leaveApp();
}

function onHudPress(target: HTMLElement | null): boolean {
  const button = target?.closest<HTMLElement>(HUD_BUTTONS);
  if (!button) return false;
  if (notice) return true;
  if (button.hasAttribute("data-replay-skip")) {
    stopWatchingReplay();
    return true;
  }
  if (button.hasAttribute("data-pause")) {
    togglePause();
    return true;
  }
  if (button.hasAttribute("data-hud-toggle")) {
    toggleHud();
    return true;
  }
  if (button.hasAttribute("data-settings")) {
    openSettings();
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

function toggleHud(): void {
  state.hudOpen = !state.hudOpen;
  persist();
  updateHud();
}

function ownedGunDetail(id: GunId, key: number | string): string {
  const level = `Level ${gunLevelOf(state, id)}`;
  if (!touchUi()) return `${level} · press ${key}`;
  return `${level} · tap ${GUN_SHORT[id]} in a wave`;
}

function helperDetail(count: number, key: string, tapName: string): string {
  if (!touchUi()) return `Owned ${count} · press ${key} in a wave`;
  return `Owned ${count} · tap ${tapName} in a wave`;
}

function useHelper(kind: "bomb" | "kit" | "decoy"): void {
  if (state.phase !== "play" || paused || countdown > 0 || watchingReplay()) return;
  let used = false;
  if (kind === "bomb") {
    const gunOnly = ironbacksGunOnly(state);
    const before = state.bugs.filter((bug) => bug.alive).map((bug) => ({ ...bug, gunOnly: Boolean(bug.ironback) && gunOnly }));
    const spent = state.bugBombs;
    toast = useBugBomb(state);
    used = state.bugBombs < spent;
    if (used) {
      playSfx("bomb");
      buzz("heavy", vibrationOn());
      bombBlast(before, state.bugs);
      if (bombClearedWave(state, before)) bombCleared = state;
    }
  } else if (kind === "kit") {
    const spent = state.patchKits;
    toast = usePatchKit(state);
    used = state.patchKits < spent;
  } else {
    const spent = state.picnicDecoys;
    toast = usePicnicDecoy(state);
    used = state.picnicDecoys < spent;
  }
  if (used) replayHelpers.push(kind);
  toastLife = 1.4;
  persist();
  drawHud();
}

function beginResume(): void {
  state.phase = "play";
  state.uiReturn = "shed";
  countdown = 3;
  paused = false;
  renderUi();
}

/** Phone keeps the 390-wide yard. A wide desktop canvas adds woods on both sides and a broader lane. */
function yardView(): { viewW: number; margin: number } {
  const rect = canvas.getBoundingClientRect();
  if (rect.height < 2) {
    syncYard(W, false);
    return { viewW: W, margin: 0 };
  }
  const aspect = rect.width / rect.height;
  if (Math.abs(aspect - W / H) < 0.03) {
    syncYard(W, false);
    return { viewW: W, margin: 0 };
  }
  const viewW = aspect * H;
  syncYard(viewW, true);
  return { viewW, margin: 0 };
}

function syncYard(viewW: number, wide: boolean): void {
  const change = configureYard(viewW, wide);
  if (!change.changed) return;
  remapYard(state, change.fromLeft, change.fromW);
  if (replayHold) remapYard(replayHold, change.fromLeft, change.fromW);
  remapBlasts((x) => remapLaneX(x, change.fromLeft, change.fromW));
}

function toWorld(event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  const { viewW } = yardView();
  return {
    x: ((event.clientX - rect.left) / rect.width) * viewW,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const { viewW } = yardView();
  canvas.width = Math.max(1, Math.round(viewW * dpr));
  canvas.height = Math.max(1, Math.round(H * dpr));
  ctx.setTransform(canvas.width / viewW, 0, 0, canvas.height / H, 0, 0);
}

function draw(): void {
  setBugMotionClock(state.time);
  const { viewW } = yardView();
  ctx.clearRect(0, 0, viewW, H);
  const shake = blastShake();
  ctx.save();
  if (shake.zoom !== 1) {
    // A slight zoom keeps the shaken yard covering the canvas edges.
    ctx.translate(viewW / 2 + shake.x, H / 2 + shake.y);
    ctx.scale(shake.zoom, shake.zoom);
    ctx.translate(-viewW / 2, -H / 2);
  }
  drawYard();
  drawHouse();
  const arranging = state.phase === "arrange";
  if (arranging) {
    drawYardDecals(ctx, state, true);
    drawFences();
    if (isWideYard()) {
      drawSideWoods(viewW);
      drawBanner(viewW);
    }
    for (const piece of yardPieces(ctx, state, bar, true)) piece.draw();
    drawRoofMounts(ctx, state);
    drawHouseGun(ctx, state);
    drawArrange(ctx, state, arrangeUi);
    ctx.restore();
    drawToast();
    return;
  }
  for (const bridge of state.bridges) if (bridge.hp > 0) drawBridge(bridge.x, bridge.hp);
  drawYardDecals(ctx, state);
  drawBlastGround(ctx);
  for (const trail of state.slimeTrails) drawSlime(trail.x, trail.y, trail.life);
  for (const patch of state.sporePatches) drawSpore(patch.x, patch.y, patch.life);
  for (const mark of state.rumbleMarks) drawRumbleMark(mark.x, mark.y, mark.warn);
  if (state.searchlightsOwned) drawSearchlights(ctx, state);
  // Walls go down before the helpers so a tall fence never hides one.
  drawFences();
  if (isWideYard()) {
    drawSideWoods(viewW);
    drawBanner(viewW);
  }
  for (const piece of yardPieces(ctx, state, bar)) piece.draw();
  drawRoofMounts(ctx, state);
  drawHouseGun(ctx, state);
  // Bugs and shots go on top of the dark: a bug that can be seen is drawn in full.
  drawNight(ctx, state, viewW);
  for (const cloud of state.clouds) drawCloud(cloud.x, cloud.y, cloud.life);
  for (const drop of state.drops) drawDrop(drop.x, drop.y, drop.element, drop.age);
  const see = sight(state);
  for (const bug of state.bugs) {
    if (!bug.alive || (see && !see(bug))) continue;
    if (highContrast) drawContrastRing(bug);
    drawBug(bug);
  }
  drawFenceChips(ctx, state.fenceChips);
  drawShots(ctx, state.shots, state.time, state.houseTier);
  for (const flash of state.zapFlashes) drawZapFlash(flash);
  drawBlastAir(ctx);
  ctx.save();
  ctx.globalAlpha = gunShouldFire() ? 1 : 0.38;
  ctx.strokeStyle = "#f4efe2";
  ctx.lineWidth = 1.5 * pieceScale();
  ctx.beginPath();
  ctx.arc(state.aimX, state.aimY, 10 * pieceScale(), 0, Math.PI * 2);
  ctx.moveTo(state.aimX - 14 * pieceScale(), state.aimY);
  ctx.lineTo(state.aimX + 14 * pieceScale(), state.aimY);
  ctx.moveTo(state.aimX, state.aimY - 14 * pieceScale());
  ctx.lineTo(state.aimX, state.aimY + 14 * pieceScale());
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  drawBlastFlash(ctx, viewW, H);

  drawToast();

  const swarm = swarmCue(state);
  if (swarm > 0) drawSwarmBanner(swarm);
  const night = nightCue(state);
  if (night > 0) drawNightBanner(ctx, state, night);

  if (paused && inWaveView()) {
    ctx.fillStyle = "#1a221488";
    ctx.fillRect(0, 0, viewW, H);
    ctx.fillStyle = "#f6f0e4";
    ctx.font = "600 28px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.fillText("Paused", laneCenterX(), 380);
    ctx.font = `600 ${Math.round(14 * textScale)}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(touchUi() ? "Tap ▶ to resume" : "Press Space to resume", laneCenterX(), 408 + 8 * (textScale - 1));
    ctx.textAlign = "start";
  }
  if (countdown > 0) {
    ctx.fillStyle = "#1a221488";
    ctx.fillRect(0, 0, viewW, H);
    ctx.fillStyle = "#f6f0e4";
    ctx.font = "700 42px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    ctx.fillText(String(Math.ceil(countdown)), laneCenterX(), 390);
    ctx.textAlign = "start";
  }
  if (watchingReplay() && !paused) {
    ctx.fillStyle = "#f6f0e4";
    ctx.font = `600 ${Math.round(16 * textScale)}px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = "center";
    ctx.fillText("Replay", laneCenterX(), 56);
    ctx.textAlign = "start";
  }
}

/** The Arrange yard panel covers the top of the phone yard, so its toasts sit lower. */
function drawToast(): void {
  if (toastLife > 0 && toast) {
    const top = state.phase === "arrange" && !isWideYard() ? 214 : 120;
    const size = Math.round(15 * textScale);
    const height = Math.round(36 * textScale);
    ctx.font = `600 ${size}px Georgia, 'Times New Roman', serif`;
    const width = Math.min(yardViewW() - 8, Math.max(210, ctx.measureText(toast).width + 36));
    const parchment = getPaintKit().parchment;
    ctx.save();
    ctx.globalAlpha = highContrast ? 1 : 0.92;
    const toastX = laneCenterX() - width / 2;
    if (highContrast) {
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(toastX, top, width, height);
    } else ctx.drawImage(parchment, toastX, top, width, height);
    ctx.strokeStyle = highContrast ? "#000000" : "#5a4834";
    ctx.lineWidth = highContrast ? 3 : 2;
    ctx.strokeRect(toastX + 0.5, top + 0.5, width - 1, height - 1);
    ctx.restore();
    ctx.fillStyle = highContrast ? "#000000" : "#2a2112";
    ctx.fillText(toast, toastX + 18, top + height / 2 + size * 0.35, width - 24);
  }
}

/** The closing-rush warning: a red band across the yard, pulsing while it shows. */
function drawSwarmBanner(strength: number): void {
  const cx = laneCenterX();
  const pulse = motionReduced ? 1 : 1 + 0.06 * Math.sin(state.time * 14);
  ctx.save();
  ctx.globalAlpha = strength * 0.9;
  ctx.fillStyle = "#5a1410";
  ctx.fillRect(cx - 150, 214, 300, 56);
  ctx.strokeStyle = "#f2c94c";
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 148.5, 215.5, 297, 53);
  ctx.globalAlpha = strength;
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff4d6";
  ctx.font = `800 ${Math.round(34 * pulse)}px Georgia, 'Times New Roman', serif`;
  ctx.fillText("SWARM!", cx, 254);
  ctx.restore();
}

function chapterLabel(): string {
  const wave = state.mode === "longNight" ? state.longNightWave : state.wave;
  return chapterTitle(wave, state.mode);
}

function artWave(): number {
  const wave = state.mode === "longNight" ? state.longNightWave : state.wave;
  return chapterWave(wave, state.mode);
}

function drawBanner(viewW: number): void {
  const wood = getPaintKit().wood;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.drawImage(wood, 0, 0, viewW, 34);
  ctx.restore();
  ctx.fillStyle = "#5a403088";
  ctx.fillRect(0, 0, viewW, 34);
  ctx.fillStyle = "#8a7350";
  ctx.fillRect(0, 30, viewW, 8);
  ctx.fillStyle = "#f4efe2";
  ctx.font = `600 ${isWideYard() ? 16 : 12}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(chapterLabel(), 12, 20);
}

function drawYard(): void {
  const viewW = yardViewW();
  const tex = yardTextureForWave(artWave());
  for (let x = 0; x < viewW; x += W) ctx.drawImage(tex, x, 0, W, H);
  if (!isWideYard()) drawPaintedYardExtras(ctx, artWave());
  else drawWideYardExtras();
  drawBetaLawnMark(ctx, laneCenterX(), pieceScale());

  drawBanner(viewW);

  // Worn dirt path toward the house (muted — must not read as a beam)
  const cx = laneCenterX();
  const spread = isWideYard() ? 1.35 : 1;
  ctx.fillStyle = "#8a735533";
  ctx.beginPath();
  ctx.moveTo(cx - 23 * spread, 360);
  ctx.quadraticCurveTo(cx, 500, cx - 20 * spread, 650);
  ctx.lineTo(cx + 20 * spread, 650);
  ctx.quadraticCurveTo(cx + 5 * spread, 500, cx + 23 * spread, 360);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? "#a0906033" : "#6a584033";
    ctx.beginPath();
    ctx.arc(cx - 27 * spread + (i * 37) % (54 * spread), 400 + i * 18, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Trees, bushes and rocks around the wide lane read this much larger than phone size. */
const WOODS_SCALE = 1.15;

/** Far-edge trees on the wide lane, tiled at phone size so later waves are not stretched. */
function drawWideYardExtras(): void {
  const wave = artWave();
  if (wave > 20) {
    const left = laneLeftX();
    const right = laneRightX();
    for (let x = left; x < right - 1; x += W) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, 0, Math.min(W, right - x), 130);
      ctx.clip();
      ctx.translate(x, 0);
      drawPaintedYardExtras(ctx, wave);
      ctx.restore();
    }
    return;
  }
  const left = laneLeftX() + 16;
  const right = laneRightX() - 16;
  const count = Math.max(6, Math.round((right - left) / (64 * WOODS_SCALE)));
  for (let i = 0; i < count; i++) {
    const x = left + ((i + 0.5) / count) * (right - left);
    const canopy = ctx.createRadialGradient(x, 58, 4, x, 58, 28 * WOODS_SCALE);
    canopy.addColorStop(0, "#6a8a48cc");
    canopy.addColorStop(1, "#3a502888");
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.ellipse(x, 58 + (i % 2) * 6, 26 * WOODS_SCALE, 18 * WOODS_SCALE, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Trees, bushes, rocks and a worn edge so the wide yard reads as a fenced lawn, not empty grass. */
function drawSideWoods(viewW: number): void {
  drawWoodStrip(0, laneLeftX(), 1);
  drawWoodStrip(laneRightX(), viewW, -1);
}

function drawWoodStrip(x0: number, x1: number, inward: number): void {
  const width = x1 - x0;
  if (width < 24) return;
  // Dirt lip along the lane so the walking ground has an edge.
  const edge = inward > 0 ? x1 : x0;
  ctx.fillStyle = "#6a584044";
  ctx.fillRect(inward > 0 ? edge - 10 : edge, 36, 10, H - 36);

  const trees = Math.max(4, Math.round(H / 118));
  for (let i = 0; i < trees; i++) {
    const along = 70 + i * ((H - 120) / Math.max(1, trees - 1));
    const wobble = ((i * 47) % 17) - 8;
    const kind = i % 4;
    const scale = (0.82 + ((i * 7) % 5) * 0.06) * WOODS_SCALE;
    // Keep each canopy inside the strip so it never reaches over the lane.
    const reach = Math.min(width / 2, (kind === 2 ? 28 : 34) * scale * (kind === 1 ? 0.72 : 1));
    const x = Math.max(x0 + reach, Math.min(x1 - reach, x0 + width * (0.42 + ((i * 13) % 5) * 0.06) + wobble * 0.3));
    drawYardTree(x, along, kind, scale);
  }
  for (let i = 0; i < trees + 2; i++) {
    const y = 110 + i * 78;
    const x = x0 + width * (i % 2 ? 0.72 : 0.28);
    drawBush(x, y, (16 + (i % 3) * 4) * WOODS_SCALE);
    if (i % 3 === 0) drawRock(x + inward * -10, y + 22, (9 + (i % 3) * 2) * WOODS_SCALE);
  }
}

function drawYardTree(x: number, ground: number, kind: number, scale: number): void {
  const trunkH = (kind === 1 ? 54 : 42) * scale;
  const canopyR = (kind === 2 ? 28 : 34) * scale;
  ctx.fillStyle = "#1a241488";
  ctx.beginPath();
  ctx.ellipse(x + 10, ground + 4, canopyR * 0.85, 8 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = kind === 1 ? "#6a4a30" : "#5a3c28";
  ctx.fillRect(x - 3.5 * scale, ground - trunkH, 7 * scale, trunkH);
  const top = ground - trunkH - canopyR * 0.15;
  const colors = kind === 3 ? ["#7a9a4a", "#4e6e32", "#314820"] : kind === 2 ? ["#8aaa52", "#5a7a34", "#3a5424"] : ["#6e9444", "#4a7030", "#2c4820"];
  const canopy = ctx.createRadialGradient(x - 6, top - 4, 4, x, top, canopyR);
  canopy.addColorStop(0, colors[0]);
  canopy.addColorStop(0.55, colors[1]);
  canopy.addColorStop(1, colors[2]);
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(x, top, canopyR * (kind === 1 ? 0.72 : 1), canopyR * (kind === 1 ? 1.15 : 0.78), 0, 0, Math.PI * 2);
  ctx.fill();
  if (kind !== 1) {
    ctx.beginPath();
    ctx.ellipse(x - canopyR * 0.35, top + 6, canopyR * 0.55, canopyR * 0.42, 0, 0, Math.PI * 2);
    ctx.ellipse(x + canopyR * 0.38, top + 4, canopyR * 0.5, canopyR * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBush(x: number, y: number, r: number): void {
  ctx.fillStyle = "#1c281466";
  ctx.beginPath();
  ctx.ellipse(x + 4, y + r * 0.35, r * 0.9, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3f6230";
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.62, 0, 0, Math.PI * 2);
  ctx.ellipse(x - r * 0.4, y + 2, r * 0.55, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#6a8a40aa";
  ctx.beginPath();
  ctx.ellipse(x - 2, y - 3, r * 0.4, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(x: number, y: number, r: number): void {
  ctx.fillStyle = "#1a181066";
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 3, r * 1.1, r * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8a8478";
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.62, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c8c2b4";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.25, y - r * 0.15, r * 0.35, r * 0.18, -0.3, 0, Math.PI * 2);
  ctx.fill();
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

function drawFences(): void {
  const rows: [FenceRowId, number][] = [["fence3", FENCE3_Y], ["fence2", FENCE2_Y], ["fence", FENCE_Y]];
  const pips: (() => void)[] = [];
  rows.forEach(([row, y], index) => {
    if (!state[`${row}Owned`]) return;
    const hp = state[`${row}Hp`];
    const max = state[`${row}Max`];
    const stages = fenceStages(hp, max, state.fenceWear[row]);
    const extras = row === "fence" ? { spikes: fenceSpikes(state), tallNet: fenceSpiked(state), deepFoot: fenceFooted(state) } : null;
    drawFenceRow(ctx, state.fenceMaterial, y, stages, rows.length - 1 - index, extras);
    pips.push(() => drawFenceHealth(ctx, y, hp / Math.max(1, max), stages, row !== "fence"));
  });
  pips.forEach((draw) => draw());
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

function drawCloud(x: number, y: number, life: number): void {
  ctx.globalAlpha = Math.min(0.45, life / 4);
  ctx.fillStyle = "#6a8a3a";
  ctx.beginPath();
  ctx.ellipse(x, y, 52, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** High contrast: a dark ring with a light core around each visible bug reads on every yard, day or night. */
function drawContrastRing(bug: GameState["bugs"][number]): void {
  if (bug.kind === "rumble" && bug.dug) return;
  const r = BUGS[bug.kind].radius * pieceScale() * 1.45 + 3;
  ctx.save();
  if (bug.faded) ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(bug.x, bug.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.75;
  ctx.stroke();
  ctx.restore();
}

function drawBug(bug: GameState["bugs"][number]): void {
  drawPaintedBug(ctx, bug.ironback ? { ...bug, gunOnly: ironbacksGunOnly(state) } : bug, bar);
}

function drawDrop(x: number, y: number, element: ElementId, age: number): void {
  const t = age / 0.7;
  ctx.globalAlpha = 1 - t;
  ctx.fillStyle = ELEMENTS[element].color;
  ctx.beginPath();
  ctx.arc(x, y - t * 40, 6 * pieceScale(), 0, Math.PI * 2);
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
  if (!inWaveView()) {
    hud.innerHTML = "";
    hudSig = "";
    return;
  }
  const live = liveYardActive(state);
  const touch = touchUi();
  // A piece with every copy in the shed has nothing to place or pull.
  const slots = live ? LIVE_SLOT_KEYS.filter((key) => ownedDefense(state, key) && placedSpots(state, key).some(Boolean)) : [];
  // Only what can't change mid-wave goes in the signature; counts and on/off states update in place
  // so buttons under a finger are never replaced during a fight.
  const sig = [gunsByPower(state).join(","), live ? 1 : 0, slots.join(","), touch ? 1 : 0, wideHud() ? 1 : 0, watchingReplay() ? 1 : 0].join("|");
  if (sig !== hudSig) {
    hudSig = sig;
    buildHud(live, touch, slots);
  }
  updateHud();
}

function buildHud(live: boolean, touch: boolean, slots: LiveSlotKey[]): void {
  const rankedGuns = gunsByPower(state);
  const gunStrip = `<div class="gun-switcher" role="toolbar" aria-label="Owned guns, weakest at the bottom" style="--guns:${rankedGuns.length}">${rankedGuns
    .map((gun) => `<button type="button" class="gun-btn" data-gun="${gun}">${GUN_SHORT[gun]}</button>`)
    .join("")}</div>`;
  const slotStrip = live
    ? `<div class="live-strip slots">${slots
        .map((key) => `<button type="button" class="live-chip" data-live="slot:${key}" data-slot="${key}"></button>`)
        .join("")}</div>`
    : "";
  // Wide desktop has a side margin for the helper buttons; mouse play used to show only a count pill.
  const helperHud = touch || wideHud()
    ? `<div class="helper-strip">
        <button type="button" class="helper-btn" data-helper="bomb" hidden></button>
        <button type="button" class="helper-btn" data-helper="kit" hidden></button>
        <button type="button" class="helper-btn" data-helper="decoy" hidden></button>
      </div>`
    : "";
  hud.innerHTML = `<div class="hud-frame">
    <div class="hud-strip">
      <button type="button" class="hud-toggle" data-hud-toggle aria-controls="hud-boxes">
        <span data-hud="summary"></span><span class="hud-chevron" data-hud="chevron" aria-hidden="true"></span>
      </button>
      <button type="button" class="pause-btn" data-pause aria-label="Pause"></button>
      <button type="button" class="settings-btn" data-settings aria-label="Settings" title="Settings"><span aria-hidden="true">⚙\uFE0E</span></button>
    </div>
    <div id="hud-boxes">
      <div class="topbar">
        <div class="pill" data-hud="wave"></div>
        <div class="pill" data-hud="credits"></div>
      </div>
      <div class="bounty"><span data-hud="bounty"></span></div>
      <div class="topbar topbar-secondary">
        <div class="pill" data-hud="pending"></div>
        <div class="pill" data-hud="gun"></div>
        ${touch || wideHud() ? "" : `<div class="pill" data-hud="helpers"></div>`}
      </div>
    </div>
    ${gunStrip}
    ${helperHud}
    ${live ? `<div class="live-yard-hud"><div class="live-tag">Live Yard</div>${slotStrip}</div>` : ""}
    ${watchingReplay() ? `<button type="button" class="replay-skip" data-replay-skip>Skip replay</button>` : ""}
  </div>`;
}

function setText(el: Element | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

function updateHud(): void {
  if (!inWaveView() || !hud.firstElementChild) return;
  const pending = (Object.keys(state.pending) as ElementId[])
    .filter((id) => state.pending[id] > 0)
    .map((id) => `${ELEMENTS[id].name} ${state.pending[id]}`)
    .join(" · ");
  const field = (name: string) => hud.querySelector(`[data-hud="${name}"]`);
  const bugs = livingBugs(state);
  setText(field("summary"), `House ${Math.floor(state.houseHp)} · ${bugs} ${bugs === 1 ? "bug" : "bugs"}`);
  setText(field("chevron"), state.hudOpen ? "▴" : "▾");
  const toggle = hud.querySelector("[data-hud-toggle]");
  toggle?.setAttribute("aria-expanded", String(state.hudOpen));
  const tip = `${state.hudOpen ? "Hide" : "Show"} wave info${touchUi() ? "" : " (I)"}`;
  if (toggle && toggle.getAttribute("title") !== tip) toggle.setAttribute("title", tip);
  const boxes = hud.querySelector<HTMLElement>("#hud-boxes");
  if (boxes) boxes.hidden = !state.hudOpen;
  setText(field("wave"), watchingReplay() ? `Replay · ${modeLabel(state.mode, state.wave)} ${waveCapLabel(state)}` : `${modeLabel(state.mode, state.wave)} ${waveCapLabel(state)}`);
  setText(field("credits"), `${state.credits} Credits`);
  setText(field("pending"), pending || "No drops yet");
  setText(field("gun"), gunName(state, state.gunId));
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
    // U+FE0E keeps iOS from drawing the triangle as a colour emoji.
    setText(pause, paused ? "▶\uFE0E" : "II");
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
  if (state.phase !== "play" || watchingReplay()) return;
  if (!state.ownedGuns.includes(gun)) return;
  if (state.gunId === gun) return;
  state.gunId = gun;
  toast = GUNS[gun].name;
  toastLife = 1;
  persist();
  drawHud();
}

function onLiveAction(act: string): void {
  if (!liveYardActive(state) || state.phase !== "play" || watchingReplay()) return;
  if (act.startsWith("gun:")) {
    switchGun(act.slice(4) as GunId);
    return;
  }
  if (act.startsWith("slot:")) {
    const key = act.slice(5) as LiveSlotKey;
    toast = toggleLiveSlot(state, key);
    replaySlots.push(key);
    toastLife = 1.2;
    persist();
    drawHud();
  }
}

/* ---------- Arrange yard ---------- */

/** A drag starts once the pointer has moved this far, in yard units. */
const DRAG_START = 9;

function arrangeDown(event: PointerEvent): void {
  if (arrangePress) return;
  const point = toWorld(event);
  setTouchPlay(event.pointerType !== "mouse");
  arrangePress = { id: event.pointerId, x: point.x, y: point.y, key: copyAt(state, point.x, point.y, touchUi()), moved: false };
  canvas.setPointerCapture(event.pointerId);
}

function arrangeMove(event: PointerEvent): void {
  const point = toWorld(event);
  const touch = event.pointerType !== "mouse";
  if (!arrangePress || event.pointerId !== arrangePress.id) {
    if (touch) return;
    // Mouse hover: show which spot a click would use, and what can be picked up.
    const hover = arrangeUi.selected ? targetAt(state, arrangeUi.selected, point.x, point.y, false) : null;
    arrangeUi.hover = hover;
    canvas.style.cursor = hover || copyAt(state, point.x, point.y, false) ? "pointer" : "default";
    return;
  }
  const press = arrangePress;
  if (!press.moved && Math.hypot(point.x - press.x, point.y - press.y) < DRAG_START * pieceScale()) return;
  if (!press.key) return;
  if (!press.moved) {
    press.moved = true;
    arrangeUi.selected = press.key;
    renderUi();
  }
  arrangeUi.drag = point;
  arrangeUi.hover = targetAt(state, press.key, point.x, point.y, touch);
  canvas.style.cursor = "grabbing";
}

function arrangeUp(event: PointerEvent): void {
  const press = arrangePress;
  if (!press || event.pointerId !== press.id) return;
  arrangePress = null;
  const point = toWorld(event);
  const touch = event.pointerType !== "mouse";
  if (event.type === "pointercancel") {
    arrangeUi.drag = null;
    arrangeUi.hover = null;
    renderUi();
    return;
  }
  if (press.moved && press.key) {
    const slot = targetAt(state, press.key, point.x, point.y, touch);
    arrangeUi.drag = null;
    arrangeUi.hover = null;
    if (slot) arrangePlace(press.key, slot);
    else arrangeToast("Not a free spot for it");
    renderUi();
    return;
  }
  const target = arrangeUi.selected ? targetAt(state, arrangeUi.selected, point.x, point.y, touch) : null;
  if (target && arrangeUi.selected) arrangePlace(arrangeUi.selected, target);
  else if (press.key) arrangeUi.selected = arrangeUi.selected === press.key ? null : press.key;
  else arrangeUi.selected = null;
  arrangeUi.hover = null;
  renderUi();
}

function arrangePlace(key: string, slot: string): void {
  const kind = placeKind(state, key, slot);
  const wasStored = slotOf(state, key) === null;
  if (!kind || !placeCopy(state, key, slot)) return;
  arrangeToast(kind === "swap" ? "Swapped" : wasStored ? "Put back" : "Moved");
  arrangeUi.selected = null;
  persist();
}

function arrangeToast(text: string): void {
  toast = text;
  toastLife = 1.2;
}

function onArrangeAction(act: string): void {
  if (act === "arrange") {
    arrangeUi.selected = null;
    arrangeUi.drag = null;
    arrangeUi.hover = null;
    state.phase = "arrange";
  } else if (act === "arrange-done") {
    const stored = storedCopies(state).length;
    state.message = stored ? `Yard arranged. ${stored} in the shed.` : "Yard arranged.";
    state.phase = "shed";
    canvas.style.cursor = "";
  } else if (act === "arrange-remove" && arrangeUi.selected) {
    if (storeCopy(state, arrangeUi.selected)) arrangeToast(`${copyName(arrangeUi.selected, state)} stored`);
    arrangeUi.selected = null;
  } else if (act === "arrange-putback" && arrangeUi.selected) {
    const key = arrangeUi.selected;
    if (putBack(state, key)) {
      arrangeToast("Put back");
      arrangeUi.selected = null;
    } else arrangeToast("No free spot: move or remove something");
  } else if (act === "arrange-sell" && arrangeUi.selected) {
    askSell(itemOfCopy(arrangeUi.selected));
    return;
  } else if (act.startsWith("arrange-pick:")) {
    const key = act.slice("arrange-pick:".length);
    arrangeUi.selected = arrangeUi.selected === key ? null : key;
  }
  persist();
  renderUi();
}

function arrangeHtml(): string {
  const sel = arrangeUi.selected;
  const selStored = sel !== null && slotOf(state, sel) === null;
  const tap = touchUi() ? "Tap" : "Click";
  const hint = !sel
    ? `${tap} a defense to pick it up, or drag it to a new spot.`
    : selStored
      ? `${tap} a green spot to put ${copyName(sel, state)} back.`
      : `${tap} a green spot to move ${copyName(sel, state)}, or an amber one to swap.`;
  const stored = storedCopies(state);
  const chips = stored.length
    ? stored
        .map((key) => `<button class="arrange-chip ${key === sel ? "" : "secondary"}" data-act="arrange-pick:${key}">${copyName(key, state)}</button>`)
        .join("")
    : `<span class="muted">Nothing in the shed</span>`;
  return `<div class="panel arrange">
    <div class="arrange-head">
      <h1>Arrange yard</h1>
      <button data-act="arrange-done">Done</button>
    </div>
    <p class="arrange-hint">${hint}</p>
    <div class="row arrange-actions">
      <button class="secondary" data-act="arrange-remove" ${sel && !selStored ? "" : "disabled"}>Remove</button>
      <button class="secondary" data-act="arrange-putback" ${selStored ? "" : "disabled"}>Put back</button>
      ${sellButton(sel)}
    </div>
    <div class="arrange-tray"><strong>In the shed</strong><div class="row">${chips}</div></div>
  </div>`;
}

/** Arrange yard's Sell button for the picked copy; the house's tower never sells. */
function sellButton(sel: string | null): string {
  const target = sel ? itemOfCopy(sel) : null;
  const quote = target ? sellQuote(state, target.item, target.copy) : null;
  const open = quote?.ok || /first/.test(quote?.reason ?? "");
  return `<button class="secondary" data-act="arrange-sell" ${open ? "" : "disabled"}>Sell</button>`;
}

function askSell(target: { item: string; copy: number | undefined }): void {
  pendingSell = target;
  notice = "confirm-sell";
  renderUi();
}

function sellNoticeHtml(): string {
  const quote = pendingSell ? sellQuote(state, pendingSell.item, pendingSell.copy) : null;
  const where = state.phase === "arrange" ? " in-arrange" : "";
  const dialog = `role="dialog" aria-modal="true" aria-labelledby="sell-title"`;
  if (!quote?.ok) {
    return `<div class="panel notice sell-notice${where}" ${dialog}>
      <h1 id="sell-title">Can't sell that yet</h1>
      <p>${quote?.reason ?? "Nothing picked"}</p>
      <div class="panel-actions"><button data-act="sell-cancel" data-focus>Back</button></div>
    </div>`;
  }
  const leaves = quote.placed ? `<p class="muted">It comes out of the yard.</p>` : "";
  const ends = state.undo.length ? `<p class="muted">Selling also ends Undo for your other purchases.</p>` : "";
  const share = Math.round(SELL_SHARE * 100);
  const basis = quote.estimated
    ? `${share}% of ${quote.paid}, its estimated price from before the Shed kept receipts`
    : `${share}% of the ${quote.paid} paid`;
  return `<div class="panel notice sell-notice${where}" ${dialog}>
    <h1 id="sell-title">Sell ${quote.label}?</h1>
    <p>You get back <strong>${quote.refund} Credits</strong>, ${basis}.</p>
    ${leaves}
    ${ends}
    <div class="panel-actions">
      <button class="danger" data-act="sell-confirm" data-arm disabled>Sell for ${quote.refund}</button>
      <button data-act="sell-cancel" data-focus>Keep it</button>
    </div>
  </div>`;
}

function lossText(): string {
  const message = state.message;
  if (message.startsWith("The house fell") || message.startsWith("The Long Night ends") || state.mode === "weekly") return message;
  const loss =
    state.mode === "longNight"
      ? `The Long Night ends on night ${state.longNightWave}. Kept ${state.lastGain} Credits from drops.`
      : `The house fell. Kept ${state.lastGain} Credits from drops; the clear bonus pays only when the house holds.`;
  return message ? `${loss} ${message}${/[.!?]$/.test(message) ? "" : "."}` : loss;
}

function renderUi(): void {
  if (!notice && settingsOpen) {
    renderSettings();
    return;
  }
  if (notice) {
    overlay.innerHTML = noticeHtml(notice);
    if (notice === "age") wireAgeGate(overlay);
  } else if (inWaveView()) {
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
  } else if (shop.adBeforeWave) {
    overlay.innerHTML = `<div class="panel ad-wait">
      <h1>Ad</h1>
      <p>The next wave starts when this ad closes.</p>
      ${import.meta.env.DEV && new URLSearchParams(location.search).has("store-demo") ? `<p class="muted">The browser demo waits in place of a real interstitial. Native apps show the AdMob ad.</p>` : ""}
    </div>`;
  } else if (state.phase === "resume") {
    overlay.innerHTML = `<div class="panel"><h1>Swarm Seasons</h1>${profileHtml("Welcome back, ")}<p>Tap to continue</p><p class="muted">${modeLabel(state.mode, state.wave)} · ${waveCapLabel(state)}. The yard is paused.</p>
      <div class="row meta-row">
        <button class="secondary" data-act="guide">Field Guide</button>
        <button class="secondary" data-act="daily">Daily</button>
        <button class="secondary" data-act="settings">Settings</button>
        ${accountButton()}
      </div>
    </div>`;
    overlay.querySelector(".panel")?.addEventListener("pointerdown", (event) => {
      const target = event.target as HTMLElement;
      if (target.closest("button")) return;
      beginResume();
    });
  } else if (state.phase === "result") {
    const lost = waveLost(state);
    const night = state.mode === "longNight";
    const weekly = state.mode === "weekly";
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
    const weeklyName = BUGS[bossOfWave(state.wave)].name;
    const primary = weekly && !lost ? `<button data-act="leave-weekly">Back to ${modeLabel(state.longNightReturn, state.campaignWave)}</button>` : `<button data-act="${lost ? "retry" : "next"}">${weekly ? "Fight again" : nextLabel}</button>`;
    overlay.innerHTML = `<div class="panel">
      <h1>${weekly ? (lost ? `${weeklyName} held` : `${weeklyName} is down`) : lost ? (night ? "Night broken" : "Hold the house") : night ? `Night ${state.longNightWave} held` : `Wave ${displayWave(state)} done`}</h1>
      <p>${lost ? lossText() : weekly ? state.message : `+${state.lastGain} Credits from this wave.`}</p>
      ${news}
      ${night || weekly ? "" : nightLine(lost ? state.wave : state.wave + 1)}
      <p class="muted">${state.credits} Credits · Guide ${discoveredCount(state)}/${Object.keys(BUGS).length}${night ? ` · Best ${state.longNightBest}` : ""}</p>
      ${weeklyDone() || !hintsOn() ? "" : suggestionHtml(state)}
      <div class="panel-actions">
        <div class="row">
          ${primary}
          ${canWatchReplay() ? `<button class="secondary" data-act="watch-replay">Watch replay</button>` : ""}
          <button class="secondary" data-act="shed">Seed Shed</button>
        </div>
        <div class="row meta-row">
          <button class="secondary" data-act="guide">Field Guide</button>
          <button class="secondary" data-act="daily">Daily</button>
          <button class="secondary" data-act="settings">Settings</button>
          ${night ? `<button class="secondary" data-act="leave-night">Leave Long Night</button>` : ""}
          ${weekly && lost ? `<button class="secondary" data-act="leave-weekly">Leave weekly boss</button>` : ""}
          ${accountButton()}
        </div>
      </div>
    </div>`;
  } else if (state.phase === "won") {
    overlay.innerHTML = wonHtml();
  } else if (state.phase === "shed") {
    renderedShed = shedHtml();
    overlay.innerHTML = renderedShed;
    overlay.querySelector<HTMLInputElement>("#shed-purchasable")?.addEventListener("change", (event) => {
      const checkbox = event.currentTarget as HTMLInputElement;
      if (shop.adBeforeWave) {
        checkbox.checked = shedPurchasableOnly;
        return;
      }
      shedPurchasableOnly = checkbox.checked;
      renderUi();
      overlay.querySelector<HTMLInputElement>("#shed-purchasable")?.focus({ preventScroll: true });
    });
  } else if (state.phase === "arrange") {
    overlay.innerHTML = arrangeHtml();
  } else if (state.phase === "guide") {
    overlay.innerHTML = guideHtml();
    drawGuidePortraits();
  } else if (state.phase === "daily") {
    overlay.innerHTML = dailyHtml();
  } else if (state.phase === "seasons") {
    overlay.innerHTML = seasonsHtml();
  }
  overlay.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => runAction(button.getAttribute("data-act") || ""));
    if (shop.adBeforeWave || blockedByStore(button.getAttribute("data-act") || "")) button.disabled = true;
  });
  // Destructive buttons arm after a beat so a double tap on the button underneath can't hit them.
  overlay.querySelector<HTMLButtonElement>("button[data-focus]")?.focus();
  overlay.querySelectorAll<HTMLButtonElement>("button[data-arm]").forEach((button) => {
    window.setTimeout(() => {
      button.disabled = shop.adBeforeWave || blockedByStore(button.getAttribute("data-act") || "");
    }, 700);
  });
  if (!notice && state.phase === "shed") decorateShed(overlay, state);
  attachAppVersion(overlay);
}

/** Continue, Settings, and other overlay panels: a glanceable version that does not take taps. */
function attachAppVersion(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>(".panel");
  if (!panel) return;
  panel.querySelector(".app-version")?.remove();
  panel.insertAdjacentHTML("beforeend", appVersionHtml(currentVersionLabel()));
}

function currentVersionLabel(): string {
  const platform = nativePlatform === "ios" || nativePlatform === "android" ? nativePlatform : "web";
  return formatAppVersion({
    platform,
    webVersion: webBuildVersion(),
    native: nativeAppInfo,
    localWeb: import.meta.env.DEV || isLocalWebHost(location.hostname),
    debugNative: nativeDebug,
    commit: webBuildCommit(),
  });
}

function openSettings(): void {
  if (notice || settingsOpen) return;
  pauseGame();
  settingsOpen = true;
  renderUi();
  overlay.querySelector<HTMLElement>("#settings-title")?.focus();
}

function closeSettings(): void {
  if (!settingsOpen) return;
  settingsOpen = false;
  persist();
  renderUi();
}

/** A wave is running, paused, or waiting to resume after a reload. */
function settingsMidWave(): boolean {
  return inWaveView() || state.phase === "resume" || (state.phase === "catch" && state.uiReturn === "resume");
}

function renderSettings(): void {
  const body = overlay.querySelector<HTMLElement>(".settings-body");
  const scroll = body?.scrollTop ?? 0;
  const focusKey = settingsFocusKey(document.activeElement);
  overlay.innerHTML = settingsHtml(state.settings, {
    tab: settingsTab,
    midWave: settingsMidWave(),
    audioAvailable: audioSupported(),
    hapticsAvailable: hapticsAvailable(),
    device: { reducedMotion: reducedMotionMedia.matches, highContrast: moreContrastMedia.matches },
  });
  const root = overlay.firstElementChild as HTMLElement;
  bindSettings(root, {
    change: (apply, rerender) => {
      apply(state.settings);
      state.settings.updatedAt = Date.now();
      applySettings();
      persist();
      if (rerender) renderSettings();
    },
    tab: (tab) => {
      settingsTab = tab;
      renderSettings();
      overlay.querySelector<HTMLElement>(`[data-set-tab="${tab}"]`)?.focus();
      const next = overlay.querySelector<HTMLElement>(".settings-body");
      if (next) next.scrollTop = 0;
    },
    close: closeSettings,
    preview: (kind) => {
      if (kind === "sfx") playSfx("kill");
      else buzz("heavy", vibrationOn());
    },
  });
  const next = overlay.querySelector<HTMLElement>(".settings-body");
  if (next && body) next.scrollTop = scroll;
  if (focusKey) overlay.querySelector<HTMLElement>(focusKey)?.focus({ preventScroll: true });
  attachAppVersion(overlay);
}

/** A selector that finds the same control after the panel redraws, so keyboard focus stays put. */
function settingsFocusKey(el: Element | null): string | null {
  if (!(el instanceof HTMLElement) || !overlay.contains(el)) return null;
  for (const attr of ["data-set-tab", "data-set-avatar", "data-set-toggle", "data-set-range"]) {
    const value = el.getAttribute(attr);
    if (value) return `[${attr}="${value}"]`;
  }
  const choice = el.getAttribute("data-set-choice");
  if (choice) return `[data-set-choice="${choice}"][data-value="${el.getAttribute("data-value")}"]`;
  return el.id ? `#${el.id}` : null;
}

/** Applies display, motion and audio settings; device preferences fill in "Match device". */
function applySettings(): void {
  const { accessibility: access, audio } = state.settings;
  motionReduced = resolveChoice(access.reducedMotion, reducedMotionMedia.matches);
  highContrast = resolveChoice(access.highContrast, moreContrastMedia.matches);
  textScale = TEXT_SIZES[access.textSize].scale;
  const root = document.documentElement;
  root.classList.toggle("hc", highContrast);
  root.classList.toggle("reduce-motion", motionReduced);
  root.classList.toggle("text-large", textScale > 1);
  root.style.setProperty("--text-scale", String(textScale));
  setBlastReducedMotion(motionReduced);
  configureAudio(audio);
}

function hintsOn(): boolean {
  return state.settings.gameplay.hints;
}

/** The player's avatar and name, for Seed Shed and the welcome back screen, once a name is set. */
function profileHtml(greeting: string): string {
  const { profile } = state.settings;
  if (!profile.name) return "";
  return `<p class="profile-line"><img class="profile-avatar" src="${avatarSrc(profile.avatar)}" alt="">${greeting}<strong>${escapeHtml(displayName(state.settings))}</strong></p>`;
}

function noticeHtml(kind: Notice): string {
  if (kind === "age") return ageGateHtml(new Date(), ageChanging);
  if (kind === "confirm-sell") return sellNoticeHtml();
  if (kind === "confirm-reset") {
    const keep = savesBlocked()
      ? `<p class="muted">Saving is off in this tab, so the save on this device stays as it is.</p>`
      : `<p class="muted">This can't be undone in the game. Your name, avatar and settings stay.${accounts.signedIn ? " Your account's cloud save starts over too." : ""}</p>`;
    return `<div class="panel notice">
      <h1>Start over?</h1>
      <p>This deletes your whole yard: <strong>${state.credits} Credits</strong>, wave ${displayWave(state)}, house tier ${state.houseTier}, every gun and defense, and your Field Guide (${discoveredCount(state)}/${Object.keys(BUGS).length}).</p>
      ${keep}
      ${state.store.boughtCredits > 0 || state.store.adsRemoved ? `<p class="muted">Credits from packs go with the yard.${state.store.adsRemoved ? " Remove ads stays." : ""}</p>` : ""}
      <div class="panel-actions">
        <button class="danger" data-act="reset-confirm" data-arm disabled>Delete and start over</button>
        <button data-act="notice-close">Keep my yard</button>
      </div>
    </div>`;
  }
  if (kind === "other-tab") {
    return `<div class="panel notice">
      <h1>Open in another tab</h1>
      <p>Swarm Seasons saved from another tab or window. This tab stopped saving so the two don't overwrite each other's progress.</p>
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
      ? `Your save is from a newer version of Swarm Seasons (save v${problem.version}, this page reads up to v${SAVE_VERSION}). This page is probably an old cached copy.`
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

/** Warns of a night attack coming up next. */
function nightLine(wave: number): string {
  const note = nightNote(state, wave);
  return note ? `<p class="night-note">${note}</p>` : "";
}

/** The season whose Rematch is being played has its last wave cleared. */
function rematchDone(): boolean {
  if (state.mode !== "rematch") return false;
  const last = rematchLast(rematchSeason(state.wave));
  return state.wave >= last && waveStar(state, last) > 0;
}

/** The weekly boss in play is already beaten this week, so the Shed leads back instead of into another fight. */
function weeklyDone(): boolean {
  return state.mode === "weekly" && (state.waveOutcome === "won" || weeklyBeaten(state, Date.now()));
}

function shedHtml(): string {
  // The store backend loads asynchronously and never on the web, so a saved Store tab shows Offense until then.
  const tab = state.shedTab === "store" && !shop.enabled ? "offense" : state.shedTab;
  const heldLevel = gunLevelOf(state);
  const gunCost = heldLevel < MAX_GUN_LEVEL ? PRICES.gunLevel(heldLevel + 1) : 0;
  const repair = repairCost(state);
  const liveForced = state.mode !== "campaign";
  const backLabel =
    state.houseHp <= 0
      ? "Repair first"
      : state.mode === "longNight"
        ? "Resume night"
        : state.mode === "weekly"
          ? weeklyDone()
            ? "Done"
            : "Fight boss"
          : rematchDone()
          ? "Done"
          : state.mode === "campaign" && state.wave >= CAMPAIGN_LAST && (state.stars[CAMPAIGN_LAST - 1] ?? 0) > 0
            ? "Done"
            : waveStar(state) > 0
              ? "Next wave"
              : "Retry wave";
  // The Long Night starts from the Seasons screen, so the Shed keeps two rows of buttons on a phone.
  const modeButtons = [
    state.mode === "longNight"
      ? `<button class="secondary" data-act="leave-night">Leave Long Night</button>`
      : state.mode === "weekly"
        ? `<button class="secondary" data-act="leave-weekly">Leave weekly boss</button>`
        : `<button class="secondary" data-act="seasons">Seasons</button>`,
  ]
    .filter(Boolean)
    .join("");
  let content =
    tab === "offense" ? offenseItems(gunCost) :
    tab === "defense" ? defenseItems() :
    tab === "repairs" ? repairItems(repair) :
    tab === "helpers" ? helperItems() :
    tab === "store" ? storeItems() : "";
  if (shedPurchasableOnly && !content.includes('<div class="item')) {
    content += `<div class="shed-empty" role="status">
      <strong>No purchasable items in this section</strong>
      <p class="muted">Uncheck “Purchasable only” to see all items, or check another section.</p>
    </div>`;
  }
  return `<div class="panel shed">
    <div class="shed-head">
      <div class="shed-title">
        <h1>Seed Shed</h1>
        <label class="shed-filter" title="Show only unlocked items you can afford and buy now">
          <input type="checkbox" id="shed-purchasable" ${shedPurchasableOnly ? "checked" : ""} ${shop.adBeforeWave ? "disabled" : ""}>
          <span>Purchasable only</span>
        </label>
        <button type="button" class="secondary settings-gear" data-act="settings" aria-label="Settings" title="Settings"><span aria-hidden="true">⚙\uFE0E</span></button>
      </div>
      <div class="shed-status">
        ${profileHtml("")}
        <p>${state.credits} Credits · House tier ${state.houseTier} · ${state.fenceMaterial} fence</p>
        <p class="muted">${modeLabel(state.mode, state.wave)} · ${waveCapLabel(state)} · Guide ${discoveredCount(state)}/${Object.keys(BUGS).length} · Streak ${state.streak || 0}</p>
        <p class="muted">Live Yard ${liveYardActive(state) ? (liveForced ? "forced on" : "on") : "off"}${state.houseTier < 3 && !liveForced ? " · unlocks at Cottage" : ""}</p>
        ${state.message ? `<p class="muted">${state.message}</p>` : ""}
        ${state.mode === "longNight" || state.mode === "weekly" ? "" : nightLine(waveStar(state) > 0 ? state.wave + 1 : state.wave)}
        ${state.weeklyBlueprints > 0 ? `<p class="muted">Blueprints ${state.weeklyBlueprints}: your next Tier or Mk step costs half.</p>` : ""}
        ${saveStatusHtml()}
        ${accounts.signedIn ? `<p class="muted">Account: ${accounts.statusText()}</p>` : ""}
      </div>
      <div class="row shed-tabs">
        <button class="${tab === "offense" ? "" : "secondary"}" data-act="tab:offense">Offense</button>
        <button class="${tab === "defense" ? "" : "secondary"}" data-act="tab:defense">Defense</button>
        <button class="${tab === "repairs" ? "" : "secondary"}" data-act="tab:repairs">Repairs</button>
        <button class="${tab === "helpers" ? "" : "secondary"}" data-act="tab:helpers">Helpers</button>
        ${shop.enabled ? `<button class="${tab === "store" ? "" : "secondary"}" data-act="tab:store">Store</button>` : ""}
      </div>
      ${tab === "store" ? "" : `<p class="muted shed-power-note">Ranks compare similar items. Power is each item's main combat number.</p>`}
    </div>
    <div class="shed-advice">${weeklyDone() || !hintsOn() ? "" : suggestionHtml(state)}${undoBarHtml()}</div>
    <div class="shop">
      ${content}
    </div>
    <div class="row panel-actions">
      <button data-act="back">${backLabel}</button>
      <button class="secondary" data-act="arrange">Arrange yard</button>
      <button class="secondary" data-act="guide">Field Guide</button>
      <button class="secondary" data-act="daily">Daily</button>
      ${modeButtons}
      ${accountButton()}
      <button class="secondary" data-act="reset">Start over</button>
    </div>
  </div>`;
}

/** The last purchase, with Undo, until the next wave starts. */
function undoBarHtml(): string {
  const last = lastPurchase(state);
  if (!last) return "";
  const earlier = state.undo.length - 1;
  const more = earlier > 0 ? ` · ${earlier} more before it` : "";
  return `<div class="undo-bar">
    <p>Bought <strong>${last.label}</strong> for ${last.paid}<small>Full refund until the next wave${more}</small></p>
    <button class="secondary" data-act="undo">Undo</button>
  </div>`;
}

function accountButton(): string {
  // Accounts are 13+ only; younger players play as guests with on-device saves.
  if (!accounts.enabled || (!accounts.signedIn && storedAgeGroup() === "under13")) return "";
  return `<button class="secondary" data-act="account">${accounts.signedIn ? "Account" : "Sign in"}</button>`;
}

function saveStatusHtml(): string {
  if (savesBlocked()) return `<p class="save-warn">Saving is off in this tab. Your saved yard on this device is untouched.</p>`;
  if (lastWrite === "failed") return `<p class="save-warn">Last save failed: storage is full or blocked.</p>`;
  return "";
}

/** A bug's last word for the Field Guide grid, or its first word when another bug ends the same way ("Float", "Sun"). */
function shortName(kind: BugKind): string {
  const words = BUGS[kind].name.split(" ");
  const last = words[words.length - 1];
  const shared = (Object.keys(BUGS) as BugKind[]).some((other) => other !== kind && BUGS[other].name.split(" ").slice(-1)[0] === last);
  return shared && words.length > 1 ? words[0] : last;
}

/** Kinds that appear as silver armored Ironbacks in the campaign and other modes. */
const IRONBACK_GUIDE_KINDS: readonly BugKind[] = ["nibbler", "hauler", "hornet"];

function drawGuidePortraits(): void {
  overlay.querySelectorAll<HTMLCanvasElement>("canvas[data-bug]").forEach((portrait) => {
    drawBugPortrait(portrait, portrait.dataset.bug as BugKind);
  });
  overlay.querySelectorAll<HTMLCanvasElement>("canvas[data-ironback]").forEach((portrait) => {
    drawIronbackPortrait(portrait, portrait.dataset.ironback as BugKind);
  });
}

function guideHtml(): string {
  const focus = state.guideFocus;
  if (focus && BUGS[focus]) {
    const def = BUGS[focus];
    const entry = state.guide[focus];
    const tier = stampTier(entry.kills);
    return `<div class="panel">
      <h1>${entry.discovered ? def.name : "Unknown bug"}</h1>
      ${entry.discovered
        ? `<canvas class="guide-portrait" width="160" height="160" data-bug="${focus}" role="img" aria-label="${def.name}"></canvas>`
        : `<div class="guide-swatch" style="background:#24301c;border-color:#5a4834"></div>`}
      <p>${entry.discovered ? GUIDE_TIPS[focus] : "Fight this bug to open its page."}</p>
      ${entry.discovered && IRONBACK_GUIDE_KINDS.includes(focus) ? `<div class="guide-ironback">
        <canvas width="160" height="160" data-ironback="${focus}" role="img" aria-label="Silver armored ${def.name}"></canvas>
        <div><strong>Ironback · Armored</strong><p>The silver armored variant. On wave 8, the first round Ironbacks appear, only your gun and Bug Bombs can hurt them. After that round, yard defenses can hurt them too.</p></div>
      </div>` : ""}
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
          ${known
            ? `<canvas class="guide-pic" width="96" height="96" data-bug="${kind}" role="img" aria-label="${def.name}"></canvas>`
            : `<span class="dot"></span>`}
          <small>${known ? shortName(kind) : "???"}</small>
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

/** A season's last wave (or Spring Rematch's) is down: what opened, and where to go next. */
function wonHtml(): string {
  const rematchDone = state.mode === "rematch";
  const end = SEASON_ENDS[state.wave] ?? SEASON_ENDS[CAMPAIGN_LAST];
  const rematchName = modeLabel("rematch", state.wave);
  const title = rematchDone ? `${rematchName} held` : end.title ?? `${end.name} is cleared`;
  const body = rematchDone
    ? `All ${CAMPAIGN_MAX} ${rematchName} waves are clear. The house still stands under the harder swarm.`
    : `${end.boss} is down and all five ${end.name} yards are clear through wave ${state.wave}.`;
  const main = !rematchDone && end.button ? `<button data-act="next">${end.button}</button>` : `<button data-act="long-night">The Long Night</button>`;
  return `<div class="panel">
      <h1>${title}</h1>
      <p>${body}</p>
      ${rematchDone ? "" : `<p>${end.next}</p>`}
      <p class="muted">${state.credits} Credits · Guide ${discoveredCount(state)}/${Object.keys(BUGS).length}</p>
      ${rematchDone || !hintsOn() ? "" : suggestionHtml(state)}
      <div class="row panel-actions">
        ${main}
        ${canWatchReplay() ? `<button class="secondary" data-act="watch-replay">Watch replay</button>` : ""}
        <button class="secondary" data-act="shed">Seed Shed</button>
        <button class="secondary" data-act="seasons">Seasons</button>
      </div>
    </div>`;
}

/** Every season: its yards, how far the player is, and Spring Rematch. Later seasons show locked until they ship. */
function seasonsHtml(): string {
  const reached = seasonReached(state);
  const resumeWave = campaignResumeWave(state);
  const cards = SEASONS.map((season) => {
    const open = season.id <= reached;
    let button = `<button disabled>${open ? "Soon" : "Locked"}</button>`;
    if (season.id > 1 && open && season.playable) {
      const here = state.mode === "campaign" && state.wave >= season.first && state.wave <= season.last;
      const cleared = seasonStatus(state, season) === "Cleared";
      if (cleared) button = rematchButton(season.id);
      else if (here) button = `<button disabled>Playing</button>`;
      else if (resumeWave >= season.first && resumeWave <= season.last) {
        const started = state.stars.slice(season.first - 1, season.last).some((stars) => stars > 0);
        button = `<button data-act="campaign:${season.id}">${started ? "Continue" : "Play"} ${season.name}</button>`;
      } else button = `<button disabled>Locked</button>`;
    }
    if (season.id === 1) button = rematchUnlocked(state, 1) ? rematchButton(1) : `<button disabled>Playing</button>`;
    const rematch = rematchUnlocked(state, season.id) ? ` · Rematch ${rematchCleared(state, season.id)}/${CAMPAIGN_MAX}` : "";
    const tier =
      season.id > 1
        ? season.playable
          ? ` · Opens Tier ${["", "I", "II", "III", "IV"][season.id]} and Mk ${["", "I", "II", "III", "IV"][season.id]} guns`
          : ` · Tier ${["", "I", "II", "III", "IV"][season.id]} is coming with the ${season.name} update`
        : "";
    return `<div class="item season-card ${open ? "" : "locked"}"><div><strong>${season.name} · waves ${season.first}–${season.last}</strong>
      <small>${season.yards.join(" · ")}</small><small>${seasonStatus(state, season)}${rematch}${tier}</small></div>${button}</div>`;
  }).join("");
  const night = `<div class="item season-card ${longNightUnlocked(state) ? "" : "locked"}"><div><strong>The Long Night</strong>
      <small>Endless nights from every yard you've met</small><small>${longNightUnlocked(state) ? `Best night ${state.longNightBest}` : `Clear wave ${LONG_NIGHT_UNLOCK_WAVE} to open it`}</small></div>
      ${longNightUnlocked(state) ? `<button data-act="long-night">Play</button>` : `<button disabled>Locked</button>`}</div>`;
  const weekly = weeklyCardHtml();
  const resumeSeason = SEASONS.find((season) => resumeWave >= season.first && resumeWave <= season.last);
  const fallback =
    state.mode !== "campaign" && resumeSeason && (resumeSeason.id === 1 || seasonStatus(state, resumeSeason) === "Cleared")
      ? `<button data-act="campaign">Continue ${resumeSeason.name}</button>`
      : "";
  return `<div class="panel seasons">
    <h1>Seasons</h1>
    <p class="muted">Season reached: ${seasonName(reached)} · ${modeLabel(state.mode, state.wave)} ${waveCapLabel(state)}</p>
    <div class="shop">${cards}${night}${weekly}</div>
    <div class="row panel-actions">
      ${fallback}
      <button data-act="meta-back">Back</button>
    </div>
  </div>`;
}

/** A cleared season's Rematch button on its Seasons card. */
function rematchButton(season: number): string {
  const name = `${seasonName(season)} Rematch`;
  if (state.mode === "rematch" && rematchSeason(state.wave) === season) return `<button disabled>Playing Rematch</button>`;
  return `<button data-act="rematch:${season}">${name}</button>`;
}

/** This week's boss on the Seasons screen: who, what it pays, and whether it's beaten. */
function weeklyCardHtml(): string {
  const now = Date.now();
  if (!weeklyUnlocked(state)) {
    return `<div class="item season-card locked"><div><strong>Weekly Boss</strong>
      <small>A featured boss each week, for ${WEEKLY_PAY}× a clear and a blueprint</small><small>Clear Spring to meet it</small></div><button disabled>Locked</button></div>`;
  }
  const boss = weeklyBoss(state, now);
  const days = daysToNextWeek(now);
  const left = `${days} day${days === 1 ? "" : "s"}`;
  const lock = weeklyLock(state, now);
  const status = weeklyBeaten(state, now) ? `Beaten · a new boss in ${left}` : `${left} left · ${WEEKLY_PAY}× a clear and a blueprint`;
  const blueprints = state.weeklyBlueprints > 0 ? ` · Blueprints ${state.weeklyBlueprints}` : "";
  const button =
    state.mode === "weekly"
      ? `<button disabled>Playing</button>`
      : lock
        ? `<button disabled>${weeklyBeaten(state, now) ? "Beaten" : "Locked"}</button>`
        : `<button data-act="weekly">Fight</button>`;
  return `<div class="item season-card weekly-card"><div><strong>Weekly Boss · ${boss ? BUGS[boss].name : ""}</strong>
    <small>A blueprint halves your next Tier or Mk step${blueprints}</small><small>${status}</small></div>${button}</div>`;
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
    owned ? gunName(state, id) : label,
    owned ? ownedGunDetail(id, key) : unlocked ? GUNS[id].name : `Clear wave ${needWaveClear} first`,
    owned ? "Owned" : unlocked ? `${GUNS[id].price}` : "Locked",
    owned || !unlocked,
  );
}

/** Levels belong to each gun, so the card names the held one; equip another gun to level it. */
function gunLevelItem(gunCost: number): string {
  const level = gunLevelOf(state);
  const name = gunName(state, state.gunId);
  if (level >= MAX_GUN_LEVEL) return item("gun", `${name} level ${level}`, "Top level for this gun", "Max", true);
  return item("gun", `${name} level ${level + 1}`, "More damage for this gun only", `${gunCost}`, false);
}

function offenseItems(gunCost: number): string {
  return [
    gunLevelItem(gunCost),
    gunItem("salt", "Salt Scatter", 5, 2),
    gunItem("nailGun", "Nail Driver", 7, 3),
    gunItem("soaker", "Garden Soaker", 12, 4),
    gunItem("spud", "Spud Lobber", 16, 5),
    gunItem("zap", "Zap Wand", 22, 6),
    gunItem("torch", "Weed Torch", 27, 7),
    gunItem("firework", "Firework Rack", 33, 8),
    item(
      "lance",
      gunName(state, "lance"),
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
    item(
      "hail",
      gunName(state, "hail"),
      state.ownedGuns.includes("hail") ? ownedGunDetail("hail", 0) : !state.trophies.includes("sandQueen") ? "Needs Sand Queen Trophy (Summer)" : "Chilling fan of hail",
      state.ownedGuns.includes("hail") ? "Owned" : !state.trophies.includes("sandQueen") ? "Locked" : `${GUNS.hail.price}`,
      state.ownedGuns.includes("hail") || !state.trophies.includes("sandQueen"),
    ),
    item(
      "drone",
      gunName(state, "drone"),
      state.ownedGuns.includes("drone") ? ownedGunDetail("drone", "-") : seasonReached(state) < 4 ? "Opens in Winter" : "Homing drone darts",
      state.ownedGuns.includes("drone") ? "Owned" : seasonReached(state) < 4 ? "Locked" : `${GUNS.drone.price}`,
      state.ownedGuns.includes("drone") || seasonReached(state) < 4,
    ),
    ...state.ownedGuns.map((gun) => item(`equip:${gun}`, `Equip ${gunName(state, gun as GunId)}`, `Level ${gunLevelOf(state, gun as GunId)} · ${state.gunId === gun ? "currently held" : "switch held gun"}`, state.gunId === gun ? "Equipped" : "Equip", state.gunId === gun)),
    ...state.ownedGuns.map((gun) => markItem(gun as GunId)),
  ].join("");
}

function blueprintNote(): string {
  return state.weeklyBlueprints > 0 ? " · blueprint: half price" : "";
}

/** Evolving a gun to its next mark: same gun and level, renamed and harder-hitting. */
function markItem(gun: GunId): string {
  const next = gunMark(state, gun) + 1;
  if (next > MAX_MARK) return "";
  const lock = markLock(state, gun);
  return item(`mark:${gun}`, `Evolve to ${markName(gun, next)}`, lock ?? `Mk ${tierNumeral(next)} of your ${gunName(state, gun)}, same level${blueprintNote()}`, lock ? "Locked" : `${withBlueprint(state, gunMarkPrice(gun, next))}`, Boolean(lock));
}

/** Evolving a yard line to its next tier: every copy changes in its own spot. Shown once the line is owned. */
function evolveItem(line: LineId): string {
  const copies = lineCopies(state, line);
  const tier = lineTier(state, line);
  if (!copies || tier >= MAX_TIER) return "";
  const lock = evolveLock(state, line);
  const detail = lock ?? `${LINES[line].evolve[tier - 1]}, same spot${copies > 1 ? `, all ${copies}` : ""}${blueprintNote()}`;
  return item(`evolve:${line}`, `Evolve to ${LINES[line].names[tier]}`, detail, lock ? "Locked" : `${withBlueprint(state, evolvePrice(line, tier, copies))}`, Boolean(lock));
}

function defenseItems(): string {
  const liveForced = state.mode !== "campaign";
  const liveLocked = state.houseTier < 3 && !liveForced;
  return [
    item(
      "liveYard",
      "Live Yard",
      liveForced
        ? "Forced on in Rematch, The Long Night and the weekly boss"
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
    copyItem("glue", lineName(state, "glue"), "Slows bugs and stops a roll"),
    evolveItem("glue"),
    item(
      "spikes",
      "Spikes",
      state.fenceMaterial !== "picket" && state.fenceOwned ? "Built into plank fences and up" : state.spikesOwned ? "Owned" : "Hurts bugs while they chew",
      state.fenceMaterial !== "picket" && state.fenceOwned ? "Built in" : state.spikesOwned ? "Owned" : state.fenceOwned ? `${PRICES.spikes}` : "Needs fence",
      state.spikesOwned || !state.fenceOwned || state.fenceMaterial !== "picket",
    ),
    copyItem("snap", lineName(state, "snap"), "One hard hit, then resets"),
    evolveItem("snap"),
    copyItem("popPots", "Pop Pots", "Burst when jumpers land"),
    copyItem("thumper", lineName(state, "thumper"), "Shakes diggers and sleepers"),
    evolveItem("thumper"),
    copyItem("nail", lineName(state, "nail"), "Shoots the nearest bug"),
    evolveItem("nail"),
    copyItem("sprinkler", lineName(state, "sprinkler"), "Slows and hurts nearby bugs"),
    evolveItem("sprinkler"),
    copyItem("zapPole", lineName(state, "zapPole"), "Chips nearby bugs"),
    evolveItem("zapPole"),
    copyItem("lobPot", lineName(state, "lobPot"), "Lobs splash damage"),
    evolveItem("lobPot"),
    copyItem("yardLamp", lineName(state, "yardLamp"), "Pulls moths and gnats"),
    evolveItem("yardLamp"),
    copyItem("scarecrow", lineName(state, "scarecrow"), "Absorbs hits near the house"),
    evolveItem("scarecrow"),
    copyItem("beeBox", lineName(state, "beeBox"), "Friendly bees sting bugs"),
    evolveItem("beeBox"),
    copyItem("burnerVent", lineName(state, "burnerVent"), "Cone of flame"),
    evolveItem("burnerVent"),
    copyItem("saltRing", "Salt Ring", "Hurts soft bugs, dries slime"),
    copyItem("tower", "Watchtower", "Shoots the nearest bug"),
    copyItem("floodLight", "Flood Light", "Lights the lawn on night attacks"),
    item("cabin", "Cabin", state.houseTier >= 2 ? "Built" : (state.stars[4] ?? 0) === 0 ? "Clear wave 5 first" : "Turret post and more health", state.houseTier >= 2 ? "Built" : `${PRICES.cabin}`, state.houseTier >= 2 || (state.stars[4] ?? 0) === 0),
    item("cottage", "Cottage", state.houseTier >= 3 ? "Built" : !state.trophies.includes("queen") ? "Needs Queen Crumb Trophy" : "Second fence row", state.houseTier >= 3 ? "Built" : !state.trophies.includes("queen") ? "Locked" : `${PRICES.cottage}`, state.houseTier >= 3 || !state.trophies.includes("queen")),
    item("farmhouse", "Farmhouse", state.houseTier >= 4 ? "Built" : (state.stars[15] ?? 0) === 0 ? "Clear wave 16 first" : "Roof gun and more health", state.houseTier >= 4 ? "Built" : (state.stars[15] ?? 0) === 0 ? "Locked" : `${PRICES.farmhouse}`, state.houseTier >= 4 || (state.stars[15] ?? 0) === 0),
    item("brick", "Brick House", state.houseTier >= 5 ? "Built" : !state.trophies.includes("pinch") ? "Needs Old Pinch Trophy" : "Third fence row", state.houseTier >= 5 ? "Built" : !state.trophies.includes("pinch") ? "Locked" : `${PRICES.brick}`, state.houseTier >= 5 || !state.trophies.includes("pinch")),
    item("homestead", "Walled Homestead", state.houseTier >= 6 ? "Built" : !state.trophies.includes("granny") ? "Needs Granny Longlegs Trophy" : "Watchtower and more health", state.houseTier >= 6 ? "Built" : !state.trophies.includes("granny") ? "Locked" : `${PRICES.homestead}`, state.houseTier >= 6 || !state.trophies.includes("granny")),
    item("stronghold", "Stronghold", state.houseTier >= 7 ? "Built" : !state.trophies.includes("rumble") ? "Needs Rumblegut Trophy" : "Second roof mount", state.houseTier >= 7 ? "Built" : !state.trophies.includes("rumble") ? "Locked" : `${PRICES.stronghold}`, state.houseTier >= 7 || !state.trophies.includes("rumble")),
    item("fortress", "Fortress", state.houseTier >= 8 ? "Built" : !state.trophies.includes("lantern") ? "Needs Lantern Moth Trophy" : "Searchlights", state.houseTier >= 8 ? "Built" : !state.trophies.includes("lantern") ? "Locked" : `${PRICES.fortress}`, state.houseTier >= 8 || !state.trophies.includes("lantern")),
    item("lodge", "Winter Lodge", state.houseTier >= 10 ? "Built" : seasonReached(state) < 4 ? "Opens in Winter" : "Warmest, toughest house", state.houseTier >= 10 ? "Built" : state.houseTier < 9 || seasonReached(state) < 4 ? "Locked" : `${PRICES.lodge}`, state.houseTier >= 10 || state.houseTier < 9 || seasonReached(state) < 4),
    item("villa", "Summer Villa", state.houseTier >= 9 ? "Built" : !state.trophies.includes("thunderCicada") ? "Needs Thunder Cicada Trophy (Summer)" : "Grandest house yet", state.houseTier >= 9 ? "Built" : state.houseTier < 8 || !state.trophies.includes("thunderCicada") ? "Locked" : `${PRICES.villa}`, state.houseTier >= 9 || state.houseTier < 8 || !state.trophies.includes("thunderCicada")),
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

function storeItems(): string {
  const { creditPacks, removeAds, starterBundle } = MONETIZATION.products;
  const busy = Boolean(shop.busy);
  const ready = shop.storeState === "ready";
  const saveStatus: WriteResult = savesBlocked() ? "blocked" : lastWrite;
  const unsaved = saveStatus !== "saved";
  const owned = state.store.removeAdsOwned;
  const price = (id: string) => shop.prices[id] ?? (shop.storeState === "loading" ? "…" : "Unavailable");
  const label = (act: string, idle: string) => (shop.busy && act.endsWith(shop.busy) ? "…" : idle);
  const rows: string[] = [];
  if (shop.saveRecovery) rows.push(`<p class="store-note save-warn" role="status">${escapeHtml(shop.saveRecovery)}</p>`);
  if (unsaved && !shop.saveRecovery) rows.push(`<p class="store-note save-warn" role="status">${escapeHtml(unavailableSaveNote(saveStatus))}</p>`);
  if (shop.note && !(unsaved && shop.note === unavailableSaveNote(saveStatus))) rows.push(`<p class="store-note">${escapeHtml(shop.note)}</p>`);
  rows.push(...proRows(unsaved));
  if (shop.starterOffered()) {
    const act = `iap:${starterBundle.productId}`;
    rows.push(
      storeRow(
        act,
        starterBundle.title,
        `+${starterBundle.credits.toLocaleString("en-US")} Credits, ${starterBundle.bugBombs} Bug Bombs, ${starterBundle.patchKits} Patch Kits and Dot's garden gnome · once only, ${starterLeft()}`,
        label(act, price(starterBundle.productId)),
        !ready || !shop.prices[starterBundle.productId] || busy || unsaved,
        "starter",
      ),
    );
  }
  const season = seasonOf(state);
  for (const pack of creditPacks) {
    const act = `iap:${pack.productId}`;
    const bonus = packBonus(pack);
    const confirm = shop.confirming === pack.productId;
    rows.push(
      storeRow(
        act,
        pack.title,
        `+${packCredits(pack, season).toLocaleString("en-US")} Credits${bonus > 0 ? ` · ${bonus}% bonus` : ""}`,
        confirm ? `Confirm ${price(pack.productId)}` : label(act, price(pack.productId)),
        !ready || !shop.prices[pack.productId] || busy || unsaved,
        confirm ? "confirming" : "",
      ),
    );
  }
  rows.push(
    `<p class="store-season muted">Credit packs scale with your season: ${MONETIZATION.seasonNames[season - 1]} ×${seasonMultiplier(season)}. Each card shows exactly what you get.</p>`,
  );
  const adsAct = `iap:${removeAds.productId}`;
  const withPro = !owned && state.store.pro;
  rows.push(
    storeRow(
      adsAct,
      owned || withPro ? "Ad-free yard" : removeAds.title,
      owned ? "No ads between waves. Thanks for the support!" : withPro ? "Included with Swarm Seasons Pro." : "No ads between waves, ever. Ad rewards stay optional.",
      owned ? "Owned" : withPro ? "With Pro" : label(adsAct, price(removeAds.productId)),
      owned || withPro || !ready || !shop.prices[removeAds.productId] || busy || unsaved,
      owned || withPro ? "owned" : "",
    ),
  );
  if (shop.hasAds) {
    const left = shop.rewardedLeft();
    const per = MONETIZATION.rewarded.perDay;
    rows.push(
      storeRow(
        "ad-reward",
        "Watch an ad",
        left > 0 ? `+${rewardedCredits(state).toLocaleString("en-US")} Credits · ${left} of ${per} left today` : "All watched for today. More tomorrow.",
        shop.busy === "ad" ? "…" : left > 0 ? "Watch" : "Done",
        left <= 0 || busy,
      ),
    );
  }
  rows.push(storeRow("iap-restore", "Restore purchases", "Reinstalled or on a new device? Get Pro, Remove ads and the Starter Bundle gnome back.", shop.busy === "restore" ? "…" : "Restore", busy, "", "secondary"));
  if (shop.consent?.privacyOptionsRequired) {
    rows.push(storeRow("ad-privacy", "Privacy choices", "Change how ads may use your data", "Open", busy, "", "secondary"));
  }
  if (ageGroup) rows.push(storeRow("age-change", "Your age", "Entered when you first played. Fix it here if it's wrong.", "Change", busy, "", "secondary"));
  rows.push(`<div class="store-legal">${legalLinksHtml()}</div>`);
  return rows.join("");
}

/** Saves the age answer, applies it to ads, and shows any load notice that waited behind it. */
function answerAge(group: AgeGroup, save = true): void {
  ageGroup = group;
  if (save) storeAgeGroup(group);
  notice = noticeAfterAge;
  noticeAfterAge = null;
  ageChanging = false;
  shop.setAudience(group);
  accounts.ageChanged();
  renderUi();
}

/** Swarm Seasons Pro: the Paywall and plans while inactive; status and Customer Center while active. */
function proRows(unsaved: boolean): string[] {
  const ledger = state.store;
  const busy = Boolean(shop.busy);
  const ready = shop.storeState === "ready";
  const daily = proDailyCredits(seasonOf(state)).toLocaleString("en-US");
  if (ledger.pro) {
    const plan = proPlan(ledger.proProduct);
    const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const status = ledger.proExpiresAt ? `${ledger.proWillRenew ? "Renews" : "Ends"} ${day(ledger.proExpiresAt)}` : plan?.plan === "lifetime" ? "Yours for good" : "Active";
    const bonus = ledger.proBonusDay === dayKey(Date.now()) ? `today's +${daily} Credits added` : `+${daily} Credits a day`;
    return [
      storeRow(
        "pro-manage",
        plan ? `Swarm Seasons Pro · ${PRO_PLAN_NAMES[plan.plan]}` : "Swarm Seasons Pro",
        `${status} · no ads · ${bonus}`,
        shop.busy === "center" ? "…" : "Manage",
        busy || !shop.hasCustomerCenter,
        "pro owned",
        "secondary",
      ),
    ];
  }
  const pitch = `No ads, plus +${daily} Credits every day you play. The bonus scales with your season.`;
  const monthly = shop.proOffers.find((offer) => offer.plan === "monthly");
  const plans = shop.proOffers
    .map((offer) => {
      const act = `pro:${offer.packageId}`;
      let detail = offer.plan === "monthly" ? "Renews monthly. Cancel anytime." : offer.plan === "yearly" ? "Renews yearly. Cancel anytime." : "One payment. Pro for good.";
      if (offer.plan === "yearly" && monthly?.price && offer.price && monthly.currencyCode === offer.currencyCode) {
        const saving = Math.round((1 - offer.price / (monthly.price * 12)) * 100);
        if (saving > 0) detail = `Renews yearly: ${saving}% less than monthly.`;
      }
      return storeRow(act, `Pro ${PRO_PLAN_NAMES[offer.plan]}`, detail, shop.busy === act ? "…" : offer.priceString, !ready || busy || unsaved, "pro-plan");
    })
    .filter(Boolean);
  const rows: string[] = [];
  if (shop.hasPaywall) {
    rows.push(storeRow("pro-paywall", "Swarm Seasons Pro", pitch, shop.busy === "paywall" ? "…" : "See Pro", !ready || busy || unsaved, "pro"));
  } else if (plans.length || !shedPurchasableOnly) {
    // No published paywall: the plan rows below are how Pro is bought, and they always come with this pitch.
    const detail = shop.proOffers.length ? `${pitch} Pick a plan:` : ready ? `${pitch} Not on sale right now.` : pitch;
    rows.push(`<div class="item store-item pro pro-header"><div><strong>Swarm Seasons Pro</strong><small>${detail}</small></div></div>`);
  }
  rows.push(...plans);
  // The stores require the renewal terms and links wherever a plan can be bought, filter or not.
  if (plans.length) {
    const { termsUrl, privacyUrl } = MONETIZATION.legal;
    const links = [termsUrl && `<a href="${escapeHtml(termsUrl)}" target="_blank" rel="noopener">Terms of Use</a>`, privacyUrl && `<a href="${escapeHtml(privacyUrl)}" target="_blank" rel="noopener">Privacy Policy</a>`].filter(Boolean);
    rows.push(
      `<p class="store-season muted pro-terms">Monthly and Yearly renew automatically at the price shown until you cancel in your App Store or Google Play account, at least 24 hours before the period ends.${links.length ? ` ${links.join(" · ")}` : ""}</p>`,
    );
  }
  return rows;
}

const PRO_PLAN_NAMES = { monthly: "Monthly", yearly: "Yearly", lifetime: "Lifetime" } as const;

/** Time left on the Starter Bundle offer, or the waves left when those run out first. */
function starterLeft(): string {
  const rule = MONETIZATION.products.starterBundle;
  const hours = Math.max(0, rule.hours - (Date.now() - state.store.starterOfferedAt) / 3_600_000);
  const waves = rule.untilWave - state.campaignWave;
  if (waves <= 3) return `until wave ${rule.untilWave}`;
  return hours >= 24 ? `${Math.floor(hours / 24)}d ${Math.floor(hours % 24)}h left` : `${Math.max(1, Math.floor(hours))}h left`;
}

function storeRow(act: string, title: string, detail: string, label: string, disabled: boolean, extra = "", buttonClass = ""): string {
  if (shedPurchasableOnly && (!/^(iap:|pro:|pro-paywall$)/.test(act) || disabled || shop.adBeforeWave)) return "";
  return `<div class="item store-item ${extra}"><div><strong>${title}</strong><small>${detail}</small></div>
    <button ${buttonClass ? `class="${buttonClass}" ` : ""}data-act="${act}" ${disabled ? "disabled" : ""}>${label}</button></div>`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

/**
 * A yard defense: how many the player has (and how many wait in the shed) and what the next one costs. There
 * is no cap; past the yard's free spots a new one waits in the shed.
 */
function copyItem(id: PieceId, title: string, detail: string): string {
  const owned = copiesOwned(state, id);
  const lock = defenseLock(state, id);
  const stored = storedCopies(state).filter((key) => key.startsWith(`${id}:`)).length;
  const label = (LINE_IDS as string[]).includes(id) ? lineName(state, id as LineId) : title;
  const name = owned ? `${label} ×${owned}` : label;
  const note = lock ?? (!owned ? detail : !roomFor(state, id) ? "Yard full: the next waits in the shed" : stored ? `${stored} in the shed · add another` : `Add another: ${detail.toLowerCase()}`);
  return item(id, name, note, lock ? "Locked" : `${copyPrice(id, owned, (LINE_IDS as string[]).includes(id) ? lineTier(state, id as LineId) : 1)}`, Boolean(lock));
}

function item(id: string, title: string, detail: string, label: string, disabled: boolean): string {
  if (shedPurchasableOnly && (disabled || !canPurchase(state, id))) return "";
  const power = shedPower(state, id);
  const powerLine = power
    ? `<small class="shed-power" title="${power.label}">${shedPowerText(power)}</small>`
    : "";
  return `<div class="item"><div><strong>${title}</strong><small>${detail}</small>${powerLine}</div>
    <div class="item-buttons">${refundButton(id)}<button data-act="buy:${id}" ${disabled ? "disabled" : ""}>${label}</button></div></div>`;
}

/** Undo on the card just bought; otherwise Sell for anything owned that can go. */
function refundButton(id: string): string {
  const last = lastPurchase(state);
  const key = id === "gun" ? `gun:${state.gunId}` : id;
  const lastKey = last ? last.ledger ?? (last.item === "gun" ? `gun:${last.gunId}` : last.item) : null;
  if (last && lastKey === key) return `<button class="secondary refund" data-act="undo">Undo</button>`;
  const quote = sellQuote(state, id);
  // The gun card shows the next level; its Sell takes the current one.
  const text = id === "gun" ? `Sell L${gunLevelOf(state)}` : "Sell";
  if (quote.ok) return `<button class="secondary refund" data-act="sell:${id}" aria-label="Sell ${quote.label} for ${quote.refund}">${text}</button>`;
  // Tappable so a phone can read why it can't go yet.
  if (/first/.test(quote.reason)) {
    return `<button class="secondary refund blocked" data-act="sell:${id}" aria-disabled="true" aria-label="Sell ${quote.label}: ${quote.reason}">${text}</button>`;
  }
  return "";
}

/** Resetting or starting a wave waits until an open checkout, restore or rewarded ad finishes. */
function blockedByStore(act: string): boolean {
  if (!shop.busy) return false;
  return (
    act === "reset" ||
    act === "reset-confirm" ||
    act === "replace-save" ||
    act === "replace-confirm" ||
    act === "next" ||
    act === "retry" ||
    act === "back" ||
    act === "campaign" ||
    act.startsWith("campaign:") ||
    act === "rematch" ||
    act.startsWith("rematch:") ||
    act === "weekly" ||
    act === "long-night"
  );
}

function runAction(act: string): void {
  // An interstitial is loading or showing before the next wave: nothing else may start meanwhile.
  if (shop.adBeforeWave || blockedByStore(act)) return;
  if (shop.confirming && act !== `iap:${shop.confirming}`) shop.cancelConfirm();
  if (startsWave(act)) {
    const phase = state.phase;
    const wave = state.wave;
    const gated = shop.gateWaveStart(
      () => {
        onAction(act);
        if (!watchingReplay() && state.phase === "play" && (!levelReplay || levelReplay.complete)) noteWaveStarted();
      },
      () => state.phase === phase && state.wave === wave && !notice,
    );
    if (gated) {
      renderUi();
      overlay.querySelectorAll("button").forEach((button) => {
        button.disabled = true;
      });
      overlay.querySelectorAll<HTMLInputElement>("#shed-purchasable").forEach((checkbox) => {
        checkbox.disabled = true;
      });
      return;
    }
  }
  onAction(act);
  if (!watchingReplay() && state.phase === "play" && (!levelReplay || levelReplay.complete)) noteWaveStarted();
}

/** Whether this button starts a wave now. "Repair first" opens Repairs and "Done" opens the win screen. */
function startsWave(act: string): boolean {
  if (notice === "age") return false;
  if (startsModeWave(act)) {
    if (state.houseHp <= 0) return false;
    if (act === "weekly") return !weeklyLock(state);
    if (act === "long-night") return longNightUnlocked(state);
    if (act === "rematch" || act.startsWith("rematch:")) {
      const season = act === "rematch" ? 1 : Number(act.slice("rematch:".length));
      return rematchUnlocked(state, season);
    }
    return true;
  }
  if (!WAVE_STARTS.has(act)) return false;
  if (act === "next") return !waveLost(state) && state.houseHp > 0;
  if (state.houseHp <= 0) return false;
  if (act !== "back") return true;
  const campaignDone = state.mode === "campaign" && state.wave >= CAMPAIGN_LAST && (state.stars[CAMPAIGN_LAST - 1] ?? 0) > 0;
  return !campaignDone && !rematchDone() && !weeklyDone();
}

function requireRepairs(): boolean {
  if (state.houseHp > 0) return false;
  state.phase = "shed";
  state.shedTab = "repairs";
  state.message = "Repair the house first, or take the free patch.";
  persist();
  renderUi();
  return true;
}

function onAction(act: string): void {
  if (blockedByStore(act)) {
    toast = "Wait for the store or ad to finish";
    toastLife = 2.5;
    return;
  }
  if (watchingReplay()) {
    if (act === "settings") {
      openSettings();
      return;
    }
    stopWatchingReplay();
    return;
  }
  if (act === "watch-replay") {
    startWatchingReplay();
    return;
  }
  if (act.startsWith("iap:")) {
    void shop.buy(act.slice(4));
    return;
  }
  if (act === "iap-restore") {
    void shop.restore();
    return;
  }
  if (act === "pro-paywall") {
    void shop.showPaywall();
    return;
  }
  if (act === "pro-manage") {
    void shop.manageSubscription();
    return;
  }
  if (act.startsWith("pro:")) {
    void shop.buyPro(act.slice(4));
    return;
  }
  if (act === "ad-reward") {
    void shop.watchRewarded();
    return;
  }
  if (act === "ad-privacy") {
    void shop.privacyChoices();
    return;
  }
  if (act === "account") {
    accountView.show();
    return;
  }
  if (act === "age-change") {
    ageChanging = true;
    noticeAfterAge = null;
    notice = "age";
    renderUi();
    return;
  }
  if (act === "age-submit") {
    const group = readAgeGate(overlay, new Date());
    if (group) answerAge(group);
    return;
  }
  if (act === "age-cancel") {
    ageChanging = false;
    notice = null;
    renderUi();
    return;
  }
  if (act === "arrange" || act.startsWith("arrange-")) {
    onArrangeAction(act);
    return;
  }
  if (act.startsWith("suggest:")) {
    if (state.phase !== "result" && state.phase !== "won" && state.phase !== "shed") return;
    const suggestion = suggestPurchase(state);
    if (!suggestion) return;
    state.phase = "shed";
    state.shedTab = suggestion.tab;
    // An explicit request to show a suggested item reveals it even when it cannot be bought yet.
    if (shedPurchasableOnly && !canPurchase(state, suggestion.id)) shedPurchasableOnly = false;
    persist();
    renderUi();
    revealSuggestion(overlay, suggestion.id);
    return;
  }
  if (act.startsWith("tab:")) {
    state.shedTab = act.slice(4) as GameState["shedTab"];
    if (state.shedTab === "store") shop.retryStore();
    renderUi();
    return;
  }
  if (act.startsWith("buy:")) {
    const result = buy(state, act.slice(4));
    if (result === "Bought") playSfx("buy");
    // The undo bar says what was bought.
    state.message = result === "Bought" ? "" : result;
    persist();
    renderUi();
    return;
  }
  if (act === "undo") {
    const result = undoPurchase(state);
    if (state.phase === "arrange") arrangeToast(result);
    else state.message = result;
    persist();
    renderUi();
    return;
  }
  if (act.startsWith("sell:")) {
    askSell({ item: act.slice(5), copy: undefined });
    return;
  }
  if (act === "sell-confirm" && pendingSell) {
    const result = sellItem(state, pendingSell.item, pendingSell.copy);
    pendingSell = null;
    notice = null;
    if (state.phase === "arrange") {
      arrangeUi.selected = null;
      arrangeToast(result);
    } else state.message = result;
    persist();
    renderUi();
    return;
  }
  if (act === "sell-cancel") {
    pendingSell = null;
    notice = null;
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
  if (act === "settings") {
    openSettings();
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
  if (act === "campaign" || act.startsWith("campaign:")) {
    if (requireRepairs()) return;
    if (act === "campaign") resumeCampaign(state);
    else resumeCampaign(state, Number(act.slice("campaign:".length)));
    persist();
    renderUi();
    return;
  }
  if (act === "seasons") {
    state.uiReturn = state.phase === "seasons" ? state.uiReturn : state.phase;
    state.phase = "seasons";
    persist();
    renderUi();
    return;
  }
  if (act === "meta-back") {
    const back = state.uiReturn;
    state.phase = back === "play" || back === "catch" ? "shed" : back;
    if (state.phase === "guide" || state.phase === "daily" || state.phase === "seasons") state.phase = "shed";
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
  if (act === "rematch" || act.startsWith("rematch:")) {
    const season = act === "rematch" ? 1 : Number(act.slice("rematch:".length));
    if (!rematchUnlocked(state, season)) {
      state.message = `Clear ${seasonName(season)} first`;
      persist();
      renderUi();
      return;
    }
    if (requireRepairs()) return;
    enterRematch(state, season);
    persist();
    renderUi();
    return;
  }
  if (act === "weekly") {
    const lock = weeklyLock(state);
    if (lock) {
      state.message = lock;
      persist();
      renderUi();
      return;
    }
    if (requireRepairs()) return;
    enterWeekly(state);
    persist();
    renderUi();
    return;
  }
  if (act === "leave-weekly") {
    leaveWeekly(state);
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
  if (act === "next" && state.mode === "weekly" && !waveLost(state)) {
    leaveWeekly(state);
    persist();
    renderUi();
    return;
  }
  if (act === "next") {
    if (waveLost(state)) {
      if (requireRepairs()) return;
      // A repaired loss still has to be retried; never advance past it.
      state.phase = "result";
      persist();
      renderUi();
      return;
    }
    if (requireRepairs()) return;
    if (state.mode === "longNight") {
      state.longNightWave += 1;
      state.longNightBest = Math.max(state.longNightBest, state.longNightWave - 1);
      startWave(state);
      persist();
      renderUi();
      return;
    }
    if (state.mode !== "campaign" || state.wave < CAMPAIGN_LAST) state.wave += 1;
    state.campaignWave = state.wave;
    startWave(state);
    persist();
    renderUi();
    return;
  }
  if (act === "retry" || act === "back") {
    if (
      state.mode === "campaign" &&
      state.wave >= CAMPAIGN_LAST &&
      (state.stars[CAMPAIGN_LAST - 1] ?? 0) > 0 &&
      state.houseHp > 0 &&
      act === "back"
    ) {
      state.phase = "won";
      renderUi();
      return;
    }
    if (rematchDone() && state.houseHp > 0 && act === "back") {
      state.phase = "won";
      renderUi();
      return;
    }
    if (weeklyDone() && act === "back") {
      leaveWeekly(state);
      persist();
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
    if (state.mode === "weekly") {
      // A retry after the week changed fights the new week's boss.
      if (weeklyDone()) leaveWeekly(state);
      else enterWeekly(state);
      persist();
      renderUi();
      return;
    }
    if (act === "back" && waveStar(state) > 0) {
      state.wave += 1;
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
    const { hudOpen, store, settings } = state;
    state = newGame();
    shedPurchasableOnly = false;
    state.hudOpen = hudOpen;
    state.store = store;
    state.settings = settings;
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
    // Purchases already granted to the unreadable save must not be granted again to the new one.
    const ledger = loadProblem ? ledgerFromBackup(loadProblem.backupKey) : null;
    if (ledger) state.store = ledger;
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

function ledgerFromBackup(key: string | null): GameState["store"] | null {
  if (!key) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as { store?: Partial<GameState["store"]> } | null;
    return raw?.store ? migrateLedger(raw.store) : null;
  } catch {
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

void HOUSE_Y;
void readNativeAppInfo().then((info) => {
  if (!info) return;
  nativeAppInfo = info;
  if (settingsOpen || notice || !inWaveView()) renderUi();
});
