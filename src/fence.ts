/**
 * Fence rows drawn as walls standing in the yard. A row is painted once into an offscreen canvas for each
 * combination of material and segment damage stages; per frame it costs one drawImage.
 */

import { W, type FenceMaterial } from "./data";
import { drawCastSilhouette, groundShadow, makeSilhouette } from "./depth";
import { FENCE_LEFT, FENCE_SEGMENTS, segmentCenter } from "./fenceWear";
import { laneLeftX, laneRightX, laneWidth, pieceScale } from "./yard";

type G = CanvasRenderingContext2D;
type RGB = [number, number, number];
type Pt = [number, number];

const ABOVE = 54;
const BELOW = 44;
/** Ground line, measured below the row's gameplay y, so chewing bugs overlap only the top of the wall. */
const BASE = 14;
const FACE = 36;
const CAP = 11;

const SEG_DY = [0, -2, 1.5, -1, 1];
const SEG_DH = [0, 2, -1.5, 1, -1];

interface Seg {
  i: number;
  x0: number;
  x1: number;
  ground: number;
  face: number;
  stage: number;
}

const hash = (n: number): number => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const col = (c: RGB, k = 1, a = 1): string =>
  `rgba(${Math.min(255, Math.round(c[0] * k))},${Math.min(255, Math.round(c[1] * k))},${Math.min(255, Math.round(c[2] * k))},${a})`;

function path(g: G, pts: Pt[]): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}

function fillPoly(g: G, pts: Pt[], fill: string | CanvasGradient, stroke?: string, width = 0.8): void {
  path(g, pts);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  }
}

function rect(g: G, x: number, y: number, w: number, h: number, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}

/** Indices 0..n-1 in the order they break, so a later stage always includes the earlier losses. */
function breakOrder(n: number, seed: number, bias: (i: number) => number = () => 0): number[] {
  return Array.from({ length: n }, (_, i) => i).sort((a, b) => hash(seed + a * 7.7) + bias(a) - (hash(seed + b * 7.7) + bias(b)));
}

/** A jagged crack from (x, y0) down to y1: dark split with a lit lower lip. */
function crack(g: G, x: number, y0: number, y1: number, seed: number, width: number): void {
  const pts: Pt[] = [[x, y0]];
  const steps = 5;
  for (let k = 1; k <= steps; k++) {
    pts.push([x + (hash(seed + k) - 0.5) * 11 + k * 0.8, y0 + ((y1 - y0) * k) / steps]);
  }
  const trace = (dx: number) => {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px + dx, py) : g.moveTo(px + dx, py)));
    g.stroke();
  };
  g.save();
  // Cracks only mark material that is still there.
  g.globalCompositeOperation = "source-atop";
  g.lineJoin = "miter";
  g.strokeStyle = "rgba(255,246,220,0.55)";
  g.lineWidth = width * 0.6;
  trace(width * 0.8);
  g.strokeStyle = "rgba(12,8,4,0.92)";
  g.lineWidth = width;
  trace(0);
  g.lineWidth = width * 0.55;
  g.beginPath();
  g.moveTo(pts[2]![0], pts[2]![1]);
  g.lineTo(pts[2]![0] - 6, pts[2]![1] + 3);
  g.lineTo(pts[2]![0] - 9, pts[2]![1] + 7);
  g.stroke();
  g.restore();
}

/** Ragged dark opening where something has been knocked out. */
function hole(g: G, x: number, y: number, w: number, h: number, seed: number): void {
  const j = (k: number) => (hash(seed + k * 3.3) - 0.5) * 3.4;
  const pts: Pt[] = [
    [x + j(1), y + j(2)],
    [x + w * 0.45, y + j(3)],
    [x + w + j(4), y + j(5) * 0.5],
    [x + w + j(6) * 0.5, y + h * 0.55],
    [x + w + j(7), y + h],
    [x + w * 0.5, y + h + j(8) * 0.5],
    [x + j(9), y + h + j(10) * 0.5],
    [x + j(11), y + h * 0.5],
  ];
  fillPoly(g, pts, "#130e0a", "rgba(8,5,3,0.9)", 1);
  rect(g, x + 1, y + 1, w - 2, 2.4, "rgba(0,0,0,0.7)");
  rect(g, x + 1.5, y + h - 2.2, w - 3, 1.6, "rgba(230,214,180,0.4)");
}

/** A torn opening that shows the lawn behind the wall, rimmed so it reads as damage rather than a bug. */
function punch(g: G, cx: number, cy: number, r: number, seed: number, rim: string): void {
  const pts: Pt[] = Array.from({ length: 9 }, (_, k) => {
    const a = (k / 9) * Math.PI * 2;
    const rr = r * (k % 2 ? 0.55 + hash(seed + k) * 0.3 : 0.95 + hash(seed + k) * 0.4);
    return [cx + Math.cos(a) * rr * 1.15, cy + Math.sin(a) * rr * 0.9] as Pt;
  });
  g.save();
  g.globalCompositeOperation = "destination-out";
  fillPoly(g, pts, "#000");
  g.restore();
  fillPoly(g, pts, "rgba(10,14,10,0.38)", rim, 1.8);
}

/* ---------- Loose pieces lying on the grass ---------- */

const WOOD_PICKET: RGB = [214, 180, 122];
const WOOD_PLANK: RGB = [178, 122, 64];
const STONE: RGB = [160, 156, 148];
const STEEL: RGB = [146, 160, 176];
const GLASS: RGB = [134, 236, 220];

