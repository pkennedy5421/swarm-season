import {
  BUGS,
  ELEMENTS,
  GUNS,
  MAX_GUN_LEVEL,
  MAX_WAVE,
  NEW_GUN_LEVEL_SHARE,
  PRICES,
  SAVE_VERSION,
  STEP,
  H,
  W,
  LATE,
  EARLY_IRONBACKS,
  BURNER_COPY_STEP,
  COPY_PAST_CAP_JUMP,
  COPY_PRICE_GROWTH,
  COPY_PRICE_STEP,
  LINEAR_COPIES,
  DEFENSE_POWER,
  ECONOMY,
  FINAL_SWARM,
  fenceMaxFor,
  swarmStart,
  gunStats,
  type BugKind,
  type ElementId,
  type FenceMaterial,
  type GunId,
} from "./data";
import { emptyLedger, migrateLedger, seedAdLevelsFromLegacy, type StoreLedger } from "./monetization/ledger";
import { emptyWear, fenceStages, segmentAt, segmentCenter, FENCE_SEGMENTS, type FenceRowId } from "./fenceWear";
import {
  CAMPAIGN_LAST,
  CAMPAIGN_MAX,
  LONG_NIGHT_UNLOCK_WAVE,
  REMATCH_LAST,
  REMATCH_MAX,
  bossOfWave,
  emptyLiveSlots,
  rematchFirst,
  rematchIndex,
  rematchLast,
  rematchSeason,
  displayWave,
  getWavePlan,
  threatScale,
  chewScale,
  lanceDepth,
  lateDepth,
  paceScale,
  LIVE_SLOT_KEYS,
  type LiveSlotKey,
  type LiveSlots,
  type PlayMode,
} from "./modes";
import {
  bumpDaily,
  computeOvernight,
  emptyGuide,
  ensureDaily,
  guideDamageBonus,
  recordGuideKill,
  touchActivity,
  type DailyGoal,
  type GuideEntry,
} from "./guide";
import { ARRANGE_PIECES, FENCE_Y, FENCE2_Y, FENCE3_Y, HOUSE_SLOTS, decoyPosition, fenceRow, houseGunAt, roofGun2At, roofGunAt, type PieceId } from "./layout";
import { NIGHT, bugVisible, nightAttack, sight } from "./night";
import { SEASONS, seasonAfterClearing, seasonName, seasonReached } from "./seasons";
import { WEEKLY_PAY, weekKey, weeklyBeaten, weeklyLevel, weeklyUnlocked, weeklyWave, withBlueprint } from "./weekly";
import {
  GUN_MARK_NAMES,
  LINES,
  LINE_IDS,
  MAX_TIER,
  RETIRED,
  RETIRED_NAMES,
  benchBuiltIn,
  evolvePrice,
  fenceFooted,
  fenceSpiked,
  fenceSpikes,
  gunMark,
  gunMarkPower,
  gunMarkPrice,
  lineTier,
  retireItems,
  tierPower,
  tierPriceFactor,
  tierSeasonLock,
  tierUnlocked,
  MARK_TIER,
  MAX_MARK,
  type LineId,
} from "./tiers";
import { migrateLegacyLayout, nearestPlaced, pieceCount, placedSpots, settleYard, spotOf, standingSpots, type YardLayout } from "./arrange";
import { backfillLedger, clearUndo, dropRetiredLedger, migrateGunLedger, purchaseSnapshot, reconcileLedger, recordPurchase, retiredRefund, validUndoEntry, type PaidLedger, type UndoEntry } from "./sell";
import { defaultSettings, difficultyHp, migrateSettings, type Settings } from "./settings";
import { defenseScale, laneCenterX, laneDist, laneDx, laneLeftX, laneRightX, laneScale, laneWidth, mapLaneX, pieceScale, remapLaneX, unmapLaneX } from "./yard";

export type Phase = "play" | "result" | "shed" | "resume" | "won" | "catch" | "guide" | "daily" | "seasons" | "arrange";

export interface Bug {
  id: number;
  kind: BugKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  pebble: number;
  curled: boolean;
  hop: number;
  spawnAt: number;
  alive: boolean;
  bite: number;
  charge: number;
  spitCd: number;
  sipTarget: "fence" | "nail" | "scarecrow" | "none";
  dug: boolean;
  shielded: boolean;
  shieldTimer: number;
  leapPhase: number;
  buryTimer: number;
  eggCd: number;
  passenger: boolean;
  splitOnce: boolean;
  burnSlow: boolean;
  fadeTimer: number;
  faded: boolean;
  crystalHp: number;
  splitGen: number;
  dashTimer: number;
  healCd: number;
  pounceCd: number;
  rumblePhase: number;
  lanternStage: number;
  wingHp: number;
  /** Summer bosses: 0 at full health, 1 below two-thirds, 2 below one-third. */
  bossPhase?: number;
  escortCd?: number;
  bonus?: boolean;
  ironback?: boolean;
}

/** Campaign wave 8 is the first round Ironbacks appear. Only then are they gun-only. */
export function ironbacksGunOnly(state: { mode: string; wave: number }): boolean {
  return state.mode === "campaign" && state.wave === EARLY_IRONBACKS.from;
}

/** Yard defenses skip this bug while the current round still treats Ironbacks as gun-only. */
export function ironbackShrugsYard(state: { mode: string; wave: number }, bug: { ironback?: boolean }): boolean {
  return Boolean(bug.ironback) && ironbacksGunOnly(state);
}

/** Which projectile art a shot wears, fixed at firing so switching guns can't reskin it mid-air. */
export type ShotLook = GunId | "nailPost" | "tower" | "lobPot" | "roof";

export interface Shot {
  look?: ShotLook;
  /** Armor behavior of the gun that fired this shot, independent of its remaining pierce count. */
  armorPierce?: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  from: "gun" | "turret" | "roof";
  pierce: number;
  splash: number;
  chain: number;
  burn: number;
  slow: boolean;
  seek: boolean;
  life: number;
  /** Starting lifetime, so art can age a shot after travel times change. */
  maxLife?: number;
  /** Bugs this shot has already hit. Drone darts carry it so each pierce lands on a different bug. */
  hits?: number[];
}

export interface Drop {
  x: number;
  y: number;
  element: ElementId;
  credits: number;
  age: number;
}

export interface Cloud {
  x: number;
  y: number;
  life: number;
}

export interface Bridge {
  x: number;
  hp: number;
}

export interface SlimeTrail {
  x: number;
  y: number;
  life: number;
}

export interface RumbleMark {
  x: number;
  y: number;
  warn: number;
}

export interface SporePatch {
  x: number;
  y: number;
  life: number;
  spawnCd: number;
  spawns: number;
  /** Left by a bug that paid nothing (a boss escort), so its spiderlings pay nothing either. */
  bonus?: boolean;
}

export interface ZapFlash {
  x: number;
  y: number;
  x2: number;
  y2: number;
  life: number;
  /** 0 means the Zap Pole; otherwise the bug the arc leaves from. */
  fromId: number;
  toId: number;
}

/** Splinters and dust knocked off a fence. Cosmetic. */
export interface FenceChip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  w: number;
  h: number;
  rot: number;
  vr: number;
  color: string;
  floor: number;
  dust?: boolean;
}

export interface GameState {
  version: number;
  phase: Phase;
  wave: number;
  time: number;
  credits: number;
  pending: Record<ElementId, number>;
  kills: number;
  bounty: number;
  gunId: GunId;
  ownedGuns: GunId[];
  /** Level of each owned gun. */
  gunLevels: Partial<Record<GunId, number>>;
  /** Mark of each gun that has evolved past Mk I. */
  gunMarks: Partial<Record<GunId, number>>;
  /** Tier of each yard line that has evolved past Tier I; every copy of the line shares it. */
  tiers: Partial<Record<LineId, number>>;
  houseTier: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  houseHp: number;
  houseMax: number;
  fenceOwned: boolean;
  fenceHp: number;
  fenceMax: number;
  fence2Owned: boolean;
  fence2Hp: number;
  fence2Max: number;
  fence3Owned: boolean;
  fence3Hp: number;
  fence3Max: number;
  fenceMaterial: FenceMaterial;
  glueOwned: boolean;
  spikesOwned: boolean;
  tallNetOwned: boolean;
  snapOwned: boolean;
  /** Reset timer of each Snap Trap bought. */
  snapReadys: number[];
  popPotsOwned: boolean;
  /** Whether each Pop Pots has burst this wave. */
  popPotsSpent: boolean[];
  thumperOwned: boolean;
  thumperCd: number;
  sprinklerOwned: boolean;
  /** Sprinklers bought. */
  sprinklers: number;
  sprinklerCd: number;
  zapPoleOwned: boolean;
  /** One cooldown per Zap Pole bought. */
  zapPoleCds: number[];
  lobPotOwned: boolean;
  lobPotCds: number[];
  deepFootOwned: boolean;
  yardLampOwned: boolean;
  scarecrowOwned: boolean;
  /** Health of each Scarecrow bought. */
  scarecrowHps: number[];
  beeBoxOwned: boolean;
  beeBoxCds: number[];
  repairBenchOwned: boolean;
  lookoutBellOwned: boolean;
  burnerVentOwned: boolean;
  /** Burner Vents bought. */
  burnerVents: number;
  burnerCd: number;
  saltRingOwned: boolean;
  towerOwned: boolean;
  towerCds: number[];
  /** Copies bought of each piece without a per-copy array of its own (Glue Patch, Snap Trap, Watchtower...). */
  copyCounts: Partial<Record<PieceId, number>>;
  roof2Owned: boolean;
  roof2Cd: number;
  searchlightsOwned: boolean;
  /** Flood Lights on the house: they light the lawn during night attacks. */
  floodLightOwned: boolean;
  nailOwned: boolean;
  /** Health of each Nail Post bought, first post first. */
  nailHps: number[];
  nailMax: number;
  nailWebbed: number;
  dustTimer: number;
  bridges: Bridge[];
  slimeTrails: SlimeTrail[];
  rumbleMarks: RumbleMark[];
  sporePatches: SporePatch[];
  bugBombs: number;
  patchKits: number;
  picnicDecoys: number;
  decoyX: number;
  decoyY: number;
  decoyLife: number;
  lanceHold: number;
  lanceTargetId: number;
  aimX: number;
  aimY: number;
  fireCd: number;
  nailCds: number[];
  roofCd: number;
  bossCd: number;
  nextId: number;
  rng: number;
  losses: number;
  bugs: Bug[];
  shots: Shot[];
  drops: Drop[];
  clouds: Cloud[];
  zapFlashes: ZapFlash[];
  fenceChips: FenceChip[];
  fenceWear: Record<FenceRowId, number[]>;
  spawned: number;
  stars: number[];
  /** Rematch stars by Rematch wave: Spring's 1-50 first, then Summer's, Autumn's and Winter's (`wave - 51`). */
  rematchStars: number[];
  /** Furthest season reached, 1-4: opens tiers and prices Credit packs. */
  season: number;
  trophies: string[];
  message: string;
  /** Outcome of the last settled wave. Optional for saves made before it was recorded. */
  waveOutcome?: "won" | "lost";
  paidOut: boolean;
  lastGain: number;
  shedTab: "offense" | "defense" | "repairs" | "helpers" | "store";
  /** In-app purchases and ads (native builds). Kept across Start over. */
  store: StoreLedger;
  guide: Record<BugKind, GuideEntry>;
  guideNews: BugKind[];
  familyBonus: string[];
  lastActiveAt: number;
  pendingCatch: number;
  dailyDay: string;
  dailyGoals: DailyGoal[];
  dailyCrateClaimed: boolean;
  streak: number;
  streakDay: string;
  streakGraceUsed: boolean;
  uiReturn: Phase;
  guideFocus: BugKind | "";
  /** campaign | rematch (a season's Rematch, waves 51-250) | longNight (endless) | weekly (the week's boss). */
  mode: PlayMode;
  /** Player preference; forced on in every Rematch, The Long Night and the weekly boss. */
  liveYard: boolean;
  /** Owned defenses currently placed in the yard (Live Yard can toggle these mid-wave). */
  liveSlots: LiveSlots;
  /** Arrange yard: the slot each owned defense copy stands in, or null while stored in the shed. */
  yardLayout: YardLayout;
  /** Credits paid for each owned purchase, so a sale refunds a share of what was really paid. */
  paid: PaidLedger;
  /** Per item, how many of its oldest ledger prices are estimates from a save made before prices were recorded. */
  paidEstimated: Record<string, number>;
  /** Purchases since the last wave started, newest last. Undo takes them back in full. */
  undo: UndoEntry[];
  /** Campaign or Rematch wave to restore when leaving The Long Night or the weekly boss. */
  campaignWave: number;
  /** The mode The Long Night and the weekly boss hand back to: the campaign and Rematch both number waves past 50. */
  longNightReturn: PlayMode;
  campaignPhase: Phase;
  longNightWave: number;
  longNightBest: number;
  /** The ISO week ("2026-W52") of the last weekly boss won, or "". */
  weeklyWon: string;
  /** Blueprints from weekly bosses not yet spent: each halves the next Tier or Mk step. */
  weeklyBlueprints: number;
  /** The weekly fight's skins: the last wave of the furthest season cleared when it started. */
  weeklyLevel: number;
  /** The ISO week the current weekly fight started in; its win counts for that week. */
  weeklyWeek: string;
  /** Player preference: show the full wave info boxes. Hidden by default so they don't cover bugs. */
  hudOpen: boolean;
  /** Profile, audio, accessibility and gameplay choices. Kept across Start over. */
  settings: Settings;
}

export { FENCE_Y, FENCE2_Y, FENCE3_Y };
/** Picket health of each fence row; rebuilds scale these, never a row's current max. */
export const FENCE_BASE = { fence: 230, fence2: 320, fence3: 360 } as const;
export const HOUSE_Y = 690;
/** Free house patch after a loss; below 50% so the retry can't earn more than one star. */
export const EMERGENCY_PATCH = 0.4;
/** Helper turret: chips nearby bugs. The held gun still has to do the real work. */
export const ZAP_POLE_RANGE = 148;
export function zapPoleRange(): number {
  return ZAP_POLE_RANGE;
}
export const ZAP_POLE_DAMAGE = 4;
export const ZAP_POLE_JUMPS = 2;
/** Seconds a Zap Pole lightning arc stays on screen. */
export const ZAP_FLASH_LIFE = 0.5;
export const SPRINKLER_RANGE = 70;
export function sprinklerRange(): number {
  return SPRINKLER_RANGE;
}
/** Screen distance from the crosshair within which the Glow Lance can hit a bug. */
export const LANCE_AIM_REACH = 70;
export const RUMBLE_SPOTS = [
  { x: 90, y: 460 },
  { x: 195, y: 500 },
  { x: 300, y: 460 },
];

export function emptyPending(): Record<ElementId, number> {
  return { waxolith: 0, chitinium: 0, carapacine: 0, swarmium: 0, queenstone: 0 };
}

export function newGame(): GameState {
  return {
    version: SAVE_VERSION,
    phase: "play",
    wave: 1,
    time: 0,
    credits: 0,
    pending: emptyPending(),
    kills: 0,
    bounty: 0,
    gunId: "pellet",
    ownedGuns: ["pellet"],
    gunLevels: { pellet: 1 },
    gunMarks: {},
    tiers: {},
    houseTier: 1,
    houseHp: 100,
    houseMax: 100,
    fenceOwned: false,
    fenceHp: 0,
    fenceMax: FENCE_BASE.fence,
    fence2Owned: false,
    fence2Hp: 0,
    fence2Max: FENCE_BASE.fence2,
    fence3Owned: false,
    fence3Hp: 0,
    fence3Max: FENCE_BASE.fence3,
    fenceMaterial: "picket",
    glueOwned: false,
    spikesOwned: false,
    tallNetOwned: false,
    snapOwned: false,
    snapReadys: [],
    popPotsOwned: false,
    popPotsSpent: [],
    thumperOwned: false,
    thumperCd: 0,
    sprinklerOwned: false,
    sprinklers: 0,
    sprinklerCd: 0,
    zapPoleOwned: false,
    zapPoleCds: [],
    lobPotOwned: false,
    lobPotCds: [],
    deepFootOwned: false,
    yardLampOwned: false,
    scarecrowOwned: false,
    scarecrowHps: [],
    beeBoxOwned: false,
    beeBoxCds: [],
    repairBenchOwned: false,
    lookoutBellOwned: false,
    burnerVentOwned: false,
    burnerVents: 0,
    burnerCd: 0,
    saltRingOwned: false,
    towerOwned: false,
    towerCds: [],
    copyCounts: {},
    roof2Owned: false,
    roof2Cd: 0,
    searchlightsOwned: false,
    floodLightOwned: false,
    nailOwned: false,
    nailHps: [],
    nailMax: 80,
    nailWebbed: 0,
    dustTimer: 0,
    bridges: [],
    slimeTrails: [],
    rumbleMarks: [],
    sporePatches: [],
    bugBombs: 0,
    patchKits: 0,
    picnicDecoys: 0,
    decoyX: mapLaneX(195),
    decoyY: 360,
    decoyLife: 0,
    lanceHold: 0,
    lanceTargetId: 0,
    aimX: mapLaneX(195),
    aimY: 220,
    fireCd: 0,
    nailCds: [],
    roofCd: 0,
    bossCd: 3.5,
    nextId: 1,
    rng: 1234567,
    losses: 0,
    bugs: [],
    shots: [],
    drops: [],
    clouds: [],
    zapFlashes: [],
    fenceChips: [],
    fenceWear: emptyWear(),
    spawned: 0,
    stars: [],
    rematchStars: [],
    season: 1,
    trophies: [],
    message: "",
    paidOut: false,
    lastGain: 0,
    shedTab: "offense",
    store: emptyLedger(),
    guide: emptyGuide(),
    guideNews: [],
    familyBonus: [],
    lastActiveAt: Date.now(),
    pendingCatch: 0,
    dailyDay: "",
    dailyGoals: [],
    dailyCrateClaimed: false,
    streak: 0,
    streakDay: "",
    streakGraceUsed: false,
    uiReturn: "shed",
    guideFocus: "",
    mode: "campaign",
    liveYard: false,
    liveSlots: emptyLiveSlots(false),
    yardLayout: {},
    paid: {},
    paidEstimated: {},
    undo: [],
    campaignWave: 1,
    campaignPhase: "shed",
    longNightReturn: "campaign",
    weeklyWon: "",
    weeklyBlueprints: 0,
    weeklyLevel: 0,
    weeklyWeek: "",
    longNightWave: 1,
    longNightBest: 0,
    hudOpen: false,
    settings: defaultSettings(),
  };
}

