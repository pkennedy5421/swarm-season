/** Bug Bomb explosion: flash, shockwave, fire and smoke, debris, blasted bugs and a fading scorch.
 *  Cosmetic only: nothing here touches GameState, and Math.random keeps the game's seeded rolls untouched. */

import { BUGS } from "./data";
import { FENCE_Y } from "./layout";
import { drawPaintedBug } from "./paint";
import { laneLeftX, laneRightX, laneScale, pieceScale } from "./yard";

type BugLook = Parameters<typeof drawPaintedBug>[1] & { id: number; alive: boolean };

interface Flung {
  bug: BugLook;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rot: number;
  vr: number;
  age: number;
  /** Big bugs swell and burst where they stand instead of flying. */
  pop: boolean;
  delay: number;
}

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  vr: number;
  color: string;
  kind: "clod" | "goo" | "ember";
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  delay: number;
  fire: boolean;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  age: number;
  max: number;
  width: number;
}

interface Mark {
  x: number;
  y: number;
  r: number;
  life: number;
  max: number;
  color: string;
  /** Fixed blob offsets so a mark keeps its shape while it fades. */
  lobes: number[];
  scorch: boolean;
}

interface Glow {
  x: number;
  y: number;
  r: number;
  age: number;
  max: number;
}

const MAX_BITS = 220;
const MAX_PUFFS = 90;
const MAX_FLUNG = 32;
const MAX_MARKS = 40;
const MINI_BLASTS = 10;
const GRAVITY = 900;

const flung: Flung[] = [];
const bits: Bit[] = [];
const puffs: Puff[] = [];
const rings: Ring[] = [];
const marks: Mark[] = [];
const glows: Glow[] = [];
let flash = 0;
let shake = 0;
const SHAKE_TIME = 0.45;

const motionPreference = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
let reducedMotion = motionPreference?.matches ?? false;

/** The game passes the player's Reduced motion setting, which defaults to the device preference. */
export function setBlastReducedMotion(on: boolean): void {
  reducedMotion = on;
  if (on) shake = 0;
}

const CLOD_COLORS = ["#5a4630", "#6e5638", "#4a3a26", "#7a8a48", "#56702e", "#8a7350"];
const EMBER_COLORS = ["#fff4c0", "#ffd060", "#ff9a30", "#ff6a20"];

let sprites: { glow: HTMLCanvasElement; fire: HTMLCanvasElement; smoke: HTMLCanvasElement } | null = null;

function radialSprite(stops: [number, string][]): HTMLCanvasElement {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return canvas;
}

/** Gradients are drawn once; each frame only stamps them, which stays cheap on phones. */
function blastSprites(): NonNullable<typeof sprites> {
  sprites ??= {
    glow: radialSprite([[0, "rgba(255,255,240,1)"], [0.25, "rgba(255,236,160,0.9)"], [0.6, "rgba(255,160,60,0.35)"], [1, "rgba(255,120,40,0)"]]),
    fire: radialSprite([[0, "rgba(255,250,210,1)"], [0.3, "rgba(255,200,80,0.95)"], [0.65, "rgba(240,96,30,0.7)"], [1, "rgba(170,40,10,0)"]]),
    smoke: radialSprite([[0, "rgba(70,62,54,0.85)"], [0.55, "rgba(84,76,66,0.55)"], [1, "rgba(96,88,78,0)"]]),
  };
  return sprites;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)]!;
}

function pushCapped<T>(list: T[], item: T, cap: number): void {
  if (list.length >= cap) list.shift();
  list.push(item);
}

function bugRadius(bug: BugLook): number {
  return BUGS[bug.kind].radius * pieceScale();
}

function isBig(bug: BugLook): boolean {
  const def = BUGS[bug.kind];
  return Boolean(def.boss || def.queenCredits) || def.radius >= 22;
}

/** Where the main blast lands: the thickest knot of bugs, kept on the lawn above the house.
 *  A plain average of two far-apart groups would put it on empty grass. */