function piece(g: G, material: FenceMaterial, x: number, y: number, r: number, seed: number, shadow = 0.6): void {
  const n = hash(seed);
  const n2 = hash(seed + 4.2);
  groundShadow(g, x + r * 0.45, y + r * 0.35, r * (material === "picket" || material === "plank" ? 2 : 1.5), r * 0.8, shadow);
  g.save();
  g.translate(x, y);
  if (material === "stone") {
    const pts: Pt[] = [];
    const sides = 6;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + n * 2;
      const rr = r * (0.75 + hash(seed + k) * 0.55);
      pts.push([Math.cos(a) * rr * 1.15, Math.sin(a) * rr * 0.8]);
    }
    fillPoly(g, pts, col(STONE, 0.66 + n2 * 0.2), "rgba(24,20,16,0.85)", 0.9);
    fillPoly(g, pts.map(([px, py]) => [px * 0.68 - 0.6, py * 0.55 - r * 0.28] as Pt), col(STONE, 1.05 + n2 * 0.25));
  } else if (material === "picket" || material === "plank") {
    const wood = material === "picket" ? WOOD_PICKET : WOOD_PLANK;
    const len = r * (2.6 + n * 1.8);
    const th = r * (material === "plank" ? 1.05 : 0.8);
    g.rotate((n2 - 0.5) * 1.5);
    const board: Pt[] = [[-len / 2, -th / 2], [len / 2 - 2, -th / 2], [len / 2 + 2, -th * 0.1], [len / 2 - 1, 0], [len / 2 + 1, th / 2], [-len / 2 + 2, th / 2], [-len / 2 - 2, 0]];
    fillPoly(g, board.map(([px, py]) => [px, py + 1.8] as Pt), col(wood, 0.45));
    fillPoly(g, board, col(wood, 0.82 + n * 0.3), "rgba(40,22,8,0.85)", 0.8);
    rect(g, -len / 2 + 1, -th / 2 + 0.5, len - 4, 1.2, "rgba(255,240,205,0.6)");
  } else if (material === "steel") {
    g.rotate((n2 - 0.5) * 1.8);
    const s = r * 1.3;
    const plate: Pt[] = [[-s, -s * 0.35], [s * 0.6, -s * 0.6], [s * 1.1, s * 0.25], [-s * 0.3, s * 0.5]];
    fillPoly(g, plate.map(([px, py]) => [px, py + 1.6] as Pt), "#2a3038");
    fillPoly(g, plate, col(STEEL, 0.8 + n * 0.35), "rgba(14,18,24,0.9)", 0.9);
    fillPoly(g, [[-s, -s * 0.35], [s * 0.6, -s * 0.6], [-s * 0.1, -s * 0.05]], "rgba(235,244,255,0.5)");
    if (n > 0.55) rect(g, -s * 0.2, 0, s * 0.7, 1.6, "#9a5830");
  } else {
    groundShadow(g, 0, 0, r * 2.2, r * 1.3, 0);
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, r * 2.2);
    halo.addColorStop(0, "rgba(126,255,230,0.45)");
    halo.addColorStop(1, "rgba(126,255,230,0)");
    rect(g, -r * 2.2, -r * 2.2, r * 4.4, r * 4.4, halo);
    g.rotate(n2 * Math.PI * 2);
    const shard: Pt[] = [[-r * 1.2, r * 0.5], [r * 0.2, -r * 1.3], [r * 1.3, r * 0.4]];
    fillPoly(g, shard, col(GLASS, 0.8 + n * 0.3), "rgba(16,70,72,0.9)", 0.9);
    fillPoly(g, [[-r * 1.2, r * 0.5], [r * 0.2, -r * 1.3], [r * 0.1, r * 0.1]], "rgba(240,255,252,0.7)");
  }
  g.restore();
}

/** Pieces knocked out of a damaged segment, lying in front of its base. */
function fallenPieces(g: G, material: FenceMaterial, s: Seg): void {
  const count = [0, 4, 7, 11][s.stage] ?? 0;
  for (let k = 0; k < count; k++) {
    const seed = s.i * 97 + k * 13.1 + material.length;
    const x = s.x0 + 6 + hash(seed + 1) * (s.x1 - s.x0 - 12);
    const y = s.ground + 4 + hash(seed + 2) * (s.stage >= 3 ? 12 : 9);
    const r = 2.6 + hash(seed + 3) * (s.stage >= 2 ? 3 : 2);
    piece(g, material, x, y, r, seed);
  }
}

/* ---------- Ground dressing ---------- */

function dirtFooting(g: G, s: Seg, spread: number): void {
  const pts: Pt[] = [[s.x0 - 2, s.ground - 3], [s.x1 + 2, s.ground - 3]];
  for (let x = s.x1 + 2; x >= s.x0 - 2; x -= 8) pts.push([x, s.ground + 3 + spread + hash(x * 1.7) * 4.5]);
  fillPoly(g, pts, "#6b4f31");
  for (let k = 0; k < 16; k++) {
    const x = s.x0 + hash(s.i * 31 + k) * (s.x1 - s.x0);
    const y = s.ground + hash(s.i * 37 + k * 2) * (4 + spread);
    rect(g, x, y, 2.2, 1.6, k % 3 ? "#8d6f49" : "#3f2d1b");
  }
}

function tufts(g: G, x0: number, x1: number, ground: number, seed: number, step: number): void {
  for (let x = x0 + 2; x < x1 - 2; x += step) {
    const n = hash(seed + x * 0.37);
    if (n < 0.3) continue;
    const px = x + (hash(x * 2.1) - 0.5) * 5;
    const py = ground + 4 + hash(x * 3.3) * 3;
    const tall = 5 + n * 6;
    for (let b = -2; b <= 2; b++) {
      const lean = b * 2.1 + (hash(x + b) - 0.5) * 2;
      const h = tall * (1 - Math.abs(b) * 0.2);
      fillPoly(g, [[px + b * 1.2 - 1, py], [px + b * 1.2 + lean, py - h], [px + b * 1.2 + 1.2, py]], b < 0 ? "#86ad45" : b === 0 ? "#6f9a38" : "#4c7429");
    }
  }
}

/* ---------- Posts and pillars ---------- */

const POST: Record<FenceMaterial, { w: number; extra: number; front: RGB; top: RGB }> = {
  picket: { w: 11, extra: 8, front: [190, 154, 100], top: [244, 217, 160] },
  plank: { w: 12, extra: 9, front: [134, 90, 48], top: [222, 176, 108] },
  stone: { w: 15, extra: 8, front: [138, 133, 124], top: [204, 199, 184] },
  steel: { w: 10, extra: 8, front: [104, 116, 132], top: [220, 230, 242] },
  glowglass: { w: 10, extra: 9, front: [62, 118, 122], top: [214, 255, 246] },
};