/** Picks the screen to open on after a load, routing through the Overnight Catch when Credits are waiting. */
export function phaseAfterLoad(state: GameState, now = Date.now()): void {
  const onCatch = state.phase === "catch";
  const wasPlaying = state.phase === "play" || state.phase === "resume" || (onCatch && state.uiReturn === "resume");
  let back: Phase = onCatch ? state.uiReturn : state.phase;
  if (back === "play" || back === "catch" || back === "guide" || back === "daily" || back === "seasons") back = "shed";
  if (wasPlaying) back = "resume";
  state.pendingCatch = computeOvernight(state, now).credits;
  if (state.pendingCatch > 0) {
    // The catch paid for what stood in the yard overnight, so those purchases are kept.
    clearUndo(state);
    state.uiReturn = back;
    state.phase = "catch";
    return;
  }
  if (wasPlaying || onCatch) state.phase = back;
  touchActivity(state, now);
}

export function migrateSave(raw: GameState): GameState {
  const base = newGame();
  const merged = { ...base, ...raw, version: SAVE_VERSION };
  if (!merged.ownedGuns?.length) merged.ownedGuns = ["pellet"];
  if (!merged.gunId || !(merged.gunId in GUNS)) merged.gunId = "pellet";
  // v17: before it one level was shared by every gun; each owned gun keeps it.
  const shared = (raw as Partial<GameState> & { gunLevel?: number }).gunLevel;
  if (!raw.gunLevels || typeof raw.gunLevels !== "object") {
    merged.gunLevels = Object.fromEntries(merged.ownedGuns.map((gun) => [gun, Math.max(1, Math.min(MAX_GUN_LEVEL, shared ?? 1))]));
  } else merged.gunLevels = { ...raw.gunLevels };
  delete (merged as Partial<GameState> & { gunLevel?: number }).gunLevel;
  if (!raw.gunMarks || typeof raw.gunMarks !== "object") merged.gunMarks = {};
  if (!raw.tiers || typeof raw.tiers !== "object") merged.tiers = {};
  if (!merged.clouds) merged.clouds = [];
  if (!merged.zapFlashes) merged.zapFlashes = [];
  if (!merged.fenceChips) merged.fenceChips = [];
  if (!raw.fenceWear) merged.fenceWear = emptyWear();
  if (!merged.trophies) merged.trophies = [];
  if (!merged.bridges) merged.bridges = [];
  if (!merged.slimeTrails) merged.slimeTrails = [];
  if (!merged.rumbleMarks) merged.rumbleMarks = [];
  if (!merged.sporePatches) merged.sporePatches = [];
  if (!merged.shedTab) merged.shedTab = "offense";
  // Added in v15; v13 and v14 saves start with an empty ledger. v26 adds the Pro fields and keeps Remove ads apart.
  merged.store = migrateLedger(raw.store);
  if (!merged.fenceMaterial) merged.fenceMaterial = "picket";
  if (merged.houseTier < 1) merged.houseTier = 1;
  if (merged.bugBombs == null) merged.bugBombs = 0;
  if (merged.patchKits == null) merged.patchKits = 0;
  if (merged.picnicDecoys == null) merged.picnicDecoys = 0;
  if (merged.lanceHold == null) merged.lanceHold = 0;
  if (merged.lanceTargetId == null) merged.lanceTargetId = 0;
  if (merged.decoyLife == null) merged.decoyLife = 0;
  if (!merged.guide) merged.guide = emptyGuide();
  else {
    const filled = emptyGuide();
    for (const kind of Object.keys(filled) as BugKind[]) {
      filled[kind] = merged.guide[kind] ?? filled[kind];
    }
    merged.guide = filled;
  }
  if (!merged.guideNews) merged.guideNews = [];
  if (!merged.familyBonus) merged.familyBonus = [];
  if (!merged.lastActiveAt) merged.lastActiveAt = Date.now();
  if (merged.pendingCatch == null) merged.pendingCatch = 0;
  if (!merged.dailyDay) merged.dailyDay = "";
  if (!merged.dailyGoals) merged.dailyGoals = [];
  if (merged.dailyCrateClaimed == null) merged.dailyCrateClaimed = false;
  if (merged.streak == null) merged.streak = 0;
  if (!merged.streakDay) merged.streakDay = "";
  if (merged.streakGraceUsed == null) merged.streakGraceUsed = false;
  if (!merged.uiReturn) merged.uiReturn = "shed";
  if (merged.guideFocus == null) merged.guideFocus = "";
  // v19: before it Year Two played waves 51-100 in its own mode and kept its stars after the campaign's. It is now
  // Spring Rematch, whose stars live apart so campaign waves 51+ can be Summer.
  const oldMode = (raw as { mode?: string }).mode;
  if ((raw.version ?? 0) < 19) {
    if (oldMode === "yearTwo" || (!oldMode && merged.wave > CAMPAIGN_MAX)) merged.mode = "rematch";
    const stars = Array.isArray(raw.stars) ? raw.stars : [];
    merged.stars = stars.slice(0, CAMPAIGN_MAX);
    merged.rematchStars = stars.slice(CAMPAIGN_MAX, REMATCH_MAX);
    merged.season = (merged.stars[CAMPAIGN_MAX - 1] ?? 0) > 0 ? 2 : 1;
  }
  if (!Array.isArray(merged.rematchStars)) merged.rematchStars = [];
  // v20: before it a campaign never passed wave 50, so a stored wave past it meant Spring Rematch.
  if (raw.longNightReturn !== "campaign" && raw.longNightReturn !== "rematch") {
    merged.longNightReturn = (raw.version ?? 0) < 20 && (merged.campaignWave ?? 0) > CAMPAIGN_MAX ? "rematch" : "campaign";
  }
  merged.season = seasonReached(merged);
  if (!merged.mode) merged.mode = merged.wave > CAMPAIGN_MAX ? "rematch" : "campaign";
  // v28: after the v27 grants migration and after Year Two mode names are normalized, seed the per-mode interstitial count once.
  if ((raw.version ?? 0) < 28) seedAdLevelsFromLegacy(merged.store, merged);
  // v29: pending pack quotes gain checkout IDs in migrateLedger; older quotes stay without IDs.
  if (merged.liveYard == null) merged.liveYard = false;
  // The weekly boss keeps the player's Live Yard preference; liveYardActive forces it on during the fight.
  if (merged.mode !== "campaign" && merged.mode !== "weekly") merged.liveYard = true;
  if (typeof merged.weeklyWon !== "string") merged.weeklyWon = "";
  if (!Number.isFinite(merged.weeklyBlueprints) || merged.weeklyBlueprints < 0) merged.weeklyBlueprints = 0;
  if (!Number.isFinite(merged.weeklyLevel) || merged.weeklyLevel < 0) merged.weeklyLevel = 0;
  if (typeof merged.weeklyWeek !== "string") merged.weeklyWeek = "";
  if (merged.mode === "weekly" && !merged.weeklyWeek) merged.weeklyWeek = weekKey(Date.now());
  const hadSlots = Boolean(raw.liveSlots);
  if (!merged.liveSlots) merged.liveSlots = emptyLiveSlots(false);
  for (const key of Object.keys(emptyLiveSlots()) as LiveSlotKey[]) {
    if (merged.liveSlots[key] == null) merged.liveSlots[key] = false;
  }
  if (!hadSlots) {
    // First migrate onto Live Yard: place everything already owned.
    for (const key of Object.keys(emptyLiveSlots()) as LiveSlotKey[]) {
      if (ownedDefense(merged, key)) merged.liveSlots[key] = true;
    }
  }
  if (merged.campaignWave == null || merged.campaignWave < 1) {
    merged.campaignWave = merged.mode === "longNight" ? Math.min(merged.wave, REMATCH_LAST) : merged.wave;
  }
  if (!merged.campaignPhase) merged.campaignPhase = "shed";
  if (merged.longNightWave == null || merged.longNightWave < 1) merged.longNightWave = 1;
  if (merged.longNightBest == null) merged.longNightBest = 0;
  // Before v14 this lived in its own storage key; every save starts hidden again.
  if (typeof merged.hudOpen !== "boolean") merged.hudOpen = false;
  // v25: settings arrive as defaults; a later settings shape migrates inside migrateSettings by its own version.
  merged.settings = (raw.version ?? 0) < 25 ? defaultSettings() : migrateSettings(raw.settings);
  // Before v12 each of these was a single piece with its own health and cooldown fields.
  const single = raw as Partial<GameState> & { nailHp?: number; nailCd?: number; zapPoleCd?: number };
  if (!Array.isArray(single.nailHps)) merged.nailHps = single.nailOwned ? [single.nailHp ?? merged.nailMax] : [];
  if (!Array.isArray(single.nailCds) || merged.nailCds.length !== merged.nailHps.length) merged.nailCds = merged.nailHps.map(() => 0);
  if (!Array.isArray(single.zapPoleCds)) merged.zapPoleCds = single.zapPoleOwned ? [single.zapPoleCd ?? 0] : [];
  if (single.sprinklers == null) merged.sprinklers = single.sprinklerOwned ? 1 : 0;
  // Before v13 the Burner Vent was a one-off, and every piece stood in its default slot.
  if (single.burnerVents == null) merged.burnerVents = single.burnerVentOwned ? 1 : 0;
  // v22: before it every other piece was a one-off with single cooldown and health fields, and the yard had fixed slots.
  const oneOff = raw as Partial<GameState> & { snapReady?: number; lobPotCd?: number; towerCd?: number; beeBoxCd?: number; scarecrowHp?: number };
  if (!raw.copyCounts || typeof raw.copyCounts !== "object") {
    merged.copyCounts = {};
    for (const [piece, flag] of Object.entries(ONE_OFF_FLAGS) as [PieceId, keyof GameState][]) if (raw[flag]) merged.copyCounts[piece] = 1;
  }
  if (!Array.isArray(oneOff.snapReadys)) merged.snapReadys = [oneOff.snapReady ?? 0];
  if (!Array.isArray(oneOff.popPotsSpent)) merged.popPotsSpent = [false];
  if (!Array.isArray(oneOff.lobPotCds)) merged.lobPotCds = [oneOff.lobPotCd ?? 0];
  if (!Array.isArray(oneOff.towerCds)) merged.towerCds = [oneOff.towerCd ?? 0];
  if (!Array.isArray(oneOff.beeBoxCds)) merged.beeBoxCds = [oneOff.beeBoxCd ?? 0];
  if (!Array.isArray(oneOff.scarecrowHps)) merged.scarecrowHps = [oneOff.scarecrowHp ?? 90];
  for (const key of ["snapReady", "popPotsUsed", "lobPotCd", "towerCd", "beeBoxCd", "scarecrowHp"]) delete (merged as Record<string, unknown>)[key];
  syncCopyState(merged);
  if (!raw.yardLayout || typeof raw.yardLayout !== "object") merged.yardLayout = {};
  if ((raw.version ?? 0) < 22) migrateLegacyLayout(merged, merged.yardLayout);
  if (merged.phase === "arrange") merged.phase = "shed";
  if (merged.uiReturn === "arrange") merged.uiReturn = "shed";
  settleYard(merged);
  // Before v16 nothing recorded what was paid. Shed prices have risen up to 3x, so owned items count at half of today's price.
  const hadLedger = Boolean(raw.paid) && typeof raw.paid === "object" && !Array.isArray(raw.paid);
  if (!hadLedger) merged.paid = {};
  if (!hadLedger || !raw.paidEstimated || typeof raw.paidEstimated !== "object") merged.paidEstimated = {};
  if ((raw.version ?? 0) < 17 || (hadLedger && "gun" in merged.paid)) migrateGunLedger(merged);
  backfillLedger(merged, !hadLedger);
  // An undo entry holds raw field values from the build that wrote it, so it never crosses an update.
  const sameBuild = (raw.version ?? 0) === SAVE_VERSION;
  const suspended = merged.phase === "catch" || merged.phase === "guide" || merged.phase === "daily" || merged.phase === "seasons";
  const midWave = merged.phase === "play" || merged.phase === "resume" || (suspended && merged.uiReturn === "resume");
  merged.undo = sameBuild && !midWave && Array.isArray(raw.undo) ? raw.undo.filter(validUndoEntry) : [];
  // v18: Tall Netting, Deep Footing, the Lookout Bell and the Repair Bench are built into other pieces.
  // Owned ones refund what was paid for them, once.
  if ((raw.version ?? 0) < 18) {
    const retired = retireItems(merged, (item) => retiredRefund(merged, item));
    if (retired.items.length) {
      merged.message = `Seed Shed was reorganized: ${retired.items.map((item) => RETIRED_NAMES[item]).join(", ")} ${retired.items.length > 1 ? "are" : "is"} now built in. +${retired.credits} Credits refunded.`;
    }
  }
  dropRetiredLedger(merged);
  // A preview build let a sold-and-rebought fence stack its rebuild bonus; put every row back on its base.
  const version = raw.version ?? 0;
  const offBase = (["fence", "fence2", "fence3"] as const).some((row) => merged[`${row}Owned`] && merged[`${row}Max`] !== fenceMaxFor(merged.fenceMaterial, FENCE_BASE[row]));
  if (version >= 10 && version < 16 && offBase) rescaleFences(merged);
  delete (merged as typeof single).nailHp;
  delete (merged as typeof single).nailCd;
  delete (merged as typeof single).zapPoleCd;
  if ((raw.version ?? 0) < 10 && merged.fenceOwned) rescaleFences(merged);
  if ((raw.version ?? 0) < 12) restartChangedWave(merged);
  const resultScreen =
    merged.phase === "result" ||
    ((merged.phase === "catch" || merged.phase === "guide" || merged.phase === "daily" || merged.phase === "seasons") && merged.uiReturn === "result");
  if (merged.waveOutcome !== "won" && merged.waveOutcome !== "lost") {
    delete merged.waveOutcome;
    if (resultScreen) merged.waveOutcome = waveLost(merged) ? "lost" : "won";
  }
  if (typeof merged.message === "string" && merged.message.startsWith("Dot's Shed was reorganized:")) {
    merged.message = merged.message.replace("Dot's Shed", "Seed Shed");
  }
  ensureDaily(merged);
  return merged;
}

/** Whether the last settled wave was lost, including saves from before the outcome was stored. */
export function waveLost(state: GameState): boolean {
  if (state.waveOutcome === "lost" || state.waveOutcome === "won") return state.waveOutcome === "lost";
  const message = typeof state.message === "string" ? state.message : "";
  if (message.startsWith("The house fell") || message.startsWith("The Long Night ends") || state.houseHp <= 0) return true;
  // A campaign or Rematch win always awards a star.
  return state.mode !== "longNight" && state.paidOut && Array.isArray(state.stars) && Array.isArray(state.rematchStars) && waveStar(state) <= 0;
}

/** Every wave plan changed in v12 (closing swarms, Year Two Ironbacks), so a wave saved mid-fight starts over with the yard mended. */
function restartChangedWave(state: GameState): void {
  const midWave = state.phase === "play" || state.phase === "resume" || state.uiReturn === "resume";
  if (!midWave) return;
  const { phase } = state;
  if (phase !== "play" && phase !== "resume" && phase !== "catch") return;
  mendYard(state);
  startWave(state);
  state.phase = phase;
}

function mendYard(state: GameState): void {
  if (state.fenceOwned) state.fenceHp = state.fenceMax;
  if (state.fence2Owned) state.fence2Hp = state.fence2Max;
  if (state.fence3Owned) state.fence3Hp = state.fence3Max;
  state.nailHps = state.nailHps.map(() => state.nailMax);
  state.scarecrowHps = state.scarecrowHps.map(() => scarecrowMax(state));
  state.houseHp = state.houseMax;
}

export function liveYardActive(state: GameState): boolean {
  return state.liveYard || state.mode !== "campaign";
}

export function defenseActive(state: GameState, key: LiveSlotKey): boolean {
  if (!ownedDefense(state, key)) return false;
  if (!placedSpots(state, key).some(Boolean)) return false;
  if (!liveYardActive(state)) return true;
  return Boolean(state.liveSlots[key]);
}

export function ownedDefense(state: GameState, key: LiveSlotKey): boolean {
  switch (key) {
    case "glue":
      return state.glueOwned;
    case "snap":
      return state.snapOwned;
    case "popPots":
      return state.popPotsOwned;
    case "thumper":
      return state.thumperOwned;
    case "nail":
      return state.nailOwned;
    case "sprinkler":
      return state.sprinklerOwned;
    case "zapPole":
      return state.zapPoleOwned;
    case "lobPot":
      return state.lobPotOwned;
    case "yardLamp":
      return state.yardLampOwned;
    case "scarecrow":
      return state.scarecrowOwned;
    case "beeBox":
      return state.beeBoxOwned;
    case "burnerVent":
      return state.burnerVentOwned;
    case "saltRing":
      return state.saltRingOwned;
  }
}

