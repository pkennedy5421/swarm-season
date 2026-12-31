/** Projectile drawing. Every shape is painted once into an offscreen canvas; per frame is drawImage only,
 *  except the lance beam, which is a few plain strokes.
 */

import { LIGHT, groundShadow } from "./depth";
import type { Shot, ShotLook } from "./game";
import { houseGunAt } from "./layout";
import { pieceScale } from "./yard";

/** Backing pixels per world unit, so sprites stay sharp on dense screens. */
const RES = 3;
/** How far above the lawn shots fly, which sets how far their shadows fall. */
const FLY_HEIGHT = 26;
function lanceMuzzle(tier: number): { x: number; y: number } {
  return houseGunAt(tier);
}

interface Sprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  /** Where the shot's position sits inside the sprite. */
  ax: number;
  ay: number;
}

type Paint = (g: CanvasRenderingContext2D) => void;
type Point = [number, number];

/** `size` enlarges the finished art; the other numbers stay in the coordinates `paint` draws in. */
function sprite(w: number, h: number, ax: number, ay: number, paint: Paint, size = 1): Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * size * RES);
  canvas.height = Math.ceil(h * size * RES);
  const g = canvas.getContext("2d")!;
  g.scale(size * RES, size * RES);
  g.translate(ax, ay);
  g.lineJoin = "round";
  g.lineCap = "round";
  paint(g);
  return { canvas, w: w * size, h: h * size, ax: ax * size, ay: ay * size };
}