function post(g: G, material: FenceMaterial, x: number, ground: number, stage: number, seed: number): void {
  const spec = POST[material];
  const full = FACE + spec.extra;
  const broken = stage >= 3;
  const h = broken ? full * (0.35 + hash(seed) * 0.3) : full;
  const w = spec.w;
  const top = ground - h;
  const lean = stage >= 2 && material !== "stone" ? (hash(seed + 2) - 0.5) * (broken ? 0.34 : 0.14) : 0;
  g.save();
  g.translate(x, ground);
  g.rotate(lean);
  g.translate(-x, -ground);
  const left = x - w / 2;
  fillPoly(g, [[left + w, top], [left + w + 4, top - 3], [left + w + 4, ground - 2], [left + w, ground + 1]], col(spec.front, 0.45), "rgba(16,10,4,0.8)");
  const front = g.createLinearGradient(left, 0, left + w, 0);
  front.addColorStop(0, col(spec.front, 1.24));
  front.addColorStop(0.55, col(spec.front, 1));
  front.addColorStop(1, col(spec.front, 0.76));
  if (broken) {
    fillPoly(g, [[left, ground + 1], [left, top + 3], [left + w * 0.3, top - 3], [left + w * 0.55, top + 4], [left + w * 0.8, top - 1], [left + w, top + 2], [left + w, ground + 1]], front, "rgba(16,10,4,0.85)");
  } else {
    fillPoly(g, [[left, top], [left + w, top], [left + w, ground + 1], [left, ground + 1]], front, "rgba(16,10,4,0.8)");
  }
  if (material === "stone") {
    g.strokeStyle = "rgba(40,36,30,0.75)";
    g.lineWidth = 1.2;
    for (let y = ground - 9; y > top + 4; y -= 9) {
      g.beginPath();
      g.moveTo(left, y);
      g.lineTo(left + w, y);
      g.stroke();
      rect(g, left + 1, y + 1, w - 2, 1.2, "rgba(255,250,232,0.35)");
    }
  }
  if (!broken) {
    g.save();
    if (stage >= 2 && material === "stone") {
      g.translate(x, top);
      g.rotate((hash(seed + 5) - 0.5) * 0.3);
      g.translate(-x + 1.5, -top + 1);
    }
    const o = material === "stone" ? 2 : 1.2;
    fillPoly(g, [[left - o, top], [left - o + 4, top - 6], [left + w + o + 4, top - 6], [left + w + o, top]], col(spec.top), "rgba(16,10,4,0.75)");
    rect(g, left - o, top, w + o * 2, 3.4, col(spec.top, 0.68));
    fillPoly(g, [[left + w + o, top], [left + w + o + 4, top - 6], [left + w + o + 4, top - 2.6], [left + w + o, top + 3.4]], col(spec.top, 0.45));
    rect(g, left - o + 4, top - 6, w + o * 2 - 1, 1.2, "rgba(255,255,255,0.65)");
    g.restore();
  }
  if (stage >= 2) crack(g, x - 1, top + 3, ground - 4, seed + 9, 1.4);
  g.restore();
}

/** Lit top surface of a wall section plus its front lip. */
function capSlab(g: G, x0: number, x1: number, faceTop: number, color: RGB, seed: number): void {
  const top = g.createLinearGradient(0, faceTop - CAP, 0, faceTop);
  top.addColorStop(0, col(color, 0.9));
  top.addColorStop(1, col(color, 1.08));
  fillPoly(g, [[x0, faceTop], [x0 + 3, faceTop - CAP], [x1 + 3, faceTop - CAP], [x1, faceTop]], top, "rgba(30,24,16,0.8)");
  rect(g, x0 + 3.5, faceTop - CAP + 0.5, x1 - x0 - 1, 1.4, "rgba(255,255,255,0.5)");
  rect(g, x0, faceTop, x1 - x0, 3.8, col(color, 0.66 + hash(seed) * 0.08));
  rect(g, x0, faceTop, x1 - x0, 1, col(color, 1.15));
  rect(g, x0, faceTop + 3.8, x1 - x0, 1.8, "rgba(10,6,2,0.45)");
}

/* ---------- Standing segments ---------- */

function stoneSegment(g: G, s: Seg): void {
  const faceTop = s.ground - s.face;
  const courseH = s.face / 3;
  const blocks: { x: number; y: number; w: number; course: number }[] = [];
  for (let c = 0; c < 3; c++) {
    let x = s.x0;
    let k = 0;
    while (x < s.x1 - 1) {
      let w = 17 + hash(s.i * 53 + c * 11 + k) * 9;
      if (k === 0 && c === 1) w *= 0.55;
      if (s.x1 - x - w < 9) w = s.x1 - x;
      blocks.push({ x, y: faceTop + c * courseH, w, course: c });
      x += w;
      k++;
    }
  }
  const order = breakOrder(blocks.length, s.i * 19 + 2, (i) => (blocks[i]!.course - 1) * 0.55);
  const gone = new Set(order.slice(0, [0, 3, 5, 8][s.stage]));
  const loose = new Set(order.slice(gone.size, gone.size + [0, 2, 2, 1][s.stage]!));

  const capW = (s.x1 - s.x0) / 3;
  const capOrder = breakOrder(3, s.i * 29 + 1);
  const capGone = new Set(capOrder.slice(0, [0, 0, 1, 3][s.stage]));
  const capLoose = capOrder[[0, 0, 1, 3][s.stage]!];
  const capOver = (x: number) => !capGone.has(Math.max(0, Math.min(2, Math.floor((x - s.x0) / capW))));
  const heldUp = (b: (typeof blocks)[number]): boolean => {
    const mid = b.x + b.w / 2;
    if (b.course === 0) return capOver(mid);
    return blocks.some((a, i) => a.course === b.course - 1 && a.x < mid && a.x + a.w > mid && (!gone.has(i) || heldUp(a)));
  };

  blocks.forEach((b, i) => {
    if (gone.has(i)) {
      if (heldUp(b)) hole(g, b.x + 1, b.y + 0.5, b.w - 2, courseH - 0.5, s.i * 7 + i);
      return;
    }
    const n = hash(s.i * 71 + i * 5.3);
    const tint: RGB = n > 0.72 ? [172, 152, 128] : n > 0.44 ? STONE : n > 0.2 ? [140, 143, 148] : [182, 174, 160];
    const k = 0.86 + hash(i * 9.1 + s.i) * 0.28;
    rect(g, b.x, b.y, b.w + 0.3, courseH + 0.3, "#4a443b");
    g.save();
    if (loose.has(i)) {
      rect(g, b.x + 1, b.y + 1, b.w - 2, courseH - 1.5, "#130e0a");
      g.translate(b.x + b.w / 2, b.y + courseH / 2);
      g.rotate((n - 0.5) * 0.5);
      g.translate(-b.x - b.w / 2 + (n > 0.5 ? 2.5 : -2.5), -b.y - courseH / 2 + 3.2);
      rect(g, b.x + 2.5, b.y + 3, b.w - 2, courseH - 1.5, "rgba(0,0,0,0.55)");
    }
    const x = b.x + 0.8;
    const y = b.y + 0.8;
    const w = b.w - 1.6;
    const h = courseH - 1.5;
    g.beginPath();
    g.roundRect(x, y, w, h, 2.2);
    g.fillStyle = col(tint, k);
    g.fill();
    rect(g, x + 1, y + 0.4, w - 2, 1.7, col(tint, k * 1.38));
    rect(g, x + 0.3, y + 1.5, 1.4, h - 3, col(tint, k * 1.2));
    rect(g, x + 1, y + h - 2.1, w - 2, 1.8, col(tint, k * 0.6));
    rect(g, x + w - 1.6, y + 1.5, 1.3, h - 3, col(tint, k * 0.7));
    for (let d = 0; d < 4; d++) {
      rect(g, x + 2 + hash(i + d * 3.7) * (w - 5), y + 2 + hash(i * 2 + d) * (h - 4.5), 1.4, 1.1, d % 2 ? col(tint, k * 0.7) : col(tint, k * 1.22));
    }
    if (b.course === 2 && n > 0.6) rect(g, x + 1, y + h - 2.6, w * 0.45, 2.4, "rgba(96,132,52,0.75)");
    g.restore();
  });

  for (let c = 0; c < 3; c++) {
    const x = s.x0 + c * capW;
    if (capGone.has(c)) continue;
    g.save();
    if (s.stage >= 1 && c === capLoose) {
      const tilt = hash(s.i + c * 5) > 0.5 ? 0.2 : -0.2;
      g.translate(x + capW / 2, faceTop);
      g.rotate(tilt);
      g.translate(-x - capW / 2, -faceTop + 3);
    }
    capSlab(g, x + 0.6, x + capW - 0.6, faceTop, [182, 176, 160], s.i * 3 + c);
    g.restore();
  }

  if (s.stage >= 1) crack(g, s.x0 + 16 + hash(s.i * 3) * 40, faceTop + 1, s.ground - (s.stage === 1 ? 9 : 1), s.i * 41, s.stage === 1 ? 1.4 : 2.6);
  if (s.stage >= 3) crack(g, s.x0 + 8 + hash(s.i * 5) * 50, faceTop + courseH, s.ground - 1, s.i * 43, 2.2);
}

