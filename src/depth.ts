/** Cheap depth: cached shadow blobs, cached sprite silhouettes, cast-shadow projection, bug headings.
 *  Everything blurred is rendered once into an offscreen canvas; per-frame work is drawImage only.
 */

/** Light from the upper left: a point h px above the ground lands this far right / down on the lawn. */
export const LIGHT = { kx: 0.42, ky: 0.16 };

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

let blob: HTMLCanvasElement | null = null;

function shadowBlob(): HTMLCanvasElement {
  if (blob) return blob;
  blob = makeCanvas(64, 64);
  const g = blob.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(14,10,4,1)");
  grad.addColorStop(0.55, "rgba(14,10,4,0.75)");
  grad.addColorStop(1, "rgba(14,10,4,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return blob;
}

/** Soft contact shadow centred on (x, y) with radii rx / ry. */
export function groundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha: number): void {
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * Math.min(1, alpha);
  ctx.drawImage(shadowBlob(), x - rx, y - ry, rx * 2, ry * 2);
  ctx.globalAlpha = prev;
}

/** Black, pre-blurred copy of an image or canvas, padded by `pad` on every side. */
export function makeSilhouette(src: CanvasImageSource, w: number, h: number, maxSide: number, blur: number): { canvas: HTMLCanvasElement; pad: number; scale: number } {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const pad = Math.ceil(blur * 2 + 2);
  const cw = w * scale + pad * 2;
  const ch = h * scale + pad * 2;
  const canvas = makeCanvas(cw, ch);
  const g = canvas.getContext("2d")!;
  // Draw the source far off-canvas and keep only its blurred shadow (works without ctx.filter on Safari).
  const off = cw + 40;
  g.shadowColor = "#000";
  g.shadowBlur = blur;
  g.shadowOffsetX = off;
  g.drawImage(src, pad - off, pad, w * scale, h * scale);
  return { canvas, pad, scale };
}

/** Draws a padded silhouette so its unpadded area maps onto (left, top, w, h). */
export function drawPadded(
  ctx: CanvasRenderingContext2D,
  sil: { canvas: HTMLCanvasElement; pad: number },
  left: number,
  top: number,
  w: number,
  h: number,
): void {
  const px = (sil.pad * w) / Math.max(1, sil.canvas.width - sil.pad * 2);
  const py = (sil.pad * h) / Math.max(1, sil.canvas.height - sil.pad * 2);
  ctx.drawImage(sil.canvas, left - px, top - py, w + px * 2, h + py * 2);
}

/**
 * Draws a silhouette as a cast shadow on the ground. The source occupies (left, top, w, h) in world space
 * and stands on the ground line `baseY`; points above the line are flipped and sheared onto the lawn.
 */
export function drawCastSilhouette(
  ctx: CanvasRenderingContext2D,
  sil: { canvas: HTMLCanvasElement; pad: number },
  left: number,
  top: number,
  w: number,
  h: number,
  baseY: number,
  alpha: number,
  ky = LIGHT.ky,
): void {
  ctx.save();
  ctx.globalAlpha *= alpha;
  // World point (sx, sy) -> (sx + kx * (baseY - sy), baseY + ky * (baseY - sy)).
  ctx.transform(1, 0, -LIGHT.kx, -ky, LIGHT.kx * baseY, (1 + ky) * baseY);
  drawPadded(ctx, sil, left, top, w, h);
  ctx.restore();
}

/* ---------- Bug headings and gait ---------- */

export interface BugMotion {
  x: number;
  y: number;
  angle: number;
  t: number;
  /** Last drawn position, updated every frame so slow crawls still count as travel. */
  ox: number;
  oy: number;
  /** Smoothed travel speed in yard pixels per second. */
  speed: number;
  /** Distance walked since this bug was first drawn. */
  odometer: number;
  /** 0 when stopped, 1 at a full walk. Eases so legs settle instead of freezing mid-step. */
  moving: number;
  seen: number;
}

