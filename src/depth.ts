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

/** Shadow cast by an upright post / box whose base centre is (x, baseY). */
export function castShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  width: number,
  height: number,
  alpha = 0.32,
): void {
  const dx = height * LIGHT.kx;
  const dy = height * LIGHT.ky;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = "#0e0a04";
  ctx.beginPath();
  ctx.moveTo(x - width / 2, baseY);
  ctx.lineTo(x + width / 2, baseY);
  ctx.lineTo(x + width / 2 + dx, baseY + dy);
  ctx.lineTo(x - width / 2 + dx, baseY + dy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  groundShadow(ctx, x + dx * 0.55, baseY + dy * 0.6, width * 0.5 + dx * 0.6, 3 + dy * 0.7, alpha * 0.9);
  groundShadow(ctx, x + 1, baseY, width * 0.85 + 3, 4 + width * 0.12, alpha * 1.4);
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

/* ---------- Bug headings ---------- */

interface Heading {
  x: number;
  y: number;
  angle: number;
  flip: boolean;
  t: number;
}

const headings = new WeakMap<object, Heading>();

/**
 * Smoothed travel direction (radians, 0 = screen right, PI/2 = down the yard) from successive draw positions.
 * Bugs start facing the house and keep their last heading while standing still.
 */
export function bugHeading(bug: object & { x: number; y: number }): Heading {
  const now = typeof performance !== "undefined" ? performance.now() : Date.now();
  let h = headings.get(bug);
  if (!h) {
    h = { x: bug.x, y: bug.y, angle: Math.PI / 2, flip: false, t: now };
    headings.set(bug, h);
    return h;
  }
  const dx = bug.x - h.x;
  const dy = bug.y - h.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 60) {
    h.x = bug.x;
    h.y = bug.y;
    h.t = now;
  } else if (dist > 1.5) {
    const dt = Math.min(0.3, Math.max(0.016, (now - h.t) / 1000));
    let diff = Math.atan2(dy, dx) - h.angle;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    h.angle += diff * (1 - Math.exp(-dt * 8));
    h.x = bug.x;
    h.y = bug.y;
    h.t = now;
  }
  // Mirror side-view sprites when heading left, with hysteresis so a straight-down walker never flickers.
  const c = Math.cos(h.angle);
  if (c < -0.3) h.flip = true;
  else if (c > 0.3) h.flip = false;
  return h;
}