/** When a defense is first bought, place it in the yard. */
export function placeLiveSlot(state: GameState, key: LiveSlotKey): void {
  state.liveSlots[key] = true;
}

export function toggleLiveSlot(state: GameState, key: LiveSlotKey): string {
  if (!liveYardActive(state)) return "Live Yard is off";
  if (!ownedDefense(state, key)) return "Not owned";
  state.liveSlots[key] = !state.liveSlots[key];
  if (key === "nail" && state.liveSlots.nail) state.nailHps = state.nailHps.map((hp) => (hp <= 0 ? state.nailMax : hp));
  if (key === "scarecrow" && state.liveSlots.scarecrow) state.scarecrowHps = state.scarecrowHps.map((hp) => (hp <= 0 ? scarecrowMax(state) : hp));
  return state.liveSlots[key] ? "Placed" : "Pulled";
}

export function syncLiveSlotsFromOwned(state: GameState): void {
  if (!liveYardActive(state)) {
    for (const key of Object.keys(emptyLiveSlots()) as LiveSlotKey[]) {
      if (ownedDefense(state, key)) state.liveSlots[key] = true;
    }
  }
}

export function longNightUnlocked(state: GameState): boolean {
  return (state.stars[LONG_NIGHT_UNLOCK_WAVE - 1] ?? 0) > 0 || state.longNightBest > 0 || state.mode === "longNight";
}

/** Stars for `wave` in the mode being played: Rematch keeps its own, and the weekly boss gives none. */
export function waveStar(state: Pick<GameState, "mode" | "wave" | "stars" | "rematchStars">, wave = state.wave): number {
  if (state.mode === "weekly") return 0;
  return (state.mode === "rematch" ? state.rematchStars[wave - CAMPAIGN_MAX - 1] : state.stars[wave - 1]) ?? 0;
}

function setWaveStar(state: GameState, stars: number): void {
  const list = state.mode === "rematch" ? state.rematchStars : state.stars;
  const index = state.mode === "rematch" ? state.wave - CAMPAIGN_MAX - 1 : state.wave - 1;
  list[index] = Math.max(list[index] ?? 0, stars);
  if (state.mode === "campaign") {
    const next = seasonAfterClearing(state.wave);
    if (next) state.season = Math.max(seasonReached(state), next);
  }
}

/** The campaign wave that continuing the campaign starts. */
export function campaignResumeWave(state: Pick<GameState, "stars">): number {
  return 1 + firstUncleared(state.stars, CAMPAIGN_LAST);
}

/** Back to the campaign at its first uncleared wave (Summer, once Spring is done). */
export function resumeCampaign(state: GameState, seasonId?: number): void {
  const wave = campaignResumeWave(state);
  if (seasonId !== undefined) {
    const season = SEASONS.find((item) => item.id === seasonId);
    if (!season || !season.playable || season.id > seasonReached(state) || wave < season.first || wave > season.last) return;
  }
  state.mode = "campaign";
  state.wave = wave;
  state.campaignWave = state.wave;
  syncLiveSlotsFromOwned(state);
  startWave(state);
}

/** A season's Rematch opens once the season is cleared. Spring's also opens on reaching Summer, as it always has. */
export function rematchUnlocked(state: GameState, season = 1): boolean {
  const last = SEASONS[season - 1]?.last;
  if (!last) return false;
  if ((state.stars[last - 1] ?? 0) > 0) return true;
  if (state.mode === "rematch" && rematchSeason(state.wave) === season) return true;
  return season === 1 && seasonReached(state) > 1;
}

/** Rematch waves of `season` cleared, 0-50. */
export function rematchCleared(state: Pick<GameState, "rematchStars">, season: number): number {
  const from = rematchFirst(season) - CAMPAIGN_MAX - 1;
  return state.rematchStars.slice(from, from + CAMPAIGN_MAX).filter((stars) => stars > 0).length;
}

/** First wave in `stars` (from `first`) not yet cleared, else the last one. */
function firstUncleared(stars: number[], count: number): number {
  for (let i = 0; i < count; i++) if (!(stars[i] > 0)) return i;
  return count - 1;
}

/** A season's Rematch picks up at its first uncleared wave, wherever the campaign is. */
export function enterRematch(state: GameState, season = 1): void {
  const first = rematchFirst(season);
  state.mode = "rematch";
  state.liveYard = true;
  state.wave = first + firstUncleared(state.rematchStars.slice(first - CAMPAIGN_MAX - 1), CAMPAIGN_MAX);
  state.campaignWave = state.wave;
  syncLiveSlotsFromOwned(state);
  startWave(state);
}

export function enterLongNight(state: GameState): void {
  if (state.mode !== "longNight") {
    state.campaignWave = state.wave;
    state.longNightReturn = state.mode;
    state.campaignPhase = state.phase === "play" ? "shed" : state.phase;
  }
  state.mode = "longNight";
  state.liveYard = true;
  state.longNightWave = Math.max(1, state.longNightWave || 1);
  syncLiveSlotsFromOwned(state);
  startWave(state);
}

/** Whether the weekly boss can be fought now, or why not. */
export function weeklyLock(state: GameState, now = Date.now()): string | null {
  if (!weeklyUnlocked(state)) return "Clear Spring to meet the weekly boss";
  if (weeklyBeaten(state, now)) return "Beaten this week";
  if (state.mode === "longNight") return "Leave The Long Night first";
  return null;
}

/** Fights this week's boss, away from the campaign or Rematch wave the player is on. */
export function enterWeekly(state: GameState, now = Date.now()): boolean {
  if (weeklyLock(state, now)) return false;
  if (state.mode !== "weekly") {
    state.campaignWave = state.wave;
    state.longNightReturn = state.mode;
    state.campaignPhase = state.phase === "play" ? "shed" : state.phase;
  }
  state.mode = "weekly";
  state.wave = weeklyWave(state, now);
  state.weeklyLevel = weeklyLevel(state);
  state.weeklyWeek = weekKey(now);
  syncLiveSlotsFromOwned(state);
  startWave(state);
  return true;
}

export function leaveWeekly(state: GameState): void {
  if (state.mode !== "weekly") return;
  delete state.waveOutcome;
  state.mode = state.longNightReturn === "rematch" ? "rematch" : "campaign";
  state.wave = Math.max(1, state.campaignWave || 1);
  if (state.mode === "rematch") state.liveYard = true;
  else if (!state.liveYard) syncLiveSlotsFromOwned(state);
  state.phase = "shed";
  state.message = "Back from the weekly boss.";
}

export function leaveLongNight(state: GameState): void {
  delete state.waveOutcome;
  state.mode = state.longNightReturn === "rematch" ? "rematch" : "campaign";
  state.wave = Math.max(1, state.campaignWave || 1);
  if (state.mode === "rematch") state.liveYard = true;
  state.phase = "shed";
  state.message = `Back from The Long Night. Best night ${state.longNightBest}.`;
}

export function startWave(state: GameState): void {
  ensureDaily(state);
  clearUndo(state);
  state.guideNews = [];
  state.phase = "play";
  state.time = 0;
  state.bugs = [];
  state.shots = [];
  state.drops = [];
  state.clouds = [];
  state.zapFlashes = [];
  state.fenceChips = [];
  resetMendedWear(state);
  state.bridges = [];
  state.slimeTrails = [];
  state.rumbleMarks = [];
  state.sporePatches = [];
  state.decoyLife = 0;
  state.lanceHold = 0;
  state.lanceTargetId = 0;
  state.spawned = 0;
  state.paidOut = false;
  delete state.waveOutcome;
  state.lastGain = 0;
  state.fireCd = 0;
  state.nailCds = state.nailHps.map(() => 0);
  state.roofCd = 0;
  state.bossCd = 3.5;
  state.snapReadys = state.snapReadys.map(() => 0);
  state.sprinklerCd = 0;
  state.zapPoleCds = state.zapPoleCds.map(() => 0);
  state.lobPotCds = state.lobPotCds.map(() => 0);
  state.thumperCd = 0;
  state.beeBoxCds = state.beeBoxCds.map(() => 0);
  state.burnerCd = 0;
  state.towerCds = state.towerCds.map(() => 0);
  state.roof2Cd = 0;
  state.popPotsSpent = state.popPotsSpent.map(() => false);
  state.nailWebbed = 0;
  state.dustTimer = 0;
  state.pending = emptyPending();
  state.message = "";
  if (defenseActive(state, "scarecrow")) state.scarecrowHps = state.scarecrowHps.map(() => scarecrowMax(state));
}

/** 0-1 strength of the SWARM banner: it shows a little before the closing rush and fades once the last of it is in. */
export function swarmCue(state: GameState): number {
  if (state.phase !== "play") return 0;
  const shown = state.time - (swarmStart(getWavePlan(state)) - FINAL_SWARM.warn);
  const end = FINAL_SWARM.warn + FINAL_SWARM.spread;
  if (!(shown >= 0 && shown <= end)) return 0;
  return Math.min(1, shown / 0.3, (end - shown) / 0.5);
}

/** The wave number clear bonuses and bounty crates pay by: the night, the weekly fight's skins, else the wave. */
function payWave(state: GameState): number {
  if (state.mode === "longNight") return state.longNightWave;
  if (state.mode === "weekly") return Math.max(state.wave, state.weeklyLevel || state.wave);
  return state.wave;
}

/** Credits for the wave's drops, plus the clear bonus when the wave was held. */
export function convertPending(state: GameState, cleared = true): number {
  let gained = 0;
  (Object.keys(state.pending) as ElementId[]).forEach((id) => {
    const count = state.pending[id];
    if (!count) return;
    if (id === "queenstone") gained += count;
    else gained += count * ELEMENTS[id].credits;
    state.pending[id] = 0;
  });
  const waveNum = payWave(state);
  const share = state.mode === "weekly" ? WEEKLY_PAY : nightAttack(state) ? 1 + NIGHT.clearBonus : 1;
  if (cleared) gained += Math.round((ECONOMY.clearBase + ECONOMY.clearPerWave * waveNum) * share);
  state.credits += gained;
  return gained;
}

export function tick(state: GameState, dt: number, fireHeldGun = true): void {
  if (state.phase !== "play") return;
  state.time += dt;
  if (state.dustTimer > 0) state.dustTimer -= dt;
  if (state.nailWebbed > 0) state.nailWebbed -= dt;
  spawnDue(state);
  moveBugs(state, dt);
  fireGun(state, dt, fireHeldGun);
  fireTurrets(state, dt);
  bumpZapFlashes(state, dt);
  bumpFenceChips(state, dt);
  fireRoof(state, dt);
  moveShots(state, dt);
  bumpDrops(state, dt);
  bumpClouds(state, dt);
  bumpSlime(state, dt);
  bumpSpores(state, dt);
  if (state.decoyLife > 0) {
    // Saved or resized decoys also stay clear of the house.
    const decoy = decoyPosition(state.houseTier, fenceRow(state), state.decoyX, state.decoyY);
    state.decoyX = decoy.x;
    state.decoyY = decoy.y;
    state.decoyLife -= dt;
  }
  mendFences(state, dt);
  bossLogic(state, dt);
  checkEnd(state);
}

function spawnDue(state: GameState): void {
  const plan = getWavePlan(state);
  while (state.spawned < plan.length && plan[state.spawned].at <= state.time) {
    const spawn = plan[state.spawned++];
    const bug = addBug(state, spawn.kind, mapLaneX(spawn.x), spawn.kind === "cicada" ? 420 : 36);
    bug.bonus = spawn.bonus;
    bug.ironback = spawn.ironback;
    if (spawn.hpScale) {
      bug.hp = Math.round(bug.hp * spawn.hpScale);
      bug.maxHp = bug.hp;
    }
    if (spawn.ironback) {
      const toughness = LATE.ironbackHp + Math.min(LATE.ironbackHpCap, lateDepth(state) * LATE.ironbackHpPerWave);
      bug.hp *= toughness + lanceDepth(state) * LATE.lanceIronbackHpPerWave;
      bug.maxHp = bug.hp;
    }
  }
}

function addBug(state: GameState, kind: BugKind, x: number, y: number): Bug {
  const def = BUGS[kind];
  const mercy = state.losses >= 2 ? Math.max(0.85, 1 - 0.05 * (state.losses - 1)) : 1;
  const hp = Math.round(def.hp * mercy * threatScale(state) * difficultyHp(state));
  state.bugs.push({
    id: state.nextId++,
    kind,
    x: clamp(x, laneLeftX() + 24, laneRightX() - 24),
    y,
    hp,
    maxHp: hp,
    pebble: kind === "hauler" ? 22 : 0,
    curled: false,
    hop: 0,
    spawnAt: state.time,
    alive: true,
    bite: 0,
    charge: 0,
    spitCd: 1.2,
    sipTarget: "none",
    dug: kind === "rumble",
    shielded: kind === "pinch",
    shieldTimer: kind === "pinch" ? 2.4 : 0,
    leapPhase: 0,
    buryTimer: kind === "cicada" ? 3 : 0,
    eggCd: def.hive ? 1.2 : 2.5,
    passenger: kind === "airlift",
    splitOnce: false,
    burnSlow: false,
    fadeTimer: 0,
    faded: false,
    crystalHp: def.prism ? 80 : kind === "glowShield" ? 24 : def.crystal ? 40 : 0,
    splitGen: 0,
    dashTimer: 0,
    healCd: 1.5,
    pounceCd: 1.8,
    rumblePhase: 0,
    lanternStage: kind === "lantern" ? 1 : 0,
    wingHp: kind === "lantern" ? 120 : 0,
    bossPhase: def.escort ? 0 : undefined,
    escortCd: def.escort ? 4 : undefined,
  });
  return state.bugs[state.bugs.length - 1];
}