function blastCenter(bugs: BugLook[]): { x: number; y: number } {
  const left = laneLeftX() + 50;
  const right = laneRightX() - 50;
  if (!bugs.length) return { x: (left + right) / 2, y: 300 };
  const reach = 90 * pieceScale();
  let best: BugLook[] = [];
  for (const bug of bugs) {
    const near = bugs.filter((other) => Math.hypot(other.x - bug.x, other.y - bug.y) < reach);
    if (near.length > best.length) best = near;
  }
  let x = 0;
  let y = 0;
  for (const bug of best) {
    x += bug.x;
    y += bug.y;
  }
  return {
    x: Math.min(right, Math.max(left, x / best.length)),
    y: Math.min(FENCE_Y - 30, Math.max(140, y / best.length)),
  };
}

function burst(x: number, y: number, scale: number, delay: number): void {
  const s = scale * pieceScale();
  glows.push({ x, y, r: 70 * s, age: -delay, max: 0.32 });
  rings.push({ x, y, r: 150 * s, age: -delay, max: 0.5, width: 9 * s });
  if (scale > 0.7) rings.push({ x, y, r: 210 * s, age: -delay - 0.06, max: 0.7, width: 4 * s });
  const fires = Math.round(5 + 6 * scale);
  for (let i = 0; i < fires; i++) {
    const a = rand(0, Math.PI * 2);
    const d = rand(0, 18 * s);
    pushCapped(puffs, {
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d * 0.6,
      vx: Math.cos(a) * rand(20, 70) * s,
      vy: Math.sin(a) * rand(10, 40) * s - rand(30, 70) * s,
      r0: rand(10, 18) * s,
      r1: rand(30, 48) * s,
      life: 0,
      max: rand(0.35, 0.6),
      delay: delay + rand(0, 0.06),
      fire: true,
    }, MAX_PUFFS);
  }
  const smokes = Math.round(3 + 6 * scale);
  for (let i = 0; i < smokes; i++) {
    const a = rand(0, Math.PI * 2);
    pushCapped(puffs, {
      x: x + Math.cos(a) * rand(4, 24) * s,
      y: y + Math.sin(a) * rand(2, 12) * s,
      vx: Math.cos(a) * rand(10, 40) * s,
      vy: -rand(26, 60) * s,
      r0: rand(14, 22) * s,
      r1: rand(44, 70) * s,
      life: 0,
      max: rand(1.1, 1.8),
      delay: delay + rand(0.08, 0.2),
      fire: false,
    }, MAX_PUFFS);
  }
  const clods = Math.round(6 + 14 * scale);
  for (let i = 0; i < clods; i++) {
    const a = rand(0, Math.PI * 2);
    const speed = rand(60, 200) * s;
    pushCapped(bits, {
      x,
      y,
      z: 4,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed * 0.55,
      vz: rand(180, 380) * s,
      life: rand(0.9, 1.4),
      max: 1.4,
      size: rand(2.5, 5.5) * s,
      rot: rand(0, Math.PI),
      vr: rand(-12, 12),
      color: pick(CLOD_COLORS),
      kind: "clod",
    }, MAX_BITS);
  }
  const embers = Math.round(4 + 10 * scale);
  for (let i = 0; i < embers; i++) {
    const a = rand(0, Math.PI * 2);
    const speed = rand(120, 300) * s;
    pushCapped(bits, {
      x,
      y,
      z: 10,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed * 0.55,
      vz: rand(120, 320) * s,
      life: rand(0.4, 0.8),
      max: 0.8,
      size: rand(1.4, 2.6) * s,
      rot: 0,
      vr: 0,
      color: pick(EMBER_COLORS),
      kind: "ember",
    }, MAX_BITS);
  }
  const lobes = Array.from({ length: 10 }, () => rand(0.7, 1.15));
  pushCapped(marks, { x, y, r: 46 * s, life: 7, max: 7, color: "#1c140c", lobes, scorch: true }, MAX_MARKS);
}

function gooBits(x: number, y: number, z: number, color: string, count: number, speed: number): void {
  const s = pieceScale();
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(0.4, 1) * speed * s;
    pushCapped(bits, {
      x,
      y,
      z,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.55,
      vz: rand(80, 220) * s,
      life: rand(0.6, 1),
      max: 1,
      size: rand(2, 4) * s,
      rot: rand(0, Math.PI),
      vr: rand(-10, 10),
      color,
      kind: "goo",
    }, MAX_BITS);
  }
}

function sparks(x: number, y: number, count: number): void {
  const s = pieceScale();
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(60, 160) * s;
    pushCapped(bits, {
      x,
      y,
      z: 8,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.55,
      vz: rand(80, 200) * s,
      life: rand(0.3, 0.55),
      max: 0.55,
      size: rand(1.4, 2.4) * s,
      rot: 0,
      vr: 0,
      color: pick(EMBER_COLORS),
      kind: "ember",
    }, MAX_BITS);
  }
}

