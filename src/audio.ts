/**
 * Sound effects and a quiet music loop, synthesized with Web Audio so the game ships no audio files.
 * Browsers only start audio after a tap or key press, so nothing plays until `unlockAudio` runs from one.
 */

export type Sfx = "shot" | "kill" | "hurt" | "bomb" | "win" | "lose" | "buy";

export interface AudioPrefs {
  sfx: boolean;
  sfxVolume: number;
  music: boolean;
  musicVolume: number;
}

/** Shortest gap between two plays of one effect, so rapid fire stays a patter instead of a buzz. */
const SPACING: Record<Sfx, number> = { shot: 0.08, kill: 0.05, hurt: 0.4, bomb: 0.3, win: 1, lose: 1, buy: 0.08 };
const SFX_LEVEL = 0.5;
const MUSIC_LEVEL = 0.22;

let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
let noise: AudioBuffer | null = null;
let prefs: AudioPrefs = { sfx: false, sfxVolume: 0, music: false, musicVolume: 0 };
let hidden = false;
const lastPlayed: Partial<Record<Sfx, number>> = {};

export function audioSupported(): boolean {
  return typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window);
}

/** Call from a user gesture. Creates or resumes the audio context. */
export function unlockAudio(): void {
  if (!audioSupported()) return;
  if (!ctx) {
    // Safari: "ambient" mixes with other apps' audio and follows the ring/silent switch.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "ambient";
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus.connect(ctx.destination);
    musicBus.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    applyLevels();
  }
  if (ctx.state === "suspended" && !hidden) void ctx.resume();
  syncMusic();
}

export function configureAudio(next: AudioPrefs): void {
  prefs = { ...next };
  applyLevels();
  syncMusic();
}

/** Pauses everything while the page is in the background. */
export function setAudioHidden(isHidden: boolean): void {
  hidden = isHidden;
  if (!ctx) return;
  if (hidden) void ctx.suspend();
  else void ctx.resume();
  syncMusic();
}

export function playSfx(kind: Sfx): void {
  if (!ctx || !sfxBus || !prefs.sfx || prefs.sfxVolume <= 0 || hidden || ctx.state !== "running") return;
  const now = ctx.currentTime;
  if (now - (lastPlayed[kind] ?? -10) < SPACING[kind]) return;
  lastPlayed[kind] = now;
  switch (kind) {
    case "shot":
      burst(now, 0.045, 0.12, "highpass", 2400);
      break;
    case "kill":
      tone(now, "triangle", 620, 980, 0.07, 0.22);
      break;
    case "hurt":
      tone(now, "sine", 150, 60, 0.18, 0.5);
      burst(now, 0.08, 0.18, "lowpass", 500);
      break;
    case "bomb":
      burst(now, 1.1, 0.8, "lowpass", 900);
      tone(now, "sine", 90, 35, 0.7, 0.7);
      break;
    case "win":
      [523, 659, 784, 1047].forEach((freq, i) => tone(now + i * 0.11, "triangle", freq, freq, 0.22, 0.28));
      break;
    case "lose":
      [392, 330, 262].forEach((freq, i) => tone(now + i * 0.2, "triangle", freq, freq * 0.97, 0.3, 0.3));
      break;
    case "buy":
      tone(now, "triangle", 880, 880, 0.06, 0.2);
      tone(now + 0.07, "triangle", 1320, 1320, 0.1, 0.2);
      break;
  }
}

function applyLevels(): void {
  if (!ctx || !sfxBus || !musicBus) return;
  const at = ctx.currentTime;
  sfxBus.gain.setTargetAtTime(prefs.sfx ? prefs.sfxVolume * SFX_LEVEL : 0, at, 0.02);
  musicBus.gain.setTargetAtTime(prefs.music ? prefs.musicVolume * MUSIC_LEVEL : 0, at, 0.1);
}

function tone(at: number, type: OscillatorType, from: number, to: number, length: number, level: number): void {
  if (!ctx || !sfxBus) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(sfxBus);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

function burst(at: number, length: number, level: number, filterType: BiquadFilterType, cutoff: number): void {
  if (!ctx || !sfxBus || !noise) return;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(filter).connect(gain).connect(sfxBus);
  src.start(at, Math.random() * 0.5);
  src.stop(at + length + 0.02);
}

// Music: a slow pentatonic garden tune over two soft chords, scheduled a little ahead of time.
const BEAT = 60 / 84;
const CHORDS = [
  [196, 247, 294],
  [175, 220, 262],
  [165, 196, 247],
  [175, 220, 262],
];
const MELODY = [392, 0, 440, 494, 0, 587, 494, 0, 440, 392, 0, 330, 392, 0, 0, 0];
let musicTimer = 0;
let nextBeat = 0;
let beatIndex = 0;

function syncMusic(): void {
  const want = Boolean(ctx) && prefs.music && prefs.musicVolume > 0 && !hidden;
  if (want && !musicTimer && ctx) {
    nextBeat = ctx.currentTime + 0.1;
    musicTimer = window.setInterval(scheduleMusic, 120);
    scheduleMusic();
  } else if (!want && musicTimer) {
    window.clearInterval(musicTimer);
    musicTimer = 0;
  }
}

function scheduleMusic(): void {
  if (!ctx || !musicBus || ctx.state !== "running") return;
  while (nextBeat < ctx.currentTime + 0.4) {
    const step = beatIndex % 16;
    if (step % 4 === 0) {
      const chord = CHORDS[Math.floor(beatIndex / 4) % CHORDS.length];
      for (const freq of chord) musicNote(nextBeat, freq, BEAT * 3.8, 0.12, "sine");
    }
    const note = MELODY[step];
    if (note) musicNote(nextBeat, note, BEAT * 0.9, 0.16, "triangle");
    nextBeat += BEAT;
    beatIndex += 1;
  }
}

function musicNote(at: number, freq: number, length: number, level: number, type: OscillatorType): void {
  if (!ctx || !musicBus) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.06);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(musicBus);
  osc.start(at);
  osc.stop(at + length + 0.05);
}
