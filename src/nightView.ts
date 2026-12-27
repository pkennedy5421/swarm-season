/** Night attacks on the canvas: the dark over the yard with its lit patches, and the banner that opens the wave. */

import type { GameState } from "./game";
import { NIGHT, floodBeams, lampPools, nightAttack, revealLine } from "./night";
import { H } from "./data";
import { laneCenterX, laneScale } from "./yard";
import "./night.css";

type G = CanvasRenderingContext2D;

/** The banner's whole run, from the start of the wave. */
const BANNER_LIFE = 4.5;
/** Darkness left under the lit patches, and where nothing is lit. */
const DARK = "rgba(6,10,28,0.9)";
/** Top of the dark: the chapter banner stays readable. */
const DARK_TOP = 38;

let layer: HTMLCanvasElement | null = null;

function nightLayer(w: number, h: number): G {
  if (!layer) layer = document.createElement("canvas");
  if (layer.width !== w || layer.height !== h) {
    layer.width = w;
    layer.height = h;
  }
  const g = layer.getContext("2d")!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  return g;
}

/** Shape of a Flood Light's beam: from the lamp out to its whole lit area. */
function beamPath(g: G, beam: ReturnType<typeof floodBeams>[number], fenceTop: number): void {
  const [left, top, right] = beam.area;
  g.beginPath();
  g.moveTo(beam.x, beam.y);
  if (beam.side < 0) {
    g.lineTo(left, fenceTop + 40);
    g.lineTo(left, top);
    g.lineTo(right, top);
    g.lineTo(right, fenceTop);
  } else {
    g.lineTo(left, fenceTop);
    g.lineTo(left, top);
    g.lineTo(right, top);
    g.lineTo(right, fenceTop + 40);
  }
  g.closePath();
}

/**
 * Darkens the yard on a night attack, cut away past the front fence, under each Flood Light's beam and around
 * each Yard Lamp. Hidden bugs are simply not drawn, so this only sets the mood and shows where light reaches.
 */
export function drawNight(ctx: G, state: GameState, viewW: number): void {
  if (!nightAttack(state) || state.phase !== "play") return;
  const pixels = ctx.getTransform();
  const sx = Math.abs(pixels.a) || 1;
  const sy = Math.abs(pixels.d) || 1;
  const g = nightLayer(Math.max(1, Math.round(viewW * sx)), Math.max(1, Math.round(H * sy)));
  g.setTransform(sx, 0, 0, sy, 0, 0);
  g.fillStyle = DARK;
  g.fillRect(0, DARK_TOP, viewW, H - DARK_TOP);

  g.globalCompositeOperation = "destination-out";
  const reveal = revealLine(state);
  const front = g.createLinearGradient(0, reveal - 46, 0, reveal + 8);
  front.addColorStop(0, "rgba(0,0,0,0)");
  front.addColorStop(1, "rgba(0,0,0,0.8)");
  g.fillStyle = front;
  g.fillRect(0, reveal - 46, viewW, H - reveal + 46);

  const beams = floodBeams(state);
  for (const beam of beams) {
    const fade = g.createLinearGradient(0, beam.area[1] - 34, 0, reveal);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    fade.addColorStop(0.18, "rgba(0,0,0,0.4)");
    fade.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = fade;
    beamPath(g, { ...beam, area: [beam.area[0], beam.area[1] - 34, beam.area[2], beam.area[3]] }, reveal);
    g.fill();
  }
  for (const pool of lampPools(state)) {
    const rx = pool.r * laneScale();
    const glow = g.createRadialGradient(pool.x, pool.y, 4, pool.x, pool.y, pool.r);
    glow.addColorStop(0, "rgba(0,0,0,0.85)");
    glow.addColorStop(0.75, "rgba(0,0,0,0.6)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow;
    g.save();
    g.translate(pool.x, pool.y);
    g.scale(rx / pool.r, 1);
    g.translate(-pool.x, -pool.y);
    g.beginPath();
    g.arc(pool.x, pool.y, pool.r, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  ctx.save();
  ctx.drawImage(layer!, 0, 0, viewW, H);
  // A warm haze down each beam, so the light reads as coming from the house.
  ctx.globalCompositeOperation = "lighter";
  for (const beam of beams) {
    const haze = ctx.createLinearGradient(0, beam.y, 0, beam.area[1]);
    haze.addColorStop(0, "rgba(255,236,170,0.12)");
    haze.addColorStop(1, "rgba(255,236,170,0.03)");
    ctx.fillStyle = haze;
    beamPath(ctx, beam, reveal);
    ctx.fill();
  }
  ctx.restore();
}

/** 0-1 strength of the NIGHT ATTACK banner, which opens a night wave. */
export function nightCue(state: GameState): number {
  if (state.phase !== "play" || !nightAttack(state)) return 0;
  const t = state.time;
  if (t > BANNER_LIFE) return 0;
  return Math.max(0, Math.min(1, t / 0.3, (BANNER_LIFE - t) / 0.6));
}

export function drawNightBanner(ctx: G, state: GameState, strength: number): void {
  const cx = laneCenterX();
  const lit = floodBeams(state).length;
  ctx.save();
  ctx.globalAlpha = strength * 0.92;
  ctx.fillStyle = "#121a38";
  ctx.fillRect(cx - 160, 206, 320, 76);
  ctx.strokeStyle = "#c9d6ff";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cx - 158.5, 207.5, 317, 73);
  ctx.globalAlpha = strength;
  // A crescent moon beside the title.
  ctx.fillStyle = "#f4ecc4";
  ctx.beginPath();
  ctx.arc(cx - 122, 236, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#121a38";
  ctx.beginPath();
  ctx.arc(cx - 116, 231, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f2f4ff";
  ctx.font = "800 28px Georgia, 'Times New Roman', serif";
  ctx.fillText("NIGHT ATTACK", cx + 12, 244);
  ctx.font = "600 13px Georgia, 'Times New Roman', serif";
  ctx.fillStyle = "#c9d6ff";
  const tip = lit >= 2 ? "Flood Lights on: most of the lawn is lit" : lit === 1 ? "One Flood Light: half the lawn is lit" : "Bugs hide in the dark until the fence";
  ctx.fillText(tip, cx, 268);
  ctx.restore();
}

/** The line the result screen and the Shed show before a night attack. */
export function nightNote(state: GameState, wave: number): string {
  if (!nightAttack(state, wave)) return "";
  const lights = floodBeams(state).length ? "" : state.houseTier >= 2 ? " A Flood Light on the house lights the lawn." : " Build the Cabin to mount a Flood Light.";
  return `Next is a night attack: bugs stay hidden until they reach your front fence. Holding it pays ${Math.round(NIGHT.clearBonus * 100)}% more.${lights}`;
}
