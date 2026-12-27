/** Silver, plated look for gun-only bugs. The armor follows the bug's own silhouette. */

/** Recolor a transparent canvas in place, keeping its alpha and the original painted detail. */
export function armorize(canvas: HTMLCanvasElement): void {
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return;
  const g = canvas.getContext("2d")!;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  const image = g.getImageData(0, 0, w, h);
  const px = image.data;

  // Faded bugs are drawn with low alpha; measure their silhouette relative to that alpha.
  let maxAlpha = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] > maxAlpha) maxAlpha = px[i];
  const solid = Math.max(1, maxAlpha / 2);

  let top = h;
  let bottom = -1;
  let minX = w;
  let maxX = -1;
  let min = 255;
  let max = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (px[i + 3] < solid) continue;
      if (y < top) top = y;
      bottom = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      if (lum < min) min = lum;
      if (lum > max) max = lum;
    }
  }
  if (bottom < top) {
    g.restore();
    return;
  }

  // Find the central body on each row, so the plates stay on the back and leave the legs and wings alone.
  const cx = Math.floor(w / 2);
  const rows: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    let left = cx;
    let right = cx;
    if (px[(y * w + cx) * 4 + 3] >= solid) {
      while (left > 0 && px[(y * w + left - 1) * 4 + 3] >= solid) left--;
      while (right < w - 1 && px[(y * w + right + 1) * 4 + 3] >= solid) right++;
    }
    rows.push([left, right]);
  }

  const range = Math.max(1, max - min);
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] === 0) continue;
    const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const t = Math.max(0, Math.min(1, (lum - min) / range));
    // Dark ink stays dark; everything else becomes bright, cool silver.
    const silver = t < 0.12 ? 38 + (t / 0.12) * 92 : 130 + ((t - 0.12) / 0.88) ** 0.65 * 120;
    px[i] = Math.max(0, Math.min(255, silver - 7));
    px[i + 1] = Math.max(0, Math.min(255, silver - 2));
    px[i + 2] = Math.max(0, Math.min(255, silver + 8));
  }
  g.putImageData(image, 0, 0);

  const plates = document.createElement("canvas");
  plates.width = w;
  plates.height = h;
  const p = plates.getContext("2d")!;
  const bodyH = bottom - top + 1;
  const bodyW = maxX - minX + 1;
  const line = Math.max(1, Math.min(bodyW, bodyH) * 0.022);

  // Overlapping chevron plates cover the back and stop above the face.
  const bands = [0.04, 0.17, 0.30, 0.43];
  for (let n = 0; n < bands.length; n++) {
    const y0 = top + bodyH * bands[n];
    const y1 = top + bodyH * (bands[n] + 0.13);
    const mid = Math.min(h - 1, Math.round((y0 + y1) / 2));
    const [left, right] = rows[mid];
    if (right - left < bodyW * 0.08) continue;

    // Limit width where the center run joins a leg or wing.
    const limit = Math.min(bodyW * 0.36, bodyH * 0.36);
    const l = Math.max(left + (right - left) * 0.1, cx - limit);
    const r = Math.min(right - (right - left) * 0.1, cx + limit);
    const inset = (r - l) * 0.12;
    const bend = bodyH * 0.055;

    p.beginPath();
    p.moveTo(l + inset, y0);
    p.lineTo(cx, y0 + bend);
    p.lineTo(r - inset, y0);
    p.lineTo(r, y1 - bend * 0.35);
    p.lineTo(cx, y1 + bend);
    p.lineTo(l, y1 - bend * 0.35);
    p.closePath();

    const metal = p.createLinearGradient(l, y0, r, y1);
    metal.addColorStop(0, "#f4f7fa");
    metal.addColorStop(0.28, "#c4ccd5");
    metal.addColorStop(0.5, "#f8fafc");
    metal.addColorStop(0.56, "#8e99a6");
    metal.addColorStop(1, "#d5dce3");
    p.fillStyle = metal;
    p.fill();
    p.lineJoin = "round";
    p.strokeStyle = "#252d37";
    p.lineWidth = line;
    p.stroke();

    // Rivets on the outer ends of each plate.
    p.fillStyle = "#39434f";
    const rivet = Math.max(1, line * 0.65);
    for (const x of [l + (r - l) * 0.16, r - (r - l) * 0.16]) {
      p.beginPath();
      p.arc(x, (y0 + y1) / 2, rivet, 0, Math.PI * 2);
      p.fill();
    }
  }

  // Clip the plates to the original silhouette, preserving transparent and translucent wings.
  p.globalCompositeOperation = "destination-in";
  p.drawImage(canvas, 0, 0);
  g.drawImage(plates, 0, 0);
  g.restore();
}