function moveBugs(state: GameState, dt: number): void {
  const chirpBoost = state.bugs.some((bug) => bug.alive && BUGS[bug.kind].aura && !BUGS[bug.kind].boss) ? 1.35 : 1;
  const rings = defenseActive(state, "saltRing") ? standingSpots(state, "saltRing") : [];
  const snaps = defenseActive(state, "snap") ? placedSpots(state, "snap") : [];
  for (let i = 0; i < state.snapReadys.length; i++) state.snapReadys[i] = Math.max(0, state.snapReadys[i] - dt);
  /** The standing Scarecrow nearest (x, y), with its copy index. */
  const crowNear = (x: number, y: number) =>
    defenseActive(state, "scarecrow") ? nearestPlaced(state, "scarecrow", x, y, laneDist, (copy) => state.scarecrowHps[copy] > 0) : null;
  for (const bug of state.bugs) {
    if (!bug.alive) continue;
    const def = BUGS[bug.kind];
    // Shield timing runs even when a later branch (fence, scarecrow) skips the rest of the tick.
    if (bug.kind === "pinch") advancePinchShield(bug, dt);

    if (bug.kind === "egg") {
      bug.buryTimer += dt;
      if (bug.buryTimer >= 5) {
        bug.alive = false;
        spawnOffspring(state, bug, "nibbler", bug.x, bug.y);
      }
      continue;
    }

    if (def.bury && bug.buryTimer > 0) {
      bug.buryTimer -= dt;
      continue;
    }

    if (def.phase) {
      bug.fadeTimer += dt;
      const cycle = bug.fadeTimer % 4;
      bug.faded = defenseActive(state, "yardLamp") || state.searchlightsOwned ? false : cycle >= 2;
    }

    if (def.heal) {
      bug.healCd -= dt;
      if (bug.healCd <= 0) {
        bug.healCd = 1.8;
        for (const other of state.bugs) {
          if (!other.alive || other.id === bug.id) continue;
          if (dist(bug.x, bug.y, other.x, other.y) < 70) {
            other.hp = Math.min(other.maxHp, other.hp + 8);
          }
        }
      }
    }

    if (def.slime && Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) {
      state.slimeTrails.push({ x: bug.x, y: bug.y, life: 6 });
    }
    if (def.trail && Math.floor(state.time * 4) !== Math.floor((state.time - dt) * 4)) {
      state.clouds.push({ x: bug.x, y: bug.y + 4, life: 1.2 });
      for (const other of state.bugs) {
        if (!other.alive || other.id === bug.id) continue;
        if (dist(bug.x, bug.y, other.x, other.y) < 22) {
          other.hp -= 2;
          other.burnSlow = true;
          if (other.hp <= 0) killBug(state, other);
        }
      }
    }
    if (state.decoyLife > 0 && !def.flying && !def.boss) {
      const dx = state.decoyX - bug.x;
      const dy = state.decoyY - bug.y;
      const len = Math.hypot(dx, dy) || 1;
      if (len > 12) {
        bug.x += (dx / len) * def.speed * 1.2 * dt;
        bug.y += (dy / len) * def.speed * 1.2 * dt;
        continue;
      }
    }

    if (def.bridges && state.bridges.length === 0 && bug.y < 80) {
      // wait until bridges exist; granny stays back
    }

    const onBridge = state.bridges.some((bridge) => bridge.hp > 0 && laneDx(bug.x, bridge.x) < 36 && bug.y > 80 && bug.y < FENCE_Y + 20);
    const onSlime = state.slimeTrails.some((trail) => trail.life > 0 && dist(bug.x, bug.y, trail.x, trail.y) < 28);
    const saltSlow = rings.some((salt) => laneDist(bug.x, bug.y, salt.x, salt.y) < 55) ? 0.55 : 1;
    const slowed =
      (onGlue(state, bug) ? 0.45 / tierPower(state, "glue") : 1) *
      (onSprinkler(state, bug) ? 0.55 : 1) *
      (bug.burnSlow ? 0.7 : 1) *
      saltSlow *
      (onSlime && !def.slime ? 1.45 : 1);
    let speed = def.speed * slowed * (def.aura ? 1 : chirpBoost) * (def.boss ? 1 + 0.25 * (bug.bossPhase ?? 0) : paceScale(state));

    if (bug.kind === "pill" && bug.curled) speed = onGlue(state, bug) ? 8 : 92;
    if (def.hops) {
      bug.hop += dt;
      speed = bug.hop % 0.7 < 0.28 ? speed * 2.4 : speed * 0.35;
    }
    if (def.leap) {
      bug.leapPhase += dt;
      const cycle = bug.leapPhase % 2.4;
      if (cycle < 0.55) speed *= 3.4;
      else if (cycle < 1.3) speed = 0;
      else speed *= 0.5;
    }
    if (def.charge) {
      bug.charge += dt;
      if (bug.charge > 1.8) speed *= 2.6;
    }
    if (def.dash) {
      bug.dashTimer += dt;
      const cycle = bug.dashTimer % 2.2;
      if (cycle < 0.35) {
        speed *= 3.8;
        bug.x += Math.sin(bug.id) * 90 * dt;
      } else if (cycle < 1.1) speed = 0;
    }
    if (def.flying && bug.kind === "hornet" && bug.y > 280) speed *= 1.45;
    if (def.hive) {
      bug.eggCd -= dt;
      if (bug.eggCd <= 0) {
        bug.eggCd = 2.8;
        spawnOffspring(state, bug, "hornet", bug.x + 16, bug.y + 10);
      }
      bug.x += Math.sin(state.time * 0.8) * 40 * dt;
    }
    if (def.pounce) {
      bug.pounceCd -= dt;
      if (bug.pounceCd <= 0) {
        const crow = crowNear(bug.x, bug.y);
        const post = crow ? -1 : nearestNailPost(state, bug.x, bug.y);
        const target = post < 0 ? (crow?.at ?? null) : nailPostSpots(state)[post];
        if (target) {
          bug.pounceCd = 3.2;
          bug.x = target.x;
          bug.y = target.y - 8;
          if (post >= 0) state.nailHps[post] = Math.max(0, state.nailHps[post] - 18);
          else if (crow) state.scarecrowHps[crow.copy] = Math.max(0, state.scarecrowHps[crow.copy] - 22);
          continue;
        }
        bug.pounceCd = 1.2;
      }
    }

    if (def.spit && bug.y >= 300) {
      bug.y = 300;
      bug.spitCd -= dt;
      if (bug.spitCd <= 0) {
        bug.spitCd = 1.6;
        damageNearestFence(state, 8);
      }
      continue;
    }

    if (def.dust && bug.y > 200) {
      bug.spitCd -= dt;
      if (bug.spitCd <= 0) {
        bug.spitCd = 2.2;
        state.dustTimer = Math.max(state.dustTimer, 2.5);
      }
    }

    if (def.web) {
      bug.spitCd -= dt;
      if (bug.spitCd <= 0 && nearestNailPost(state, bug.x, bug.y) >= 0) {
        bug.spitCd = 3.5;
        state.nailWebbed = 4;
      }
    }

    if (def.eggs) {
      bug.eggCd -= dt;
      if (bug.eggCd <= 0) {
        bug.eggCd = 4.5;
        spawnOffspring(state, bug, "egg", bug.x, bug.y + 8);
      }
    }

    if (def.sip) {
      if (bug.sipTarget === "none") {
        if (crowNear(bug.x, bug.y)) bug.sipTarget = "scarecrow";
        else if (nearestNailPost(state, bug.x, bug.y) >= 0) bug.sipTarget = "nail";
        else if (state.fenceOwned && state.fenceHp > 0) bug.sipTarget = "fence";
      }
      const sipPost = bug.sipTarget === "nail" ? nearestNailPost(state, bug.x, bug.y) : -1;
      if (bug.sipTarget === "nail" && sipPost < 0) bug.sipTarget = "none";
      const sipCrow = bug.sipTarget === "scarecrow" ? crowNear(bug.x, bug.y) : null;
      const target = sipPost >= 0 ? nailPostSpots(state)[sipPost] : (sipCrow?.at ?? null);
      if (target) {
        const dx = target.x - bug.x;
        const dy = target.y - 10 - bug.y;
        const len = Math.hypot(dx, dy) || 1;
        if (len < 14) {
          if (sipPost >= 0) state.nailHps[sipPost] = Math.max(0, state.nailHps[sipPost] - 10 * dt);
          if (sipCrow) state.scarecrowHps[sipCrow.copy] = Math.max(0, state.scarecrowHps[sipCrow.copy] - 12 * dt);
          bug.hp = Math.min(bug.maxHp, bug.hp + 4 * dt);
          continue;
        }
        bug.x += (dx / len) * speed * dt;
        bug.y += (dy / len) * speed * dt;
        continue;
      }
    }

    if (def.carry && bug.passenger && bug.y > FENCE_Y - 40) {
      bug.passenger = false;
      spawnOffspring(state, bug, "nibbler", bug.x, Math.min(bug.y + 10, FENCE_Y + 10));
    }

    if (def.rumble) {
      // boss movement handled in bossLogic
      if (bug.dug) continue;
    }

    if (def.dig && !def.rumble && !bug.dug && bug.y + radiusOf(bug) >= activeFenceY(state) - 10) {
      if (!fenceFooted(state) && state.thumperCd <= 0) {
        bug.dug = true;
        bug.y = activeFenceY(state) + 20;
        continue;
      }
    }

    const canHopFence = Boolean((def.hops || def.leap) && !fenceSpiked(state) && (def.leap || bug.hop % 0.7 < 0.28));
    if (!def.flying && !canHopFence && !onBridge) {
      const hit = firstFenceHit(state, bug, radiusOf(bug));
      if (hit) {
        // Diggers that get pulled back onto a fence chew on the surface, where the player can see them.
        if (bug.dug) bug.dug = false;
        bug.y = hit.y - radiusOf(bug) - 8;
        // Ironbacks are siege bugs: they have to out-chew the Repair Bench or a wave could never end.
        let dps = (bug.ironback ? Math.max(8, def.fenceDps) * 2 : def.fenceDps) * chewScale(state);
        if (def.charge && bug.charge > 1.8) dps *= 2.2;
        if (def.wood && (state.fenceMaterial === "picket" || state.fenceMaterial === "plank")) dps *= 1.6;
        if (def.wood && state.fenceMaterial === "stone") dps *= 0.55;
        if (def.wood && state.fenceMaterial === "steel") dps *= 0.25;
        if (def.wood && state.fenceMaterial === "glowglass") dps *= 0.15;
        if (!ironbackShrugsYard(state, bug) && !def.shell && rings.some((salt) => laneDist(bug.x, bug.y, salt.x, salt.y) < 55)) {
          bug.hp -= 5 * DEFENSE_POWER * dt;
          if (bug.hp <= 0) {
            killBug(state, bug);
            continue;
          }
        }
        if (fenceSpikes(state) && !ironbackShrugsYard(state, bug)) {
          bug.hp -= 6 * DEFENSE_POWER * dt;
          if (bug.hp <= 0) {
            killBug(state, bug);
            continue;
          }
        }
        damageFence(state, hit.row, dps * dt, bug.x);
        // A Snap Trap springs on bugs chewing a fence in its column, from wherever it stands.
        const trap = ironbackShrugsYard(state, bug) ? -1 : snaps.findIndex((at, i) => at && state.snapReadys[i] <= 0 && laneDx(bug.x, at.x) < 40);
        if (trap >= 0) {
          bug.hp -= 45 * DEFENSE_POWER * tierPower(state, "snap");
          state.snapReadys[trap] = 4;
          if (bug.hp <= 0) killBug(state, bug);
        }
        if (def.wood && bug.alive) {
          // termites ignore the house and stay on the fence
          continue;
        }
        continue;
      }
    }

    const crow = def.flying ? null : crowNear(bug.x, bug.y);
    if (crow && laneDist(bug.x, bug.y, crow.at.x, crow.at.y) < radiusOf(bug) / laneScale() + 18) {
      state.scarecrowHps[crow.copy] -= def.houseDps * dt;
      continue;
    }

    if (!def.flying) {
      const post = nearestNailPost(state, bug.x, bug.y);
      const at = post >= 0 ? nailPostSpots(state)[post] : null;
      if (at && laneDist(bug.x, bug.y, at.x, at.y) < radiusOf(bug) / laneScale() + 16) {
        state.nailHps[post] = Math.max(0, state.nailHps[post] - def.fenceDps * 0.4 * dt);
      }
    }

    if (def.bridges) {
      // stay back while bridges remain
      if (state.bridges.some((bridge) => bridge.hp > 0)) {
        bug.y = Math.min(bug.y + speed * 0.15 * dt, 70);
        bug.x += Math.sin(state.time * 0.7) * 10 * dt;
        continue;
      }
    }

    bug.y += speed * dt;
    const wobble = def.flying ? 18 : cloudAt(state, bug.x, bug.y) ? 10 : 6;
    bug.x += Math.sin((bug.id + state.time) * 1.7) * wobble * dt;
    bug.x = clamp(bug.x, laneLeftX() + 20, laneRightX() - 20);

    if (bug.y + radiusOf(bug) >= HOUSE_Y) {
      bug.y = HOUSE_Y - radiusOf(bug);
      if ((state.mode === "longNight" ? state.longNightWave : state.wave) > 3 && !def.wood) {
        state.houseHp -= def.houseDps * dt;
      }
      bug.bite += dt;
    }
  }
  if (state.houseHp < 0) state.houseHp = 0;
}

function activeFenceY(state: GameState): number {
  if (state.fence3Owned && state.fence3Hp > 0) return FENCE3_Y;
  if (state.fence2Owned && state.fence2Hp > 0) return FENCE2_Y;
  return FENCE_Y;
}

function firstFenceHit(state: GameState, bug: Bug, radius: number): { y: number; row: FenceRowId } | null {
  for (const row of FENCE_ROWS) {
    if (fenceStanding(state, row) && bug.y + radius >= FENCE_ROW_Y[row] - 8) return { y: FENCE_ROW_Y[row], row };
  }
  return null;
}

/** Front row first. */
const FENCE_ROWS: FenceRowId[] = ["fence3", "fence2", "fence"];
const FENCE_ROW_Y: Record<FenceRowId, number> = { fence: FENCE_Y, fence2: FENCE2_Y, fence3: FENCE3_Y };

function fenceStanding(state: GameState, row: FenceRowId): boolean {
  return state[`${row}Owned`] && state[`${row}Hp`] > 0;
}

/** Takes HP off a row and throws debris. `x` marks where it was hit, when known. */
function damageFence(state: GameState, row: FenceRowId, amount: number, x?: number): void {
  const wear = state.fenceWear[row];
  const max = state[`${row}Max`];
  const before = state[`${row}Hp`];
  if (before >= max) wear.fill(0);
  const was = fenceStages(before, max, wear);
  const after = Math.max(0, before - amount);
  state[`${row}Hp`] = after;
  if (x != null) wear[segmentAt(x)] += before - after;
  const y = FENCE_ROW_Y[row];
  fenceStages(after, max, wear).forEach((stage, i) => {
    if (after <= 0 && before > 0) spawnFenceChips(state, segmentCenter(i), y, 14, true);
    else if (stage > was[i]!) spawnFenceChips(state, segmentCenter(i), y, 11, true);
  });
  if (x != null && after > 0 && Math.random() < Math.min(0.85, amount * 0.9)) spawnFenceChips(state, x, y, 1, false);
}

function damageNearestFence(state: GameState, amount: number): void {
  const row = FENCE_ROWS.find((id) => fenceStanding(state, id));
  if (row) damageFence(state, row, amount);
}

/** How close a dying Pop Beetle or Firefly must be to the front fence before the burst can crack it. */
const POP_FENCE_REACH = 72;

/** A pop only breaks wood it dies beside, so a kill up the yard cannot chip the fence unseen. */
function burstFenceIfNear(state: GameState, bug: Bug): void {
  const row = FENCE_ROWS.find((id) => fenceStanding(state, id));
  if (!row) return;
  if (Math.abs(bug.y - FENCE_ROW_Y[row]) > POP_FENCE_REACH) return;
  damageFence(state, row, 18, bug.x);
}

/** A fully mended row forgets where it was chewed. */
function resetMendedWear(state: GameState): void {
  for (const row of FENCE_ROWS) {
    if (state[`${row}Hp`] >= state[`${row}Max`]) state.fenceWear[row] = Array<number>(FENCE_SEGMENTS).fill(0);
  }
}

const FENCE_CHIP_COLORS: Record<FenceMaterial, string[]> = {
  picket: ["#f0d49c", "#c4a46a", "#a8864a", "#7a6038"],
  plank: ["#e0ac66", "#b88848", "#906a30", "#6a4a28"],
  stone: ["#dcd8cc", "#a8a59c", "#85827a", "#5a574f"],
  steel: ["#eef4fa", "#a8b4c0", "#76828e", "#a8603a"],
  glowglass: ["#e8fffa", "#9cf4e4", "#5ccabc", "#3a8880"],
};

/** Math.random on purpose: debris must not advance the game's seeded rolls. */
function spawnFenceChips(state: GameState, x: number, y: number, count: number, burst: boolean): void {
  const palette = FENCE_CHIP_COLORS[state.fenceMaterial];
  const push = (chip: FenceChip) => {
    if (state.fenceChips.length >= 110) state.fenceChips.shift();
    state.fenceChips.push(chip);
  };
  for (let i = 0; i < count; i++) {
    const speed = burst ? 40 + Math.random() * 110 : 30 + Math.random() * 60;
    const angle = Math.random() * Math.PI * 2;
    push({
      x: x + (Math.random() - 0.5) * (burst ? 56 : 16),
      y: y - 20 + (Math.random() - 0.5) * 14,
      vx: Math.cos(angle) * speed * 0.7,
      vy: -Math.abs(Math.sin(angle)) * speed - (burst ? 80 : 60),
      life: (burst ? 1 : 0.6) + Math.random() * 0.45,
      w: (burst ? 5 : 4) + Math.random() * (burst ? 6 : 3),
      h: (burst ? 3.5 : 3) + Math.random() * (burst ? 4 : 2),
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 14,
      color: palette[Math.floor(Math.random() * palette.length)]!,
      floor: y + 14 + Math.random() * 14,
    });
  }
  if (!burst) return;
  for (let i = 0; i < 4; i++) {
    push({
      x: x + (Math.random() - 0.5) * 60,
      y: y - 14 + Math.random() * 24,
      vx: (Math.random() - 0.5) * 34,
      vy: -16 - Math.random() * 22,
      life: 0.8 + Math.random() * 0.5,
      w: 9 + Math.random() * 7,
      h: 0,
      rot: 0,
      vr: 0,
      color: state.fenceMaterial === "glowglass" ? "#c8f4ec" : "#c8b48e",
      floor: y + 40,
      dust: true,
    });
  }
}

function bumpFenceChips(state: GameState, dt: number): void {
  for (const chip of state.fenceChips) {
    chip.life -= dt;
    if (!chip.dust) chip.vy += 260 * dt;
    chip.vx *= 1 - dt * 2.2;
    chip.x += chip.vx * dt;
    chip.y += chip.vy * dt;
    chip.rot += chip.vr * dt;
    if (chip.y > chip.floor) {
      chip.y = chip.floor;
      chip.vx = 0;
      chip.vy = 0;
      chip.vr = 0;
    }
  }
  state.fenceChips = state.fenceChips.filter((chip) => chip.life > 0);
}

function onGlue(state: GameState, bug: Bug): boolean {
  if (!defenseActive(state, "glue") || BUGS[bug.kind].flying) return false;
  return standingSpots(state, "glue").some((pad) => laneDx(bug.x, pad.x) < 78 && Math.abs(bug.y - pad.y) < 28);
}

function onSprinkler(state: GameState, bug: Bug): boolean {
  if (!defenseActive(state, "sprinkler") || BUGS[bug.kind].flying) return false;
  return sprinklerSpots(state).some((spot) => laneDist(bug.x, bug.y, spot.x, spot.y) < sprinklerRange());
}

function cloudAt(state: GameState, x: number, y: number): boolean {
  return state.clouds.some((cloud) => cloud.life > 0 && laneDist(x, y, cloud.x, cloud.y) < 55);
}

function fireGun(state: GameState, dt: number, fireHeldGun: boolean): void {
  if (state.gunId === "lance") {
    fireLance(state, dt, fireHeldGun);
    return;
  }
  state.fireCd -= dt;
  if (!fireHeldGun) return;
  if (state.fireCd > 0) return;
  const stats = gunPower(state);
  state.fireCd = stats.interval;
  const muzzle = houseGunAt(state.houseTier);
  const ox = muzzle.x;
  const oy = muzzle.y;
  let aimX = state.aimX;
  let aimY = state.aimY;
  const gun = GUNS[state.gunId];
  if (gun.seek && !bridgeAt(state, aimX, aimY)) {
    const target = nearestBug(state, aimX, aimY, false);
    if (target) {
      aimX = target.x;
      aimY = target.y;
    }
  }
  const dx = aimX - ox;
  const dy = aimY - oy;
  const len = Math.hypot(dx, dy) || 1;
  const speed = state.gunId === "spud" ? 280 : state.gunId === "firework" ? 320 : 430;
  const life = playerShotLife(state.gunId, speed, Boolean(gun.seek), oy);
  const angles = gun.spread ? [-gun.spread, 0, gun.spread] : [0];
  const base = Math.atan2(dy / len, dx / len);
  for (const a of angles) {
    const ang = base + a;
    state.shots.push({
      look: state.gunId,
      armorPierce: Boolean(gun.pierce),
      x: ox,
      y: oy,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      damage: stats.damage,
      from: "gun",
      pierce: gun.pierce ? 2 : 0,
      splash: gun.splash ? (gun.seek ? 56 : 48) : 0,
      chain: gun.chain ? 3 : 0,
      burn: gun.burn ? 1.5 : 0,
      slow: Boolean(gun.slow),
      seek: Boolean(gun.seek),
      life,
      maxLife: life,
      ...(state.gunId === "nailGun" || state.gunId === "drone" ? { hits: [] } : {}),
    });
  }
}

