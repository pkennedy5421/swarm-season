import type { GunId } from "./data";
import {
  remapYard,
  tick,
  toggleLiveSlot,
  useBugBomb,
  usePatchKit,
  usePicnicDecoy,
  type GameState,
} from "./game";
import type { LiveSlotKey } from "./modes";
import { laneLeftX, laneWidth, mapLaneX, unmapLaneX } from "./yard";

export type ReplayHelper = "bomb" | "kit" | "decoy";

/** One simulation step of player input. Kept in memory only; never written to the save. */
export interface ReplayFrame {
  aimX: number;
  aimY: number;
  fire: boolean;
  gunId: GunId;
  helpers: ReplayHelper[];
  /** Live Yard chips toggled since the previous step. */
  slots: LiveSlotKey[];
}

/** A finished wave the player can watch again from the result screen. */
export interface LevelReplay {
  start: GameState;
  laneLeft: number;
  laneW: number;
  frames: ReplayFrame[];
  complete: boolean;
}

export function cloneGame(state: GameState): GameState {
  return structuredClone(state);
}

/** Snapshot the yard at the start of a wave. Call after `startWave`. */
export function beginLevelReplay(state: GameState): LevelReplay {
  return {
    start: cloneGame(state),
    laneLeft: laneLeftX(),
    laneW: laneWidth(),
    frames: [],
    complete: false,
  };
}

export function recordReplayFrame(
  replay: LevelReplay,
  state: GameState,
  fire: boolean,
  helpers: ReplayHelper[],
  slots: LiveSlotKey[],
): void {
  if (replay.complete) return;
  replay.frames.push({
    aimX: unmapLaneX(state.aimX),
    aimY: state.aimY,
    fire,
    gunId: state.gunId,
    helpers: helpers.slice(),
    slots: slots.slice(),
  });
}

export function finishLevelReplay(replay: LevelReplay): void {
  replay.complete = replay.frames.length > 0;
}

/** Fresh play state for watching, remapped onto the current yard. Does not touch the saved result. */
export function playbackState(replay: LevelReplay): GameState {
  const state = cloneGame(replay.start);
  state.phase = "play";
  if (replay.laneLeft !== laneLeftX() || replay.laneW !== laneWidth()) {
    remapYard(state, replay.laneLeft, replay.laneW);
  }
  return state;
}

/** Apply one recorded step, then advance the existing game loop. */
export function applyReplayFrame(state: GameState, frame: ReplayFrame, _replay?: LevelReplay): void {
  state.aimX = mapLaneX(frame.aimX);
  state.aimY = frame.aimY;
  if (state.ownedGuns.includes(frame.gunId)) state.gunId = frame.gunId;
  for (const key of frame.slots) toggleLiveSlot(state, key);
  for (const helper of frame.helpers) {
    if (helper === "bomb") useBugBomb(state);
    else if (helper === "kit") usePatchKit(state);
    else usePicnicDecoy(state);
  }
  tick(state, 1 / 60, frame.fire);
}

/** Run every recorded step. Used by the simulation; the page uses the same apply step in its loop. */
export function playReplay(replay: LevelReplay): GameState {
  const state = playbackState(replay);
  for (const frame of replay.frames) {
    if (state.phase !== "play") break;
    applyReplayFrame(state, frame);
  }
  return state;
}

/** Saved progress, Credits, stars and ad counts must ignore a replay's cloned settle. */
export function progressFingerprint(state: GameState): string {
  return JSON.stringify({
    version: state.version,
    phase: state.phase,
    wave: state.wave,
    campaignWave: state.campaignWave,
    credits: state.credits,
    lastGain: state.lastGain,
    stars: state.stars,
    rematchStars: state.rematchStars,
    houseHp: state.houseHp,
    losses: state.losses,
    trophies: state.trophies,
    dailyGoals: state.dailyGoals,
    store: {
      wavesSinceInterstitial: state.store.wavesSinceInterstitial,
      adLevelsByMode: state.store.adLevelsByMode,
      lastInterstitialAt: state.store.lastInterstitialAt,
    },
    waveOutcome: state.waveOutcome,
    paidOut: state.paidOut,
    bugBombs: state.bugBombs,
    patchKits: state.patchKits,
    picnicDecoys: state.picnicDecoys,
  });
}