export function armoredCopy(source: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(source, 0, 0, w, h);
  armorize(canvas);
  return canvas;
}

export interface OutlinedArmor {
  canvas: HTMLCanvasElement;
  pad: number;
  width: number;
  height: number;
}

/** Squared Euclidean distance from each pixel to the nearest silhouette pixel. */
function silhouetteDistances(grid: Float64Array, w: number, h: number): void {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);

  const run = (len: number): void => {
    let k = 0;
    v[0] = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s = 0;
      while (true) {
        const p = v[k];
        s = (f[q] + q * q - (f[p] + p * p)) / (2 * (q - p));
        if (s > z[k] || k === 0) break;
        k--;
      }
      if (s <= z[k]) {
        v[0] = q;
        z[0] = -Infinity;
        z[1] = Infinity;
        continue;
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) ** 2 + f[v[k]];
    }
  };

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    run(h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    run(w);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
}

/** Add a black inner edge and a white outer edge, with padding so neither is clipped. */
export function outlinedArmor(source: HTMLCanvasElement, band: number): OutlinedArmor {
  const sw = source.width;
  const sh = source.height;
  band = Math.max(1, band);
  const pad = Math.ceil(band * 2) + 2;
  const w = sw + pad * 2;
  const h = sh + pad * 2;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const src = source.getContext("2d")!.getImageData(0, 0, sw, sh).data;
  let maxAlpha = 0;
  for (let i = 3; i < src.length; i += 4) if (src[i] > maxAlpha) maxAlpha = src[i];
  if (!maxAlpha) return { canvas, pad, width: sw, height: sh };

  const threshold = Math.max(1, maxAlpha * 0.15);
  const grid = new Float64Array(w * h).fill(1e12);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (src[(y * sw + x) * 4 + 3] >= threshold) grid[(y + pad) * w + x + pad] = 0;
    }
  }
  silhouetteDistances(grid, w, h);

  const image = g.createImageData(w, h);
  const px = image.data;
  const opacity = maxAlpha / 255;
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === 0) {
      const x = (i % w) - pad;
      const y = Math.floor(i / w) - pad;
      // Keep translucent wings translucent; opaque pixels cover the black backing.
      const a = src[(y * sw + x) * 4 + 3];
      if (a >= maxAlpha * 0.9) px[i * 4 + 3] = 255 * opacity;
      continue;
    }
    const dist = Math.sqrt(grid[i]) - 0.5;
    const outer = clamp(band * 2 - dist + 0.5);
    if (outer <= 0) continue;
    const white = clamp(dist - band + 0.5);
    px[i * 4] = 255 * white;
    px[i * 4 + 1] = 255 * white;
    px[i * 4 + 2] = 255 * white;
    px[i * 4 + 3] = 255 * outer * opacity;
  }
  g.putImageData(image, 0, 0);
  g.drawImage(source, pad, pad);
  return { canvas, pad, width: sw, height: sh };
}

export function drawOutlinedArmor(
  ctx: CanvasRenderingContext2D,
  art: OutlinedArmor,
  left: number,
  top: number,
  w: number,
  h: number,
): void {
  const px = (art.pad * w) / Math.max(1, art.width);
  const py = (art.pad * h) / Math.max(1, art.height);
  ctx.drawImage(art.canvas, left - px, top - py, w + px * 2, h + py * 2);
}