/** Spud Lobber keeps its short lob; other player shots stay live until they leave the yard. */
const SPUD_SHOT_LIFE = 1.2;

/**
 * How long a player shot stays in the air.
 * Straight shots at 430 speed used to expire after 1.2s, 516 units up from the muzzle,
 * which is the BETA lawn mark at y≈152. They now last long enough to leave the play area.
 */
function playerShotLife(gunId: GunId, speed: number, seek: boolean, muzzleY: number): number {
  if (gunId === "spud") return SPUD_SHOT_LIFE;
  const halfLane = Math.max(laneWidth(), W) / 2 + 24;
  const reach = Math.hypot(halfLane, muzzleY + 10);
  return Math.max(seek ? 1.6 : 1.2, reach / Math.max(speed, 1) + 0.12);
}

/** A standing Granny bridge under the crosshair, matching where it's drawn. */
function bridgeAt(state: GameState, x: number, y: number): Bridge | null {
  return state.bridges.find((bridge) => bridge.hp > 0 && laneDx(x, bridge.x) < 22 && y > 90 && y < 175) ?? null;
}

function fireLance(state: GameState, dt: number, fireHeldGun: boolean): void {
  const stats = gunPower(state, "lance");
  state.fireCd -= dt;
  if (!fireHeldGun) return;
  if (state.fireCd > 0) return;
  state.fireCd = stats.interval;
  const bridge = bridgeAt(state, state.aimX, state.aimY);
  if (bridge) {
    bridge.hp = Math.max(0, bridge.hp - stats.damage);
    state.lanceHold = 0;
    return;
  }
  let target = state.bugs.find((bug) => bug.alive && bug.id === state.lanceTargetId) ?? null;
  if (!target || dist(target.x, target.y, state.aimX, state.aimY) > LANCE_AIM_REACH) {
    // Hit only a bug within aim reach of the crosshair.
    target = nearestBugInRange(state, state.aimX, state.aimY, LANCE_AIM_REACH, false, false, false);
    state.lanceHold = 0;
    state.lanceTargetId = target?.id ?? 0;
  } else {
    state.lanceHold += stats.interval;
  }
  if (!target) {
    state.lanceHold = 0;
    return;
  }
  const scale = 1 + Math.min(3.5, state.lanceHold * 1.4);
  const damage = stats.damage * scale;
  // lance ignores magnet and hits lantern wings / crystals directly
  if (target.kind === "lantern" && target.wingHp > 0) {
    target.wingHp -= damage;
    if (target.wingHp <= 0) {
      target.wingHp = 0;
      target.lanternStage = Math.min(3, target.lanternStage + 1);
      if (target.lanternStage < 3) target.wingHp = 120;
      state.dustTimer = 0;
    }
  } else {
    const killed = hitBug(state, target, {
      armorPierce: Boolean(GUNS.lance.pierce),
      x: target.x,
      y: target.y,
      vx: 0,
      vy: 0,
      damage,
      from: "gun",
      pierce: 1,
      splash: 0,
      chain: 0,
      burn: 0.5,
      slow: false,
      seek: false,
      life: 0.1,
    });
    if (killed) {
      state.lanceHold = 0;
      state.lanceTargetId = 0;
    }
  }
  // visual beam shot
  const muzzle = houseGunAt(state.houseTier);
  state.shots.push({
    look: "lance",
    x: muzzle.x,
    y: muzzle.y,
    vx: (target.x - muzzle.x) * 8,
    vy: (target.y - muzzle.y) * 8,
    damage: 0,
    from: "gun",
    pierce: 9,
    splash: 0,
    chain: 0,
    burn: 0,
    slow: false,
    seek: false,
    life: 0.08,
  });
}

function fireRoof(state: GameState, dt: number): void {
  if (state.houseTier < 4) return;
  state.roofCd -= dt;
  if (state.roofCd <= 0) {
    const roof = roofGunAt(state.houseTier);
    const target = nearestBug(state, roof.x, roof.y, true, true);
    if (target) {
      state.roofCd = state.houseTier >= 6 ? 0.42 : 0.55;
      const dx = target.x - roof.x;
      const dy = target.y - roof.y;
      const len = Math.hypot(dx, dy) || 1;
      state.shots.push({
        look: "roof",
        x: roof.x,
        y: roof.y,
        vx: (dx / len) * 360,
        vy: (dy / len) * 360,
        damage: gunPower(state).damage * (state.houseTier >= 6 ? 0.7 : 0.35),
        from: "roof",
        pierce: 0,
        splash: 0,
        chain: 0,
        burn: 0,
        slow: false,
        seek: false,
        life: 1,
      });
    } else state.roofCd = 0.2;
  }
  if (state.roof2Owned) {
    state.roof2Cd -= dt;
    if (state.roof2Cd <= 0) {
      const roof2 = roofGun2At(state.houseTier);
      const target = nearestBug(state, roof2.x, roof2.y, true, true);
      if (target) {
        state.roof2Cd = 0.4;
        const dx = target.x - roof2.x;
        const dy = target.y - roof2.y;
        const len = Math.hypot(dx, dy) || 1;
        state.shots.push({
          look: "roof",
          x: roof2.x,
          y: roof2.y,
          vx: (dx / len) * 380,
          vy: (dy / len) * 380,
          damage: gunPower(state).damage * 0.55,
          from: "roof",
          pierce: 0,
          splash: 0,
          chain: 0,
          burn: 0,
          slow: false,
          seek: false,
          life: 1,
        });
      } else state.roof2Cd = 0.2;
    }
  }
}

function fireTurrets(state: GameState, dt: number): void {
  const thumpers = defenseActive(state, "thumper") ? standingSpots(state, "thumper") : [];
  const rings = defenseActive(state, "saltRing") ? standingSpots(state, "saltRing") : [];
  if (thumpers.length) {
    // Every Thumper lands together; a bug in reach of several takes one hit.
    state.thumperCd -= dt;
    if (state.thumperCd <= 0) {
      state.thumperCd = 3.2;
      for (const bug of state.bugs) {
        if (!bug.alive || ironbackShrugsYard(state, bug)) continue;
        if (BUGS[bug.kind].dig && bug.dug) {
          // Shaken out in front of the nearest Thumper, and never behind the fence it dug under.
          const thumper = thumpers.reduce((best, each) => (laneDist(bug.x, bug.y, each.x, each.y) < laneDist(bug.x, bug.y, best.x, best.y) ? each : best));
          bug.dug = false;
          bug.y = Math.min(thumper.y - 10, activeFenceY(state) - 80);
        }
        if (thumpers.some((thumper) => laneDist(bug.x, bug.y, thumper.x, thumper.y) < 70) && !BUGS[bug.kind].flying) {
          bug.hp -= 8 * DEFENSE_POWER * tierPower(state, "thumper");
          if (bug.hp <= 0) killBug(state, bug);
        }
      }
    }
  }
  if (defenseActive(state, "popPots")) {
    placedSpots(state, "popPots").forEach((popPots, copy) => {
      if (!popPots || state.popPotsSpent[copy]) return;
      const near = state.bugs.some((bug) => bug.alive && !ironbackShrugsYard(state, bug) && laneDist(bug.x, bug.y, popPots.x, popPots.y) < 60);
      if (!near) return;
      state.popPotsSpent[copy] = true;
      for (const bug of state.bugs) {
        if (!bug.alive || ironbackShrugsYard(state, bug)) continue;
        if (laneDist(bug.x, bug.y, popPots.x, popPots.y) < 80) {
          bug.hp -= 40 * DEFENSE_POWER;
          if (bug.hp <= 0) killBug(state, bug);
        }
      }
    });
  }
  if (defenseActive(state, "sprinkler")) {
    state.sprinklerCd -= dt;
    if (state.sprinklerCd <= 0) {
      state.sprinklerCd = 0.35;
      const heads = sprinklerSpots(state);
      for (const bug of state.bugs) {
        if (!bug.alive || ironbackShrugsYard(state, bug)) continue;
        // Overlapping sprays don't stack.
        if (heads.some((head) => laneDist(bug.x, bug.y, head.x, head.y) < sprinklerRange())) bug.hp -= 2.2 * DEFENSE_POWER * tierPower(state, "sprinkler");
        if (bug.hp <= 0) killBug(state, bug);
      }
      // soaker washes stink clouds near sprinkler
      state.clouds = state.clouds.filter((cloud) => heads.every((head) => laneDist(cloud.x, cloud.y, head.x, head.y) > 80));
    }
  }
  const poles = defenseActive(state, "zapPole") && state.dustTimer <= 0 ? placedSpots(state, "zapPole") : [];
  poles.forEach((pole, i) => {
    if (!pole) return;
    state.zapPoleCds[i] -= dt;
    if (state.zapPoleCds[i] <= 0) {
      // Range is measured from where the pole stands; arcs leave its tip.
      const target = nearestBugInRange(state, pole.x, pole.y, zapPoleRange(), true, true);
      if (target) {
        state.zapPoleCds[i] = 0.55;
        const tipY = zapPoleTip(pole);
        const hops = chainHit(state, target, ZAP_POLE_DAMAGE * tierPower(state, "zapPole"), ZAP_POLE_JUMPS, "turret", pole.x, tipY);
        let fromId = -(i + 1);
        let fromX = pole.x;
        let fromY = tipY;
        for (const hop of hops) {
          state.zapFlashes.push({
            x: fromX,
            y: fromY,
            x2: hop.x,
            y2: hop.y,
            life: ZAP_FLASH_LIFE,
            fromId,
            toId: hop.id,
          });
          fromId = hop.id;
          fromX = hop.x;
          fromY = hop.y;
        }
      } else state.zapPoleCds[i] = 0.2;
    }
  });
  if (defenseActive(state, "lobPot")) placedSpots(state, "lobPot").forEach((lobPot, copy) => {
    if (!lobPot) return;
    state.lobPotCds[copy] -= dt;
    if (state.lobPotCds[copy] <= 0) {
      const target = nearestBug(state, lobPot.x, lobPot.y, false, true);
      if (target) {
        state.lobPotCds[copy] = 1.4;
        state.shots.push({
          look: "lobPot",
          x: lobPot.x,
          y: lobPot.y,
          vx: (target.x - lobPot.x) * 1.2,
          vy: (target.y - lobPot.y) * 1.2,
          damage: 16 * tierPower(state, "lobPot"),
          from: "turret",
          pierce: 0,
          splash: 42,
          chain: 0,
          burn: 0,
          slow: false,
          seek: false,
          life: 1.2,
        });
      } else state.lobPotCds[copy] = 0.3;
    }
  });
  if (defenseActive(state, "beeBox")) placedSpots(state, "beeBox").forEach((box, copy) => {
    if (!box) return;
    state.beeBoxCds[copy] -= dt;
    if (state.beeBoxCds[copy] <= 0) {
      const flyers = state.bugs.filter((bug) => bug.alive && !ironbackShrugsYard(state, bug) && BUGS[bug.kind].flying && bugVisible(state, bug));
      const flyer = flyers.find((bug) => !bug.ironback) ?? flyers[0];
      if (flyer) {
        state.beeBoxCds[copy] = 0.4;
        flyer.hp -= 5 * DEFENSE_POWER * tierPower(state, "beeBox");
        if (flyer.hp <= 0) killBug(state, flyer);
      } else state.beeBoxCds[copy] = 0.2;
    }
  });
  placedSpots(state, "tower").forEach((tower, copy) => {
    if (!tower) return;
    state.towerCds[copy] -= dt;
    if (state.towerCds[copy] <= 0) {
      const towerTarget = nearestBug(state, tower.x, tower.y, true, true);
      if (towerTarget) {
        state.towerCds[copy] = 0.48;
        const tdx = towerTarget.x - tower.x;
        const tdy = towerTarget.y - tower.y;
        const tlen = Math.hypot(tdx, tdy) || 1;
        state.shots.push({
          look: "tower",
          x: tower.x,
          y: tower.y,
          vx: (tdx / tlen) * 400,
          vy: (tdy / tlen) * 400,
          damage: 10,
          from: "turret",
          pierce: 1,
          splash: 0,
          chain: 0,
          burn: 0,
          slow: false,
          seek: false,
          life: 1,
        });
      } else state.towerCds[copy] = 0.2;
    }
  });
  if (defenseActive(state, "burnerVent")) {
    state.burnerCd -= dt;
    if (state.burnerCd <= 0) {
      state.burnerCd = 0.25;
      const vents = burnerSpots(state);
      for (const bug of state.bugs) {
        if (!bug.alive || ironbackShrugsYard(state, bug)) continue;
        // Reaches below the vent so bugs chewing the outermost fence are still in the flame. Overlapping flames don't stack.
        if (vents.some((vent) => laneDx(bug.x, vent.x) < 36 && bug.y > vent.y - 70 && bug.y < vent.y + 30)) {
          bug.hp -= 6 * DEFENSE_POWER * tierPower(state, "burnerVent");
          bug.burnSlow = true;
          if (bug.hp <= 0) killBug(state, bug);
        }
      }
    }
  }
  if (rings.length) {
    for (const trail of state.slimeTrails) {
      if (rings.some((salt) => laneDist(trail.x, trail.y, salt.x, salt.y) < 70)) trail.life = 0;
    }
  }
  if (state.gunId === "soaker") {
    for (const trail of state.slimeTrails) {
      if (dist(trail.x, trail.y, state.aimX, state.aimY) < 40) trail.life -= dt * 3;
    }
  }
  if (!defenseActive(state, "nail") || state.nailWebbed > 0 || state.dustTimer > 0) return;
  nailPostSpots(state).forEach((post, i) => {
    if (!post || state.nailHps[i] <= 0) return;
    state.nailCds[i] = (state.nailCds[i] ?? 0) - dt;
    if (state.nailCds[i] > 0) return;
    const target = nearestBug(state, post.x, post.y, true, true);
    if (!target) return;
    state.nailCds[i] = 0.5;
    const dx = target.x - post.x;
    const dy = target.y - post.y;
    const len = Math.hypot(dx, dy) || 1;
    state.shots.push({
      look: "nailPost",
      x: post.x,
      y: post.y,
      vx: (dx / len) * 380,
      vy: (dy / len) * 380,
      damage: 8 * tierPower(state, "nail"),
      from: "turret",
      pierce: 1,
      splash: 0,
      chain: 0,
      burn: 0,
      slow: false,
      seek: false,
      life: 1,
    });
  });
}

/** Where each Nail Post bought stands, by copy; null while it is stored. */
export function nailPostSpots(state: GameState): ({ x: number; y: number } | null)[] {
  return placedSpots(state, "nail");
}

/** Where the placed Sprinklers stand. */
export function sprinklerSpots(state: GameState): { x: number; y: number }[] {
  return standingSpots(state, "sprinkler");
}

/** Where the placed Burner Vents stand. */
export function burnerSpots(state: GameState): { x: number; y: number }[] {
  return standingSpots(state, "burnerVent");
}

