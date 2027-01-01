/** Splits a painted bug sprite into body, legs, and wings so those parts can move.
 *  The split is cached per sprite. Drawing still uses the bug's own position and size.
 */

export interface BugLayers {
  width: number;
  height: number;
  body: HTMLCanvasElement;
  leftLeg: HTMLCanvasElement | null;
  rightLeg: HTMLCanvasElement | null;
  leftWing: HTMLCanvasElement | null;
  rightWing: HTMLCanvasElement | null;
  leftLegPivot: { x: number; y: number };
  rightLegPivot: { x: number; y: number };
  leftWingPivot: { x: number; y: number };
  rightWingPivot: { x: number; y: number };
}

const cache = new Map<string, BugLayers>();

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, w);
  canvas.height = Math.max(1, h);
  return canvas;
}

function raster(source: CanvasImageSource, w: number, h: number): ImageData {
  const canvas = makeCanvas(w, h);
  const g = canvas.getContext("2d")!;
  g.drawImage(source, 0, 0, w, h);
  return g.getImageData(0, 0, w, h);
}

/** Distance from each solid pixel to the nearest transparent pixel. */
function distanceToEdge(mask: Uint8Array, w: number, h: number): Float32Array {
  const inf = 1e6;
  const dist = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) dist[i] = mask[i] ? inf : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + 1);
      if (y > 0) v = Math.min(v, dist[i - w] + 1);
      if (x > 0 && y > 0) v = Math.min(v, dist[i - w - 1] + 1.414);
      if (x + 1 < w && y > 0) v = Math.min(v, dist[i - w + 1] + 1.414);
      dist[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!mask[i]) continue;
      let v = dist[i];
      if (x + 1 < w) v = Math.min(v, dist[i + 1] + 1);
      if (y + 1 < h) v = Math.min(v, dist[i + w] + 1);
      if (x + 1 < w && y + 1 < h) v = Math.min(v, dist[i + w + 1] + 1.414);
      if (x > 0 && y + 1 < h) v = Math.min(v, dist[i + w - 1] + 1.414);
      dist[i] = v;
    }
  }
  return dist;
}

function dilateMask(src: Uint8Array, w: number, h: number, radius: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const rr = radius * radius;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!src[y * w + x]) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > rr) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          out[ny * w + nx] = 1;
        }
      }
    }
  }
  return out;
}

interface Comp {
  pixels: number[];
  area: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
}

function components(kind: Uint8Array, w: number, h: number, pred: (label: number) => boolean): Comp[] {
  const seen = new Uint8Array(w * h);
  const out: Comp[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!pred(kind[i]) || seen[i]) continue;
    const pixels: number[] = [];
    const stack = [i];
    seen[i] = 1;
    let area = 0;
    let sx = 0;
    let sy = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    while (stack.length) {
      const p = stack.pop()!;
      pixels.push(p);
      const x = p % w;
      const y = (p / w) | 0;
      area++;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const ni = ny * w + nx;
          if (!pred(kind[ni]) || seen[ni]) continue;
          seen[ni] = 1;
          stack.push(ni);
        }
      }
    }
    out.push({ pixels, area, minX, maxX, minY, maxY, cx: sx / area, cy: sy / area });
  }
  return out;
}