function splat(x: number, y: number, r: number, color: string): void {
  const lobes = Array.from({ length: 6 }, () => rand(0.55, 1.25));
  pushCapped(marks, { x, y, r: r * 1.25, life: 3.6, max: 3.6, color, lobes, scorch: false }, MAX_MARKS);
}

/** Call with the living bugs from just before the bomb went off and the bug list right after. */
export function bombBlast(before: BugLook[], after: { id: number; alive: boolean }[]): void {
  const center = blastCenter(before);
  burst(center.x, center.y, 1.3 * Math.sqrt(laneScale()), 0);
  flash = reducedMotion ? 0.5 : 1;
  shake = reducedMotion ? 0 : SHAKE_TIME;

  const alive = new Set(after.filter((bug) => bug.alive).map((bug) => bug.id));
  // The farther a bug is, the later the wave reaches it.
  const byDistance = before
    .map((bug) => ({ bug, d: Math.hypot(bug.x - center.x, bug.y - center.y) }))
    .sort((a, b) => a.d - b.d);
  let minis = 0;
  for (const { bug, d } of byDistance) {
    const delay = Math.min(0.28, d / 900);
    const killed = !alive.has(bug.id);
    if (d > 60 * pieceScale() && minis < MINI_BLASTS) {
      burst(bug.x, bug.y, killed ? 0.32 : 0.22, delay);
      minis += 1;
    }
    if (!killed) {
      sparks(bug.x, bug.y, 6);
      continue;
    }
    const dx = bug.x - center.x;
    const dy = bug.y - center.y;
    const len = Math.hypot(dx, dy) || 1;
    const pop = isBig(bug);
    const push = pop ? 0 : rand(90, 170) * pieceScale();
    pushCapped(flung, {
      bug: { ...bug },
      x: bug.x,
      y: bug.y,
      z: 0,
      vx: (dx / len) * push + rand(-30, 30),
      vy: (dy / len) * push * 0.6 + rand(-20, 20),
      vz: pop ? 0 : rand(260, 380) * pieceScale(),
      rot: 0,
      vr: pop ? 0 : rand(9, 16) * (Math.random() < 0.5 ? -1 : 1),
      age: 0,
      pop,
      delay,
    }, MAX_FLUNG);
  }
}

export function blastsActive(): boolean {
  return flash > 0 || shake > 0 || flung.length + bits.length + puffs.length + rings.length + marks.length + glows.length > 0;
}

/** Hold a cleared yard until the airborne explosion ends. Ground scorch and splats are leftover decals
 *  that linger for several seconds, so they don't hold up the next screen. */
export function holdForBlast(): boolean {
  if (motionPreference?.matches) return false;
  return flash > 0 || shake > 0 || flung.length + bits.length + puffs.length + rings.length + glows.length > 0;
}

export function stepBlasts(dt: number): void {
  if (!blastsActive()) return;
  flash = Math.max(0, flash - dt / 0.22);
  shake = Math.max(0, shake - dt);
  for (const ring of rings) ring.age += dt;
  for (const glow of glows) glow.age += dt;
  for (const puff of puffs) {
    if (puff.delay > 0) {
      puff.delay -= dt;
      continue;
    }
    puff.life += dt;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.vx *= 1 - dt * 2.5;
    puff.vy *= 1 - dt * (puff.fire ? 2.5 : 0.8);
  }
  for (const bit of bits) {
    bit.life -= dt;
    if (bit.z > 0 || bit.vz > 0) {
      bit.vz -= GRAVITY * (bit.kind === "ember" ? 0.45 : 1) * dt;
      bit.z += bit.vz * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.rot += bit.vr * dt;
      if (bit.z <= 0) {
        bit.z = 0;
        bit.vz = 0;
        if (bit.kind === "ember") bit.life = Math.min(bit.life, 0.15);
      }
    }
  }
  for (const mark of marks) mark.life -= dt;
  for (const body of flung) {
    if (body.delay > 0) {
      body.delay -= dt;
      continue;
    }
    body.age += dt;
    if (body.pop) continue;
    body.vz -= GRAVITY * dt;
    body.z += body.vz * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.rot += body.vr * dt;
  }
  for (let i = flung.length - 1; i >= 0; i--) {
    const body = flung[i]!;
    const def = BUGS[body.bug.kind];
    const r = bugRadius(body.bug);
    if (body.pop && body.age >= 0.22) {
      gooBits(body.x, body.y, r * 0.6, def.color, 14, 170);
      gooBits(body.x, body.y, r * 0.6, def.accent, 6, 120);
      splat(body.x, body.y, r * 1.4, def.color);
      flung.splice(i, 1);
    } else if (!body.pop && body.age > 0.05 && body.z <= 0) {
      gooBits(body.x, body.y, 2, def.color, 7, 110);
      splat(body.x, body.y, r, def.color);
      flung.splice(i, 1);
    }
  }
  filterInPlace(bits, (bit) => bit.life > 0);
  filterInPlace(puffs, (puff) => puff.delay > 0 || puff.life < puff.max);
  filterInPlace(rings, (ring) => ring.age < ring.max);
  filterInPlace(glows, (glow) => glow.age < glow.max);
  filterInPlace(marks, (mark) => mark.life > 0);
}