function picketSegment(g: G, s: Seg): void {
  const n = 6;
  const step = (s.x1 - s.x0) / n;
  const order = breakOrder(n, s.i * 23 + 5);
  const missing = new Set(order.slice(0, [0, 1, 2, 3][s.stage]));
  const snapped = new Set(order.slice(missing.size, missing.size + [0, 1, 2, 3][s.stage]!));
  const tilted = order[missing.size + snapped.size];

  const rail = (x0: number, x1: number, y: number, tilt = 0) => {
    g.save();
    g.translate(x0, y);
    g.rotate(tilt);
    const w = x1 - x0;
    rect(g, 0, -3, w, 3.2, col(WOOD_PICKET, 1.14));
    rect(g, 0, 0.2, w, 4.8, col(WOOD_PICKET, 0.68));
    rect(g, 0, 4.6, w, 1.4, "rgba(30,16,4,0.6)");
    g.restore();
  };
  const railTop = s.ground - s.face * 0.8;
  const railLow = s.ground - s.face * 0.3;
  if (s.stage >= 3) {
    rail(s.x0, s.x0 + 22, railTop, 0.42);
    rail(s.x1 - 18, s.x1, railTop + 8, -0.3);
    rail(s.x0, s.x0 + (s.x1 - s.x0) * 0.55, railLow, 0.08);
    rail(s.x0 + (s.x1 - s.x0) * 0.66, s.x1, railLow + 2, -0.06);
  } else if (s.stage === 2) {
    rail(s.x0, s.x0 + (s.x1 - s.x0) * 0.42, railTop, 0.14);
    rail(s.x0 + (s.x1 - s.x0) * 0.6, s.x1, railTop + 3, -0.1);
    rail(s.x0, s.x1, railLow);
  } else {
    rail(s.x0, s.x1, railTop);
    rail(s.x0, s.x1, railLow);
  }

  for (let k = 0; k < n; k++) {
    if (missing.has(k)) continue;
    const r = hash(s.i * 61 + k * 4.4);
    const w = 8.6;
    const x = s.x0 + step * k + step / 2 + 1;
    const isSnapped = snapped.has(k);
    const h = isSnapped ? s.face * (s.stage >= 3 ? 0.22 + r * 0.24 : 0.42 + r * 0.24) : s.face + 4 + (r - 0.5) * 4;
    g.save();
    g.translate(x, s.ground);
    if (s.stage >= 1 && k === tilted) g.rotate(r > 0.5 ? 0.3 : -0.3);
    else g.rotate((r - 0.5) * 0.04);
    const tone = 0.9 + r * 0.22;
    const top: Pt[] = isSnapped
      ? [[-w / 2, -h + 2], [-w * 0.2, -h - 5], [0, -h + 3], [w * 0.22, -h - 2], [w / 2, -h + 4]]
      : [[-w / 2, -h + 5], [0, -h - 1], [w / 2, -h + 5]];
    fillPoly(g, [[w / 2, top[top.length - 1]![1]], [w / 2 + 3, top[top.length - 1]![1] - 2.4], [w / 2 + 3, -1.5], [w / 2, 1]], col(WOOD_PICKET, 0.48));
    const body = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    body.addColorStop(0, col(WOOD_PICKET, tone * 1.18));
    body.addColorStop(0.5, col(WOOD_PICKET, tone));
    body.addColorStop(1, col(WOOD_PICKET, tone * 0.82));
    fillPoly(g, [[-w / 2, 1], ...top, [w / 2, 1]], body, "rgba(52,28,8,0.9)", 0.9);
    if (!isSnapped) {
      fillPoly(g, [[-w / 2, -h + 5], [0, -h - 1], [3, -h - 3], [w / 2 + 3, -h + 2.6], [w / 2, -h + 5], [0, -h + 0.6]], col(WOOD_PICKET, 1.34), "rgba(52,28,8,0.7)", 0.6);
    }
    rect(g, -1.4 + r * 2.4, -h + 8, 0.9, h - 11, "rgba(80,46,16,0.4)");
    for (const ny of [railTop, railLow]) {
      if (ny - s.ground > -h + 4) rect(g, -1, ny - s.ground + 0.6, 2, 2, "#3b2a1a");
    }
    g.restore();
  }
  if (s.stage >= 2) crack(g, s.x0 + 12 + hash(s.i) * 44, s.ground - s.face * 0.8, s.ground - 3, s.i * 47, 1.5);
}