/** Label each solid pixel: 1 body, 2 left leg, 3 right leg, 4 left wing, 5 right wing. */
export function segmentBug(px: Uint8ClampedArray, w: number, h: number, flying: boolean): Uint8Array {
  const solid = 36;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = px[i * 4 + 3] >= solid ? 1 : 0;

  let top = h;
  let bot = -1;
  let minX = w;
  let maxX = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      if (y < top) top = y;
      if (y > bot) bot = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  const kind = new Uint8Array(w * h);
  if (bot < top) return kind;

  const dist = distanceToEdge(mask, w, h);
  let maxD = 0;
  for (let i = 0; i < w * h; i++) if (dist[i] > maxD && dist[i] < 1e5) maxD = dist[i];
  // Thick interiors stay the body. Thin legs, and the outer shell that dilation restores, peel away.
  const radius = Math.max(6, Math.min(36, Math.round(maxD * 0.34)));
  const core = new Uint8Array(w * h);
  let br = 0;
  let bg = 0;
  let bb = 0;
  let bn = 0;
  let cx = 0;
  for (let i = 0; i < w * h; i++) {
    if (dist[i] < radius) continue;
    core[i] = 1;
    br += px[i * 4];
    bg += px[i * 4 + 1];
    bb += px[i * 4 + 2];
    bn++;
    cx += i % w;
  }
  br /= bn || 1;
  bg /= bn || 1;
  bb /= bn || 1;
  cx = bn ? cx / bn : w / 2;
  const grown = dilateMask(core, w, h, Math.max(2, radius - 1));
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    kind[i] = grown[i] ? 1 : 2;
  }

  const bodyH = Math.max(1, bot - top + 1);
  const torso = Math.max(8, (maxX - minX) * 0.22);

  if (flying) {
    let wr = 0;
    let wg = 0;
    let wb = 0;
    let wn = 0;
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue;
      const x = i % w;
      const y = (i / w) | 0;
      const relY = (y - top) / bodyH;
      if (relY > 0.46 || Math.abs(x - cx) < torso) continue;
      const dBody = Math.hypot(px[i * 4] - br, px[i * 4 + 1] - bg, px[i * 4 + 2] - bb);
      if (dBody < 22) continue;
      wr += px[i * 4];
      wg += px[i * 4 + 1];
      wb += px[i * 4 + 2];
      wn++;
    }
    if (wn > 80) {
      wr /= wn;
      wg /= wn;
      wb /= wn;
      for (let i = 0; i < w * h; i++) {
        if (!mask[i]) continue;
        const x = i % w;
        const y = (i / w) | 0;
        const relY = (y - top) / bodyH;
        if (relY > 0.6 || Math.abs(x - cx) < torso * 0.5) continue;
        const dBody = Math.hypot(px[i * 4] - br, px[i * 4 + 1] - bg, px[i * 4 + 2] - bb);
        const dWing = Math.hypot(px[i * 4] - wr, px[i * 4 + 1] - wg, px[i * 4 + 2] - wb);
        if (dBody > 16 && dWing + 6 < dBody) kind[i] = x < cx ? 4 : 5;
      }
    }

    // Two real wing plates, not a hive's escorting bugs.
    // Wing sheets stay thin. A bee sitting on the balloon is as thick as the body.
    const plates = (label: number) =>
      components(kind, w, h, (value) => value === label).filter(
        (comp) => comp.area > w * h * 0.02 && comp.maxX - comp.minX > w * 0.12,
      );
    const bulky = (label: number) =>
      plates(label).some((comp) => {
        let md = 0;
        for (const p of comp.pixels) if (dist[p] > md) md = dist[p];
        return md > radius * 2.02;
      });
    if (!plates(4).length || !plates(5).length || bulky(4) || bulky(5)) {
      for (let i = 0; i < w * h; i++) {
        if (kind[i] >= 4) kind[i] = 1;
      }
    }
  }

  const minLeg = Math.max(18, w * h * 0.0012);
  let hasWings = false;
  if (flying) {
    for (let i = 0; i < kind.length; i++) {
      if (kind[i] >= 4) {
        hasWings = true;
        break;
      }
    }
  }
  for (const comp of components(kind, w, h, (label) => label === 2 || label === 3)) {
    const bw = comp.maxX - comp.minX + 1;
    const bh = comp.maxY - comp.minY + 1;
    const fill = comp.area / Math.max(1, bw * bh);
    const relY = (comp.cy - top) / bodyH;
    let fat = 0;
    let md = 0;
    for (const p of comp.pixels) {
      if (dist[p] > md) md = dist[p];
      if (dist[p] >= radius * 0.62) fat++;
    }
    const speck = comp.area < minLeg;
    const antenna = relY < 0.22 && comp.area < w * h * 0.012;
    // Folded wings on a walker stay on the back.
    const foldedWing = !flying && relY < 0.4 && fill > 0.38 && comp.area > w * h * 0.012 && bw > bh * 0.45;
    // Claws and mandibles are thick. Legs stay thin even when they are long.
    const chunky = fat > comp.area * 0.14 && md >= radius * 0.7 && comp.area > w * h * 0.008;
    // Front claws are wider than they are tall and sit above the walking legs.
    const claw = !flying && relY < 0.24 && bw >= bh * 0.85 && fill > 0.32 && comp.area > w * h * 0.008;
    // A web, crate strap, proboscis, or mouth that crosses the middle stays on the body.
    const midline = comp.minX < cx && comp.maxX > cx;
    const innerGap = comp.cx < cx ? cx - comp.maxX : comp.minX - cx;
    const reach = comp.cx < cx ? cx - comp.minX : comp.maxX - cx;
    // Mandibles and fangs stay close to the head. Walking feet reach farther out.
    const mandible =
      !flying &&
      ((innerGap < 8 && comp.area > minLeg * 4) ||
        (relY > 0.74 && innerGap < torso * 0.42 && reach < torso * 1.45 && fill >= 0.4 && comp.area > w * h * 0.012));
    // Wing tips the color pass missed are sparse and high. They should flap, not step.
    const wingTip = flying && hasWings && fill < 0.16 && relY < 0.42 && comp.area > minLeg;
    if (speck || antenna || foldedWing || chunky || claw || midline || mandible) {
      for (const p of comp.pixels) kind[p] = 1;
    } else if (wingTip) {
      const label = comp.cx < cx ? 4 : 5;
      for (const p of comp.pixels) kind[p] = label;
    } else {
      const label = comp.cx < cx ? 2 : 3;
      for (const p of comp.pixels) kind[p] = label;
    }
  }

  // A hive or other wingless flyer keeps its escorting bugs on the body and just hovers.
  if (flying) {
    let wings = 0;
    for (let i = 0; i < w * h; i++) if (kind[i] >= 4) wings++;
    if (!wings) {
      for (let i = 0; i < w * h; i++) if (kind[i] === 2 || kind[i] === 3) kind[i] = 1;
    }
  }

  // Soft fringe pixels keep the label of the nearest solid neighbor so edges don't tear.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (kind[i] || px[i * 4 + 3] < 8) continue;
      let found = 0;
      for (let rad = 1; rad <= 2 && !found; rad++) {
        for (let dy = -rad; dy <= rad && !found; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const label = kind[ny * w + nx];
            if (label) {
              found = label;
              break;
            }
          }
        }
      }
      kind[i] = found || 1;
    }
  }
  return kind;
}

