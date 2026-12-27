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