function plankSegment(g: G, s: Seg): void {
  const faceTop = s.ground - s.face;
  const boardH = (s.face - 3) / 3;
  const w = s.x1 - s.x0;
  const boardY = (c: number) => faceTop + 3 + c * boardH;
  const flip = hash(s.i * 13) > 0.5;
  const at = (f: number) => s.x0 + w * (flip ? 1 - f : f);

  const board = (x0: number, x1: number, y: number, seed: number, jagLeft: boolean, jagRight: boolean, tilt = 0) => {
    if (x1 - x0 < 3) return;
    const tone = 0.88 + hash(seed) * 0.3;
    g.save();
    g.translate(x0, y);
    g.rotate(tilt);
    const len = x1 - x0;
    const h = boardH - 1;
    const pts: Pt[] = [[0, 0], [len, 0]];
    if (jagRight) pts.push([len - 6, h * 0.3], [len + 2, h * 0.6], [len - 4, h]);
    else pts.push([len, h]);
    pts.push([0, h]);
    if (jagLeft) pts.push([6, h * 0.66], [-2, h * 0.38], [4, h * 0.2]);
    fillPoly(g, pts, col(WOOD_PLANK, tone), "rgba(42,22,6,0.9)", 0.9);
    rect(g, 2, 0.6, len - 6, 1.5, col(WOOD_PLANK, tone * 1.4));
    rect(g, 2, h - 2, len - 6, 1.6, col(WOOD_PLANK, tone * 0.62));
    rect(g, 4 + hash(seed + 1) * 10, h * 0.42, len * 0.45, 0.9, col(WOOD_PLANK, tone * 0.68));
    rect(g, len * 0.45, h * 0.66, len * 0.35, 0.8, col(WOOD_PLANK, tone * 0.72));
    for (const nx of [jagLeft ? -10 : 3.5, jagRight ? -10 : len - 5]) {
      if (nx > 0) rect(g, nx, h * 0.38, 2, 2, "#2c2a28");
    }
    g.restore();
  };
  const backing = (x: number, y: number, width: number) => {
    rect(g, x, y, width, boardH + 0.5, "#24160a");
    rect(g, x, y, width, 2, "rgba(0,0,0,0.6)");
  };

  for (let c = 0; c < 3; c++) {
    const y = boardY(c);
    const seed = s.i * 17 + c * 5;
    if (s.stage === 0) {
      board(s.x0, s.x1, y, seed, false, false);
    } else if (s.stage === 1) {
      if (c === 0) {
        backing(at(0.62) - 9, y, 18);
        board(s.x0, at(0.62) - 8, y, seed, false, true);
        board(at(0.62) + 8, s.x1, y, seed + 1, true, false);
      } else if (c === 2) {
        backing(at(0.24) - 7, y, 14);
        board(s.x0, at(0.24) - 6, y, seed, false, true);
        board(at(0.24) + 6, s.x1, y + 1.5, seed + 1, true, false, 0.03);
      } else board(s.x0, s.x1, y, seed, false, false);
    } else if (s.stage === 2) {
      if (c === 0) {
        board(s.x0, s.x0 + w * 0.28, y, seed, false, true);
        board(s.x0 + w * 0.74, s.x1, y + 1, seed + 1, true, false);
      } else if (c === 1) {
        backing(s.x0 + w * 0.3, y, w * 0.42);
        board(s.x0, s.x0 + w * 0.36, y, seed, false, true);
        board(s.x0 + w * 0.66, s.x1, y, seed + 1, true, false);
      } else {
        backing(at(0.5) - 6, y, 12);
        board(s.x0, s.x0 + w * 0.46, y, seed, false, true);
        board(s.x0 + w * 0.56, s.x1, y + 1, seed + 1, true, false);
      }
    } else {
      if (c === 1) {
        board(s.x0, s.x0 + w * 0.2, y + 2, seed, false, true, 0.12);
        board(s.x0 + w * 0.82, s.x1, y + 4, seed + 1, true, false, -0.1);
      } else if (c === 2) {
        board(s.x0, s.x0 + w * 0.4, y, seed, false, true);
        board(s.x0 + w * 0.6, s.x1, y + 1, seed + 1, true, false);
      }
    }
  }

  if (s.stage <= 1) {
    capSlab(g, s.x0, s.x1, faceTop, [214, 164, 96], s.i);
  } else if (s.stage === 2) {
    capSlab(g, s.x0, s.x0 + w * 0.3, faceTop, [214, 164, 96], s.i);
    g.save();
    g.translate(s.x1, faceTop);
    g.rotate(-0.14);
    capSlab(g, -w * 0.3, 0, 2, [214, 164, 96], s.i + 1);
    g.restore();
  }
  if (s.stage >= 2) {
    board(at(0.3), at(0.3) + 34, boardY(0) + 2, s.i * 77, true, true, s.stage === 3 ? 0.62 : 0.34);
  }
  if (s.stage >= 1) crack(g, at(0.4), faceTop + 4, s.ground - 6, s.i * 51, s.stage === 1 ? 1.2 : 2);
}

/** Jagged top profile for sheet materials; `drop` is how far down (0..1 of the face) each point sits. */
function jaggedTop(s: Seg, drops: number[]): Pt[] {
  const faceTop = s.ground - s.face;
  return drops.map((d, k) => [s.x0 + ((s.x1 - s.x0) * k) / (drops.length - 1), faceTop + d * s.face] as Pt);
}

const SHEET_DROPS = [
  [0, 0],
  [0, 0],
  [0, 0, 0, 0.1, 0.46, 0.2, 0.52, 0.08, 0, 0],
  [0.18, 0.66, 0.34, 0.8, 0.5, 0.74, 0.28, 0.7, 0.56, 0.22],
];

function sheetProfile(s: Seg): Pt[] {
  const drops = SHEET_DROPS[s.stage]!;
  return jaggedTop(s, s.i % 2 ? [...drops].reverse() : drops);
}

/** Flange segments that survive along the flat parts of a sheet's top edge. */
function flange(g: G, s: Seg, color: RGB): void {
  const faceTop = s.ground - s.face;
  const w = s.x1 - s.x0;
  if (s.stage <= 1) capSlab(g, s.x0, s.x1, faceTop, color, s.i);
  else if (s.stage === 2) {
    const left = s.i % 2 ? 0.14 : 0.28;
    capSlab(g, s.x0, s.x0 + w * left, faceTop, color, s.i);
    g.save();
    g.translate(s.x1, faceTop);
    g.rotate(-0.12);
    capSlab(g, -w * (0.42 - left), 0, 1, color, s.i + 1);
    g.restore();
  } else {
    g.save();
    g.translate(s.x0 + 2, faceTop + s.face * 0.2);
    g.rotate(0.55);
    capSlab(g, 0, w * 0.34, 0, color, s.i);
    g.restore();
  }
}