function layerFrom(px: Uint8ClampedArray, kind: Uint8Array, w: number, h: number, label: number): HTMLCanvasElement | null {
  let count = 0;
  const canvas = makeCanvas(w, h);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    if (kind[i] !== label) continue;
    count++;
    const o = i * 4;
    image.data[o] = px[o];
    image.data[o + 1] = px[o + 1];
    image.data[o + 2] = px[o + 2];
    image.data[o + 3] = px[o + 3];
  }
  if (!count) return null;
  g.putImageData(image, 0, 0);
  return canvas;
}

function pivotOf(kind: Uint8Array, w: number, h: number, label: number, cx: number): { x: number; y: number } {
  let best = Infinity;
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (kind[y * w + x] !== label) continue;
      const d = Math.abs(x - cx);
      if (d + 0.01 < best) {
        best = d;
        sx = x;
        sy = y;
        n = 1;
      } else if (Math.abs(d - best) < 1.2) {
        sx += x;
        sy += y;
        n++;
      }
    }
  }
  if (!n) return { x: cx, y: h / 2 };
  return { x: sx / n, y: sy / n };
}

function bodyCenter(kind: Uint8Array, w: number, h: number): number {
  let sx = 0;
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (kind[i] !== 1) continue;
    sx += i % w;
    n++;
  }
  return n ? sx / n : w / 2;
}

export function articulateBug(
  key: string,
  source: CanvasImageSource,
  width: number,
  height: number,
  flying: boolean,
  /** Unwashed, unarmored sprite used only to label parts. A color wash or silver armor hides pale moth wings. */
  mask?: CanvasImageSource,
): BugLayers {
  const hit = cache.get(key);
  if (hit) return hit;
  const image = raster(source, width, height);
  const labeled = mask && mask !== source ? raster(mask, width, height) : image;
  const kind = segmentBug(labeled.data, width, height, flying);
  const cx = bodyCenter(kind, width, height);
  const layers: BugLayers = {
    width,
    height,
    body: layerFrom(image.data, kind, width, height, 1) ?? makeCanvas(width, height),
    leftLeg: layerFrom(image.data, kind, width, height, 2),
    rightLeg: layerFrom(image.data, kind, width, height, 3),
    leftWing: layerFrom(image.data, kind, width, height, 4),
    rightWing: layerFrom(image.data, kind, width, height, 5),
    leftLegPivot: pivotOf(kind, width, height, 2, cx),
    rightLegPivot: pivotOf(kind, width, height, 3, cx),
    leftWingPivot: pivotOf(kind, width, height, 4, cx),
    rightWingPivot: pivotOf(kind, width, height, 5, cx),
  };
  cache.set(key, layers);
  return layers;
}

export function bugLayersReady(layers: BugLayers): boolean {
  return Boolean(layers.leftLeg || layers.rightLeg || layers.leftWing || layers.rightWing);
}