function poly(g: CanvasRenderingContext2D, points: Point[]): void {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function shape(g: CanvasRenderingContext2D, points: Point[], fill: string | CanvasGradient, stroke?: string, width = 1): void {
  poly(g, points);
  g.fillStyle = fill;
  g.fill();
  if (!stroke) return;
  g.strokeStyle = stroke;
  g.lineWidth = width;
  g.stroke();
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** Tapered motion streak trailing back from x = `from` to x = `from - length`. */
function streak(g: CanvasRenderingContext2D, from: number, length: number, half: number, rgb: string, alpha: number): void {
  const grad = g.createLinearGradient(from, 0, from - length, 0);
  grad.addColorStop(0, `rgba(${rgb},${alpha})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  shape(g, [[from, -half], [from - length, 0], [from, half]], grad);
}

function vertical(g: CanvasRenderingContext2D, half: number, light: string, mid: string, dark: string): CanvasGradient {
  const grad = g.createLinearGradient(0, -half, 0, half);
  grad.addColorStop(0, light);
  grad.addColorStop(0.45, mid);
  grad.addColorStop(1, dark);
  return grad;
}

// Directional sprites point along +x.

function paintPellet(g: CanvasRenderingContext2D): void {
  streak(g, -3, 26, 3, "255,255,255", 0.95);
  g.beginPath();
  g.moveTo(-4, -2.9);
  g.lineTo(2.5, -2.9);
  g.bezierCurveTo(7.6, -2.9, 7.6, 2.9, 2.5, 2.9);
  g.lineTo(-4, -2.9 + 5.8);
  g.quadraticCurveTo(-5.6, 0, -4, -2.9);
  g.closePath();
  g.fillStyle = vertical(g, 2.9, "#dfe8ef", "#76879a", "#27303c");
  g.fill();
  g.strokeStyle = "#141a22";
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = "rgba(255,255,255,0.9)";
  g.fillRect(-2.5, -1.9, 4.5, 1);
}

function paintNail(g: CanvasRenderingContext2D): void {
  streak(g, -9, 12, 1.4, "230,238,244", 0.6);
  shape(
    g,
    [[-9, -1.25], [7, -1.25], [10.5, 0], [7, 1.25], [-9, 1.25]],
    vertical(g, 1.3, "#ffffff", "#c2cbd4", "#66707c"),
    "#1d232b",
    0.8,
  );
  shape(g, [[-10.6, -3.6], [-9, -3.6], [-9, 3.6], [-10.6, 3.6]], "#cfd6de", "#1d232b", 0.9);
}

function paintDrop(g: CanvasRenderingContext2D, trail: Point[]): void {
  for (const [x, y] of trail) {
    dot(g, x, y, 1.5, "#8fd8fa");
    dot(g, x + 0.4, y - 0.4, 0.55, "#ffffff");
  }
  g.beginPath();
  g.moveTo(-9, 0);
  g.quadraticCurveTo(-3, -1.6, 0, -3.8);
  g.bezierCurveTo(6.2, -4.6, 6.2, 4.6, 0, 3.8);
  g.quadraticCurveTo(-3, 1.6, -9, 0);
  g.closePath();
  g.fillStyle = vertical(g, 4, "#c4f0ff", "#43b4ee", "#156aa8");
  g.fill();
  g.strokeStyle = "#0c4a74";
  g.lineWidth = 0.9;
  g.stroke();
  dot(g, 1.8, -1.6, 1.2, "#ffffff");
}

function paintPotato(g: CanvasRenderingContext2D): void {
  const skin = g.createRadialGradient(-2.5, -3, 1, 0, 0, 10);
  skin.addColorStop(0, "#e6c08a");
  skin.addColorStop(0.55, "#b4834a");
  skin.addColorStop(1, "#6f4722");
  g.beginPath();
  g.moveTo(-8.5, -0.5);
  g.bezierCurveTo(-8, -6, -2, -6.8, 1.5, -5.2);
  g.bezierCurveTo(5.5, -6.6, 9.4, -3, 8.4, 1);
  g.bezierCurveTo(7.6, 6, 1.5, 5.4, -2, 5.6);
  g.bezierCurveTo(-6.5, 6.4, -8.9, 3.6, -8.5, -0.5);
  g.closePath();
  g.fillStyle = skin;
  g.fill();
  g.strokeStyle = "#35200e";
  g.lineWidth = 1.1;
  g.stroke();
  for (const [x, y] of [[-4, -1.5], [2, 2], [4.5, -2.2], [-1, 3]] as Point[]) {
    dot(g, x, y, 1, "#4a2c12");
    dot(g, x - 0.3, y - 0.8, 0.5, "#f0d4a4");
  }
}

function paintBolt(g: CanvasRenderingContext2D, points: Point[]): void {
  const passes: [string, number][] = [
    ["rgba(40,110,255,0.35)", 7],
    ["#1d5fd6", 3.8],
    ["#6fe4ff", 2.4],
    ["#ffffff", 1],
  ];
  for (const [color, width] of passes) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  const [hx, hy] = points[points.length - 1];
  dot(g, hx, hy, 2.2, "#e8fbff");
}

function paintFlame(g: CanvasRenderingContext2D, lick: number): void {
  const layer = (s: number, fill: string) => {
    g.beginPath();
    g.moveTo(-15 * s, lick * s);
    g.quadraticCurveTo(-7 * s, -2 * s, -8 * s, -5.5 * s);
    g.quadraticCurveTo(-3 * s, -3.5 * s, 0, -6 * s);
    g.bezierCurveTo(8.5 * s, -6.5 * s, 8.5 * s, 6.5 * s, 0, 6 * s);
    g.quadraticCurveTo(-3 * s, 3.5 * s, -10 * s, (4.5 - lick * 0.5) * s);
    g.quadraticCurveTo(-7 * s, 1.5 * s, -15 * s, lick * s);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  layer(1, "rgba(206,48,18,0.82)");
  layer(0.72, "rgba(255,122,24,0.95)");
  g.translate(1.5, 0);
  layer(0.38, "#ffd75a");
}

function paintRocket(g: CanvasRenderingContext2D, sparks: Point[]): void {
  streak(g, -8, 17, 3, "255,170,60", 0.95);
  for (const [x, y] of sparks) {
    dot(g, x, y, 1.3, "#ff7ad0");
    dot(g, x, y, 0.6, "#ffffff");
  }
  shape(g, [[-8, -3], [-11, -6], [-4, -3]], "#2b4fb0", "#14265c", 0.8);
  shape(g, [[-8, 3], [-11, 6], [-4, 3]], "#2b4fb0", "#14265c", 0.8);
  shape(g, [[-8, -3.2], [4, -3.2], [4, 3.2], [-8, 3.2]], vertical(g, 3.2, "#ff8a72", "#d8321f", "#7a140c"), "#3c0a06", 0.9);
  g.fillStyle = "#f6f2e6";
  g.fillRect(-4.5, -2.8, 2, 5.6);
  g.fillRect(-0.5, -2.8, 2, 5.6);
  shape(g, [[4, -3.8], [11, 0], [4, 3.8]], vertical(g, 3.8, "#ffffff", "#d6dbe2", "#6c7480"), "#222831", 0.9);
}

function paintArrow(g: CanvasRenderingContext2D): void {
  g.strokeStyle = "#3a2410";
  g.lineWidth = 2.8;
  g.beginPath();
  g.moveTo(-9, 0);
  g.lineTo(5, 0);
  g.stroke();
  g.strokeStyle = "#c89858";
  g.lineWidth = 1.4;
  g.stroke();
  shape(g, [[4, -3.4], [11, 0], [4, 3.4]], "#aeb8c4", "#1d232b", 0.9);
  shape(g, [[-7, 0], [-10, -3.8], [-13, -3.8], [-10, 0], [-13, 3.8], [-10, 3.8]], "#d8483a", "#5a150e", 0.8);
}

function paintPot(g: CanvasRenderingContext2D): void {
  const clay = vertical(g, 7, "#f0a878", "#c0603a", "#6e2c16");
  shape(g, [[-5.5, -3.5], [5.5, -3.5], [6.5, 1], [4, 6.5], [-4, 6.5], [-6.5, 1]], clay, "#3c160a", 1);
  shape(g, [[-6.5, -6], [6.5, -6], [6.5, -3.2], [-6.5, -3.2]], "#d4754a", "#3c160a", 1);
  dot(g, -2.5, 0, 1.2, "rgba(255,224,200,0.8)");
}

function paintStone(g: CanvasRenderingContext2D): void {
  streak(g, -2, 13, 2.4, "232,232,224", 0.6);
  shape(
    g,
    [[-4, -2], [-1, -4.2], [3, -3], [4.4, 0.8], [2, 3.8], [-2.5, 3.6], [-4.4, 1.4]],
    vertical(g, 4.2, "#d8d6cc", "#8b8a82", "#4a4943"),
    "#22211d",
    1,
  );
}

/** Angular salt grains, pre-rotated so the spray needs no per-grain transform. */
const GRAIN_SHAPES: Point[][] = [
  [[-2.8, -1.4], [0.6, -3], [3, -0.6], [1.2, 2.8], [-2, 2]],
  [[-2.4, -2.4], [2.2, -2], [2.6, 2], [-1.8, 2.6]],
  [[0, -3.2], [2.8, 1.6], [-2.6, 1.8]],
  [[-1.2, -2.6], [2.4, -1.2], [1.2, 2.4], [-2.4, 1]],
  [[-1.8, -0.8], [0.4, -2], [1.8, 0.2], [-0.2, 1.8]],
];

function paintGrain(g: CanvasRenderingContext2D, points: Point[]): void {
  shape(g, points, "#fffdf6", "rgba(38,42,48,0.88)", 0.9);
  shape(g, [points[points.length - 1], points[points.length - 2], [0, 0]], "#c9cdd2");
}

function paintGlint(g: CanvasRenderingContext2D): void {
  shape(g, [[0, -5.5], [1, -1], [5.5, 0], [1, 1], [0, 5.5], [-1, 1], [-5.5, 0], [-1, -1]], "#ffffff");
}

function buildSprites() {
  return {
    pellet: sprite(40, 10, 31, 5, paintPellet, 1.15),
    nail: sprite(34, 10, 22, 5, paintNail, 1.35),
    drops: [
      sprite(24, 14, 16, 7, (g) => paintDrop(g, [[-12, -1.5]]), 1.15),
      sprite(24, 14, 16, 7, (g) => paintDrop(g, [[-13, 2.5]]), 1.15),
      sprite(24, 14, 16, 7, (g) => paintDrop(g, []), 1.15),
    ],
    potato: sprite(20, 16, 10, 8, paintPotato, 1.15),
    bolts: [
      sprite(30, 18, 19, 9, (g) => paintBolt(g, [[-15, 1], [-9, -5], [-4, 3], [2, -3], [7, 0]]), 1.15),
      sprite(30, 18, 19, 9, (g) => paintBolt(g, [[-15, -2], [-10, 4], [-3, -4], [1, 4], [7, 0]]), 1.15),
      sprite(30, 18, 19, 9, (g) => paintBolt(g, [[-15, 3], [-8, -2], [-5, 5], [1, -5], [7, 0]]), 1.15),
    ],
    flames: [-2.5, 0, 2.5].map((lick) => sprite(26, 16, 17, 8, (g) => paintFlame(g, lick))),
    rockets: [
      sprite(42, 16, 29, 8, (g) => paintRocket(g, [[-19, -3], [-25, 2], [-15, 4]]), 1.15),
      sprite(42, 16, 29, 8, (g) => paintRocket(g, [[-21, 3], [-27, -2], [-16, -4]]), 1.15),
      sprite(42, 16, 29, 8, (g) => paintRocket(g, [[-18, 1], [-23, -5], [-26, 4]]), 1.15),
    ],
    arrow: sprite(28, 12, 15, 6, paintArrow),
    pot: sprite(16, 16, 8, 8, paintPot),
    stone: sprite(22, 10, 16, 5, paintStone),
    grains: GRAIN_SHAPES.map((points) => sprite(8, 8, 4, 4, (g) => paintGrain(g, points), 1.25)),
    glint: sprite(12, 12, 6, 6, paintGlint),
  };
}

let sprites: ReturnType<typeof buildSprites> | null = null;

/** Stable per-shot variation; the sim's shots carry no id. */
const seeds = new WeakMap<Shot, number>();
let nextSeed = 0;

function seedOf(shot: Shot): number {
  let seed = seeds.get(shot);
  if (seed === undefined) {
    seed = nextSeed++;
    seeds.set(shot, seed);
  }
  return seed;
}

function noise(n: number): number {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Seconds since firing, from the starting lifetime each look is spawned with. */
function ageOf(shot: Shot): number {
  const start = shot.maxLife ?? (shot.seek ? 1.6 : shot.from === "gun" || shot.splash > 0 ? 1.2 : 1);
  return Math.max(0, start - shot.life);
}

function stamp(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, angle = 0, scale = 1): void {
  const grow = scale * pieceScale();
  if (!angle && grow === 1) {
    ctx.drawImage(s.canvas, x - s.ax, y - s.ay, s.w, s.h);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(s.canvas, -s.ax * grow, -s.ay * grow, s.w * grow, s.h * grow);
  ctx.restore();
}

/** A handful of crystals that drift apart as they fly, plus a flickering glint. */
function drawSalt(ctx: CanvasRenderingContext2D, shot: Shot, grains: Sprite[], glint: Sprite): void {
  const seed = seedOf(shot);
  const age = ageOf(shot);
  const speed = Math.hypot(shot.vx, shot.vy) || 1;
  const fx = shot.vx / speed;
  const fy = shot.vy / speed;
  const spread = 4 + Math.min(age, 0.45) * 16;
  let glintX = shot.x;
  let glintY = shot.y;
  const lit = Math.floor(age * 14 + seed) % 6;
  for (let i = 0; i < 6; i++) {
    const n = seed * 7 + i;
    const along = i === 0 ? 2 : (noise(n + 0.3) - 0.65) * spread * 2.2;
    const across = i === 0 ? 0 : (noise(n + 0.7) - 0.5) * spread * 1.6;
    const x = shot.x + fx * along - fy * across;
    const y = shot.y + fy * along + fx * across;
    stamp(ctx, grains[(seed + i) % grains.length], x, y);
    if (i === lit) {
      glintX = x - 1;
      glintY = y - 1;
    }
  }
  const twinkle = Math.sin(age * 34 + seed * 2.1);
  if (twinkle > 0.1) {
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * twinkle;
    stamp(ctx, glint, glintX, glintY);
    ctx.globalAlpha = prev;
  }
}

/** Seconds the beam stays up after a visual shot expires; shots live shorter than the gap between them. */
const LANCE_HOLD = 0.06;
let beam: { x: number; y: number; time: number } | null = null;

/** The lance's visual shot is a fast mover whose velocity encodes its target; draw it as a beam. */
function drawLance(ctx: CanvasRenderingContext2D, x: number, y: number, glint: Sprite, alpha: number, tier: number): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  const muzzle = lanceMuzzle(tier);
  ctx.moveTo(muzzle.x, muzzle.y);
  ctx.lineTo(x, y);
  ctx.strokeStyle = "rgba(60,235,190,0.3)";
  ctx.lineWidth = 11 * pieceScale();
  ctx.stroke();
  ctx.strokeStyle = "#5cf0c8";
  ctx.lineWidth = 4.5 * pieceScale();
  ctx.stroke();
  ctx.strokeStyle = "#f2fffb";
  ctx.lineWidth = 1.8 * pieceScale();
  ctx.stroke();
  stamp(ctx, glint, x, y, 0, 2.2);
  ctx.restore();
}

const SHADOWS: Partial<Record<ShotLook, { rx: number; ry: number; alpha: number }>> = {
  pellet: { rx: 6, ry: 3, alpha: 0.45 },
  salt: { rx: 9, ry: 5, alpha: 0.28 },
  hail: { rx: 9, ry: 5, alpha: 0.3 },
  drone: { rx: 6, ry: 3, alpha: 0.35 },
  nailGun: { rx: 10, ry: 3, alpha: 0.42 },
  nailPost: { rx: 8, ry: 2.5, alpha: 0.4 },
  soaker: { rx: 6, ry: 3, alpha: 0.32 },
  spud: { rx: 10, ry: 5.5, alpha: 0.5 },
  firework: { rx: 10, ry: 4, alpha: 0.4 },
  tower: { rx: 10, ry: 3, alpha: 0.42 },
  lobPot: { rx: 9, ry: 5, alpha: 0.48 },
  roof: { rx: 6, ry: 3.5, alpha: 0.44 },
};

/** `time` is the sim clock, so a paused yard keeps its beam and a new wave drops it. */
export function drawShots(ctx: CanvasRenderingContext2D, shots: Shot[], time: number, houseTier = 1): void {
  const held = beam && time >= beam.time && time - beam.time < LANCE_HOLD ? beam : null;
  if (!shots.length && !held) return;
  const art = (sprites ??= buildSprites());
  for (const shot of shots) {
    const shadow = SHADOWS[shot.look ?? "pellet"];
    if (shadow) {
      groundShadow(ctx, shot.x + FLY_HEIGHT * LIGHT.kx, shot.y + FLY_HEIGHT * LIGHT.ky, shadow.rx, shadow.ry, shadow.alpha);
    }
  }
  for (const shot of shots) {
    const look = shot.look ?? "pellet";
    if (look === "salt" || look === "hail") {
      drawSalt(ctx, shot, art.grains, art.glint);
      continue;
    }
    if (look === "lance") {
      const muzzle = lanceMuzzle(houseTier);
      beam = { x: muzzle.x + shot.vx / 8, y: muzzle.y + shot.vy / 8, time };
      drawLance(ctx, beam.x, beam.y, art.glint, 0.55 + 0.45 * Math.min(1, shot.life / 0.08), houseTier);
      continue;
    }
    const { x, y } = shot;
    const heading = Math.atan2(shot.vy, shot.vx);
    const age = ageOf(shot);
    const flicker = Math.floor(age * 20 + seedOf(shot)) % 3;
    switch (look) {
      case "pellet":
        stamp(ctx, art.pellet, x, y, heading);
        break;
      case "nailGun":
        stamp(ctx, art.nail, x, y, heading);
        break;
      case "nailPost":
        stamp(ctx, art.nail, x, y, heading, 0.8);
        break;
      case "soaker":
        stamp(ctx, art.drops[seedOf(shot) % 3], x, y, heading);
        break;
      case "spud":
        stamp(ctx, art.potato, x, y, age * 9 + seedOf(shot));
        break;
      case "zap":
      case "drone":
        stamp(ctx, art.bolts[flicker], x, y, heading);
        break;
      case "torch":
        stamp(ctx, art.flames[flicker], x, y, heading, 0.75 + Math.min(0.65, age * 1.6));
        break;
      case "firework":
        stamp(ctx, art.rockets[flicker], x, y, heading);
        break;
      case "tower":
        stamp(ctx, art.arrow, x, y, heading);
        break;
      case "lobPot":
        stamp(ctx, art.pot, x, y, age * 8);
        break;
      case "roof":
        stamp(ctx, art.stone, x, y, heading);
        break;
    }
  }
  if (held && !shots.some((shot) => shot.look === "lance")) drawLance(ctx, held.x, held.y, art.glint, 0.6, houseTier);
}
