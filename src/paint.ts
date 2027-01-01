/** Procedural hand-painted look helpers: cached textures + brushy draw paths.
 *  Prefers PNG sprites from ./sprites when loaded; otherwise draws procedurally.
 */

import { BUGS, H, W, type BugKind } from "./data";
import { armorize, drawOutlinedArmor, outlinedArmor, type OutlinedArmor } from "./armor";
import { bugHeading, bugMotionClock, groundShadow, walkGait } from "./depth";
import { drawSpriteBug, drawSpriteHouse, spritesReady } from "./sprites";
import { HOUSE_GROUND, armedHouseTop, houseMaxWidth, roofStripBottom } from "./layout";
import { isWideYard, laneCenterX, pieceScale } from "./yard";

export interface PaintKit {
  grass: HTMLCanvasElement;
  grassCreek: HTMLCanvasElement;
  grassOrchard: HTMLCanvasElement;
  grassRoad: HTMLCanvasElement;
  grassCrater: HTMLCanvasElement;
  wood: HTMLCanvasElement;
  parchment: HTMLCanvasElement;
}

let kit: PaintKit | null = null;

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function paintGrass(w: number, h: number, palette: [string, string, string, string], seed: number): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const g = c.getContext("2d")!;
  const rand = mulberry32(seed);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(0.45, palette[1]);
  grad.addColorStop(1, palette[2]);
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);

  // Soft brush dabs for turf variation
  for (let i = 0; i < 720; i++) {
    const x = rand() * w;
    const y = 40 + rand() * (h - 40);
    const rw = 8 + rand() * 34;
    const rh = 3 + rand() * 12;
    g.fillStyle = rand() > 0.5 ? palette[1] : palette[3];
    g.globalAlpha = 0.1 + rand() * 0.18;
    g.beginPath();
    g.ellipse(x, y, rw, rh, rand() * 0.6 - 0.3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Dense blade strokes — readable brush texture at phone size
  for (let i = 0; i < 2200; i++) {
    const x = rand() * w;
    const y = 36 + rand() * (h - 50);
    g.strokeStyle = rand() > 0.55 ? "#2f4a2088" : "#9ab86877";
    g.lineWidth = 0.8 + rand() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + rand() * 5 - 2.5, y - 5 - rand() * 7, x + rand() * 4 - 2, y - 10 - rand() * 10);
    g.stroke();
  }

  // Dirt patches + pebbles + tiny flowers
  for (let i = 0; i < 28; i++) {
    const x = 20 + rand() * (w - 40);
    const y = 80 + rand() * (h - 160);
    g.fillStyle = "#b9a57a44";
    g.beginPath();
    g.ellipse(x, y, 18 + rand() * 22, 8 + rand() * 10, rand() * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 55; i++) {
    const x = rand() * w;
    const y = 50 + rand() * (h - 80);
    g.fillStyle = rand() > 0.5 ? "#8a8070aa" : "#6a6558aa";
    g.beginPath();
    g.ellipse(x, y, 2 + rand() * 3, 1.4 + rand() * 2, rand(), 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 40; i++) {
    const x = rand() * w;
    const y = 60 + rand() * (h - 120);
    g.fillStyle = rand() > 0.5 ? "#e8d060" : "#f4f0e0";
    g.beginPath();
    g.arc(x, y, 1.2 + rand(), 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function paintWood(size = 128): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const g = c.getContext("2d")!;
  const rand = mulberry32(91);
  const base = g.createLinearGradient(0, 0, size, size);
  base.addColorStop(0, "#a9784c");
  base.addColorStop(0.5, "#8a5a38");
  base.addColorStop(1, "#6d3d2c");
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const y = rand() * size;
    g.strokeStyle = `rgba(40,24,12,${0.08 + rand() * 0.18})`;
    g.lineWidth = 1 + rand() * 2.5;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(size * 0.3, y + rand() * 8 - 4, size * 0.7, y + rand() * 8 - 4, size, y + rand() * 6 - 3);
    g.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const x = rand() * size;
    const y = rand() * size;
    g.fillStyle = "#5a382888";
    g.beginPath();
    g.ellipse(x, y, 4 + rand() * 6, 2 + rand() * 3, rand(), 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

function paintParchment(size = 128): HTMLCanvasElement {
  const c = makeCanvas(size, size);
  const g = c.getContext("2d")!;
  const rand = mulberry32(44);
  g.fillStyle = "#e8dcc0";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 180; i++) {
    g.fillStyle = `rgba(120,90,50,${0.03 + rand() * 0.06})`;
    g.beginPath();
    g.ellipse(rand() * size, rand() * size, 8 + rand() * 20, 4 + rand() * 12, rand(), 0, Math.PI * 2);
    g.fill();
  }
  return c;
}

export function getPaintKit(): PaintKit {
  if (kit) return kit;
  kit = {
    grass: paintGrass(W, H, ["#7d9550", "#6a8644", "#547038", "#8aa658"], 11),
    grassCreek: paintGrass(W, H, ["#6e8a48", "#5a7840", "#4a6034", "#7a9450"], 22),
    grassOrchard: paintGrass(W, H, ["#6e8a48", "#8a9a4a", "#5a7038", "#9aaa58"], 33),
    grassRoad: paintGrass(W, H, ["#6a7050", "#7a8458", "#4a5038", "#8a8860"], 44),
    grassCrater: paintGrass(W, H, ["#3a4840", "#4a5848", "#3a4030", "#5a6850"], 55),
    wood: paintWood(),
    parchment: paintParchment(),
  };
  return kit;
}

export function yardTextureForWave(wave: number): HTMLCanvasElement {
  const p = getPaintKit();
  if (wave > 40) return p.grassCrater;
  if (wave > 30) return p.grassRoad;
  if (wave > 20) return p.grassOrchard;
  if (wave > 10) return p.grassCreek;
  return p.grass;
}

export function softShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.48): void {
  groundShadow(ctx, x + 1, y + ry * 0.65, rx * 1.3, ry * 0.7, alpha * 1.25);
}

export function paintedBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  accent: string,
  opts: { rotation?: number; gloss?: boolean } = {},
): void {
  ctx.save();
  ctx.translate(x, y);
  if (opts.rotation) ctx.rotate(opts.rotation);

  const body = ctx.createRadialGradient(-rx * 0.35, -ry * 0.45, 1, 0, 0, Math.max(rx, ry) * 1.2);
  body.addColorStop(0, tint(color, 1.25));
  body.addColorStop(0.45, color);
  body.addColorStop(1, accent);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark inked outline for phone readability
  ctx.strokeStyle = "#1a120cee";
  ctx.lineWidth = Math.max(1.8, Math.min(rx, ry) * 0.16);
  ctx.stroke();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = Math.max(1, Math.min(rx, ry) * 0.08);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (opts.gloss !== false) {
    ctx.fillStyle = "rgba(255,245,220,0.22)";
    ctx.beginPath();
    ctx.ellipse(-rx * 0.28, -ry * 0.38, rx * 0.42, ry * 0.28, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function tint(hex: string, amount: number): string {
  const n = hex.replace("#", "");
  if (n.length !== 6) return hex;
  const r = Math.min(255, Math.round(parseInt(n.slice(0, 2), 16) * amount));
  const g = Math.min(255, Math.round(parseInt(n.slice(2, 4), 16) * amount));
  const b = Math.min(255, Math.round(parseInt(n.slice(4, 6), 16) * amount));
  return `rgb(${r},${g},${b})`;
}

export function cyanCrack(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number): void {
  const rand = mulberry32(seed | 1);
  ctx.save();
  ctx.strokeStyle = "#6fe0d6aa";
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  let px = x - r * 0.35;
  let py = y - r * 0.1;
  ctx.moveTo(px, py);
  for (let i = 0; i < 3; i++) {
    px += r * (0.2 + rand() * 0.18);
    py += (rand() - 0.45) * r * 0.35;
    ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.restore();
}

export function meanFace(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  // Heavy brow ridge
  ctx.fillStyle = "#120c08";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.32, y - r * 0.2, r * 0.26, r * 0.12, -0.35, 0, Math.PI * 2);
  ctx.ellipse(x + r * 0.32, y - r * 0.2, r * 0.26, r * 0.12, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Narrowed amber eyes — oversized slightly for phone read
  ctx.fillStyle = "#0c0806";
  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.08, r * 0.2, r * 0.12, -0.35, 0, Math.PI * 2);
  ctx.ellipse(x + r * 0.3, y - r * 0.08, r * 0.2, r * 0.12, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f0b830";
  ctx.beginPath();
  ctx.arc(x - r * 0.28, y - r * 0.07, Math.max(1.6, r * 0.07), 0, Math.PI * 2);
  ctx.arc(x + r * 0.32, y - r * 0.07, Math.max(1.6, r * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1a100c";
  ctx.beginPath();
  ctx.arc(x - r * 0.27, y - r * 0.06, Math.max(0.7, r * 0.03), 0, Math.PI * 2);
  ctx.arc(x + r * 0.33, y - r * 0.06, Math.max(0.7, r * 0.03), 0, Math.PI * 2);
  ctx.fill();

  // Open jaw / mandibles — mean, not cute
  ctx.strokeStyle = "#120c08";
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.28, y + r * 0.18);
  ctx.lineTo(x - r * 0.1, y + r * 0.48);
  ctx.lineTo(x, y + r * 0.3);
  ctx.lineTo(x + r * 0.1, y + r * 0.48);
  ctx.lineTo(x + r * 0.28, y + r * 0.18);
  ctx.stroke();
}

function drawLegs(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  accent: string,
  pairs = 3,
  left = 0,
  right = 0,
): void {
  ctx.lineCap = "round";
  for (let i = 0; i < pairs; i++) {
    const oy = y - r * 0.25 + i * (r * 0.35);
    for (const side of [-1, 1]) {
      const swing = side < 0 ? left : right;
      const step = swing * r * 0.28;
      ctx.strokeStyle = "#1a120c";
      ctx.lineWidth = Math.max(2.4, r * 0.18);
      ctx.beginPath();
      ctx.moveTo(x + side * r * 0.45, oy);
      ctx.quadraticCurveTo(x + side * r * 1.35, oy + r * 0.18 + step * 0.4, x + side * r * 1.55, oy + r * 0.55 + step);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(1.5, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(x + side * r * 0.45, oy);
      ctx.quadraticCurveTo(x + side * r * 1.35, oy + r * 0.18 + step * 0.4, x + side * r * 1.55, oy + r * 0.55 + step);
      ctx.stroke();
    }
  }
}

function familyOf(kind: BugKind): "round" | "ant" | "shell" | "flyer" | "long" | "spider" | "boss" {
  const def = BUGS[kind];
  if (def.boss || kind === "jumbo" || kind === "twins" || kind === "boots" || kind === "hive" || kind === "prism") return "boss";
  if (def.flying) return "flyer";
  if (kind === "pack" || kind === "spiderling" || kind === "netter" || kind === "pouncer" || kind === "granny") return "spider";
  if (def.shell || kind === "pill" || kind === "crystal" || kind === "rhino" || kind === "shield") return "shell";
  if (kind === "dart" || kind === "hauler" || kind === "glowDart" || kind === "termite" || kind === "nurse" || kind === "queen") return "ant";
  if (kind === "jumper" || kind === "rammer" || kind === "glowRammer" || kind === "worm" || kind === "tunneler") return "long";
  return "round";
}

const tagSpots: { x: number; y: number; w: number; h: number }[] = [];

/** One tag per huddle, so they never print over each other. Resets after each frame. */
function claimTagSpot(x: number, y: number, w: number, h: number): boolean {
  if (tagSpots.some((spot) => Math.abs(spot.x - x) < (spot.w + w) / 2 + 2 && Math.abs(spot.y - y) < (spot.h + h) / 2 + 2)) return false;
  if (!tagSpots.length) queueMicrotask(() => (tagSpots.length = 0));
  tagSpots.push({ x, y, w, h });
  return true;
}

const displayedCanvas = new WeakMap<HTMLCanvasElement, DOMRect>();

/** Size of one drawing unit in CSS pixels, accounting for canvas scaling and rotation. */
function tagScale(ctx: CanvasRenderingContext2D): { x: number; y: number } {
  const t = ctx.getTransform();
  let rect: DOMRect | null = null;
  let sx = 1;
  let sy = 1;
  const canvas = ctx.canvas;
  if (canvas instanceof HTMLCanvasElement) {
    rect = displayedCanvas.get(canvas) ?? null;
    if (!rect) {
      rect = canvas.getBoundingClientRect();
      displayedCanvas.set(canvas, rect);
      queueMicrotask(() => displayedCanvas.delete(canvas));
    }
    if (rect.width > 0 && rect.height > 0 && canvas.width > 0 && canvas.height > 0) {
      sx = rect.width / canvas.width;
      sy = rect.height / canvas.height;
    }
  }
  return {
    x: Math.hypot(t.a * sx, t.b * sy) || 1,
    y: Math.hypot(t.c * sx, t.d * sy) || 1,
  };
}

/** Tag and health bar that say the yard can't hurt this one. Drawn only while Ironbacks are gun-only. */
function drawIronTag(
  ctx: CanvasRenderingContext2D,
  bug: { kind: BugKind; x: number; y: number; hp: number; maxHp: number },
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): void {
  const r = BUGS[bug.kind].radius * pieceScale();
  ctx.save();
  const scale = tagScale(ctx);
  const unit = 1 / Math.min(scale.x, scale.y);
  const fontSize = Math.max(9, 12 * unit);
  ctx.font = `700 ${fontSize}px 'Trebuchet MS', sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText("GUN ONLY").width + 8 * unit;
  const height = fontSize + 4 * unit;
  const top = bug.y - r - 9 - height;
  let x = bug.x;

  // Keep the larger label inside the visible canvas when a bug is near an edge.
  const t = ctx.getTransform();
  if (t.b === 0 && t.c === 0 && t.a > 0) {
    const left = -t.e / t.a;
    const right = (ctx.canvas.width - t.e) / t.a;
    if (right - left >= width) x = Math.max(left + width / 2, Math.min(right - width / 2, x));
  }

  const y = top + height / 2;
  if (claimTagSpot(x, y, width, height)) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#1c232c";
    ctx.beginPath();
    ctx.roundRect(x - width / 2, top, width, height, 3 * unit);
    ctx.fill();
    ctx.fillStyle = "#e6edf4";
    ctx.fillText("GUN ONLY", x, y);
  }
  ctx.restore();
  barFn(bug.x - r, bug.y - r - 8, r * 2, bug.hp / bug.maxHp, "#c8d4e0");
}

export function drawPaintedBug(
  ctx: CanvasRenderingContext2D,
  bug: {
    kind: BugKind;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    curled?: boolean;
    faded?: boolean;
    pebble?: number;
    crystalHp?: number;
    shielded?: boolean;
    dug?: boolean;
    buryTimer?: number;
    burnSlow?: boolean;
    lanternStage?: number;
    wingHp?: number;
    ironback?: boolean;
    /** True on the first campaign round Ironbacks appear, when the yard still can't hurt them. */
    gunOnly?: boolean;
  },
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): void {
  if (!bug.ironback) {
    drawBugBody(ctx, bug, barFn);
    return;
  }
  if (spritesReady() && drawSpriteBug(ctx, bug, () => {})) {
    drawIronMark(ctx, bug, barFn);
    return;
  }
  drawArmoredFallback(ctx, bug);
  drawIronMark(ctx, bug, barFn);
}

function drawIronMark(
  ctx: CanvasRenderingContext2D,
  bug: Parameters<typeof drawPaintedBug>[1],
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): void {
  if (bug.gunOnly) {
    drawIronTag(ctx, bug, barFn);
    return;
  }
  const r = BUGS[bug.kind].radius * pieceScale();
  barFn(bug.x - r, bug.y - r - 8, r * 2, bug.hp / bug.maxHp, "#c8d4e0");
}

/** Resting Field Guide look: same extras the bug shows when it first walks into the yard. */
function guidePortraitBug(kind: BugKind, ironback = false) {
  const def = BUGS[kind];
  return {
    kind,
    x: 0,
    y: 0,
    hp: 1,
    maxHp: 1,
    pebble: kind === "hauler" ? 22 : 0,
    shielded: kind === "pinch",
    crystalHp: def.prism ? 80 : kind === "glowShield" ? 24 : def.crystal ? 40 : 0,
    lanternStage: kind === "lantern" ? 3 : 0,
    wingHp: kind === "lantern" ? 120 : 0,
    ironback,
  };
}

function paintPortrait(canvas: HTMLCanvasElement, kind: BugKind, ironback: boolean): void {
  const g = canvas.getContext("2d");
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, canvas.width, canvas.height);
  const r = BUGS[kind].radius * pieceScale();
  const scale = Math.min(canvas.width, canvas.height) / (r * 4.2);
  g.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2);
  const bug = guidePortraitBug(kind, ironback);
  if (ironback) {
    if (!(spritesReady() && drawSpriteBug(g, bug, () => {}))) drawArmoredFallback(g, bug);
    return;
  }
  drawPaintedBug(g, bug, () => {});
}

/** Field Guide portrait of a bug, using the same art as the yard. */
export function drawBugPortrait(canvas: HTMLCanvasElement, kind: BugKind): void {
  paintPortrait(canvas, kind, false);
}

/** Field Guide portrait of a bug's armored variant, using the same art as the yard. */
export function drawIronbackPortrait(canvas: HTMLCanvasElement, kind: BugKind): void {
  paintPortrait(canvas, kind, true);
}

const fallbackArmor = new WeakMap<object, { key: string; canvas: HTMLCanvasElement; outlined?: OutlinedArmor }>();

/** Procedural art used when sprites are unavailable, recolored and plated like the sprites. */
function drawArmoredFallback(ctx: CanvasRenderingContext2D, bug: Parameters<typeof drawPaintedBug>[1]): void {
  if (bug.kind === "rumble" && bug.dug) return;
  const r = BUGS[bug.kind].radius * pieceScale();
  const extent = Math.ceil(Math.max(r * 3, 48));
  const transform = ctx.getTransform();
  const scale = Math.min(2, Math.max(1, Math.hypot(transform.a, transform.b)));
  const size = Math.ceil(extent * 2 * scale);
  const motion = bugHeading(bug);
  const heading = Math.round(motion.angle * 20);
  const key = [
    bug.kind, size, scale, heading, bug.curled, bug.faded, (bug.pebble ?? 0) > 0,
    (bug.crystalHp ?? 0) > 0, bug.shielded, (bug.buryTimer ?? 0) > 0, bug.burnSlow,
    bug.kind === "gnat" ? bug.hp / Math.max(bug.maxHp, 1) : 0,
    Math.round(motion.odometer), Math.round(motion.moving * 4), Math.round(bugMotionClock() * 12),
  ].join("|");
  let cached = fallbackArmor.get(bug);
  if (!cached) {
    cached = { key: "", canvas: makeCanvas(size, size) };
    fallbackArmor.set(bug, cached);
  }
  const canvas = cached.canvas;
  if (cached.key !== key) {
    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    const g = canvas.getContext("2d")!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.setTransform(scale, 0, 0, scale, (extent - bug.x) * scale, (extent - bug.y) * scale);
    g.globalAlpha = 1;
    drawBugBody(g, bug, () => {}, true);
    armorize(canvas);
    cached.outlined = outlinedArmor(canvas, 1.4 * pieceScale() * scale);
    cached.key = key;
  }

  const bodyR = r * (bug.kind === "gnat" ? Math.max(0.45, bug.hp / Math.max(bug.maxHp, 1)) : 1);
  ctx.save();
  if (bug.faded) ctx.globalAlpha = 0.25;
  if (bug.kind === "egg") softShadow(ctx, bug.x, bug.y, bodyR * 0.9, bodyR * 0.7, 0.22);
  else softShadow(ctx, bug.x, bug.y, bodyR * (bug.curled ? 0.9 : 1.15), bodyR * 0.75, 0.3);
  ctx.restore();

  if (cached.outlined) drawOutlinedArmor(ctx, cached.outlined, bug.x - extent, bug.y - extent, size / scale, size / scale);
  ctx.globalAlpha = 1;
}

function drawBugBody(
  ctx: CanvasRenderingContext2D,
  bug: Parameters<typeof drawPaintedBug>[1],
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
  skipShadow = false,
): void {
  if (spritesReady() && drawSpriteBug(ctx, bug, barFn)) return;

  const def = BUGS[bug.kind];
  if (bug.kind === "rumble" && bug.dug) return;
  if (bug.faded) ctx.globalAlpha = 0.25;

  const r = def.radius * pieceScale() * (bug.kind === "gnat" ? Math.max(0.45, bug.hp / Math.max(bug.maxHp, 1)) : 1);
  const family = familyOf(bug.kind);

  if (bug.kind === "egg") {
    if (!skipShadow) softShadow(ctx, bug.x, bug.y, r * 0.9, r * 0.7, 0.22);
    paintedBody(ctx, bug.x, bug.y, r * 0.9, r * 1.1, def.color, def.accent);
    if (bug.hp < bug.maxHp) barFn(bug.x - r, bug.y - r - 8, r * 2, bug.hp / bug.maxHp, "#f0d27a");
    ctx.globalAlpha = 1;
    return;
  }

  if (!skipShadow) softShadow(ctx, bug.x, bug.y, r * (bug.curled ? 0.9 : 1.15), r * 0.75, 0.3);

  // Painted ants lead with the head at the top of the body; the other families face the viewer.
  const motion = bugHeading(bug);
  const heading = motion.angle - Math.PI / 2;
  const calm = typeof document !== "undefined" && document.documentElement.classList.contains("reduce-motion") ? 0.45 : 1;
  const gait = walkGait(motion, Math.max(10, r * 1.6));
  const flap = def.flying ? Math.sin(bugMotionClock() * (bug.kind === "gnat" ? 62 : bug.kind === "moth" ? 26 : 46)) * calm : 0;
  const rot = bug.kind === "slime" || bug.kind === "hive" ? 0 : family === "ant" ? heading + Math.PI : heading;
  ctx.save();
  ctx.translate(bug.x, bug.y);
  ctx.rotate(rot);
  ctx.translate(-bug.x, -bug.y);

  if (family === "ant") {
    // Three segments
    paintedBody(ctx, bug.x, bug.y + r * 0.35, r * 0.7, r * 0.55, def.color, def.accent);
    paintedBody(ctx, bug.x, bug.y, r * 0.55, r * 0.42, tint(def.color, 0.92), def.accent);
    paintedBody(ctx, bug.x, bug.y - r * 0.4, r * 0.48, r * 0.4, tint(def.color, 1.05), def.accent);
    drawLegs(ctx, bug.x, bug.y, r, def.accent, 3, gait.left * calm, gait.right * calm);
    // Antennae
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(bug.x - 3, bug.y - r * 0.7);
    ctx.quadraticCurveTo(bug.x - 10, bug.y - r * 1.15, bug.x - 14, bug.y - r * 1.05);
    ctx.moveTo(bug.x + 3, bug.y - r * 0.7);
    ctx.quadraticCurveTo(bug.x + 10, bug.y - r * 1.15, bug.x + 14, bug.y - r * 1.05);
    ctx.stroke();
    meanFace(ctx, bug.x, bug.y - r * 0.35, r * 0.85);
  } else if (family === "shell") {
    const rx = r * (bug.curled ? 0.9 : 1.25);
    const ry = r * (bug.curled ? 0.9 : 0.78);
    paintedBody(ctx, bug.x, bug.y, rx, ry, def.color, def.accent);
    // Plate ridges
    ctx.strokeStyle = `${def.accent}cc`;
    ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(bug.x, bug.y, rx * (0.45 + Math.abs(i) * 0.12), ry * (0.35 + Math.abs(i) * 0.08), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Spiky ridge
    ctx.fillStyle = def.accent;
    for (let i = -3; i <= 3; i++) {
      const sx = bug.x + i * (rx * 0.22);
      ctx.beginPath();
      ctx.moveTo(sx - 2, bug.y - ry * 0.55);
      ctx.lineTo(sx, bug.y - ry * 0.95);
      ctx.lineTo(sx + 2, bug.y - ry * 0.55);
      ctx.fill();
    }
    drawLegs(ctx, bug.x, bug.y, r * 0.9, def.accent, 4, gait.left * calm, gait.right * calm);
    meanFace(ctx, bug.x, bug.y + r * 0.05, r * 0.9);
  } else if (family === "flyer") {
    // Wings first
    ctx.fillStyle = `${def.accent}55`;
    ctx.beginPath();
    ctx.ellipse(bug.x - r * 0.95, bug.y - 2, r * 0.75, r * (0.22 + 0.1 * Math.abs(flap)), -0.45 + flap * 0.35, 0, Math.PI * 2);
    ctx.ellipse(bug.x + r * 0.95, bug.y - 2, r * 0.75, r * (0.22 + 0.1 * Math.abs(flap)), 0.45 - flap * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `${def.color}88`;
    ctx.lineWidth = 1;
    ctx.stroke();
    paintedBody(ctx, bug.x, bug.y, r * 0.7, r * 1.05, def.color, def.accent);
    meanFace(ctx, bug.x, bug.y - r * 0.15, r * 0.75);
  } else if (family === "spider") {
    paintedBody(ctx, bug.x, bug.y, r * 1.05, r * 0.72, def.color, def.accent);
    // Long legs
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = Math.max(1.3, r * 0.09);
    for (let i = 0; i < 4; i++) {
      const a = -0.9 + i * 0.35;
      for (const side of [-1, 1]) {
        const swing = (side < 0 ? gait.left : gait.right) * (i % 2 === 0 ? 1 : -1) * calm;
        ctx.beginPath();
        ctx.moveTo(bug.x + side * r * 0.4, bug.y);
        ctx.quadraticCurveTo(
          bug.x + side * r * (1.2 + i * 0.08),
          bug.y + Math.sin(a) * r * 0.8 + swing * r * 0.12,
          bug.x + side * r * (1.5 + i * 0.1),
          bug.y + Math.cos(a) * r * 0.9 + swing * r * 0.28,
        );
        ctx.stroke();
      }
    }
    meanFace(ctx, bug.x, bug.y - r * 0.05, r);
  } else if (family === "long") {
    paintedBody(ctx, bug.x, bug.y, r * 0.7, r * 1.25, def.color, def.accent);
    paintedBody(ctx, bug.x, bug.y - r * 0.55, r * 0.55, r * 0.45, tint(def.color, 1.08), def.accent);
    drawLegs(ctx, bug.x, bug.y + r * 0.1, r, def.accent, 4, gait.left * calm, gait.right * calm);
    // Mandible jaws for rammers
    if (def.charge) {
      ctx.strokeStyle = def.accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bug.x - r * 0.2, bug.y - r * 0.7);
      ctx.quadraticCurveTo(bug.x - r * 0.55, bug.y - r * 1.15, bug.x - r * 0.15, bug.y - r * 1.35);
      ctx.moveTo(bug.x + r * 0.2, bug.y - r * 0.7);
      ctx.quadraticCurveTo(bug.x + r * 0.55, bug.y - r * 1.15, bug.x + r * 0.15, bug.y - r * 1.35);
      ctx.stroke();
    }
    meanFace(ctx, bug.x, bug.y - r * 0.45, r * 0.8);
  } else if (family === "boss") {
    paintedBody(ctx, bug.x, bug.y, r * 1.2, r * 0.95, def.color, def.accent);
    // Armor plates
    ctx.strokeStyle = `${def.accent}dd`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(bug.x, bug.y + i * r * 0.18 - r * 0.2, r * (1.0 - i * 0.12), r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawLegs(ctx, bug.x, bug.y, r * 1.05, def.accent, 4, gait.left * calm, gait.right * calm);
    meanFace(ctx, bug.x, bug.y - r * 0.1, r);
  } else {
    // Round crawler / nibbler family — bumpy shell, mean face
    const rx = r * (bug.curled ? 0.9 : 1.2);
    const ry = r * (bug.curled ? 0.9 : 0.88);
    paintedBody(ctx, bug.x, bug.y, rx, ry, def.color, def.accent);
    // Bumps / wart texture
    ctx.fillStyle = `${def.accent}66`;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(bug.x + Math.cos(a) * rx * 0.45, bug.y + Math.sin(a) * ry * 0.4, 1.6 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dorsal spikes
    ctx.fillStyle = def.accent;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(bug.x + i * rx * 0.22 - 2, bug.y - ry * 0.5);
      ctx.lineTo(bug.x + i * rx * 0.22, bug.y - ry * 0.95);
      ctx.lineTo(bug.x + i * rx * 0.22 + 2, bug.y - ry * 0.5);
      ctx.fill();
    }
    drawLegs(ctx, bug.x, bug.y, r * 0.85, def.accent, 3, gait.left * calm, gait.right * calm);
    meanFace(ctx, bug.x, bug.y + r * 0.05, r);
  }

  cyanCrack(ctx, bug.x, bug.y - r * 0.1, r, bug.kind.length * 17 + Math.floor(bug.x));
  ctx.restore();

  // Kind-specific overlays kept from gameplay readability
  if ((bug.pebble ?? 0) > 0) {
    paintedBody(ctx, bug.x, bug.y + r * 0.55, 14, 6, "#b7b1a6", "#6a6558", { gloss: false });
  }
  if (bug.kind === "pinch" && bug.shielded) {
    ctx.strokeStyle = "#9ed7ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, r + 6, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  if (bug.kind === "granny") {
    ctx.strokeStyle = def.accent;
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(bug.x, bug.y);
      ctx.lineTo(bug.x + side * r * 1.8, bug.y - r);
      ctx.lineTo(bug.x + side * r * 2.2, bug.y + r * 0.4);
      ctx.stroke();
    }
  }
  if (bug.kind === "airlift") {
    ctx.strokeStyle = "#9ad0e8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(bug.x - r, bug.y - 4, r * 0.7, r * 0.25, -0.4, 0, Math.PI * 2);
    ctx.ellipse(bug.x + r, bug.y - 4, r * 0.7, r * 0.25, 0.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bug.kind === "boots") {
    ctx.fillStyle = def.accent;
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(bug.x + i * 6 - 2, bug.y + r * 0.4, 4, 6);
    }
  }
  if (bug.kind === "rhino") {
    paintedBody(ctx, bug.x, bug.y - r * 0.6, r * 1.1, r * 0.55, "#6a5a40", "#3a3020", { gloss: false });
  }
  if (bug.kind === "hive") {
    paintedBody(ctx, bug.x, bug.y, r * 0.9, r * 1.15, "#a88858", "#5a4028");
  }
  if ((bug.crystalHp ?? 0) > 0) {
    ctx.strokeStyle = "#d0e8f8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, r + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bug.kind === "magnet") {
    ctx.strokeStyle = "#6ad0e888";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bug.kind === "lantern") {
    ctx.fillStyle = "#c8e09088";
    ctx.beginPath();
    ctx.ellipse(bug.x - r, bug.y - 4, r * 0.9, r * 0.35, -0.3, 0, Math.PI * 2);
    ctx.ellipse(bug.x + r, bug.y - 4, r * 0.9, r * 0.35, 0.3, 0, Math.PI * 2);
    ctx.fill();
    if ((bug.lanternStage ?? 3) < 3) barFn(bug.x - r, bug.y - r - 16, r * 2, (bug.wingHp ?? 0) / 120, "#c8e090");
  }
  if (def.glow) {
    ctx.strokeStyle = "#6fe0d688";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bug.kind === "nurse") {
    ctx.fillStyle = "#60c07088";
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, 36, 0, Math.PI * 2);
    ctx.fill();
  }
  if ((bug.buryTimer ?? 0) > 0) {
    ctx.fillStyle = "#5a4a2888";
    ctx.fillRect(bug.x - r, bug.y + 4, r * 2, 10);
  }
  if (bug.burnSlow) {
    ctx.fillStyle = "#e8783088";
    ctx.beginPath();
    ctx.arc(bug.x, bug.y - r, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (bug.hp < bug.maxHp) barFn(bug.x - r, bug.y - r - 8, r * 2, bug.hp / bug.maxHp, "#f0d27a");
  ctx.globalAlpha = 1;
}

export function drawPaintedHouse(
  ctx: CanvasRenderingContext2D,
  tier: number,
  houseHp: number,
  houseMax: number,
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): void {
  if (spritesReady() && drawSpriteHouse(ctx, tier, houseHp, houseMax, barFn)) return;

  // Fallback art is authored around x=195. Shift it onto the current lane center and fit it between the home columns.
  ctx.save();
  const fallbackTop = tier >= 8 ? 610 : tier >= 7 ? 618 : tier >= 6 ? 628 : tier >= 5 ? 638 : tier >= 4 ? 648 : tier >= 3 ? 658 : tier >= 2 ? 668 : 682;
  const fallbackRoof = tier >= 6 ? 56 : tier >= 5 ? 52 : tier >= 4 ? 48 : tier >= 3 ? 42 : 34;
  const heightFit = tier >= 4 ? (HOUSE_GROUND - armedHouseTop()) / (HOUSE_GROUND - (fallbackTop - fallbackRoof)) : 1;
  const fit = Math.min(1, houseMaxWidth() / 194, heightFit);
  ctx.translate(laneCenterX(), HOUSE_GROUND);
  ctx.scale(fit, fit);
  ctx.translate(-195, -HOUSE_GROUND);

  const top = tier >= 8 ? 610 : tier >= 7 ? 618 : tier >= 6 ? 628 : tier >= 5 ? 638 : tier >= 4 ? 648 : tier >= 3 ? 658 : tier >= 2 ? 668 : 682;
  const bodyH = tier >= 8 ? 158 : tier >= 7 ? 150 : tier >= 6 ? 140 : tier >= 5 ? 130 : tier >= 4 ? 120 : tier >= 3 ? 110 : tier >= 2 ? 100 : 86;
  const wood = getPaintKit().wood;

  softShadow(ctx, 195, top + bodyH - 8, 100, 18, 0.35);

  // Body with wood texture
  ctx.save();
  ctx.beginPath();
  ctx.rect(110, top, 170, bodyH);
  ctx.clip();
  ctx.globalAlpha = 0.95;
  ctx.drawImage(wood, 110, top, 170, bodyH);
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = tier >= 8 ? "#4a3a38" : tier >= 7 ? "#5a4038" : tier >= 6 ? "#6a4a3a" : tier >= 5 ? "#7a4a38" : tier >= 3 ? "#8a4e36" : "#a9784c";
  ctx.fillRect(110, top, 170, bodyH);
  ctx.restore();

  // Plank lines
  ctx.strokeStyle = "rgba(40,24,12,0.25)";
  ctx.lineWidth = 1;
  for (let y = top + 10; y < top + bodyH - 8; y += 12) {
    ctx.beginPath();
    ctx.moveTo(112, y);
    ctx.lineTo(278, y + ((y / 17) % 2) - 0.5);
    ctx.stroke();
  }

  if (tier >= 5) {
    ctx.fillStyle = "#9a5a4888";
    for (let y = top + 8; y < top + bodyH - 8; y += 14) ctx.fillRect(114, y, 162, 2);
  }
  if (tier >= 6) {
    ctx.fillStyle = "#5a5048";
    ctx.fillRect(100, top + 20, 12, bodyH - 20);
    ctx.fillRect(278, top + 20, 12, bodyH - 20);
  }
  if (tier >= 7) {
    ctx.fillStyle = "#3a342e";
    ctx.fillRect(104, top - 8, 18, 28);
    ctx.fillRect(268, top - 8, 18, 28);
  }

  // Dark shingle roof with moss (matches straight-on refs)
  const roofH = tier >= 6 ? 56 : tier >= 5 ? 52 : tier >= 4 ? 48 : tier >= 3 ? 42 : 34;
  const roof = ctx.createLinearGradient(98, top - roofH, 292, top);
  roof.addColorStop(0, "#2a1c14");
  roof.addColorStop(0.45, "#3d2a1c");
  roof.addColorStop(1, "#241810");
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(98, top);
  ctx.lineTo(195, top - roofH);
  ctx.lineTo(292, top);
  ctx.closePath();
  ctx.fill();
  // Shingle rows
  ctx.strokeStyle = "rgba(10,6,4,0.35)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    const y = top - roofH * (1 - t);
    const half = 97 * t;
    ctx.beginPath();
    ctx.moveTo(195 - half, y);
    ctx.lineTo(195 + half, y);
    ctx.stroke();
  }
  // Moss patches — brighter so they read at phone size
  ctx.fillStyle = "#5a8a48cc";
  ctx.beginPath();
  ctx.ellipse(148, top - roofH * 0.4, 26, 10, -0.35, 0, Math.PI * 2);
  ctx.ellipse(230, top - roofH * 0.28, 22, 9, 0.25, 0, Math.PI * 2);
  ctx.ellipse(175, top - roofH * 0.15, 16, 6, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3a602888";
  ctx.beginPath();
  ctx.ellipse(155, top - roofH * 0.38, 14, 5, -0.3, 0, Math.PI * 2);
  ctx.fill();

  if (tier >= 3) {
    ctx.fillStyle = "#d8c8a4";
    ctx.fillRect(126, top + 18, 28, 22);
    ctx.fillRect(236, top + 18, 28, 22);
    ctx.strokeStyle = "#6a5a40";
    ctx.strokeRect(126, top + 18, 28, 22);
    ctx.strokeRect(236, top + 18, 28, 22);
  }
  if (tier >= 4) {
    ctx.fillStyle = "#c8a878";
    ctx.fillRect(168, top - 18, 54, 10);
  }
  if (tier >= 7) {
    ctx.fillStyle = "#a89060";
    ctx.fillRect(230, top - 22, 40, 10);
  }

  // Door with grain
  ctx.fillStyle = "#f0d7a2";
  ctx.fillRect(176, top + bodyH - 52, 38, 52);
  ctx.strokeStyle = "#8a6a40";
  ctx.strokeRect(176, top + bodyH - 52, 38, 52);
  ctx.fillStyle = "#2b241c";
  ctx.beginPath();
  ctx.arc(206, top + bodyH - 26, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Windows
  ctx.fillStyle = "#2b241c";
  ctx.fillRect(128, top + 36, 22, 18);
  ctx.fillRect(240, top + 36, 22, 18);
  ctx.fillStyle = "#c8e09044";
  ctx.fillRect(130, top + 38, 8, 6);
  ctx.fillRect(242, top + 38, 8, 6);

  // Planter pots
  ctx.fillStyle = "#a05030";
  ctx.fillRect(118, top + bodyH - 18, 14, 14);
  ctx.fillRect(258, top + bodyH - 18, 14, 14);
  ctx.fillStyle = "#4a7a38";
  ctx.beginPath();
  ctx.ellipse(125, top + bodyH - 20, 7, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(265, top + bodyH - 20, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  const fallbackBar = HOUSE_GROUND + (top - 12 - HOUSE_GROUND) * fit;
  const barY = tier >= 4 && !isWideYard() && fallbackBar < roofStripBottom() + 2 ? top + 4 : top - 12;
  barFn(110, barY, 170, houseHp / houseMax, "#d4654a");
  ctx.restore();
}

export function drawPaintedYardExtras(ctx: CanvasRenderingContext2D, wave: number): void {
  if (wave > 40) {
    ctx.fillStyle = "#2a383088";
    ctx.beginPath();
    ctx.ellipse(195, 70, 140, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6fe0d644";
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(80 + i * 32, 55 + (i % 2) * 18, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (wave > 30) {
    ctx.fillStyle = "#8a807055";
    ctx.fillRect(40, 50, 310, 70);
    ctx.fillStyle = "#6a6050aa";
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.arc(60 + i * 30, 70 + (i % 3) * 10, 8 + (i % 2) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (wave > 20) {
    ctx.fillStyle = "#4a682888";
    for (let i = 0; i < 7; i++) {
      const x = 28 + i * 52;
      ctx.beginPath();
      ctx.ellipse(x, 70 + (i % 3) * 8, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3a4a20";
      ctx.fillRect(x - 2, 78 + (i % 3) * 8, 4, 18);
      ctx.fillStyle = "#4a682888";
    }
  } else {
    // Tree fringe at far edge (straight-on yard)
    for (let i = 0; i < 6; i++) {
      const x = 20 + i * 64;
      const canopy = ctx.createRadialGradient(x, 58, 4, x, 58, 28);
      canopy.addColorStop(0, "#6a8a48cc");
      canopy.addColorStop(1, "#3a502888");
      ctx.fillStyle = canopy;
      ctx.beginPath();
      ctx.ellipse(x, 58 + (i % 2) * 6, 26, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
