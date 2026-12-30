/** "BETA" mowed into the lawn so players can tell the game isn't final. Set the flag to false to remove it. */

export const SHOW_BETA_LAWN_MARK = true;

/** Centre of the lettering in world units: the open strip below the far trees, above even a full three-row lawn. */
const MARK_Y = 152;
const FONT_PX = 64;
const TRACKING = 14;
const STRIPE = 6;

let cache: { scale: number; dpr: number; canvas: HTMLCanvasElement } | null = null;

/** Mowed lettering: lighter flattened grass with fine mower stripes and a soft dark edge, faint enough to sit under play. */
function paintMark(scale: number, dpr: number): HTMLCanvasElement {
  const font = `900 ${Math.round(FONT_PX * scale)}px Georgia, 'Times New Roman', serif`;
  const track = TRACKING * scale;
  const measure = document.createElement("canvas").getContext("2d")!;
  measure.font = font;
  const letters = [..."BETA"];
  const widths = letters.map((ch) => measure.measureText(ch).width);
  const textW = widths.reduce((a, b) => a + b, 0) + track * (letters.length - 1);
  const pad = 8 * scale;
  const w = textW + pad * 2;
  const h = FONT_PX * scale + pad * 2;

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  ctx.font = font;
  ctx.textBaseline = "middle";
  const writeText = (dx: number, dy: number) => {
    let x = pad + dx;
    letters.forEach((ch, i) => {
      ctx.fillText(ch, x, h / 2 + dy);
      x += widths[i] + track;
    });
  };

  ctx.fillStyle = "rgba(22, 34, 12, 0.22)";
  writeText(1.5 * scale, 2 * scale);
  ctx.fillStyle = "rgba(236, 244, 200, 0.25)";
  writeText(0, 0);
  // Mower stripes only inside the letters.
  ctx.globalCompositeOperation = "source-atop";
  for (let y = 0, i = 0; y < h; y += STRIPE * scale, i++) {
    ctx.fillStyle = i % 2 ? "rgba(255, 255, 230, 0.1)" : "rgba(40, 60, 20, 0.07)";
    ctx.fillRect(0, y, w, STRIPE * scale);
  }
  return canvas;
}

/** Draw the mark centred on `cx`. Call right after the grass so every piece, bug and fence covers it. */
export function drawBetaLawnMark(ctx: CanvasRenderingContext2D, cx: number, scale: number): void {
  if (!SHOW_BETA_LAWN_MARK) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!cache || cache.scale !== scale || cache.dpr !== dpr) cache = { scale, dpr, canvas: paintMark(scale, dpr) };
  const w = cache.canvas.width / dpr;
  const h = cache.canvas.height / dpr;
  ctx.drawImage(cache.canvas, cx - w / 2, MARK_Y - h / 2, w, h);
}