function steelSegment(g: G, s: Seg): void {
  const faceTop = s.ground - s.face;
  const w = s.x1 - s.x0;
  const profile = sheetProfile(s);
  const outline: Pt[] = [...profile, [s.x1, s.ground], [s.x0, s.ground]];
  g.save();
  path(g, outline);
  g.clip();
  const sheet = g.createLinearGradient(0, faceTop, 0, s.ground);
  sheet.addColorStop(0, col(STEEL, 1.12));
  sheet.addColorStop(1, col(STEEL, 0.72));
  rect(g, s.x0, faceTop - 2, w, s.face + 3, sheet);
  for (let x = s.x0 + 3; x < s.x1 - 4; x += 9.4) {
    rect(g, x, faceTop, 2.8, s.face, "rgba(240,248,255,0.45)");
    rect(g, x + 2.8, faceTop, 1.2, s.face, "rgba(255,255,255,0.2)");
    rect(g, x + 4.6, faceTop, 2.6, s.face, "rgba(12,20,32,0.38)");
  }
  rect(g, s.x0, faceTop + s.face * 0.46, w, 3.6, col(STEEL, 0.62));
  rect(g, s.x0, faceTop + s.face * 0.46, w, 1.1, col(STEEL, 1.4));
  rect(g, s.x0, s.ground - 5, w, 5, col(STEEL, 0.5));
  rect(g, s.x0, s.ground - 5, w, 1.2, col(STEEL, 1.1));
  for (let x = s.x0 + 8; x < s.x1 - 4; x += 12) {
    for (const y of [faceTop + 7, s.ground - 8]) {
      rect(g, x, y, 2.8, 2.8, col(STEEL, 0.48));
      rect(g, x, y, 1.8, 1.4, col(STEEL, 1.55));
    }
  }
  if (s.stage >= 1) {
    for (let k = 0; k < s.stage + 1; k++) {
      const x = s.x0 + 10 + hash(s.i * 83 + k) * (w - 20);
      const y = faceTop + 8 + hash(s.i * 89 + k) * (s.face - 14);
      const dent = g.createRadialGradient(x - 2, y - 2, 0, x, y, 9);
      dent.addColorStop(0, "rgba(8,12,20,0.75)");
      dent.addColorStop(0.65, "rgba(8,12,20,0.25)");
      dent.addColorStop(0.82, "rgba(245,250,255,0.55)");
      dent.addColorStop(1, "rgba(245,250,255,0)");
      rect(g, x - 9, y - 9, 18, 18, dent);
      rect(g, x + 2, y + 3, 2.4, 7 + k * 2, "rgba(150,78,36,0.8)");
      rect(g, x - 1, y + 4, 1.6, 4 + k, "rgba(168,96,46,0.7)");
    }
  }
  g.restore();
  path(g, outline);
  g.strokeStyle = "rgba(16,22,30,0.9)";
  g.lineWidth = 1;
  g.stroke();
  if (s.stage >= 2) {
    g.beginPath();
    profile.forEach(([x, y], k) => (k ? g.lineTo(x, y + 1) : g.moveTo(x, y + 1)));
    g.strokeStyle = "rgba(238,246,255,0.95)";
    g.lineWidth = 1.5;
    g.stroke();
  }
  const tears = [0, 1, 2, 3][s.stage]!;
  for (let k = 0; k < tears; k++) {
    const x = s.x0 + 8 + ((hash(s.i * 3.9) * (w - 30) + k * 25) % (w - 26));
    const y = faceTop + (s.stage === 1 ? 9 : 13) + (k % 2) * 4;
    const hw = 11 + s.stage * 2;
    punch(g, x + hw / 2, y + 5, hw * 0.55, s.i * 5 + k, "rgba(226,236,248,0.95)");
    fillPoly(g, [[x, y], [x + hw * 0.4, y - 4], [x + hw * 0.55, y + 2]], col(STEEL, 1.5), "rgba(16,22,30,0.8)", 0.6);
    fillPoly(g, [[x + hw, y + 7], [x + hw + 4, y + 2], [x + hw - 2, y + 2]], col(STEEL, 1.25), "rgba(16,22,30,0.8)", 0.6);
  }
  flange(g, s, [216, 227, 240]);
  if (s.stage >= 2) crack(g, s.x0 + 10 + hash(s.i * 11) * (w - 22), faceTop + s.face * 0.4, s.ground - 2, s.i * 57, 1.8);
}

function glassSegment(g: G, s: Seg): void {
  const faceTop = s.ground - s.face;
  const w = s.x1 - s.x0;
  const paneW = w / 3;
  const order = breakOrder(3, s.i * 31 + 3);
  const shattered = new Set(order.slice(0, [0, 0, 1, 3][s.stage]));
  const cracked = new Set(order.slice(shattered.size, shattered.size + [0, 2, 2, 0][s.stage]!));

  for (let c = 0; c < 3; c++) {
    const x0 = s.x0 + c * paneW;
    const x1 = x0 + paneW;
    const glass = g.createLinearGradient(0, faceTop, 0, s.ground);
    glass.addColorStop(0, "rgba(206,255,246,0.95)");
    glass.addColorStop(0.45, "rgba(98,222,208,0.88)");
    glass.addColorStop(1, "rgba(34,122,134,0.92)");
    if (shattered.has(c)) {
      const low = s.stage >= 3 ? 0.62 : 0.4;
      const pts: Pt[] = [[x0 + 1, s.ground - 2]];
      for (let k = 0; k <= 5; k++) {
        const edge = k === 0 || k === 5 ? 0.3 : low + hash(s.i * 7 + c * 3 + k) * 0.38;
        pts.push([x0 + 1 + ((paneW - 2) * k) / 5, faceTop + edge * s.face]);
      }
      pts.push([x1 - 1, s.ground - 2]);
      fillPoly(g, pts, glass, "rgba(236,255,252,0.95)", 1.1);
      continue;
    }
    rect(g, x0 + 1, faceTop + 2, paneW - 2, s.face - 4, glass);
    fillPoly(g, [[x0 + 4, faceTop + 4], [x0 + 10, faceTop + 4], [x0 + 4, faceTop + 18]], "rgba(255,255,255,0.7)");
    fillPoly(g, [[x0 + 13, faceTop + 4], [x0 + 16, faceTop + 4], [x0 + 6, s.ground - 5], [x0 + 3, s.ground - 5]], "rgba(255,255,255,0.35)");
    rect(g, x0 + 2, s.ground - 8, paneW - 4, 2, "rgba(255,255,255,0.28)");
    if (cracked.has(c)) {
      const cx = x0 + paneW * (0.35 + hash(s.i + c) * 0.3);
      const cy = faceTop + s.face * (0.35 + hash(s.i * 2 + c) * 0.3);
      if (s.stage >= 2 || c === order[0]) punch(g, cx, cy, 6.5 + s.stage, s.i * 9 + c, "rgba(236,255,252,0.95)");
      for (let r = 0; r < 7; r++) {
        const a = (r / 7) * Math.PI * 2 + hash(c + r) * 0.6;
        const len = 9 + hash(s.i + r * 3) * 9;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 4, cy + Math.sin(a) * 4);
        g.lineTo(
          Math.max(x0 + 2, Math.min(x1 - 2, cx + Math.cos(a) * len)),
          Math.max(faceTop + 3, Math.min(s.ground - 3, cy + Math.sin(a) * len)),
        );
        g.strokeStyle = "rgba(6,44,48,0.85)";
        g.lineWidth = 1.8;
        g.stroke();
        g.strokeStyle = "rgba(246,255,254,0.95)";
        g.lineWidth = 0.7;
        g.stroke();
      }
    }
  }
  for (let c = 1; c < 3; c++) {
    if (s.stage >= 3) continue;
    const x = s.x0 + c * paneW;
    rect(g, x - 2, faceTop, 4, s.face, "#2b585c");
    rect(g, x - 2, faceTop, 1.4, s.face, "#8fd8cc");
  }
  rect(g, s.x0, s.ground - 4, w, 4, "#244c50");
  rect(g, s.x0, s.ground - 4, w, 1.2, "#8fd8cc");
  flange(g, s, [200, 252, 242]);
}