/** The placed Nail Post still standing that is closest to (x, y), or -1. */
function nearestNailPost(state: GameState, x: number, y: number): number {
  if (!defenseActive(state, "nail")) return -1;
  let best = -1;
  let bestD = Infinity;
  nailPostSpots(state).forEach((post, i) => {
    if (!post) return;
    const d = laneDist(x, y, post.x, post.y);
    if (state.nailHps[i] > 0 && d < bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
}

function mendFences(state: GameState, dt: number): void {
  if (!benchBuiltIn(state)) return;
  if (state.fenceOwned && state.fenceHp > 0 && state.fenceHp < state.fenceMax) state.fenceHp = Math.min(state.fenceMax, state.fenceHp + 4 * dt);
  if (state.fence2Owned && state.fence2Hp > 0 && state.fence2Hp < state.fence2Max) state.fence2Hp = Math.min(state.fence2Max, state.fence2Hp + 4 * dt);
  if (state.fence3Owned && state.fence3Hp > 0 && state.fence3Hp < state.fence3Max) state.fence3Hp = Math.min(state.fence3Max, state.fence3Hp + 4 * dt);
}

function moveShots(state: GameState, dt: number): void {
  for (const shot of state.shots) {
    if (shot.seek) {
      const hits = shot.hits;
      const target = hits ? nearestUnhit(state, shot.x, shot.y, hits) : nearestBug(state, shot.x, shot.y, false);
      if (target) {
        const dx = target.x - shot.x;
        const dy = target.y - shot.y;
        const len = Math.hypot(dx, dy) || 1;
        shot.vx += (dx / len) * 220 * dt;
        shot.vy += (dy / len) * 220 * dt;
        const speed = Math.hypot(shot.vx, shot.vy) || 1;
        shot.vx = (shot.vx / speed) * 320;
        shot.vy = (shot.vy / speed) * 320;
      }
    }
    // magnet pulls pellets and nails (not zap/flame/water/splash/seek)
    if (shot.from === "gun" && !shot.slow && shot.burn <= 0 && shot.chain <= 0 && shot.splash <= 0 && !shot.seek) {
      const magnet = state.bugs.find((bug) => bug.alive && BUGS[bug.kind].magnet);
      if (magnet) {
        const dx = magnet.x - shot.x;
        const dy = magnet.y - shot.y;
        const len = Math.hypot(dx, dy) || 1;
        shot.vx += (dx / len) * 520 * dt;
        shot.vy += (dy / len) * 520 * dt;
      }
    }
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.life -= dt;
    if (shot.life <= 0 || shot.x < laneLeftX() - 10 || shot.x > laneRightX() + 10 || shot.y < -10 || shot.y > H + 10) {
      shot.life = 0;
      continue;
    }
    // hit bridges
    for (const bridge of state.bridges) {
      if (bridge.hp <= 0) continue;
      if (laneDx(shot.x, bridge.x) < 18 && shot.y > 100 && shot.y < 170) {
        bridge.hp = Math.max(0, bridge.hp - shot.damage);
        shot.life = 0;
        break;
      }
    }
    if (shot.life <= 0) continue;
    // rhino mound blocks non-arcing shots
    const mound = state.bugs.find((bug) => bug.alive && BUGS[bug.kind].mound);
    if (mound && shot.splash <= 0 && shot.from === "gun" && !shot.slow && shot.burn <= 0 && shot.chain <= 0) {
      if (shot.y < mound.y + 8 && shot.y > mound.y - 50 && Math.abs(shot.x - mound.x) < 34) {
        shot.life = 0;
        continue;
      }
    }
    for (const bug of state.bugs) {
      if (!bug.alive) continue;
      if (bug.faded) continue;
      if (ironbackShrugsYard(state, bug) && shot.from !== "gun") continue;
      if (cloudAt(state, bug.x, bug.y) && shot.from === "turret") continue;
      if (shot.hits?.includes(bug.id)) continue;
      const def = BUGS[bug.kind];
      if (dist(shot.x, shot.y, bug.x, bug.y) > radiusOf(bug) + (shot.splash ? 8 : 4) * pieceScale()) continue;
      const killed = hitBug(state, bug, shot);
      if (shot.splash > 0) {
        for (const other of state.bugs) {
          if (!other.alive || other.id === bug.id) continue;
          if (ironbackShrugsYard(state, other) && shot.from !== "gun") continue;
          if (laneDist(bug.x, bug.y, other.x, other.y) < shot.splash) {
            other.hp -= shot.damage * 0.55 * (shot.from === "gun" ? 1 : DEFENSE_POWER);
            if (other.hp <= 0) killBug(state, other);
          }
        }
        shot.life = 0;
        break;
      }
      if (shot.chain > 0) {
        chainHit(state, bug, shot.damage * 0.7, shot.chain - 1, shot.from, shot.x, shot.y, ignoresArmor(shot));
        shot.life = 0;
        break;
      }
      if (shot.hits) {
        shot.hits.push(bug.id);
        if (shot.pierce > 0) {
          shot.pierce -= 1;
          continue;
        }
      } else if (shot.pierce > 0 && !killed) {
        shot.pierce -= 1;
        continue;
      }
      shot.life = 0;
      break;
    }
  }
  state.shots = state.shots.filter((shot) => shot.life > 0);
  // pull moths/gnats/phase moths toward lamp
  if (defenseActive(state, "yardLamp")) {
    for (const bug of state.bugs) {
      if (!bug.alive) continue;
      if (bug.kind !== "moth" && bug.kind !== "gnat" && bug.kind !== "phase") continue;
      const lamp = nearestPlaced(state, "yardLamp", bug.x, bug.y, laneDist)?.at;
      if (!lamp) break;
      const dx = lamp.x - bug.x;
      const dy = lamp.y - bug.y;
      const len = Math.hypot(dx, dy) || 1;
      const pull = tierPower(state, "yardLamp");
      bug.x += (dx / len) * 18 * pull * dt;
      bug.y += (dy / len) * 10 * pull * dt;
    }
  }
}

function bumpSlime(state: GameState, dt: number): void {
  for (const trail of state.slimeTrails) trail.life -= dt;
  state.slimeTrails = state.slimeTrails.filter((trail) => trail.life > 0);
}

function bumpSpores(state: GameState, dt: number): void {
  for (const patch of state.sporePatches) {
    patch.life -= dt;
    patch.spawnCd -= dt;
    if (patch.spawnCd <= 0 && patch.spawns < 3 && patch.life > 0) {
      patch.spawnCd = 1.8;
      patch.spawns += 1;
      const spiderling = addBug(state, "spiderling", patch.x + (patch.spawns - 2) * 12, patch.y + 8);
      if (patch.bonus) spiderling.bonus = true;
    }
    // torch / burner burns the patch
    if (state.gunId === "torch" && dist(patch.x, patch.y, state.aimX, state.aimY) < 50) patch.life -= dt * 4;
    if (defenseActive(state, "burnerVent") && burnerSpots(state).some((vent) => laneDx(patch.x, vent.x) < 40 && patch.y > vent.y - 80)) patch.life -= dt * 3;
  }
  state.sporePatches = state.sporePatches.filter((patch) => patch.life > 0);
}

export function chainHit(
  state: GameState,
  start: Bug,
  damage: number,
  jumps: number,
  from: Shot["from"],
  fromX: number,
  fromY: number,
  armorPierce = false,
): { id: number; x: number; y: number }[] {
  let current: Bug | null = start;
  const hit = new Set<number>();
  const hops: { id: number; x: number; y: number }[] = [];
  let x = fromX;
  let y = fromY;
  for (let i = 0; i <= jumps; i++) {
    if (!current || !current.alive) break;
    hit.add(current.id);
    hops.push({ id: current.id, x: current.x, y: current.y });
    hitBug(state, current, {
      armorPierce,
      x,
      y,
      vx: 0,
      vy: 0,
      damage,
      from,
      pierce: 0,
      splash: 0,
      chain: 0,
      burn: 0,
      slow: false,
      seek: false,
      life: 0,
    });
    x = current.x;
    y = current.y;
    let next: Bug | null = null;
    let best = 90;
    for (const bug of state.bugs) {
      if (!bug.alive || hit.has(bug.id) || bug.kind === "egg" || bug.faded) continue;
      if (ironbackShrugsYard(state, bug) && from !== "gun") continue;
      if (from === "turret" && cloudAt(state, bug.x, bug.y)) continue;
      const d = laneDist(current.x, current.y, bug.x, bug.y);
      if (d < best) {
        best = d;
        next = bug;
      }
    }
    current = next;
    damage *= 0.75;
  }
  return hops;
}

function bumpZapFlashes(state: GameState, dt: number): void {
  for (const flash of state.zapFlashes) {
    flash.life -= dt;
    if (flash.fromId > 0) {
      const from = state.bugs.find((bug) => bug.id === flash.fromId && bug.alive);
      if (from) {
        flash.x = from.x;
        flash.y = from.y;
      }
    } else {
      // Arcs that leave a pole carry -(pole index + 1); 0 is the first pole in older saves.
      const poles = placedSpots(state, "zapPole");
      const pole = poles[Math.max(0, -flash.fromId - 1)] ?? poles.find(Boolean);
      if (pole) {
        flash.x = pole.x;
        flash.y = zapPoleTip(pole);
      }
    }
    const to = state.bugs.find((bug) => bug.id === flash.toId && bug.alive);
    if (to) {
      flash.x2 = to.x;
      flash.y2 = to.y;
    }
  }
  state.zapFlashes = state.zapFlashes.filter((flash) => flash.life > 0);
}

/** Old Pinch opens and closes on a timer, including while chewing a fence or held by a scarecrow. */
function advancePinchShield(bug: Bug, dt: number): void {
  bug.shieldTimer -= dt;
  if (bug.shieldTimer <= 0) {
    bug.shielded = !bug.shielded;
    bug.shieldTimer = bug.shielded ? 2.2 : 1.6;
  }
}

function ignoresArmor(shot: Shot): boolean {
  if (shot.armorPierce !== undefined) return shot.armorPierce;
  // Shots saved before armor behavior was recorded still name the gun that fired them.
  if (shot.look && Object.prototype.hasOwnProperty.call(GUNS, shot.look)) return Boolean(GUNS[shot.look as GunId].pierce);
  return false;
}

function hitBug(state: GameState, bug: Bug, shot: Shot): boolean {
  let damage = shot.damage * guideDamageBonus(state, bug.kind) * (shot.from === "gun" ? 1 : DEFENSE_POWER);
  if (bug.kind === "pinch" && bug.shielded) return false;
  if (bug.faded) return false;
  if (bug.pebble > 0) {
    bug.pebble -= damage;
    if (bug.pebble < 0) {
      damage = -bug.pebble;
      bug.pebble = 0;
    } else return false;
  }
  if (bug.crystalHp > 0) {
    // Prism faces the player's aim — gun shots from the aim side bounce
    if (BUGS[bug.kind].prism && shot.from === "gun") {
      const toAimX = state.aimX - bug.x;
      const toAimY = state.aimY - bug.y;
      const toShotX = shot.x - bug.x;
      const toShotY = shot.y - bug.y;
      const aimLen = Math.hypot(toAimX, toAimY) || 1;
      const shotLen = Math.hypot(toShotX, toShotY) || 1;
      const facing = (toAimX / aimLen) * (toShotX / shotLen) + (toAimY / aimLen) * (toShotY / shotLen);
      if (facing > 0.15) return false;
    }
    bug.crystalHp -= damage;
    if (bug.crystalHp <= 0) {
      bug.crystalHp = 0;
      for (const other of state.bugs) {
        if (!other.alive || other.id === bug.id) continue;
        if (dist(bug.x, bug.y, other.x, other.y) < 60) {
          other.hp -= 22;
          if (other.hp <= 0) killBug(state, other);
        }
      }
    }
    return false;
  }
  if (bug.kind === "lantern" && bug.lanternStage < 3) {
    bug.wingHp -= shot.from === "gun" ? damage : damage * 0.4;
    if (bug.wingHp <= 0) {
      bug.wingHp = 0;
      bug.lanternStage = Math.min(3, bug.lanternStage + 1);
      if (bug.lanternStage < 3) bug.wingHp = 120;
      else state.message = "Wings shattered — dive!";
    }
    return false;
  }
  if (BUGS[bug.kind].shell && shot.from === "gun" && !ignoresArmor(shot) && shot.pierce <= 0) damage *= 0.28;
  if (bug.kind === "pill" && !bug.curled) bug.curled = true;
  if (shot.slow) bug.charge = Math.max(0, bug.charge - 0.4);
  if (shot.burn > 0) {
    bug.hp -= damage * 0.25;
    bug.burnSlow = true;
  }
  if (shot.burn > 0) state.nailWebbed = 0;
  bug.hp -= damage;
  if (bug.kind === "gnat") bug.maxHp = Math.max(bug.hp, 1);
  if (bug.hp <= 0) {
    killBug(state, bug);
    return true;
  }
  return false;
}

function killBug(state: GameState, bug: Bug): void {
  if (!bug.alive) return;
  bug.alive = false;
  if (bug.kind === "egg") {
    recordGuideKill(state, bug.kind);
    return;
  }
  state.kills += 1;
  if (!bug.bonus) state.bounty += 1;
  const notes = recordGuideKill(state, bug.kind);
  if (notes.length && !state.message.startsWith("Field Guide")) state.message = notes[0];
  const def = BUGS[bug.kind];
  if (bug.kind === "stink") state.clouds.push({ x: bug.x, y: bug.y, life: 4.5 });
  if (def.pop) {
    for (const other of state.bugs) {
      if (!other.alive || other.id === bug.id) continue;
      if (dist(bug.x, bug.y, other.x, other.y) < 55) {
        other.hp -= 18;
        if (other.hp <= 0) killBug(state, other);
      }
    }
    burstFenceIfNear(state, bug);
  }
  if (def.pack) {
    for (let i = 0; i < 4; i++) spawnOffspring(state, bug, "spiderling", bug.x + (i - 1.5) * 14, bug.y + 8);
  }
  if (def.segment && !bug.splitOnce && bug.maxHp > 80) {
    bug.splitOnce = true;
    const child = spawnOffspring(state, bug, bug.kind, bug.x - 20, bug.y);
    child.hp = Math.round(bug.maxHp * 0.4);
    child.maxHp = child.hp;
    child.splitOnce = true;
  }
  if (def.split && bug.splitGen < 2) {
    for (const side of [-1, 1]) {
      const child = spawnOffspring(state, bug, bug.kind, bug.x + side * 16, bug.y + 6);
      child.splitGen = bug.splitGen + 1;
      child.hp = Math.round(bug.maxHp * 0.45);
      child.maxHp = child.hp;
    }
  }
  if (def.carry && bug.passenger) spawnOffspring(state, bug, "nibbler", bug.x, bug.y + 12);
  if (def.spore) {
    state.sporePatches.push({ x: bug.x, y: bug.y, life: 7, spawnCd: 0.8, spawns: 0, ...(bug.bonus ? { bonus: true } : {}) });
  }
  if (!bug.bonus) {
    const credits = def.element === "queenstone" ? def.queenCredits ?? 1500 : ELEMENTS[def.element].credits;
    if (def.element === "queenstone") state.pending.queenstone += credits;
    else state.pending[def.element] += 1;
    state.drops.push({ x: bug.x, y: bug.y, element: def.element, credits, age: 0 });
  }
  if (state.bounty >= ECONOMY.bountyEvery) {
    state.bounty -= ECONOMY.bountyEvery;
    state.credits += ECONOMY.bountyPerWave * payWave(state);
    state.message = "Bounty crate";
  }
  if (bug.kind === "queen" && !state.trophies.includes("queen")) state.trophies.push("queen");
  if (bug.kind === "pinch" && !state.trophies.includes("pinch")) state.trophies.push("pinch");
  if (bug.kind === "granny" && !state.trophies.includes("granny")) state.trophies.push("granny");
  if (bug.kind === "rumble" && !state.trophies.includes("rumble")) state.trophies.push("rumble");
  if (bug.kind === "lantern" && !state.trophies.includes("lantern")) state.trophies.push("lantern");
  // Summer and Autumn bosses leave a trophy too; some of them are blueprints and Shed unlocks.
  if (def.escort && def.boss && !state.trophies.includes(bug.kind)) state.trophies.push(bug.kind);
}

function bumpDrops(state: GameState, dt: number): void {
  for (const drop of state.drops) drop.age += dt;
  state.drops = state.drops.filter((drop) => drop.age < 0.7);
}

function bumpClouds(state: GameState, dt: number): void {
  for (const cloud of state.clouds) cloud.life -= dt;
  state.clouds = state.clouds.filter((cloud) => cloud.life > 0);
}

/** Escorts drop no loot, so a long boss fight can't be farmed, and don't split, so Locusts can't snowball. */
/** A bug born of another (split, pack, egg, spore, passenger): a parent that pays nothing has offspring that pay nothing. */
function spawnOffspring(state: GameState, parent: Bug, kind: BugKind, x: number, y: number): Bug {
  const child = addBug(state, kind, x, y);
  if (parent.bonus) child.bonus = true;
  return child;
}

function callEscort(state: GameState, kind: BugKind, x: number, y: number): void {
  const bug = addBug(state, kind, x, y);
  bug.bonus = true;
  bug.splitGen = 2;
}

/** Summer bosses call their escort every few seconds; at two-thirds and one-third health they speed up and call a burst. */
function escortBosses(state: GameState, dt: number): void {
  for (const boss of state.bugs) {
    const escort = BUGS[boss.kind].escort;
    if (!boss.alive || !escort) continue;
    const phase = boss.hp < boss.maxHp / 3 ? 2 : boss.hp < (boss.maxHp * 2) / 3 ? 1 : 0;
    if (phase > (boss.bossPhase ?? 0)) {
      boss.bossPhase = phase;
      for (let i = 0; i < 2 + phase * 2; i++) callEscort(state, escort, boss.x + (i - phase - 0.5) * 22, boss.y + 24);
      state.message = `${BUGS[boss.kind].name} rages`;
    }
    boss.escortCd = (boss.escortCd ?? 4) - dt;
    if (boss.escortCd <= 0) {
      boss.escortCd = 5 - phase;
      callEscort(state, escort, boss.x - 24, boss.y + 20);
      callEscort(state, escort, boss.x + 24, boss.y + 20);
    }
  }
}

function bossLogic(state: GameState, dt: number): void {
  escortBosses(state, dt);
  const queen = state.bugs.find((bug) => bug.alive && bug.kind === "queen");
  if (queen) {
    state.bossCd -= dt;
    if (state.bossCd <= 0) {
      state.bossCd = 3.2;
      addBug(state, "dart", queen.x - 24, queen.y + 20);
      addBug(state, "dart", queen.x + 24, queen.y + 20);
    }
  }
  const pinch = state.bugs.find((bug) => bug.alive && bug.kind === "pinch");
  if (pinch && !pinch.shielded) {
    state.bossCd -= dt;
    if (state.bossCd <= 0) {
      state.bossCd = 4;
      damageNearestFence(state, 35);
    }
  }
  const granny = state.bugs.find((bug) => bug.alive && bug.kind === "granny");
  if (granny) {
    if (state.bridges.length === 0) {
      state.bridges = [
        { x: mapLaneX(90), hp: 40 },
        { x: mapLaneX(195), hp: 40 },
        { x: mapLaneX(300), hp: 40 },
      ];
    }
    state.bossCd -= dt;
    if (state.bossCd <= 0 && state.bridges.some((bridge) => bridge.hp > 0)) {
      state.bossCd = 5;
      addBug(state, "dart", mapLaneX(90), 100);
      addBug(state, "nibbler", mapLaneX(195), 100);
    }
  }
  const rumble = state.bugs.find((bug) => bug.alive && bug.kind === "rumble");
  if (rumble) {
    rumble.rumblePhase += dt;
    if (rumble.dug) {
      rumble.y = -40;
      if (state.rumbleMarks.length === 0) {
        const spot = RUMBLE_SPOTS[Math.floor(state.time) % RUMBLE_SPOTS.length];
        const warn = defenseActive(state, "thumper") ? 2.8 : 1.6;
        state.rumbleMarks = [{ x: mapLaneX(spot.x), y: spot.y, warn }];
      }
      for (const mark of state.rumbleMarks) {
        mark.warn -= dt;
        if (mark.warn <= 0) {
          rumble.dug = false;
          rumble.x = mark.x;
          rumble.y = mark.y;
          rumble.rumblePhase = 0;
          // knock down nearby fortifications
          const near = (piece: PieceId, reach: number) =>
            defenseActive(state, piece as LiveSlotKey) && standingSpots(state, piece).some((at) => laneDist(mark.x, mark.y, at.x, at.y) < reach);
          nailPostSpots(state).forEach((post, i) => {
            if (post && laneDist(mark.x, mark.y, post.x, post.y) < 70 && defenseActive(state, "nail")) state.nailHps[i] = Math.max(0, state.nailHps[i] - 25);
          });
          if (defenseActive(state, "scarecrow")) {
            placedSpots(state, "scarecrow").forEach((at, i) => {
              if (at && laneDist(mark.x, mark.y, at.x, at.y) < 70) state.scarecrowHps[i] = Math.max(0, state.scarecrowHps[i] - 30);
            });
          }
          damageNearestFence(state, 40);
          // pop pots / thumper on mark hurt the boss, once each however many stand there
          if (near("popPots", 90)) rumble.hp -= 60;
          if (near("thumper", 90)) rumble.hp -= 45;
          if (rumble.hp <= 0) killBug(state, rumble);
          state.rumbleMarks = [];
        }
      }
    } else if (rumble.rumblePhase > 3.5) {
      rumble.dug = true;
      rumble.rumblePhase = 0;
      state.rumbleMarks = [];
    }
  }
  const lantern = state.bugs.find((bug) => bug.alive && bug.kind === "lantern");
  if (lantern) {
    state.bossCd -= dt;
    if (lantern.lanternStage <= 1) {
      lantern.y = Math.min(lantern.y, 90);
      lantern.x += Math.sin(state.time * 0.6) * 30 * dt;
      if (state.bossCd <= 0) {
        state.bossCd = 2.8;
        addBug(state, "glowHornet", lantern.x - 20, lantern.y + 20);
        addBug(state, "hornet", lantern.x + 20, lantern.y + 20);
      }
    } else if (lantern.lanternStage === 2) {
      lantern.y = Math.min(lantern.y, 140);
      state.dustTimer = Math.max(state.dustTimer, 2.2);
      if (state.bossCd <= 0) {
        state.bossCd = 3.5;
        addBug(state, "glowDart", lantern.x - 30, lantern.y + 16);
        addBug(state, "glowDart", lantern.x + 30, lantern.y + 16);
      }
    } else {
      // stage 3 dive
      lantern.y += 26 * dt;
      if (lantern.y >= HOUSE_Y - radiusOf(lantern)) {
        lantern.y = HOUSE_Y - radiusOf(lantern);
        state.houseHp -= 14 * dt;
      }
    }
  }
}

function checkEnd(state: GameState): void {
  const plan = getWavePlan(state);
  const living = state.bugs.some((bug) => bug.alive);
  const waveNum = state.mode === "longNight" ? state.longNightWave : state.wave;
  if (state.houseHp <= 0 && waveNum > 3) {
    state.losses += 1;
    settle(state, true);
    return;
  }
  if (state.spawned >= plan.length && !living && state.drops.length === 0) {
    const kept = state.houseHp / state.houseMax;
    const stars = kept >= 0.999 ? 3 : kept > 0.5 ? 2 : 1;
    if (state.mode === "longNight") {
      state.longNightBest = Math.max(state.longNightBest, state.longNightWave);
    } else if (state.mode !== "weekly") {
      setWaveStar(state, stars);
    }
    settle(state, false);
  }
}

/** The week a weekly fight belongs to. */
function fightWeek(state: GameState): string {
  return state.weeklyWeek || weekKey(Date.now());
}

function settle(state: GameState, lost: boolean): void {
  if (state.paidOut) return;
  const duplicate = state.mode === "weekly" && !lost && Boolean(state.weeklyWon) && fightWeek(state) <= state.weeklyWon;
  const gained = convertPending(state, !lost && !duplicate);
  state.paidOut = true;
  state.waveOutcome = lost ? "lost" : "won";
  state.lastGain = gained;
  if (!lost) {
    bumpDaily(state, "waves", 1);
    bumpDaily(state, "credits", gained);
    if (state.houseHp >= state.houseMax - 0.5) bumpDaily(state, "clean", 1);
  }
  const news = state.guideNews.length
    ? ` New Field Guide: ${state.guideNews.map((kind) => BUGS[kind].name).join(", ")}.`
    : "";
  if (state.mode === "weekly") {
    state.phase = "result";
    const boss = BUGS[bossOfWave(state.wave)].name;
    if (lost) {
      state.message = `${boss} held the yard. Kept ${gained} Credits from drops. Try again any time this week.`;
      return;
    }
    if (duplicate) {
      state.message = `This week's boss was already beaten. Kept ${gained} Credits from drops.${news}`;
      return;
    }
    state.weeklyWon = fightWeek(state);
    state.weeklyBlueprints += 1;
    state.message = `+${gained} Credits, ${WEEKLY_PAY}× a normal clear, and a blueprint: your next Tier or Mk step costs half.${news}`;
    return;
  }
  if (state.mode === "longNight") {
    state.phase = "result";
    state.message = lost
      ? `The Long Night ends on night ${state.longNightWave}. Kept ${gained} Credits from drops. Best ${state.longNightBest}.${news}`
      : `Night ${state.longNightWave} held. +${gained} Credits. Best ${Math.max(state.longNightBest, state.longNightWave)}.${news}`;
    return;
  }
  // Each season's last wave ends on its own screen; the campaign goes on into the next season from there.
  if (!lost && state.mode === "campaign" && (SEASONS.some((season) => season.last === state.wave) || state.wave >= CAMPAIGN_LAST)) {
    state.phase = "won";
    state.message = `Wave ${state.wave} done. +${gained} Credits.${news}`;
    return;
  }
  if (!lost && state.mode === "rematch" && state.wave === rematchLast(rematchSeason(state.wave))) {
    state.phase = "won";
    state.message = `${seasonName(rematchSeason(state.wave))} Rematch wave ${rematchIndex(state.wave)} done. +${gained} Credits.${news}`;
    return;
  }
  state.phase = "result";
  const ironTip = state.settings?.gameplay.hints !== false && ironbacksGunOnly(state) && state.bugs.some((bug) => bug.alive && bug.ironback)
    ? " Ironbacks walk past your defenses: only your gun and Bug Bombs hurt them."
    : "";
  state.message = lost
    ? `The house fell. Kept ${gained} Credits from drops; the clear bonus pays only when the house holds.${ironTip}${news}`
    : `Wave ${displayWave(state)} done. +${gained} Credits.${news}`;
}

/** The level of `gun`, or of the held gun. */
export function gunLevelOf(state: { gunId: GunId; gunLevels: Partial<Record<GunId, number>> }, gun: GunId = state.gunId): number {
  return state.gunLevels[gun] ?? 1;
}

/** The level a gun bought now starts at. */
export function newGunLevel(state: GameState): number {
  const best = Math.max(1, ...state.ownedGuns.map((gun) => gunLevelOf(state, gun)));
  return Math.max(1, Math.ceil(best * NEW_GUN_LEVEL_SHARE));
}

export function copiesOwned(state: GameState, id: PieceId): number {
  return pieceCount(state, id);
}

/**
 * Each extra copy costs more than the last: a gentle step up to the copies the yard used to cap at, then a jump
 * and a steep climb past that, so a yard full of extras stays a late-game spend.
 */
export function copyPrice(id: PieceId, owned: number, tier = 1): number {
  const step = id === "burnerVent" ? BURNER_COPY_STEP : COPY_PRICE_STEP;
  const past = Math.max(0, owned + 1 - (LINEAR_COPIES[id] ?? 1));
  const climb = past > 0 ? COPY_PAST_CAP_JUMP * COPY_PRICE_GROWTH ** (past - 1) : 1;
  return Math.round((PRICES[id] * (1 + step * owned) * climb * tierPriceFactor(tier)) / 50) * 50;
}

/** Why the Shed can't sell `piece` yet, or null. Copies are never capped: past the yard's free cells they wait in the shed. */
export function defenseLock(state: GameState, piece: PieceId): string | null {
  switch (piece) {
    case "nail":
    case "sprinkler":
    case "zapPole":
      return state.houseTier >= 2 ? null : "Needs the cabin";
    case "lobPot":
      return state.houseTier >= 3 ? null : "Needs the cottage";
    case "tower":
      return state.houseTier >= 6 ? null : "Comes with the Walled Homestead";
    case "beeBox":
      return (state.stars[21] ?? 0) > 0 ? null : "Clear wave 22 first";
    case "burnerVent":
      return (state.stars[26] ?? 0) > 0 ? null : "Clear wave 27 first";
    case "saltRing":
      return (state.stars[29] ?? 0) > 0 ? null : "Clear wave 30 first";
    case "floodLight":
      if (state.houseTier < 2) return "Needs the Cabin";
      return pieceCount(state, "floodLight") >= HOUSE_SLOTS.length ? "Both house mounts lit" : null;
    default:
      return null;
  }
}

function buyCopy(state: GameState, piece: PieceId): string {
  if (defenseLock(state, piece)) return defenseLock(state, piece)!;
  const tier = (LINE_IDS as string[]).includes(piece) ? lineTier(state, piece as LineId) : 1;
  return pay(state, copyPrice(piece, pieceCount(state, piece), tier), () => addCopy(state, piece));
}

/** One more copy of `piece`, with fresh per-copy state. `buy` then finds it a cell. */
function addCopy(state: GameState, piece: PieceId): void {
  if (piece === "nail") {
    state.nailOwned = true;
    state.nailHps.push(state.nailMax);
    state.nailCds.push(0);
  } else if (piece === "zapPole") {
    state.zapPoleOwned = true;
    state.zapPoleCds.push(0);
  } else if (piece === "sprinkler") {
    state.sprinklerOwned = true;
    state.sprinklers += 1;
  } else if (piece === "burnerVent") {
    state.burnerVentOwned = true;
    state.burnerVents += 1;
  } else {
    (state[ONE_OFF_FLAGS[piece]!] as boolean) = true;
    state.copyCounts[piece] = (state.copyCounts[piece] ?? 0) + 1;
    syncCopyState(state);
  }
  if ((LIVE_SLOT_KEYS as readonly string[]).includes(piece)) placeLiveSlot(state, piece as LiveSlotKey);
}

export const SCARECROW_HP = 90;

/** Pieces counted in `copyCounts`, and the flag that says at least one is owned. */
const ONE_OFF_FLAGS: Partial<Record<PieceId, keyof GameState>> = {
  glue: "glueOwned",
  saltRing: "saltRingOwned",
  snap: "snapOwned",
  popPots: "popPotsOwned",
  thumper: "thumperOwned",
  lobPot: "lobPotOwned",
  tower: "towerOwned",
  scarecrow: "scarecrowOwned",
  yardLamp: "yardLampOwned",
  beeBox: "beeBoxOwned",
  floodLight: "floodLightOwned",
};

/** Per-copy timers and health follow the copy counts; new copies start ready and at full health. */
function syncCopyState(state: GameState): void {
  const fit = <T>(list: T[] | undefined, count: number, fresh: T): T[] => {
    const kept = (list ?? []).slice(0, count);
    while (kept.length < count) kept.push(fresh);
    return kept;
  };
  state.snapReadys = fit(state.snapReadys, pieceCount(state, "snap"), 0);
  state.popPotsSpent = fit(state.popPotsSpent, pieceCount(state, "popPots"), false);
  state.lobPotCds = fit(state.lobPotCds, pieceCount(state, "lobPot"), 0);
  state.towerCds = fit(state.towerCds, pieceCount(state, "tower"), 0);
  state.beeBoxCds = fit(state.beeBoxCds, pieceCount(state, "beeBox"), 0);
  state.scarecrowHps = fit(state.scarecrowHps, pieceCount(state, "scarecrow"), scarecrowMax(state));
}

/** Where a Zap Pole's arcs leave from: its tip, which sits lower on a pole shrunk to fit its cell. */
export function zapPoleTip(pole: { y: number; scale: number }): number {
  return pole.y - 36 * defenseScale() * pole.scale;
}

/** Price of a one-off line piece at its line's tier. */
export function linePrice(state: GameState, id: LineId): number {
  return Math.round((PRICES[id] * tierPriceFactor(lineTier(state, id))) / 50) * 50;
}

/** The held gun's (or `gun`'s) damage and interval at its level and mark. */
export function gunPower(state: GameState, gun: GunId = state.gunId): { damage: number; interval: number } {
  const stats = gunStats(gun, gunLevelOf(state, gun));
  return { damage: stats.damage * gunMarkPower(state, gun), interval: stats.interval };
}

/**
 * Sustained damage per second used to order the wave gun buttons.
 * Damage and interval come from the gun's current level and mark. A spread gun
 * counts all three shots in its fan. Burn adds the 25% extra applied on a hit.
 * Splash adds 55% for one nearby bug, pierce counts the two extra bugs a nail
 * passes into, and chain adds the 70% follow-up on the first bug plus two hops
 * that each keep 75% of the previous hop.
 * Slow, seek, and the lance's hold bonus are left out: they change how a shot
 * lands, not the damage numbers on the gun.
 */
export function gunRankPower(state: GameState, gun: GunId): number {
  const stats = gunPower(state, gun);
  const def = GUNS[gun];
  const pellets = def.spread ? 3 : 1;
  let volley = stats.damage * pellets;
  if (def.burn) volley *= 1.25;
  if (def.splash) volley += stats.damage * 0.55;
  if (def.pierce) volley += stats.damage * 2;
  if (def.chain) {
    let hop = stats.damage * 0.7;
    volley += hop;
    hop *= 0.75;
    volley += hop;
    hop *= 0.75;
    volley += hop;
  }
  return volley / stats.interval;
}

/** Owned guns from weakest to strongest. Ties keep the earlier unlock, then the gun id. */
export function gunsByPower(state: GameState, guns: readonly GunId[] = state.ownedGuns): GunId[] {
  return [...guns].sort((a, b) => {
    const diff = gunRankPower(state, a) - gunRankPower(state, b);
    if (diff !== 0) return diff;
    return GUNS[a].unlockWave - GUNS[b].unlockWave || a.localeCompare(b);
  });
}

/** The Scarecrow line's health when full. */
export function scarecrowMax(state: GameState): number {
  return 90 * tierPower(state, "scarecrow");
}

/** Copies the yard holds of a line. */
export function lineCopies(state: GameState, line: LineId): number {
  return copiesOwned(state, line);
}

/** Why a line can't evolve yet, or null when it can (Credits aside). */
export function evolveLock(state: GameState, line: LineId): string | null {
  if (lineCopies(state, line) === 0) return `Buy the ${LINES[line].names[0]} first`;
  if (lineTier(state, line) >= MAX_TIER) return "Top tier for now";
  if (!tierUnlocked(state, lineTier(state, line) + 1)) return tierSeasonLock(lineTier(state, line) + 1, state);
  return null;
}

/** Why a gun can't reach its next mark yet, or null when it can (Credits aside). */
export function markLock(state: GameState, gun: GunId): string | null {
  if (!state.ownedGuns.includes(gun)) return "Buy the gun first";
  const next = gunMark(state, gun) + 1;
  if (next > MAX_MARK) return "Top mark for now";
  const tier = MARK_TIER + next - 2;
  if (!tierUnlocked(state, tier)) return tierSeasonLock(tier, state);
  if (gunLevelOf(state, gun) < MAX_GUN_LEVEL) return `Needs level ${MAX_GUN_LEVEL}`;
  return null;
}

/** Whether the Shed sells `gun` yet: its unlock wave cleared, or the trophy or season it waits for. */
export function gunUnlocked(state: GameState, gun: GunId): boolean {
  if (gun === "pellet") return true;
  if (gun === "hail") return state.trophies.includes("sandQueen");
  if (gun === "drone") return seasonReached(state) >= 4;
  if (gun === "lance") return (state.stars[40] ?? 0) > 0 && state.trophies.includes("rumble");
  return (state.stars[GUNS[gun].unlockWave - 1] ?? 0) > 0;
}

/** Whether the Shed sells house `tier` (the Cabin is tier 2) to a yard at the tier below it. */
export function houseUnlocked(state: GameState, tier: number): boolean {
  switch (tier) {
    case 2: return (state.stars[4] ?? 0) > 0;
    case 3: return state.trophies.includes("queen");
    case 4: return (state.stars[15] ?? 0) > 0;
    case 5: return state.trophies.includes("pinch");
    case 6: return state.trophies.includes("granny");
    case 7: return state.trophies.includes("rumble");
    case 8: return state.trophies.includes("lantern");
    case 9: return state.trophies.includes("thunderCicada");
    case 10: return seasonReached(state) >= 4;
    default: return false;
  }
}

export function buy(state: GameState, item: string): string {
  reconcileLedger(state);
  const before = purchaseSnapshot(state);
  const credits = state.credits;
  const gunId = state.gunId;
  const result = buyItem(state, item);
  settleYard(state);
  if (result === "Bought") recordPurchase(state, item, credits - state.credits, before, gunId);
  return result;
}

let checkingPurchase = false;

/** Uses the purchase rules themselves to tell whether an item can be bought now, without changing the game. */
export function canPurchase(state: GameState, item: string): boolean {
  // The free emergency patch is available only when the house has fallen.
  if (item === "patch") return state.houseHp <= 0;
  if (item === "liveYard" || item.startsWith("equip:")) return false;
  checkingPurchase = true;
  try {
    return buyItem(state, item) === "Bought";
  } finally {
    checkingPurchase = false;
  }
}

function buyItem(state: GameState, item: string): string {
  if ((ARRANGE_PIECES as string[]).includes(item)) return buyCopy(state, item as PieceId);
  if (item === "fence" && !state.fenceOwned) return pay(state, PRICES.fence, () => {
    state.fenceOwned = true;
    state.fenceMax = fenceMaxFor(state.fenceMaterial, FENCE_BASE.fence);
    state.fenceHp = state.fenceMax;
  });
  if (item === "fence2" && !state.fence2Owned && state.houseTier >= 3) return pay(state, PRICES.fence2, () => {
    state.fence2Owned = true;
    state.fence2Max = fenceMaxFor(state.fenceMaterial, FENCE_BASE.fence2);
    state.fence2Hp = state.fence2Max;
  });
  if (item === "fence3" && !state.fence3Owned && state.houseTier >= 5) return pay(state, PRICES.fence3, () => {
    state.fence3Owned = true;
    state.fence3Max = fenceMaxFor(state.fenceMaterial, FENCE_BASE.fence3);
    state.fence3Hp = state.fence3Max;
  });
  if (item === "plank" && state.fenceMaterial === "picket" && state.fenceOwned) return pay(state, PRICES.plank, () => {
    state.fenceMaterial = "plank";
    rescaleFences(state);
  });
  if (item === "stone" && state.fenceMaterial === "plank" && state.fenceOwned) return pay(state, PRICES.stone, () => {
    state.fenceMaterial = "stone";
    rescaleFences(state);
  });
  if (item === "steel" && state.fenceMaterial === "stone" && state.fenceOwned) return pay(state, PRICES.steel, () => {
    state.fenceMaterial = "steel";
    rescaleFences(state);
  });
  if (item === "glowglass" && state.fenceMaterial === "steel" && state.fenceOwned) return pay(state, PRICES.glowglass, () => {
    state.fenceMaterial = "glowglass";
    rescaleFences(state);
  });
  if (item === "spikes" && !state.spikesOwned && state.fenceOwned && state.fenceMaterial === "picket") return pay(state, PRICES.spikes, () => {
    state.spikesOwned = true;
  });
  if ((RETIRED as readonly string[]).includes(item)) return "Locked or owned";
  if (item.startsWith("evolve:")) {
    const line = item.slice(7) as LineId;
    if (!LINE_IDS.includes(line)) return "Locked or owned";
    const lock = evolveLock(state, line);
    if (lock) return lock;
    const tier = lineTier(state, line);
    return pay(state, withBlueprint(state, evolvePrice(line, tier, lineCopies(state, line))), () => {
      spendBlueprint(state);
      state.tiers[line] = tier + 1;
      if (line === "scarecrow") state.scarecrowHps = state.scarecrowHps.map(() => scarecrowMax(state));
    });
  }
  if (item.startsWith("mark:")) {
    const gun = item.slice(5) as GunId;
    if (!(gun in GUN_MARK_NAMES)) return "Locked or owned";
    const lock = markLock(state, gun);
    if (lock) return lock;
    const next = gunMark(state, gun) + 1;
    return pay(state, withBlueprint(state, gunMarkPrice(gun, next)), () => {
      spendBlueprint(state);
      state.gunMarks[gun] = next;
    });
  }
  if (item === "liveYard") {
    if (state.mode !== "campaign") return "Forced on in this mode";
    if (state.houseTier < 3) return "Needs the Cottage";
    state.liveYard = !state.liveYard;
    if (!state.liveYard) syncLiveSlotsFromOwned(state);
    return state.liveYard ? "Live Yard on" : "Live Yard off";
  }
  for (const gun of ["salt", "nailGun", "soaker", "spud", "zap", "torch", "firework", "lance", "hail", "drone"] as GunId[]) {
    if (item === gun && !state.ownedGuns.includes(gun)) {
      const need = gunUnlocked(state, gun);
      if (!need) return "Locked";
      return pay(state, GUNS[gun].price, () => {
        state.gunLevels[gun] = newGunLevel(state);
        state.ownedGuns.push(gun);
        state.gunId = gun;
      });
    }
  }
  if (item.startsWith("equip:")) {
    const gun = item.slice(6) as GunId;
    if (state.ownedGuns.includes(gun)) {
      state.gunId = gun;
      return "Equipped";
    }
  }
  if (item === "gun" && gunLevelOf(state) < MAX_GUN_LEVEL) {
    const gun = state.gunId;
    const cost = PRICES.gunLevel(gunLevelOf(state, gun) + 1);
    return pay(state, cost, () => {
      state.gunLevels[gun] = gunLevelOf(state, gun) + 1;
    });
  }
  if (item === "cabin" && state.houseTier === 1 && houseUnlocked(state, 2)) return pay(state, PRICES.cabin, () => {
    state.houseTier = 2;
    state.houseMax = 140;
    state.houseHp = state.houseMax;
  });
  if (item === "cottage" && state.houseTier === 2 && houseUnlocked(state, 3)) return pay(state, PRICES.cottage, () => {
    state.houseTier = 3;
    state.houseMax = 180;
    state.houseHp = state.houseMax;
  });
  if (item === "farmhouse" && state.houseTier === 3 && houseUnlocked(state, 4)) return pay(state, PRICES.farmhouse, () => {
    state.houseTier = 4;
    state.houseMax = 220;
    state.houseHp = state.houseMax;
  });
  if (item === "brick" && state.houseTier === 4 && houseUnlocked(state, 5)) return pay(state, PRICES.brick, () => {
    state.houseTier = 5;
    state.houseMax = 280;
    state.houseHp = state.houseMax;
  });
  if (item === "homestead" && state.houseTier === 5 && houseUnlocked(state, 6)) return pay(state, PRICES.homestead, () => {
    state.houseTier = 6;
    state.houseMax = 340;
    state.houseHp = state.houseMax;
    if (!state.towerOwned) addCopy(state, "tower");
  });
  if (item === "stronghold" && state.houseTier === 6 && houseUnlocked(state, 7)) return pay(state, PRICES.stronghold, () => {
    state.houseTier = 7;
    state.houseMax = 400;
    state.houseHp = state.houseMax;
    state.roof2Owned = true;
  });
  if (item === "fortress" && state.houseTier === 7 && houseUnlocked(state, 8)) return pay(state, PRICES.fortress, () => {
    state.houseTier = 8;
    state.houseMax = 480;
    state.houseHp = state.houseMax;
    state.searchlightsOwned = true;
  });
  // Summer's house: the season-only sink for a yard that has everything else.
  if (item === "villa" && state.houseTier === 8 && houseUnlocked(state, 9)) return pay(state, PRICES.villa, () => {
    state.houseTier = 9;
    state.houseMax = 560;
    state.houseHp = state.houseMax;
  });
  // Winter's house, on sale the moment Winter is reached so Autumn's savings have somewhere to go.
  if (item === "lodge" && state.houseTier === 9 && houseUnlocked(state, 10)) return pay(state, PRICES.lodge, () => {
    state.houseTier = 10;
    state.houseMax = 660;
    state.houseHp = state.houseMax;
  });
  if (item === "bugBomb") return pay(state, PRICES.bugBomb, () => {
    state.bugBombs += 1;
  });
  if (item === "patchKit") return pay(state, PRICES.patchKit, () => {
    state.patchKits += 1;
  });
  if (item === "picnicDecoy") return pay(state, PRICES.picnicDecoy, () => {
    state.picnicDecoys += 1;
  });
  if (item === "patch") {
    if (state.houseHp > 0) return "The house is still standing";
    state.houseHp = Math.ceil(state.houseMax * EMERGENCY_PATCH);
    return `House patched to ${Math.round(EMERGENCY_PATCH * 100)}%. Fences stay broken.`;
  }
  if (item === "repair") {
    const cost = repairCost(state);
    if (cost <= 0) return "Nothing to repair";
    return pay(state, cost, () => mendYard(state));
  }
  return "Locked or owned";
}

export function rescaleFences(state: GameState): void {
  const ratio1 = state.fenceOwned ? state.fenceHp / Math.max(1, state.fenceMax) : 1;
  const ratio2 = state.fence2Owned ? state.fence2Hp / Math.max(1, state.fence2Max) : 1;
  const ratio3 = state.fence3Owned ? state.fence3Hp / Math.max(1, state.fence3Max) : 1;
  state.fenceMax = fenceMaxFor(state.fenceMaterial, FENCE_BASE.fence);
  state.fence2Max = fenceMaxFor(state.fenceMaterial, FENCE_BASE.fence2);
  state.fence3Max = fenceMaxFor(state.fenceMaterial, FENCE_BASE.fence3);
  if (state.fenceOwned) state.fenceHp = Math.max(1, Math.round(state.fenceMax * ratio1));
  if (state.fence2Owned) state.fence2Hp = Math.max(1, Math.round(state.fence2Max * ratio2));
  if (state.fence3Owned) state.fence3Hp = Math.max(1, Math.round(state.fence3Max * ratio3));
}

export function useBugBomb(state: GameState): string {
  if (state.phase !== "play") return "Only during a wave";
  if (state.bugBombs <= 0) return "No Bug Bombs";
  state.bugBombs -= 1;
  for (const bug of state.bugs) {
    if (!bug.alive) continue;
    const def = BUGS[bug.kind];
    if (def.boss || def.queenCredits) bug.hp -= 40;
    else bug.hp -= 80;
    if (bug.hp <= 0) killBug(state, bug);
  }
  return "Boom";
}

/** Whether a Bug Bomb just killed the last bugs of the wave, in any mode. */
export function bombClearedWave(state: GameState, before: readonly { id: number }[]): boolean {
  if (state.phase !== "play" || state.spawned < getWavePlan(state).length) return false;
  const waveNum = state.mode === "longNight" ? state.longNightWave : state.wave;
  if (state.houseHp <= 0 && waveNum > 3) return false;
  return before.length > 0 && !state.bugs.some((bug) => bug.alive);
}

export function usePatchKit(state: GameState): string {
  if (state.phase !== "play") return "Only during a wave";
  if (state.patchKits <= 0) return "No Patch Kits";
  state.patchKits -= 1;
  if (state.fenceOwned) state.fenceHp = state.fenceMax;
  if (state.fence2Owned) state.fence2Hp = state.fence2Max;
  if (state.fence3Owned) state.fence3Hp = state.fence3Max;
  return "Fences mended";
}

export function usePicnicDecoy(state: GameState): string {
  if (state.phase !== "play") return "Only during a wave";
  if (state.picnicDecoys <= 0) return "No Picnic Decoys";
  state.picnicDecoys -= 1;
  const decoy = decoyPosition(state.houseTier, fenceRow(state), state.aimX, state.aimY);
  state.decoyX = decoy.x;
  state.decoyY = decoy.y;
  state.decoyLife = 8;
  return "Picnic set";
}

export function repairCost(state: GameState): number {
  let cost = 0;
  if (state.fenceOwned && state.fenceHp < state.fenceMax - 0.5) {
    cost += Math.ceil(((state.fenceMax - state.fenceHp) / state.fenceMax) * 10) * PRICES.fenceRepair;
  }
  if (state.fence2Owned && state.fence2Hp < state.fence2Max - 0.5) {
    cost += Math.ceil(((state.fence2Max - state.fence2Hp) / state.fence2Max) * 10) * PRICES.fenceRepair;
  }
  if (state.fence3Owned && state.fence3Hp < state.fence3Max - 0.5) {
    cost += Math.ceil(((state.fence3Max - state.fence3Hp) / state.fence3Max) * 10) * PRICES.fenceRepair;
  }
  for (const hp of state.nailHps) {
    if (hp < state.nailMax - 0.5) cost += Math.ceil(((state.nailMax - hp) / state.nailMax) * 10) * PRICES.pieceRepair;
  }
  for (const hp of state.scarecrowHps) {
    const max = scarecrowMax(state);
    if (hp < max) cost += Math.ceil(((max - hp) / max) * 10) * PRICES.pieceRepair;
  }
  if (state.houseHp < state.houseMax - 0.5) {
    cost += Math.ceil(((state.houseMax - state.houseHp) / state.houseMax) * 10) * PRICES.houseRepair;
  }
  return cost;
}

function spendBlueprint(state: GameState): void {
  if (state.weeklyBlueprints > 0) state.weeklyBlueprints -= 1;
}

function pay(state: GameState, cost: number, apply: () => void): string {
  if (state.credits < cost) return "Need more Credits";
  if (checkingPurchase) return "Bought";
  state.credits -= cost;
  apply();
  return "Bought";
}

/** `auto` is a yard defense aiming: other bugs first, then Ironbacks unless this round is still gun-only. Unlimited aim uses screen distance. */
function nearestBug(state: GameState, x: number, y: number, skipCloud = false, auto = false): Bug | null {
  return nearestBugInRange(state, x, y, 9999, skipCloud, auto, false);
}

/** The closest bug a drone dart can still hit: alive, in sight and not already struck by it. */
function nearestUnhit(state: GameState, x: number, y: number, hits: number[]): Bug | null {
  let best: Bug | null = null;
  let bestDist = Infinity;
  for (const bug of state.bugs) {
    if (!bug.alive || bug.faded || hits.includes(bug.id)) continue;
    const d = dist(x, y, bug.x, bug.y);
    if (d < bestDist) {
      best = bug;
      bestDist = d;
    }
  }
  return best;
}

/** Limited defense ranges measure the wide lane. Unlimited aim keeps the bug that is closer on screen.
 *  Yard aim clears other bugs first, then Ironbacks once the yard can hurt them. */
function nearestBugInRange(state: GameState, x: number, y: number, range: number, skipCloud = false, auto = false, laneRange = true): Bug | null {
  const pick = (ironbacks: boolean): Bug | null => {
    let best: Bug | null = null;
    let bestD = range;
    const see = sight(state);
    for (const bug of state.bugs) {
      if (!bug.alive || bug.kind === "egg") continue;
      if (auto && bug.ironback && (!ironbacks || ironbackShrugsYard(state, bug))) continue;
      if (skipCloud && cloudAt(state, bug.x, bug.y)) continue;
      if (bug.faded) continue;
      if (see && !see(bug)) continue;
      const reach = laneRange ? laneDist(x, y, bug.x, bug.y) : dist(x, y, bug.x, bug.y);
      if (reach > range) continue;
      let d = reach;
      if (defenseActive(state, "yardLamp") && (bug.kind === "moth" || bug.kind === "gnat" || bug.kind === "phase")) d *= 0.7 / tierPower(state, "yardLamp");
      if (!best || d < bestD) {
        best = bug;
        bestD = d;
      }
    }
    return best;
  };
  if (auto) return pick(false) ?? pick(true);
  return pick(true);
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function radiusOf(bug: Bug): number {
  return BUGS[bug.kind].radius * pieceScale();
}

/** Copy a state with every lane x stored in phone units, so a reload can remap it once. */
export function saveInPhoneLane(state: GameState): GameState {
  if (laneLeftX() === 0 && laneWidth() === W) return state;
  const copy = structuredClone(state);
  const map = (x: number) => unmapLaneX(x);
  copy.aimX = map(copy.aimX);
  copy.decoyX = map(copy.decoyX);
  for (const bug of copy.bugs) bug.x = map(bug.x);
  for (const shot of copy.shots) shot.x = map(shot.x);
  for (const drop of copy.drops) drop.x = map(drop.x);
  for (const trail of copy.slimeTrails) trail.x = map(trail.x);
  for (const patch of copy.sporePatches) patch.x = map(patch.x);
  for (const mark of copy.rumbleMarks) mark.x = map(mark.x);
  for (const cloud of copy.clouds) cloud.x = map(cloud.x);
  for (const chip of copy.fenceChips) chip.x = map(chip.x);
  for (const bridge of copy.bridges) bridge.x = map(bridge.x);
  for (const flash of copy.zapFlashes) {
    flash.x = map(flash.x);
    flash.x2 = map(flash.x2);
  }
  return copy;
}

/** Keep every lane x on the current desktop or phone lane after the canvas changes width. */
export function remapYard(state: GameState, fromLeft: number, fromW: number): void {
  const map = (x: number) => remapLaneX(x, fromLeft, fromW);
  state.aimX = map(state.aimX);
  state.decoyX = map(state.decoyX);
  for (const bug of state.bugs) bug.x = map(bug.x);
  for (const shot of state.shots) shot.x = map(shot.x);
  for (const drop of state.drops) drop.x = map(drop.x);
  for (const trail of state.slimeTrails) trail.x = map(trail.x);
  for (const patch of state.sporePatches) patch.x = map(patch.x);
  for (const mark of state.rumbleMarks) mark.x = map(mark.x);
  for (const cloud of state.clouds) cloud.x = map(cloud.x);
  for (const chip of state.fenceChips) chip.x = map(chip.x);
  for (const bridge of state.bridges) bridge.x = map(bridge.x);
  for (const flash of state.zapFlashes) {
    flash.x = map(flash.x);
    flash.x2 = map(flash.x2);
  }
}

export function livingBugs(state: GameState): number {
  return state.bugs.filter((bug) => bug.alive).length;
}

export { STEP };