const headings = new WeakMap<object, BugMotion>();
const headingsById = new Map<number, BugMotion>();

let motionClock = 0;
let motionClockArmed = false;

/** Yard clock used for wingbeats and gait. Freeze it by simply not advancing `state.time`. */
export function setBugMotionClock(seconds: number): void {
  motionClock = seconds;
  motionClockArmed = true;
}

export function bugMotionClock(): number {
  return motionClock;
}

function motionNow(): number {
  if (motionClockArmed) return motionClock;
  return (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;
}

function freshMotion(bug: { x: number; y: number }, now: number): BugMotion {
  return {
    x: bug.x,
    y: bug.y,
    angle: Math.PI / 2,
    t: now,
    ox: bug.x,
    oy: bug.y,
    speed: 0,
    odometer: 0,
    moving: 0,
    seen: now,
  };
}

/**
 * Smoothed travel direction (radians, 0 = screen right, PI/2 = down the yard) from successive draw positions.
 * Bugs start facing the house and keep their last heading while standing still.
 * Also tracks distance walked so a gait can follow the feet instead of the clock.
 */
export function bugHeading(bug: object & { x: number; y: number; id?: number }): BugMotion {
  const now = motionNow();
  const id = typeof bug.id === "number" ? bug.id : null;
  let h = id !== null ? headingsById.get(id) : headings.get(bug);
  if (!h) {
    h = freshMotion(bug, now);
    if (id !== null) headingsById.set(id, h);
    else headings.set(bug, h);
    return h;
  }
  // A rewound yard clock starts a new wave. Drop the old stride so the next step is fresh.
  if (now + 1e-4 < h.t) {
    h = freshMotion(bug, now);
    if (id !== null) headingsById.set(id, h);
    else headings.set(bug, h);
    return h;
  }
  // Paused yards keep the same clock, so legs and wings hold the pose they had.
  // A second draw in the same instant would also see no travel and bleed the walk toward a stop.
  if (now - h.seen < 0.004) return h;

  const stepX = bug.x - h.ox;
  const stepY = bug.y - h.oy;
  const step = Math.hypot(stepX, stepY);
  const dt = Math.min(0.3, Math.max(0.008, now - h.t));
  if (step > 60) {
    h.speed = 0;
    h.moving = 0;
  } else {
    h.odometer += step;
    const instant = step / dt;
    h.speed += (instant - h.speed) * (1 - Math.exp(-dt * 12));
    if (step < 0.35) h.speed *= Math.exp(-dt * 10);
    const target = Math.max(0, Math.min(1, (h.speed - 4) / 16));
    h.moving += (target - h.moving) * (1 - Math.exp(-dt * 14));
    if (h.moving < 0.02 && target === 0) h.moving = 0;
  }
  h.ox = bug.x;
  h.oy = bug.y;

  const dx = bug.x - h.x;
  const dy = bug.y - h.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 60) {
    h.x = bug.x;
    h.y = bug.y;
    h.t = now;
  } else if (dist > 1.5) {
    let diff = Math.atan2(dy, dx) - h.angle;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    h.angle += diff * (1 - Math.exp(-dt * 8));
    h.x = bug.x;
    h.y = bug.y;
    h.t = now;
  } else {
    h.t = now;
  }
  h.seen = now;
  if (headingsById.size > 480) {
    for (const [key, motion] of headingsById) {
      if (now - motion.seen > 4) headingsById.delete(key);
    }
  }
  return h;
}

/** Alternating leg swing in -1..1, tied to distance walked. Zero while the bug is stopped. */
export function walkGait(motion: BugMotion, stride: number): { left: number; right: number; bob: number } {
  const phase = (motion.odometer / Math.max(8, stride)) * Math.PI * 2;
  const amp = motion.moving;
  return {
    left: Math.sin(phase) * amp,
    right: Math.sin(phase + Math.PI) * amp,
    bob: Math.abs(Math.sin(phase)) * amp,
  };
}