const SEGMENT: Record<FenceMaterial, (g: G, s: Seg) => void> = {
  picket: picketSegment,
  plank: plankSegment,
  stone: stoneSegment,
  steel: steelSegment,
  glowglass: glassSegment,
};

/* ---------- Rubble ---------- */

/** A heap of broken material with a couple of snapped post stumps; bugs walk over it. */
function rubbleSegment(g: G, material: FenceMaterial, s: Seg): void {
  const cx = (s.x0 + s.x1) / 2 + (hash(s.i * 3.3) - 0.5) * 8;
  const half = (s.x1 - s.x0) / 2;
  groundShadow(g, cx + 8, s.ground + 6, half * 1.12, 14, 0.85);
  const mound: Pt[] = [];
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    const rise = Math.sin(t * Math.PI) * (17 + hash(s.i * 11 + k) * 9);
    mound.push([cx - half + t * half * 2, s.ground + 4 - rise]);
  }
  mound.push([cx + half * 0.7, s.ground + 10], [cx - half * 0.7, s.ground + 10]);
  const core: Record<FenceMaterial, string> = { picket: "#6e5332", plank: "#57391c", stone: "#57514a", steel: "#3a424e", glowglass: "#25585a" };
  fillPoly(g, mound, core[material]);

  const count = 26;
  const bits = Array.from({ length: count }, (_, k) => {
    const seed = s.i * 131 + k * 17.9;
    const t = 0.06 + hash(seed + 1) * 0.88;
    const rise = Math.sin(t * Math.PI) * 23;
    return { seed, x: cx - half + t * half * 2, y: s.ground + 8 - hash(seed + 2) * rise, r: 3.4 + hash(seed + 3) * 3.6 };
  }).sort((a, b) => a.y - b.y);
  for (const b of bits) piece(g, material, b.x, b.y, b.r, b.seed, 0.45);
  for (let k = 0; k < 6; k++) {
    const seed = s.i * 211 + k * 9.7;
    piece(g, material, s.x0 + 4 + hash(seed) * (s.x1 - s.x0 - 8), s.ground + 11 + hash(seed + 1) * 7, 2 + hash(seed + 2) * 2, seed);
  }
}

/* ---------- Upgrades fitted to the main row ---------- */

export interface FenceExtras {
  spikes: boolean;
  tallNet: boolean;
  deepFoot: boolean;
}

function spikes(g: G, s: Seg): void {
  const y = s.ground - s.face - 2;
  for (let x = s.x0 + 8; x < s.x1 - 6; x += 11) {
    if (s.stage >= 2 && hash(x) < (s.stage === 2 ? 0.4 : 0.75)) continue;
    const drop = s.stage >= 3 ? s.face * 0.5 : 0;
    fillPoly(g, [[x - 2.6, y + drop], [x + 0.6, y - 11 + drop], [x + 0.6, y + drop]], "#f4f7fa", "rgba(24,28,34,0.85)", 0.6);
    fillPoly(g, [[x + 0.6, y - 11 + drop], [x + 3.8, y + drop], [x + 0.6, y + drop]], "#7d8794", "rgba(24,28,34,0.85)", 0.6);
  }
}

function netting(g: G, s: Seg): void {
  if (s.stage >= 3) return;
  const top = s.ground - s.face - CAP - 13;
  const bottom = s.ground - s.face - 3;
  g.strokeStyle = "rgba(226,238,248,0.7)";
  g.lineWidth = 0.8;
  g.save();
  g.beginPath();
  g.rect(s.x0, top, s.x1 - s.x0, bottom - top);
  g.clip();
  for (let x = s.x0 - 24; x < s.x1 + 24; x += 9) {
    g.beginPath();
    g.moveTo(x, top);
    g.lineTo(x + 20, bottom);
    g.moveTo(x + 20, top);
    g.lineTo(x, bottom);
    g.stroke();
  }
  g.restore();
  rect(g, s.x0, top - 1, s.x1 - s.x0, 1.6, "#e8f0f6");
  rect(g, s.x0 + 1, top - 2, 2.4, bottom - top + 2, "#c8d2da");
}

function deepFooting(g: G, s: Seg): void {
  for (let x = s.x0 + 1; x < s.x1 - 8; x += 19) {
    const y = s.ground + 1 + hash(x) * 1.5;
    rect(g, x + 1.5, y + 2, 16, 6, "rgba(0,0,0,0.45)");
    fillPoly(g, [[x, y], [x + 2, y - 2.5], [x + 17, y - 2.5], [x + 15.5, y]], "#d3cdbd");
    rect(g, x, y, 15.5, 5.5, "#8c8576");
  }
}

/* ---------- Row assembly ---------- */

function makeCanvas(scale: number, width: number): { canvas: HTMLCanvasElement; g: G } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil((ABOVE + BELOW) * scale);
  const g = canvas.getContext("2d")!;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  return { canvas, g };
}