function filterInPlace<T>(list: T[], keep: (item: T) => boolean): void {
  let n = 0;
  for (const item of list) if (keep(item)) list[n++] = item;
  list.length = n;
}

/** Offset for the whole yard while the blast is shaking it. */
export function blastShake(): { x: number; y: number; zoom: number } {
  if (shake <= 0) return { x: 0, y: 0, zoom: 1 };
  const amp = 7 * pieceScale() * (shake / SHAKE_TIME) ** 2;
  return { x: rand(-amp, amp), y: rand(-amp, amp), zoom: 1 + amp / 120 };
}

/** Scorch and splat marks, drawn on the ground under the bugs. */
export function drawBlastGround(ctx: CanvasRenderingContext2D): void {
  for (const mark of marks) {
    const fade = Math.min(1, mark.life / (mark.scorch ? 2.5 : 1.2));
    ctx.save();
    const n = mark.lobes.length;
    const at = (i: number, grow: number) => {
      const a = (i / n) * Math.PI * 2;
      const k = mark.lobes[i % n]! * grow;
      return [mark.x + Math.cos(a) * mark.r * k, mark.y + Math.sin(a) * mark.r * k * 0.5] as const;
    };
    // Curves through the midpoints between lobes give a soft, blotchy edge.
    const blob = (grow: number) => {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const [ax, ay] = at(i, grow);
        const [bx, by] = at(i + 1, grow);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.quadraticCurveTo(ax, ay, mx, my);
      }
      ctx.closePath();
      ctx.fill();
    };
    if (!mark.scorch) {
      // Dark rim so green and brown goo still reads on grass and dirt.
      ctx.globalAlpha = fade * 0.55;
      ctx.fillStyle = "#1c140c";
      blob(1.14);
    }
    ctx.globalAlpha = fade * (mark.scorch ? 0.62 : 0.85);
    ctx.fillStyle = mark.color;
    blob(1);
    if (mark.scorch) {
      ctx.globalAlpha = fade * 0.5;
      ctx.fillStyle = "#0c0804";
      ctx.beginPath();
      ctx.ellipse(mark.x, mark.y, mark.r * 0.55, mark.r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glowing cinders for the first moments.
      const hot = Math.max(0, (mark.life - (mark.max - 1.2)) / 1.2);
      if (hot > 0) {
        ctx.globalAlpha = hot * 0.85;
        ctx.fillStyle = "#ff8a30";
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + 0.4;
          ctx.fillRect(mark.x + Math.cos(a) * mark.r * 0.45 * mark.lobes[i]!, mark.y + Math.sin(a) * mark.r * 0.2, 2.4, 2.4);
        }
      }
    } else {
      ctx.globalAlpha = fade * 0.35;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.ellipse(mark.x - mark.r * 0.2, mark.y - mark.r * 0.12, mark.r * 0.25, mark.r * 0.1, -0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** Blasted bugs, debris, fire, smoke, shockwaves and the glow, drawn above the bugs. */
export function drawBlastAir(ctx: CanvasRenderingContext2D): void {
  const art = blastSprites();
  const noBar = () => {};

  for (const ring of rings) {
    if (ring.age <= 0) continue;
    const t = ring.age / ring.max;
    const ease = 1 - (1 - t) ** 3;
    const r = ring.r * ease;
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = "#3a2a1a";
    ctx.lineWidth = ring.width * (1 - t) + 1;
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y + 3, r, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "#fff0c8";
    ctx.lineWidth = ring.width * 0.55 * (1 - t) + 0.8;
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y, r, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const bit of bits) {
    if (bit.kind === "ember") continue;
    const alpha = Math.min(1, bit.life * 3);
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = "#140c06";
    ctx.beginPath();
    ctx.ellipse(bit.x, bit.y + 1, bit.size * 0.8, bit.size * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = bit.color;
    ctx.save();
    ctx.translate(bit.x, bit.y - bit.z);
    ctx.rotate(bit.rot);
    if (bit.kind === "goo") {
      ctx.beginPath();
      ctx.ellipse(0, 0, bit.size, bit.size * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-bit.size / 2, -bit.size * 0.35, bit.size, bit.size * 0.7);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const body of flung) {
    const r = bugRadius(body.bug);
    ctx.save();
    if (body.delay <= 0) {
      const lift = Math.min(1, body.z / 120);
      ctx.globalAlpha = 0.35 * (1 - lift * 0.6);
      ctx.fillStyle = "#140c06";
      ctx.beginPath();
      ctx.ellipse(body.x, body.y + r * 0.5, r * (1 - lift * 0.4), r * 0.35 * (1 - lift * 0.4), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const swell = body.pop ? 1 + Math.min(1, body.age / 0.22) * 0.45 : 1 - Math.min(0.25, body.age * 0.3);
    ctx.translate(body.x, body.y - body.z);
    ctx.rotate(body.rot);
    ctx.scale(swell, body.pop ? swell * (1 - Math.sin(body.age * 60) * 0.06) : swell);
    ctx.translate(-body.bug.x, -body.bug.y);
    drawPaintedBug(ctx, body.bug, noBar);
    ctx.restore();
    // Still burning for the first moments of the flight.
    if (body.delay <= 0) {
      ctx.save();
      ctx.globalAlpha = 0.45 * Math.max(0, 1 - body.age * 2);
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(art.fire, body.x - r * 1.3, body.y - body.z - r * 1.3, r * 2.6, r * 2.6);
      ctx.restore();
    }
  }

  for (const puff of puffs) {
    if (puff.delay > 0 || puff.fire) continue;
    const t = puff.life / puff.max;
    const r = puff.r0 + (puff.r1 - puff.r0) * Math.sqrt(t);
    ctx.globalAlpha = Math.min(1, t * 6) * (1 - t) * 0.8;
    ctx.drawImage(art.smoke, puff.x - r, puff.y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const puff of puffs) {
    if (puff.delay > 0 || !puff.fire) continue;
    const t = puff.life / puff.max;
    const r = puff.r0 + (puff.r1 - puff.r0) * Math.sqrt(t);
    ctx.globalAlpha = (1 - t) ** 1.5;
    ctx.drawImage(art.fire, puff.x - r, puff.y - r, r * 2, r * 2);
  }
  for (const glow of glows) {
    if (glow.age <= 0) continue;
    const t = glow.age / glow.max;
    const r = glow.r * (0.5 + t * 0.9);
    ctx.globalAlpha = (1 - t) ** 2;
    ctx.drawImage(art.glow, glow.x - r, glow.y - r * 0.8, r * 2, r * 1.6);
  }
  for (const bit of bits) {
    if (bit.kind !== "ember") continue;
    ctx.globalAlpha = Math.min(1, bit.life * 4);
    ctx.fillStyle = bit.color;
    ctx.fillRect(bit.x - bit.size / 2, bit.y - bit.z - bit.size / 2, bit.size, bit.size);
  }
  ctx.restore();
}

/** A short full-yard flash, drawn over everything but the overlays. */
export function drawBlastFlash(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
  if (flash <= 0) return;
  ctx.save();
  ctx.globalAlpha = flash * flash * 0.55;
  ctx.fillStyle = "#fff6dc";
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.restore();
}

/** Keep effects on the same yard spot when the wide lane changes width. */
export function remapBlasts(map: (x: number) => number): void {
  for (const list of [flung, bits, puffs, rings, marks, glows] as { x: number }[][]) {
    for (const item of list) item.x = map(item.x);
  }
}