function buildRow(material: FenceMaterial, stages: number[], depth: number, extras: FenceExtras | null, scale: number, width: number): HTMLCanvasElement {
  const segW = (width - FENCE_LEFT * 2) / FENCE_SEGMENTS;
  const segs: Seg[] = stages.map((stage, i) => ({
    i,
    x0: FENCE_LEFT + i * segW,
    x1: FENCE_LEFT + (i + 1) * segW,
    ground: ABOVE + BASE + SEG_DY[i]!,
    face: FACE + SEG_DH[i]!,
    stage,
  }));
  const standing = stages.some((stage) => stage >= 0);
  const out = makeCanvas(scale, width);

  for (const s of segs) dirtFooting(out.g, s, s.stage < 0 ? 7 : 0);

  if (standing) {
    const wall = makeCanvas(scale, width);
    for (const s of segs) SEGMENT[material](wall.g, s);
    for (let i = 0; i <= FENCE_SEGMENTS; i++) {
      const a = segs[Math.max(0, i - 1)]!;
      const b = segs[Math.min(FENCE_SEGMENTS - 1, i)]!;
      const x = Math.max(FENCE_LEFT + POST[material].w / 2, Math.min(width - FENCE_LEFT - POST[material].w / 2 - 3, a === b ? (i ? a.x1 : a.x0) : a.x1));
      post(wall.g, material, x, (a.ground + b.ground) / 2 + 1.5, Math.max(a.stage, b.stage), i * 67 + 3);
    }
    if (extras) {
      for (const s of segs) {
        if (extras.spikes) spikes(wall.g, s);
        if (extras.tallNet) netting(wall.g, s);
      }
    }
    // Darken the foot of the wall where it meets the lawn.
    wall.g.globalCompositeOperation = "source-atop";
    const foot = ABOVE + BASE;
    const ao = wall.g.createLinearGradient(0, foot - 11, 0, foot + 2);
    ao.addColorStop(0, "rgba(14,10,4,0)");
    ao.addColorStop(1, "rgba(14,10,4,0.48)");
    rect(wall.g, 0, foot - 11, width, 16, ao);
    if (depth > 0) rect(wall.g, 0, 0, width, ABOVE + BELOW, `rgba(16,30,14,${depth * 0.12})`);

    const shadow = makeSilhouette(wall.canvas, wall.canvas.width, wall.canvas.height, wall.canvas.width / 2, 2.2 * scale);
    drawCastSilhouette(out.g, shadow, 0, 0, width, ABOVE + BELOW, foot + 1, 0.6, 0.5);
    for (const s of segs) {
      const contact = out.g.createLinearGradient(0, s.ground - 1, 0, s.ground + 9);
      contact.addColorStop(0, "rgba(8,5,2,0.7)");
      contact.addColorStop(1, "rgba(8,5,2,0)");
      rect(out.g, s.x0, s.ground - 1, s.x1 - s.x0 + 4, 10, contact);
    }
    if (material === "glowglass") {
      for (const s of segs) {
        if (s.stage >= 3) continue;
        const cx = (s.x0 + s.x1) / 2;
        out.g.save();
        out.g.translate(cx, s.ground - s.face / 2);
        out.g.scale(1.9, 1);
        const glow = out.g.createRadialGradient(0, 0, 4, 0, 0, 32);
        glow.addColorStop(0, "rgba(126,255,230,0.42)");
        glow.addColorStop(1, "rgba(126,255,230,0)");
        rect(out.g, -32, -32, 64, 64, glow);
        out.g.restore();
      }
    }
    out.g.drawImage(wall.canvas, 0, 0, width, ABOVE + BELOW);
    for (const s of segs) {
      if (extras?.deepFoot) deepFooting(out.g, s);
      tufts(out.g, s.x0, s.x1, s.ground, s.i * 5, s.stage >= 2 ? 12 : 9);
      fallenPieces(out.g, material, s);
    }
  } else {
    for (const s of segs) {
      rubbleSegment(out.g, material, s);
      tufts(out.g, s.x0, s.x1, s.ground + 9, s.i * 5, 21);
    }
    for (let i = 0; i <= FENCE_SEGMENTS; i += 1) {
      const x = Math.max(FENCE_LEFT + 8, Math.min(width - FENCE_LEFT - 12, FENCE_LEFT + i * segW));
      groundShadow(out.g, x + 6, ABOVE + BASE + 3, 12, 5, 0.6);
      if (hash(i * 4.4) > 0.3) post(out.g, material, x, ABOVE + BASE + 2, 3, i * 67 + 3);
      piece(out.g, material, x + 8, ABOVE + BASE + 7, 4.5, i * 301);
    }
  }
  return out.canvas;
}

const rows = new Map<string, HTMLCanvasElement>();
const MAX_ROWS = 12;

export function drawFenceRow(
  ctx: G,
  material: FenceMaterial,
  y: number,
  stages: number[],
  depth: number,
  extras: FenceExtras | null,
): void {
  const scale = Math.max(1, Math.min(3, Math.abs(ctx.getTransform().a) || 1));
  const left = laneLeftX();
  const right = laneRightX();
  const width = Math.max(W, laneWidth());
  const key = [material, stages.join(""), depth, extras ? `${+extras.spikes}${+extras.tallNet}${+extras.deepFoot}` : "", scale, Math.round(width)].join("|");
  let canvas = rows.get(key);
  if (canvas) rows.delete(key);
  else canvas = buildRow(material, stages, depth, extras, scale, width);
  rows.set(key, canvas);
  if (rows.size > MAX_ROWS) rows.delete(rows.keys().next().value!);
  const grow = pieceScale();
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, y - ABOVE * grow - 8, right - left, (ABOVE + BELOW) * grow + 16);
  ctx.clip();
  // Keep the wall on its gameplay line while the desktop fence reads larger.
  // One bake spans the lane, so each damaged section lines up with its gameplay segment.
  ctx.translate(0, y);
  ctx.scale(1, grow);
  ctx.translate(0, -y);
  ctx.drawImage(canvas, left, y - ABOVE, width, ABOVE + BELOW);
  ctx.restore();
}

/**
 * Small health pip at the worst-hit segment, shown only while a standing row is damaged. Rows behind the
 * front wall carry it on their cap, because the ground below them is hidden.
 */
export function drawFenceHealth(ctx: G, y: number, ratio: number, stages: number[], behind: boolean): void {
  if (ratio <= 0 || ratio >= 0.995) return;
  const top3 = Math.max(...stages);
  const worst = [2, 1, 3, 0, 4].find((i) => stages[i] === top3)!;
  const x = segmentCenter(worst) - 19;
  const top = behind ? y - 31 : y + BASE + 10;
  ctx.fillStyle = "rgba(14,10,6,0.82)";
  ctx.beginPath();
  ctx.roundRect(x, top, 38, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = ratio > 0.55 ? "#a8d05a" : ratio > 0.25 ? "#f0b446" : "#e8603c";
  ctx.beginPath();
  ctx.roundRect(x + 1.5, top + 1.5, Math.max(3, 35 * ratio), 4, 2);
  ctx.fill();
}

export interface Chip {
  x: number;
  y: number;
  life: number;
  w: number;
  h: number;
  rot: number;
  color: string;
  dust?: boolean;
}

export function drawFenceChips(ctx: G, chips: Chip[]): void {
  for (const chip of chips) {
    ctx.save();
    ctx.translate(chip.x, chip.y);
    if (chip.dust) {
      const r = chip.w + (1 - Math.min(1, chip.life)) * 16;
      const puff = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      puff.addColorStop(0, `${chip.color}e6`);
      puff.addColorStop(0.55, `${chip.color}99`);
      puff.addColorStop(1, `${chip.color}00`);
      ctx.globalAlpha = Math.min(1, chip.life);
      ctx.fillStyle = puff;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = Math.min(1, chip.life * 4);
      ctx.rotate(chip.rot);
      const { w, h } = chip;
      fillPoly(ctx, [[-w / 2, -h / 2], [w / 2, -h * 0.2], [w * 0.2, h / 2], [-w * 0.4, h * 0.3]], chip.color, "rgba(16,10,4,0.85)", 1.1);
    }
    ctx.restore();
  }
}
