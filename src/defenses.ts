/** Art for every yard defense. Each piece is painted once into a cached sprite (outline, rim light, cast
 *  shadow baked in); per frame only drawImage plus a few small animated shapes.
 */

import { drawCastSilhouette, groundShadow, makeSilhouette } from "./depth";
import { SCARECROW_HP, ZAP_FLASH_LIFE, defenseActive, scarecrowMax, sprinklerRange, zapPoleRange, type GameState } from "./game";
import type { LiveSlotKey } from "./modes";
import { HOME_ART, HOUSE_GUN_ART, PIECE_ART, decoyPosition, fenceRow, houseGunAt, houseGunScale, roofGun2At, roofGunAt, roofGunRect, roofScale, searchlightAt, type PieceId } from "./layout";
import { pieceCount, placedSpots } from "./arrange";
import { defenseScale, laneCenterX, laneScale } from "./yard";
import { nightAttack } from "./night";
import { LINE_IDS, lineTier, tierNumeral, type LineId } from "./tiers";

type G = CanvasRenderingContext2D;
type Bar = (x: number, y: number, w: number, ratio: number, color: string) => void;
type Sprite = { canvas: HTMLCanvasElement; left: number; top: number; w: number; h: number };

const INK = "#1a120a";
const OUTLINE = 1.2;
/** True while painting a piece in the smaller cells beside the house. */
let homeDrawing = false;

/* ---------- sprite cache ---------- */

const cache = new Map<string, Sprite>();

function layer(w: number, h: number): [HTMLCanvasElement, G] {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return [canvas, canvas.getContext("2d")!];
}

/**
 * Bakes `paint` (origin at ground contact, up is negative) spanning x in [-hw, hw] and y in [-h, below].
 * `shadow` false is for flat ground decals and for parts that move on top of another sprite.
 */
function bake(key: string, hw: number, h: number, scale: number, paint: (g: G) => void, shadow = true, below = 0): Sprite {
  const id = `${key}|${scale}`;
  const hit = cache.get(id);
  if (hit) return hit;

  const left = -hw - 4;
  const top = -h - 4;
  const w = hw * 2 + 8 + (shadow ? h * 0.45 : 0);
  const height = h + 8 + below + (shadow ? h * 0.16 + 6 : 0);
  const place = (g: G) => g.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);

  const [art, a] = layer(w * scale, height * scale);
  place(a);
  paint(a);

  // Light from the upper left: a soft wash plus a bright edge on the side facing it.
  a.globalCompositeOperation = "source-atop";
  const wash = a.createLinearGradient(-hw, -h, hw, 0);
  wash.addColorStop(0, "rgba(255,238,196,0.16)");
  wash.addColorStop(0.5, "rgba(255,238,196,0)");
  wash.addColorStop(1, "rgba(14,8,2,0.26)");
  a.fillStyle = wash;
  a.fillRect(left, top, w, height);
  const [edge, e] = layer(art.width, art.height);
  e.drawImage(art, 0, 0);
  e.globalCompositeOperation = "destination-out";
  e.drawImage(art, 1.4 * scale, 1.4 * scale);
  e.globalCompositeOperation = "source-in";
  e.fillStyle = "#fff4cc";
  e.fillRect(0, 0, edge.width, edge.height);
  a.setTransform(1, 0, 0, 1, 0, 0);
  a.globalAlpha = 0.6;
  a.drawImage(edge, 0, 0);

  const [ink, k] = layer(art.width, art.height);
  k.drawImage(art, 0, 0);
  k.globalCompositeOperation = "source-in";
  k.fillStyle = INK;
  k.fillRect(0, 0, ink.width, ink.height);

  const [out, o] = layer(art.width, art.height);
  if (shadow) {
    place(o);
    groundShadow(o, 1, 0, hw * 1.05, 4 + hw * 0.16, 0.55);
    const sil = makeSilhouette(art, art.width, art.height, Math.max(art.width, art.height), 1.6 * scale);
    drawCastSilhouette(o, sil, left, top, w, height, 0, 0.42);
    o.setTransform(1, 0, 0, 1, 0, 0);
  }
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    o.drawImage(ink, Math.cos(angle) * OUTLINE * scale, Math.sin(angle) * OUTLINE * scale);
  }
  o.drawImage(art, 0, 0);

  const sprite = { canvas: out, left, top, w, h: height };
  cache.set(id, sprite);
  return sprite;
}

function put(ctx: G, sprite: Sprite, x: number, y: number): void {
  ctx.drawImage(sprite.canvas, x + sprite.left, y + sprite.top, sprite.w, sprite.h);
}

function artScale(ctx: G): number {
  return Math.max(1, Math.min(3, Math.abs(ctx.getTransform().a) || 1));
}

function drawScale(ctx: G): number {
  return artScale(ctx) * defenseScale();
}

/** Ground contact for a piece whose gameplay point is at y. */
/** Tier of the line `id` belongs to, or 1 for pieces outside the tier lines. */
function tierOf(state: GameState, id: PieceId): number {
  return (LINE_IDS as string[]).includes(id) ? lineTier(state, id as LineId) : 1;
}

/** An evolved piece: a warm glow at its foot and a gold tier badge over its art. Drawn in unscaled piece units. */
function drawTierMark(ctx: G, id: PieceId, x: number, ground: number, tier: number): void {
  if (tier < 2) return;
  const art = PIECE_ART[id];
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = "rgba(255,206,92,0.5)";
  ctx.beginPath();
  ctx.ellipse(x, ground - 2, homeDrawing ? (HOME_ART[id]?.hw ?? art.hw) : Math.min(art.hw, 30) + 4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  const top = ground - Math.min(art.h, 60) - 6;
  ctx.fillStyle = "#f2c14e";
  ctx.strokeStyle = INK;
  ctx.lineWidth = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(x - 7, top - 6);
  ctx.lineTo(x + 7, top - 6);
  ctx.lineTo(x + 7, top + 2);
  ctx.lineTo(x, top + 7);
  ctx.lineTo(x - 7, top + 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = "bold 8px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tierNumeral(tier), x, top - 1.5);
  ctx.restore();
}

function groundOf(id: keyof typeof PIECE_ART, y: number): number {
  return y + PIECE_ART[id].foot * defenseScale();
}

/**
 * Draws a piece grown by the desktop defense scale around its ground contact, and by `fit` when it is shrunk
 * to fit its yard cell. Bakes already carry the extra resolution.
 */
function grown(ctx: G, x: number, ground: number, draw: () => void, fit = 1): void {
  const grow = defenseScale() * fit;
  if (grow === 1) {
    draw();
    return;
  }
  ctx.save();
  ctx.translate(x, ground);
  ctx.scale(grow, grow);
  ctx.translate(-x, -ground);
  draw();
  ctx.restore();
}

/* ---------- path helpers ---------- */

/** Left-lit / right-dark gradient for posts, drums and boxes. */
function lit(g: G, x0: number, x1: number, light: string, mid: string, dark: string): CanvasGradient {
  const grad = g.createLinearGradient(x0, 0, x1, 0);
  grad.addColorStop(0, light);
  grad.addColorStop(0.4, mid);
  grad.addColorStop(1, dark);
  return grad;
}

function box(g: G, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, r = 1.5): void {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

function poly(g: G, fill: string | CanvasGradient, ...points: number[]): void {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath();
  g.fill();
}

function oval(g: G, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function line(g: G, color: string, width: number, ...points: number[]): void {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.stroke();
}

const wood = (g: G, x0: number, x1: number) => lit(g, x0, x1, "#d8a866", "#a8743c", "#5e3a1c");
const iron = (g: G, x0: number, x1: number) => lit(g, x0, x1, "#c2c8cc", "#737b82", "#32383e");
const brass = (g: G, x0: number, x1: number) => lit(g, x0, x1, "#ffe9a0", "#d3a238", "#7a5210");
const clay = (g: G, x0: number, x1: number) => lit(g, x0, x1, "#f0a070", "#c4623a", "#6e2a14");

/* ---------- aim ---------- */

/** Angle from straight up toward the nearest bug, limited so barrels stay inside their footprint. */
function aim(state: GameState, x: number, y: number, limit = 1.15): number {
  let best = Infinity;
  let angle = 0;
  for (const bug of state.bugs) {
    if (!bug.alive || bug.kind === "egg") continue;
    const d = Math.hypot(bug.x - x, bug.y - y);
    if (d < best) {
      best = d;
      angle = Math.atan2(bug.x - x, y - bug.y);
    }
  }
  return Math.max(-limit, Math.min(limit, angle));
}

function rotated(ctx: G, x: number, y: number, angle: number, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  draw();
  ctx.restore();
}

/* ---------- Nail Post: a swivel nail gun behind sandbags ---------- */

function paintNailStand(g: G): void {
  box(g, -4, -22, 8, 18, iron(g, -4, 4), 1);
  box(g, -7, -23, 14, 4, iron(g, -7, 7), 1.5);
  const bag = (x: number, y: number) => {
    oval(g, x, y, 9, 5, lit(g, x - 9, x + 9, "#ecd9a8", "#c2a468", "#76602f"));
    line(g, "#76602f", 0.9, x - 4, y, x + 4, y);
  };
  bag(-9, -4);
  bag(9, -4);
  bag(0, -3);
  bag(-5, -10);
  bag(6, -10);
}

/** Pivot at the origin, barrel pointing up. */
function paintNailGun(g: G): void {
  // Nail belt feeding the receiver.
  for (let i = 0; i < 4; i++) {
    const x = 7 + i * 2.6;
    const y = -1 + i * i * 0.9;
    box(g, x, y - 4, 2.2, 8, brass(g, x, x + 2.2), 0.5);
    box(g, x + 0.4, y - 6, 1.4, 2.4, "#eef0f2", 0);
  }
  box(g, -3.4, -21, 6.8, 16, iron(g, -3.4, 3.4), 0.5);
  for (const y of [-16, -12]) box(g, -4.4, y, 8.8, 2, "#2c3236", 0.5);
  box(g, -5, -23, 10, 4.5, lit(g, -5, 5, "#f4f6f8", "#aab2b8", "#4a5258"), 1);
  box(g, -1.7, -22.4, 3.4, 2, "#0c0806", 0);
  // Armoured shield with a sight slit.
  poly(g, lit(g, -12, 12, "#b4bcc2", "#6a747c", "#2e343a"), -12, 2, -10, -8, -4, -9, 4, -9, 10, -8, 12, 2);
  box(g, -7, -5.5, 5, 2, "#0c0806", 0);
  box(g, -8, 2, 16, 7, lit(g, -8, 8, "#e86a50", "#b83a24", "#6a1a0c"), 2);
  for (const x of [-9, 9]) oval(g, x, -0.5, 1.2, 1.2, "#eef0f2");
  box(g, -2, 8, 4, 5, "#2c3236", 1);
}

function drawNail(ctx: G, state: GameState, x: number, y: number, scale: number, bar: Bar, hp: number): void {
  const dead = hp <= 0;
  put(ctx, bake("nailStand", 18, 24, scale, paintNailStand), x, y);
  const head = bake("nailGun", 18, 23, scale, paintNailGun, false, 14);
  const angle = dead ? 1.9 : aim(state, x, y - 22, 0.9);
  ctx.save();
  if (dead) ctx.globalAlpha = 0.6;
  rotated(ctx, x, y - 23, angle, () => put(ctx, head, 0, 0));
  ctx.restore();
  if (dead) puff(ctx, x, y - 32, state.time, "rgba(60,56,52,0.55)");
  if (state.nailWebbed > 0) {
    ctx.strokeStyle = "rgba(240,244,240,0.85)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      ctx.moveTo(x, y - 23);
      ctx.lineTo(x + Math.cos(i * 1.05) * 16, y - 23 + Math.sin(i * 1.05) * 14);
    }
    ctx.ellipse(x, y - 23, 10, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  bar(x - 16, y + 3, 32, hp / state.nailMax, "#d9d3c4");
}

function puff(ctx: G, x: number, y: number, time: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.7 + i / 3) % 1;
    ctx.beginPath();
    ctx.arc(x + Math.sin(i * 2.1 + t * 4) * 3, y - t * 10, 2 + t * 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ---------- Watchtower ---------- */

function paintTower(g: G): void {
  for (const side of [-1, 1]) line(g, "#7a4e26", 4.2, side * 15, -1, side * 10, -36);
  line(g, "#a8743c", 2, -13, -5, 11, -32);
  line(g, "#8a5a2c", 2, 13, -5, -11, -32);
  line(g, "#d8a866", 1.4, -4, -1, -4, -36);
  line(g, "#d8a866", 1.4, 4, -1, 4, -36);
  for (let y = -5; y > -36; y -= 6) line(g, "#d8a866", 1.4, -4, y, 4, y);
  box(g, -17, -41, 34, 5, wood(g, -17, 17));
  box(g, -13, -56, 26, 16, wood(g, -13, 13), 1);
  for (let x = -7; x <= 7; x += 7) line(g, "#5e3a1c", 0.8, x, -55, x, -41);
  box(g, -8, -52, 16, 7, "#1c120a", 1.5);
  box(g, -8, -52, 16, 1.6, "#f4c860", 0);
  poly(g, lit(g, -19, 19, "#c4553a", "#9a3624", "#54180e"), -19, -54, 0, -69, 19, -54);
  line(g, "#6e2214", 1, -12, -58, 12, -58);
  line(g, "#6e2214", 1, -7, -62, 7, -62);
}

function drawTower(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  put(ctx, bake("tower", 19, 70, scale, paintTower), x, y);
  rotated(ctx, x, y - 46, aim(state, x, y - 46, 1.3), () => {
    box(ctx, -3, -12, 6, 13, INK, 1);
    box(ctx, -1.8, -11, 3.6, 11, "#aab2b8", 0.5);
    oval(ctx, 0, 0, 3.6, 3.6, "#4a5258");
  });
}

/* ---------- Player house gun, mounted on the house front ---------- */

function paintHouseGunMount(g: G): void {
  box(g, -10, -1, 20, 9, wood(g, -10, 10), 2);
  box(g, -8, 6, 16, 3, wood(g, -8, 8), 1);
  oval(g, 0, 0, 6, 5, iron(g, -6, 6));
}

/** Pivot at the origin, barrel pointing up. */
function paintHouseGunHead(g: G): void {
  box(g, -2.8, -13, 5.6, 11, iron(g, -2.8, 2.8), 0.6);
  box(g, -3.8, -14.6, 7.6, 3.4, lit(g, -3.8, 3.8, "#f0e2b0", "#c4a24a", "#6a4e14"), 0.5);
  box(g, -1.3, -14.2, 2.6, 1.6, "#0c0806", 0);
  poly(g, lit(g, -9, 9, "#e0b15a", "#b07a2c", "#6a4210"), -9, 5, -7, -4, 7, -4, 9, 5);
  box(g, -4, -0.5, 8, 2.2, "#0c0806", 0);
}

function houseGunAim(state: GameState, x: number, y: number): number {
  return Math.atan2(state.aimX - x, y - state.aimY);
}

export function drawHouseGun(ctx: G, state: GameState): void {
  const fit = houseGunScale(state.houseTier);
  const scale = artScale(ctx) * fit;
  const { x, y } = houseGunAt(state.houseTier);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(fit, fit);
  ctx.translate(-x, -y);
  put(ctx, bake("houseGunMount", HOUSE_GUN_ART.hw, 10, scale, paintHouseGunMount, false, HOUSE_GUN_ART.below), x, y);
  const head = bake("houseGunHead", 10, 16, scale, paintHouseGunHead, false, 6);
  rotated(ctx, x, y, houseGunAim(state, x, y), () => put(ctx, head, 0, 0));
  ctx.restore();
}

/* ---------- Roof mounts ---------- */

function paintRoofMount(g: G): void {
  oval(g, 0, -2, 12, 4, iron(g, -12, 12));
  box(g, -6, -9, 12, 7, iron(g, -6, 6), 2);
}

/** Pivot at the origin, barrel pointing up. */
function paintRoofHead(g: G, twin: boolean): void {
  for (const x of twin ? [-3.6, 3.6] : [0]) {
    box(g, x - 2.4, -14, 4.8, 12, iron(g, x - 2.4, x + 2.4), 0.5);
    box(g, x - 3.3, -15.5, 6.6, 3.2, lit(g, x - 3.3, x + 3.3, "#f4f6f8", "#aab2b8", "#4a5258"), 0.5);
    box(g, x - 1.1, -15, 2.2, 1.4, "#0c0806", 0);
  }
  poly(g, lit(g, -9, 9, "#e86a50", "#b83a24", "#6a1a0c"), -9, 5, -7, -4, 7, -4, 9, 5);
  box(g, -4, -1.5, 8, 2, "#0c0806", 0);
}

export function drawRoofMounts(ctx: G, state: GameState): void {
  const fit = roofScale(state.houseTier);
  const scale = drawScale(ctx) * fit;
  const mounts = [
    state.houseTier >= 4 ? { at: roofGunAt(state.houseTier), twin: false } : null,
    state.roof2Owned ? { at: roofGun2At(state.houseTier), twin: true } : null,
  ];
  for (const mount of mounts) {
    if (!mount) continue;
    const { x, y } = mount.at;
    const ground = y + PIECE_ART.roofGun.foot * defenseScale() * fit;
    const pivot = ground - PIECE_ART.roofGun.foot;
    const [left, top, right, bottom] = roofGunRect(mount.at);
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, right - left, bottom - top);
    ctx.clip();
    grown(ctx, x, ground, () => {
      put(ctx, bake("roofMount", 12, 10, scale, paintRoofMount), x, ground);
      const head = bake(mount.twin ? "roofTwin" : "roofHead", 9, 16, scale, (g) => paintRoofHead(g, mount.twin), false, 7);
      rotated(ctx, x, pivot, aim(state, x, y, 1.0), () => put(ctx, head, 0, 0));
    }, fit);
    ctx.restore();
  }
}

/* ---------- Flood Light: a lamp on a bracket, bolted to the house ---------- */

function paintFloodBracket(g: G): void {
  box(g, -5, -9, 10, 9, iron(g, -5, 5), 1.5);
  for (const y of [-6.5, -2.5]) oval(g, 0, y, 1, 1, "#eef0f2");
  line(g, "#4a5258", 2.6, 0, -8, 0, -15);
  oval(g, 0, -15, 2.4, 2.4, iron(g, -2.4, 2.4));
}

/** Pivot at the origin, lens facing up. */
function paintFloodHead(g: G): void {
  poly(g, iron(g, -9, 9), -9, -5, 9, -5, 6.5, 5, -6.5, 5);
  for (const x of [-3.5, 0, 3.5]) line(g, "#2c3236", 0.9, x, -1, x, 3.5);
  box(g, -10, -7.5, 20, 3.4, lit(g, -10, 10, "#f4f6f8", "#aab2b8", "#4a5258"), 1);
  oval(g, 0, -7.6, 8, 2.6, "#fff6c8");
  oval(g, -2, -8, 3, 1, "#ffffff");
}

function drawFloodLight(ctx: G, state: GameState, x: number, ground: number, scale: number): void {
  const side = x < laneCenterX() ? -1 : 1;
  const pivot = ground - PIECE_ART.floodLight.foot;
  const tilt = side * 0.38;
  if (nightAttack(state) && state.phase === "play") {
    const lens = { x: x + Math.sin(tilt) * 8, y: pivot - Math.cos(tilt) * 8 };
    const glow = ctx.createRadialGradient(lens.x, lens.y, 1, lens.x, lens.y, 22);
    glow.addColorStop(0, "rgba(255,246,200,0.95)");
    glow.addColorStop(1, "rgba(255,246,200,0)");
    oval(ctx, lens.x, lens.y, 22, 22, glow);
  }
  put(ctx, bake("floodBracket", 6, 18, scale, paintFloodBracket, false), x, ground);
  rotated(ctx, x, pivot, tilt, () => put(ctx, bake("floodHead", 11, 9, scale, paintFloodHead, false, 6), 0, 0));
}

/* ---------- Fortress searchlights, beside the fixed house guns ---------- */

export function drawSearchlights(ctx: G, state: GameState): void {
  for (const lean of [-1, 1] as const) {
    const { x, y } = searchlightAt(lean);
    const tip = x + lean * 55 + Math.sin(state.time * 0.5 + lean) * 26;
    const beam = ctx.createLinearGradient(0, y, 0, 130);
    beam.addColorStop(0, "rgba(255,244,190,0.42)");
    beam.addColorStop(1, "rgba(255,244,190,0.04)");
    poly(ctx, beam, x - 6, y, tip - 34, 130, tip + 34, 130, x + 6, y);
    box(ctx, x - 1.5, y, 3, 8, "#3a3e42", 1);
    oval(ctx, x, y, 5, 5.5, INK);
    oval(ctx, x, y, 4, 4.5, "rgba(255,248,205,0.95)");
  }
}

/* ---------- Scarecrow ---------- */

function paintScarecrow(g: G, dead: boolean): void {
  const shirt = dead ? "#6e645a" : "#b8402c";
  const straw = dead ? "#8a8070" : "#f0c84e";
  box(g, -2.5, -32, 5, 32, wood(g, -2.5, 2.5), 1);
  line(g, "#8a5a2c", 3.4, -13, -31, 13, -31);
  for (const side of [-1, 1]) {
    for (const [dx, dy] of [[2, -4], [3, 1], [1, 5]]) line(g, straw, 1.8, side * 11, -30, side * (11 + dx), -30 + dy);
  }
  for (const x of [-6, -2, 2, 6]) line(g, straw, 1.8, x, -18, x * 1.3, -11);
  poly(g, shirt, -13, -35, -4, -37, 4, -37, 13, -35, 13, -27, 8, -28, 9, -17, -9, -17, -8, -28, -13, -27);
  for (const x of [-4, 3]) line(g, dead ? "#4e463e" : "#7a2014", 1.6, x, -34, x, -18);
  line(g, dead ? "#4e463e" : "#e8a080", 1, -8, -24, 8, -24);
  box(g, 1, -23, 6, 5, "#4a6a9a", 0.5);
  line(g, "#e0b060", 1.6, -8, -18, 8, -18);
  oval(g, 0, -42, 8.5, 8, lit(g, -8, 8, "#f4dca8", "#d4ac6c", "#8a6a38"));
  for (const x of [-3.2, 3.2]) {
    line(g, INK, 1.5, x - 1.7, -44.7, x + 1.7, -41.3);
    line(g, INK, 1.5, x + 1.7, -44.7, x - 1.7, -41.3);
  }
  line(g, INK, 1.1, -4, -38, -1.5, -37, 1.5, -37, 4, -38);
  const tilt = dead ? 4 : 0;
  poly(g, lit(g, -15, 15, "#f8dc80", "#d8a838", "#8a6414"), -15, -47 + tilt, 15, -47 - tilt, 9, -50 - tilt, -9, -50 + tilt);
  poly(g, lit(g, -8, 8, "#f8dc80", "#d8a838", "#8a6414"), -8, -49 + tilt, -5, -56, 5, -56, 8, -49 - tilt);
  line(g, dead ? "#4e463e" : "#a0301c", 2.4, -7, -50.5 + tilt, 7, -50.5 - tilt);
}

function drawScarecrow(ctx: G, hp: number, x: number, y: number, scale: number, bar: Bar, max: number): void {
  const dead = hp <= 0;
  put(ctx, bake(dead ? "scarecrowDead" : "scarecrow", 15, 56, scale, (g) => paintScarecrow(g, dead)), x, y);
  if (!dead) bar(x - 14, y + 4, 28, hp / max, "#c8a060");
}

/* ---------- Yard Lamp ---------- */

function paintLamp(g: G): void {
  oval(g, 0, -2, 9, 3.5, lit(g, -9, 9, "#c8c2b4", "#8a847a", "#46423a"));
  box(g, -2.5, -28, 5, 27, iron(g, -2.5, 2.5), 1);
  line(g, "#4a5258", 1.6, -6, -22, 0, -26, 6, -22);
  box(g, -8, -30, 16, 3, iron(g, -8, 8), 1);
  poly(g, "#ffd860", -7, -42, 7, -42, 6, -30, -6, -30);
  oval(g, 0, -36, 3, 4.5, "#fffbe0");
  for (const x of [-6.5, 0, 6.5]) line(g, "#2c3236", 1.3, x, -42, x * 0.9, -30);
  poly(g, iron(g, -10, 10), -10, -41, 0, -47, 10, -41);
}

function drawLamp(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  const pulse = 0.85 + Math.sin(state.time * 3) * 0.15;
  const radius = homeDrawing ? 12 : 24;
  const glow = ctx.createRadialGradient(x, y - 36, 2, x, y - 36, radius);
  glow.addColorStop(0, "rgba(255,226,120,0.6)");
  glow.addColorStop(1, "rgba(255,226,120,0)");
  ctx.globalAlpha = pulse;
  oval(ctx, x, y - 36, radius, radius, glow);
  ctx.globalAlpha = 1;
  put(ctx, bake("lamp", 11, 47, scale, paintLamp), x, y);
}

/* ---------- Bee Box ---------- */

function paintBeeBox(g: G): void {
  for (const x of [-11, 8]) box(g, x, -6, 3, 6, wood(g, x, x + 3), 0.5);
  const paint = lit(g, -13, 13, "#fffdf0", "#efe6c8", "#a89c74");
  box(g, -13, -17, 26, 12, paint);
  box(g, -13, -28, 26, 11, paint);
  line(g, "#7a6c44", 1.2, -12, -17, 12, -17);
  box(g, -15, -33, 30, 6, brass(g, -15, 15), 2);
  box(g, -7, -9, 14, 2.6, "#1c1408", 1);
  const hex: number[] = [];
  for (let i = 0; i < 6; i++) hex.push(Math.cos(i * 1.047) * 5, -22 + Math.sin(i * 1.047) * 4.6);
  poly(g, "#e8a81c", ...hex);
  oval(g, 0, -22, 1.6, 1.5, "#5a3a08");
}

function drawBeeBox(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  put(ctx, bake("beeBox", 15, 33, scale, paintBeeBox), x, y);
  for (let i = 0; i < 3; i++) {
    const t = state.time * (2.2 + i * 0.4) + i * 2.1;
    const bx = x + Math.cos(t) * (10 + i);
    const by = y - 24 + Math.sin(t * 1.7) * 7;
    oval(ctx, bx, by - 1.8, 2.2, 1.4, "rgba(235,248,255,0.85)");
    oval(ctx, bx, by, 2.8, 2.1, INK);
    oval(ctx, bx, by, 2, 1.4, "#ffc820");
    line(ctx, INK, 0.9, bx, by - 1.4, bx, by + 1.4);
  }
}

/* ---------- Repair Bench ---------- */

function paintBench(g: G): void {
  for (const x of [-15, 11]) box(g, x, -17, 4, 17, wood(g, x, x + 4), 0.5);
  box(g, -12, -7, 24, 3, "#7a4e26", 0.5);
  box(g, -17, -21, 34, 5.5, wood(g, -17, 17));
  box(g, -15, -29, 13, 8, lit(g, -15, -2, "#f07860", "#c4372a", "#701610"), 2);
  line(g, "#3a3e42", 1.6, -11, -29, -11, -32, -6, -32, -6, -29);
  line(g, "#c8914e", 3, 3, -22, 11, -31);
  box(g, 7, -34, 11, 5.5, iron(g, 7, 18), 1);
  poly(g, iron(g, -2, 12), 1, -15, 14, -9, 13, -7, 1, -11);
  box(g, -3, -16, 5, 6, "#8a3a20", 1.5);
}

/* ---------- Lookout Bell ---------- */

function paintBell(g: G): void {
  for (const side of [-1, 1]) line(g, side < 0 ? "#b88450" : "#7a4e26", 4, side * 14, -1, side * 9, -36);
  poly(g, lit(g, -17, 17, "#c4553a", "#9a3624", "#54180e"), -17, -36, 0, -45, 17, -36);
  box(g, -12, -37, 24, 4, wood(g, -12, 12), 1);
  line(g, INK, 1.6, 0, -33, 0, -30);
  g.fillStyle = brass(g, -10, 10);
  g.beginPath();
  g.moveTo(-10, -13);
  g.quadraticCurveTo(-7, -16, -6, -24);
  g.quadraticCurveTo(-5, -31, 0, -31);
  g.quadraticCurveTo(5, -31, 6, -24);
  g.quadraticCurveTo(7, -16, 10, -13);
  g.closePath();
  g.fill();
  box(g, -10.5, -14, 21, 2.6, "#ffe9a0", 1);
  oval(g, 0, -9.5, 2.6, 2.6, "#7a5210");
}

/* ---------- Zap Pole ---------- */

function paintZapPole(g: G): void {
  box(g, -9, -6, 18, 6, lit(g, -9, 9, "#d4cec0", "#948e82", "#4c483e"), 2);
  box(g, -2.8, -40, 5.6, 35, iron(g, -2.8, 2.8), 1);
  poly(g, "#ffd42a", -7, -18, 7, -18, 7, -8, -7, -8);
  poly(g, INK, 2, -18, -3, -12.5, 0, -12.5, -2, -8, 3, -14, 0, -14);
  for (const y of [-25, -30.5, -36]) {
    oval(g, 0, y, 7.5, 2.5, lit(g, -8, 8, "#f4fbff", "#9cc4dc", "#48708c"));
    line(g, "#c87434", 1.1, -4, y + 2.6, 4, y + 2.6);
  }
  const orb = g.createRadialGradient(-2.5, -47, 1, 0, -44, 8);
  orb.addColorStop(0, "#ffffff");
  orb.addColorStop(0.45, "#8fe4ff");
  orb.addColorStop(1, "#1c6ca8");
  oval(g, 0, -45, 7.5, 7.5, orb);
}

function drawZapPole(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  const sparking = state.zapFlashes.some((flash) => flash.life > ZAP_FLASH_LIFE * 0.4);
  put(ctx, bake("zapPole", 12, 53, scale, paintZapPole), x, y);
  const top = y - 45;
  const reach = sparking ? 14 : 11;
  ctx.strokeStyle = sparking ? "#e8fbff" : "rgba(160,232,255,0.85)";
  ctx.lineWidth = sparking ? 1.8 : 1.1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + Math.floor(state.time * 9) * 0.7;
    ctx.moveTo(x + Math.cos(a) * 7, top + Math.sin(a) * 7);
    ctx.lineTo(x + Math.cos(a + 0.35) * reach * 0.8, top + Math.sin(a + 0.35) * reach * 0.8);
    ctx.lineTo(x + Math.cos(a) * reach, top + Math.sin(a) * reach * 0.9);
  }
  ctx.stroke();
}

/* ---------- Sprinkler line: garden spray, then frost, fog, and a cryo tower ---------- */

const frost = (g: G, x0: number, x1: number) => lit(g, x0, x1, "#e8f7ff", "#8eb8d4", "#3a5c78");
const ice = (g: G, x0: number, x1: number) => lit(g, x0, x1, "#d8f4ff", "#5aa8d4", "#1c4a78");

function paintSprinkler(g: G): void {
  g.strokeStyle = "#3e8a3a";
  g.lineWidth = 3.6;
  g.beginPath();
  g.ellipse(-6, -4, 13, 4, 0, 0.3, Math.PI * 1.95);
  g.stroke();
  poly(g, brass(g, -10, 10), -10, 0, -3, -9, 3, -9, 10, 0, 6, 0, 0, -5, -6, 0);
  box(g, -3, -21, 6, 14, brass(g, -3, 3), 1);
  box(g, -5.5, -12, 11, 3, "#c4412c", 1);
  oval(g, 0, -22, 5.5, 4.5, brass(g, -6, 6));
}

/** Tier II: a squat frost tank with mist nozzles, instead of the garden hose and spinning arms. */
function paintFrostMister(g: G): void {
  oval(g, 0, -2, 11, 3.4, frost(g, -11, 11));
  box(g, -8, -16, 16, 14, frost(g, -8, 8), 3);
  box(g, -9.5, -18, 19, 3.4, ice(g, -9.5, 9.5), 1.2);
  box(g, -3, -22, 6, 5, frost(g, -3, 3), 1);
  for (const x of [-6, 0, 6]) {
    box(g, x - 1.4, -24, 2.8, 4, "#c8e8f8", 0.8);
    oval(g, x, -24.5, 1.6, 1.2, "#eefbff");
  }
  poly(g, "#d8f4ff", -3.5, -26, 0, -31, 3.5, -26);
  oval(g, 0, -11, 3.2, 3.2, ice(g, -3, 3));
  oval(g, -1, -12, 1.1, 1.1, "#ffffff");
}

/** Tier III: a taller fog canister with side vents that pour freezing fog. */
function paintFrostFogger(g: G): void {
  oval(g, 0, -2, 12, 3.6, frost(g, -12, 12));
  box(g, -9, -22, 18, 20, ice(g, -9, 9), 3);
  box(g, -10.5, -24, 21, 3.6, frost(g, -10.5, 10.5), 1.2);
  for (const y of [-18, -13, -8]) box(g, -8, y, 16, 1.4, "rgba(220,244,255,0.55)", 0.4);
  for (const side of [-1, 1]) {
    box(g, side < 0 ? -13 : 9, -16, 4, 8, frost(g, side < 0 ? -13 : 9, side < 0 ? -9 : 13), 1);
    oval(g, side * 13, -16, 2.2, 2.6, "#d8f4ff");
    oval(g, side * 13, -10, 2.2, 2.6, "#d8f4ff");
  }
  box(g, -3.2, -28, 6.4, 5, ice(g, -3.2, 3.2), 1);
  oval(g, 0, -29, 4.2, 2.4, "#e8f8ff");
}

/** Tier IV: a slim cryo tower with a crystal core, kept inside the Sprinkler art box. */
function paintCryoTower(g: G): void {
  oval(g, 0, -2, 11, 3.4, ice(g, -11, 11));
  box(g, -6, -7, 12, 5, frost(g, -6, 6), 1.5);
  box(g, -4.2, -22, 8.4, 16, ice(g, -4.2, 4.2), 1.2);
  for (const y of [-18, -13, -8]) {
    oval(g, 0, y, 6.2, 2.1, frost(g, -6, 6));
    line(g, "#c8e8f8", 0.9, -3.4, y + 2.2, 3.4, y + 2.2);
  }
  poly(g, "#b8e8ff", -7, -22, 0, -27, 7, -22, 4.5, -20, -4.5, -20);
  const core = g.createRadialGradient(-1.4, -29, 0.6, 0, -28, 5.5);
  core.addColorStop(0, "#ffffff");
  core.addColorStop(0.45, "#9ee4ff");
  core.addColorStop(1, "#1c6ca8");
  oval(g, 0, -28.5, 5.2, 5.2, core);
  poly(g, "#e8fbff", -2.2, -33, 0, -36, 2.2, -33);
}

function drawSprinklerSpray(ctx: G, time: number, x: number, y: number): void {
  const spin = time * 3;
  const reach = Math.cos(spin) * 9;
  const lean = Math.sin(spin) * 2.5;
  line(ctx, INK, 4.6, x - reach, y - 23 - lean, x + reach, y - 23 + lean);
  line(ctx, "#e0b84c", 2.4, x - reach, y - 23 - lean, x + reach, y - 23 + lean);
  ctx.fillStyle = "#d4f0ff";
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 5; i++) {
      const t = (i - 1 + ((time * 2.4) % 1)) / 5;
      const px = x + side * (8 + t * 13);
      const py = y - 24 - Math.sin(t * Math.PI * 0.85) * 9 + t * t * 14;
      ctx.beginPath();
      ctx.arc(px, py, 1.9 - t * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFrostMist(ctx: G, time: number, x: number, y: number): void {
  ctx.fillStyle = "rgba(214,242,255,0.85)";
  for (let i = 0; i < 10; i++) {
    const t = (i / 10 + time * 0.35) % 1;
    const a = i * 0.63 + time * 0.4;
    const px = x + Math.cos(a) * (5 + t * 12);
    const py = y - 22 - Math.sin(t * Math.PI) * 7 + t * 10;
    ctx.globalAlpha = 0.75 - t * 0.45;
    ctx.beginPath();
    ctx.arc(px, py, 1.5 + t * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFrostFog(ctx: G, time: number, x: number, y: number): void {
  for (let i = 0; i < 7; i++) {
    const t = (i / 7 + time * 0.22) % 1;
    const side = i % 2 ? 1 : -1;
    ctx.globalAlpha = 0.28 + (1 - t) * 0.28;
    ctx.fillStyle = i % 2 ? "#d8f4ff" : "#b8dcec";
    ctx.beginPath();
    ctx.ellipse(x + side * (6 + t * 14), y - 10 - Math.sin(t * Math.PI) * 8, 7 + t * 5, 3.4 + t * 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawCryoPulse(ctx: G, time: number, x: number, y: number): void {
  const pulse = 0.55 + Math.sin(time * 4) * 0.2;
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = "#b8ecff";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x, y - 6, 12 + pulse * 4, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#e8fbff";
  for (let i = 0; i < 5; i++) {
    const t = (i / 5 + time * 0.5) % 1;
    ctx.globalAlpha = 0.8 - t * 0.6;
    ctx.beginPath();
    ctx.arc(x + Math.sin(i * 1.7 + time) * 6, y - 26 - t * 6, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSprinkler(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  const tier = lineTier(state, "sprinkler");
  if (tier >= 4) {
    put(ctx, bake("cryoTower", 14, 38, scale, paintCryoTower), x, y);
    drawCryoPulse(ctx, state.time, x, y);
    return;
  }
  if (tier === 3) {
    put(ctx, bake("frostFogger", 16, 32, scale, paintFrostFogger), x, y);
    drawFrostFog(ctx, state.time, x, y);
    return;
  }
  if (tier === 2) {
    put(ctx, bake("frostMister", 14, 32, scale, paintFrostMister), x, y);
    drawFrostMist(ctx, state.time, x, y);
    return;
  }
  put(ctx, bake("sprinkler", 20, 27, scale, paintSprinkler), x, y);
  drawSprinklerSpray(ctx, state.time, x, y);
}

/* ---------- Thumper ---------- */

function paintThumperFrame(g: G): void {
  box(g, -16, -6, 32, 6, iron(g, -16, 16), 2);
  for (const side of [-1, 1]) line(g, side < 0 ? "#b88450" : "#7a4e26", 3.4, side * 13, -5, side * 6, -43);
  box(g, -2, -44, 4, 39, iron(g, -2, 2), 1);
  box(g, -9, -46, 18, 4, wood(g, -9, 9), 1);
}

function paintThumperWeight(g: G): void {
  box(g, -10, -14, 20, 14, iron(g, -10, 10), 3);
  box(g, -10.5, -9.5, 21, 4.5, "#ffd42a", 0);
  for (let x = -9; x < 9; x += 6) poly(g, INK, x, -5, x + 3, -9.5, x + 5.5, -9.5, x + 2.5, -5);
  box(g, -6, -17, 12, 4, "#4a5258", 1);
}

function drawThumper(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  // thumperCd runs 3.2 -> 0: the weight lands as it resets, then winches back up.
  const since = state.thumperCd > 0 ? 3.2 - state.thumperCd : 3.2;
  const lift = Math.min(1, since / 2);
  put(ctx, bake("thumperFrame", 16, 46, scale, paintThumperFrame), x, y);
  put(ctx, bake("thumperWeight", 11, 17, scale, paintThumperWeight, false), x, y - 6 - lift * 17);
  if (state.thumperCd > 2.75) {
    ctx.strokeStyle = "rgba(226,206,160,0.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 17 + since * 30, 5 + since * 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/* ---------- Lob Pot: a clay pot on a little catapult ---------- */

function paintLobPot(g: G): void {
  box(g, -21, -7, 40, 5, wood(g, -21, 19), 1);
  for (const x of [-15, 13]) {
    oval(g, x, -3.5, 4.5, 4.5, "#5e3a1c");
    oval(g, x, -3.5, 1.6, 1.6, "#d8a866");
  }
  poly(g, wood(g, -9, 7), -9, -6, -3, -20, 1, -20, 7, -6, 3, -6, -1, -14, -5, -6);
  line(g, "#b88450", 4.4, -18, -9, 8, -25);
  g.fillStyle = clay(g, -2, 20);
  g.beginPath();
  g.ellipse(9, -28, 11, 9.5, 0, 0, Math.PI * 2);
  g.fill();
  box(g, 2, -39, 14, 4.5, clay(g, 2, 16), 1.5);
  box(g, 4, -39.5, 10, 2, "#2a1008", 1);
  line(g, "#ffe0b0", 1.6, 0, -28, 18, -28);
  oval(g, -16, -12, 4, 3.5, iron(g, -20, -12));
}

/* ---------- Burner Vent ---------- */

function paintBurner(g: G): void {
  box(g, -16, -13, 32, 13, iron(g, -16, 16), 2);
  for (let x = -11; x <= 9; x += 5) box(g, x, -10, 2.6, 7, "#1a0c06", 1);
  for (let x = -11; x <= 9; x += 5) box(g, x + 0.3, -6, 2, 2.6, "#ff8a24", 0.5);
  for (const x of [-13.5, 13.5]) oval(g, x, -11, 1.3, 1.3, "#eef0f2");
  box(g, -8, -20, 16, 8, iron(g, -8, 8), 1);
  box(g, -10.5, -23, 21, 4.5, iron(g, -10.5, 10.5), 1.5);
}

function paintFlame(g: G): void {
  const flame = (w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-w, 0);
    g.bezierCurveTo(-w * 1.4, -h * 0.45, -w * 0.2, -h * 0.6, 0, -h);
    g.bezierCurveTo(w * 0.1, -h * 0.65, w * 1.5, -h * 0.45, w, 0);
    g.closePath();
    g.fill();
  };
  flame(8.5, 30, "#e2461a");
  flame(5.5, 21, "#ffa01e");
  flame(3, 12, "#ffee8a");
}

function drawBurner(ctx: G, state: GameState, x: number, y: number, scale: number): void {
  put(ctx, bake("burner", 17, 23, scale, paintBurner), x, y);
  const flame = bake("flame", 11, 31, scale, paintFlame, false);
  const flicker = 0.9 + Math.sin(state.time * 17) * 0.07 + Math.sin(state.time * 29) * 0.05;
  ctx.save();
  ctx.translate(x, y - 22);
  ctx.scale(2 - flicker, flicker);
  put(ctx, flame, 0, 0);
  ctx.restore();
}

/* ---------- Snap Trap ---------- */

function paintSnap(g: G, armed: boolean): void {
  poly(g, wood(g, -17, 17), -17, 0, -14, -14, 14, -14, 17, 0);
  box(g, -17, -1, 34, 3, "#6a4220", 0.5);
  line(g, "#5e3a1c", 0.8, -13, -9, 13, -9);
  for (let x = -9; x <= 9; x += 3.6) line(g, "#dfe4e8", 1.4, x, -10, x + 1.6, -6);
  if (armed) {
    line(g, "#cfd6dc", 2.8, -12, -9, -12, -26, 12, -26, 12, -9);
    for (let x = -8; x <= 8; x += 4) poly(g, "#f0f3f5", x - 2, -25, x + 2, -25, x, -20);
    poly(g, "#ffd23c", -6, -3, 7, -3, 6, -11);
    oval(g, 2.5, -5.5, 1.3, 1.1, "#a87808");
  } else {
    line(g, "#cfd6dc", 2.8, -12, -9, -13, -2, 13, -2, 12, -9);
    for (let x = -8; x <= 8; x += 4) poly(g, "#f0f3f5", x - 2, -3, x + 2, -3, x, -7);
  }
}

/* ---------- Pop Pots ---------- */

function paintPopPots(g: G, used: boolean): void {
  for (const [x, y] of [[-9, -2], [9, 0]]) {
    if (used) {
      oval(g, x, y - 2, 10, 3.5, "#2a2018");
      poly(g, clay(g, x - 9, x + 9), x - 9, y - 1, x - 7, y - 11, x - 2, y - 6, x + 1, y - 2);
      poly(g, clay(g, x - 9, x + 9), x + 1, y - 1, x + 6, y - 9, x + 9, y - 1);
      continue;
    }
    for (const dx of [-3.5, 0, 3.5]) {
      line(g, "#d42a1c", 3, x + dx * 0.8, y - 15, x + dx * 1.5, y - 25);
      line(g, "#ffe070", 1.6, x + dx * 1.2, y - 21, x + dx * 1.25, y - 22);
    }
    line(g, "#3a2a18", 1, x, y - 25, x + 2, y - 30);
    oval(g, x + 2, y - 31, 2.4, 2.4, "#ffd23c");
    oval(g, x + 2, y - 31, 1, 1, "#fffbe0");
    poly(g, clay(g, x - 9, x + 9), x - 8, y - 15, x + 8, y - 15, x + 5.5, y, x - 5.5, y);
    box(g, x - 9.5, y - 18, 19, 4.5, clay(g, x - 9.5, x + 9.5), 1);
    line(g, "#f8d0a0", 1.2, x - 6.5, y - 9, x + 6.5, y - 9);
  }
}

/* ---------- Glue Patch line and Salt Ring: flat on the lawn, around the gameplay point ---------- */

function paintGlueSplat(g: G, cy: number): void {
  const goo = g.createRadialGradient(-10, cy - 6, 6, 0, cy, 70);
  goo.addColorStop(0, "#fbe48a");
  goo.addColorStop(0.6, "#d9a62c");
  goo.addColorStop(1, "#9a6a10");
  // Overlapping splats give a lumpy spill rather than a smooth oval.
  g.fillStyle = goo;
  g.beginPath();
  for (const [x, y, rx, ry] of [[0, 0, 40, 15], [-36, -3, 22, 10], [34, 3, 24, 11], [-16, 8, 20, 8], [18, -10, 18, 8], [58, -4, 9, 5], [-56, 9, 8, 4.5], [46, 14, 6, 3.5], [-44, -14, 5, 3], [68, 8, 3.5, 2.4]]) {
    g.moveTo(x + rx, cy + y);
    g.ellipse(x, cy + y, rx, ry, 0, 0, Math.PI * 2);
  }
  g.fill();
  for (const [x, y, rx] of [[-20, cy - 7, 13], [22, cy - 2, 8], [40, cy + 4, 5], [-38, cy - 4, 6]]) oval(g, x, y, rx, 2.2, "rgba(255,252,224,0.85)");
  for (const [x, y, r] of [[-6, cy + 5, 3.6], [8, cy - 6, 2.4], [28, cy + 8, 3], [-30, cy + 4, 2]]) {
    oval(g, x, y, r, r * 0.8, "#a87810");
    oval(g, x - r * 0.3, y - r * 0.3, r * 0.4, r * 0.3, "#fffbe0");
  }
  // The bottle it came from, standing at the edge.
  box(g, -76, -34, 17, 26, lit(g, -76, -59, "#ffffff", "#ece8dc", "#a29c8e"), 4);
  poly(g, "#e8702a", -72, -34, -69, -40, -66, -40, -63, -34);
  poly(g, "#e8702a", -69, -40, -67.5, -44, -66, -40);
  box(g, -75, -27, 15, 10, "#3468b8", 1);
  g.fillStyle = "#ffffff";
  g.font = "700 6px Trebuchet MS, sans-serif";
  g.textAlign = "center";
  g.fillText("GLUE", -67.5, -20);
}

/** Tier II: a dark tar pit with a muddy rim and thick bubbles. */
function paintTarPit(g: G, cy: number): void {
  const tar = g.createRadialGradient(-8, cy - 4, 4, 0, cy, 62);
  tar.addColorStop(0, "#4a3424");
  tar.addColorStop(0.45, "#241810");
  tar.addColorStop(1, "#120c08");
  g.fillStyle = tar;
  g.beginPath();
  for (const [x, y, rx, ry] of [[0, 0, 42, 16], [-34, -2, 20, 9], [32, 3, 22, 10], [-14, 8, 18, 7], [16, -8, 16, 7], [54, -2, 8, 4.5], [-52, 8, 7, 4]]) {
    g.moveTo(x + rx, cy + y);
    g.ellipse(x, cy + y, rx, ry, 0, 0, Math.PI * 2);
  }
  g.fill();
  g.strokeStyle = "#5a4030";
  g.lineWidth = 3.2;
  g.beginPath();
  g.ellipse(0, cy, 48, 18, 0, 0, Math.PI * 2);
  g.stroke();
  for (const [x, y, r] of [[-10, cy + 2, 4.2], [12, cy - 4, 3.2], [26, cy + 5, 2.6], [-28, cy + 3, 2.4], [4, cy + 7, 2]]) {
    oval(g, x, y, r, r * 0.75, "#3a2818");
    oval(g, x - r * 0.3, y - r * 0.28, r * 0.35, r * 0.28, "#6a5040");
  }
  for (const [x, y, rx] of [[-18, cy - 6, 10], [20, cy - 2, 7]]) oval(g, x, y, rx, 1.8, "rgba(90,70,50,0.45)");
}

/** Tier III: a smooth amber pool with a set, glassy surface. */
function paintAmberPool(g: G, cy: number): void {
  const amber = g.createRadialGradient(-8, cy - 5, 5, 0, cy, 64);
  amber.addColorStop(0, "#ffe08a");
  amber.addColorStop(0.4, "#e8a020");
  amber.addColorStop(0.75, "#c46a10");
  amber.addColorStop(1, "#8a3c08");
  oval(g, 0, cy, 50, 18, amber);
  oval(g, -14, cy - 4, 18, 6, "rgba(255,244,190,0.55)");
  oval(g, 16, cy + 3, 12, 4, "rgba(255,220,120,0.4)");
  g.strokeStyle = "#a85810";
  g.lineWidth = 2.2;
  g.beginPath();
  g.ellipse(0, cy, 50, 18, 0, 0, Math.PI * 2);
  g.stroke();
  // A couple of leaves and a tiny trapped fleck show the amber has set.
  poly(g, "#6a8a28", -8, cy + 2, -2, cy - 4, 6, cy + 1, -1, cy + 5);
  poly(g, "#4a6a18", 14, cy - 1, 20, cy - 5, 22, cy, 16, cy + 3);
  oval(g, -22, cy + 4, 2.2, 1.6, "#5a3010");
}

/** Tier IV: a still stasis field of pale rings, not a puddle. */
function paintStasisField(g: G, cy: number): void {
  const field = g.createRadialGradient(0, cy, 4, 0, cy, 58);
  field.addColorStop(0, "rgba(186,246,255,0.55)");
  field.addColorStop(0.55, "rgba(90,170,230,0.38)");
  field.addColorStop(1, "rgba(40,80,160,0.12)");
  oval(g, 0, cy, 52, 19, field);
  for (const [rx, ry, color, width] of [[50, 18, "#7ad8f0", 2.2], [36, 13, "#b8f0ff", 1.6], [22, 8, "#e8fbff", 1.4]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(0, cy, rx, ry, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = "rgba(220,250,255,0.85)";
  g.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.beginPath();
    g.moveTo(Math.cos(a) * 10, cy + Math.sin(a) * 4);
    g.lineTo(Math.cos(a) * 46, cy + Math.sin(a) * 16);
    g.stroke();
  }
  oval(g, 0, cy, 6, 3.2, "#e8fbff");
  oval(g, -1.4, cy - 0.8, 2.2, 1.2, "#ffffff");
}

function paintGlue(g: G, tier: number): void {
  const cy = -20;
  if (tier >= 4) paintStasisField(g, cy);
  else if (tier === 3) paintAmberPool(g, cy);
  else if (tier === 2) paintTarPit(g, cy);
  else paintGlueSplat(g, cy);
}

function paintSaltRing(g: G): void {
  const cy = -24;
  g.strokeStyle = "#e4e0d4";
  g.lineWidth = 6;
  g.beginPath();
  g.ellipse(0, cy, 48, 19, 0, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const x = Math.cos(a) * (48 + ((i * 7) % 5) - 2);
    const y = cy + Math.sin(a) * (19 + ((i * 5) % 4) - 1.5);
    const s = 2.2 + ((i * 11) % 3) * 0.7;
    poly(g, i % 3 ? "#ffffff" : "#d8e4ea", x - s, y, x, y - s * 1.2, x + s, y, x, y + s * 0.6);
  }
  // Shaker standing on the ring.
  box(g, 36, -41, 16, 21, lit(g, 36, 52, "#ffffff", "#d4e4ec", "#7c96a4"), 4);
  box(g, 38, -34, 12, 9, "#3a68b0", 1);
  g.fillStyle = "#ffffff";
  g.font = "700 6px Trebuchet MS, sans-serif";
  g.textAlign = "center";
  g.fillText("SALT", 44, -27.5);
  box(g, 37, -47, 14, 7, iron(g, 37, 51), 3);
  for (const x of [40.5, 44, 47.5]) oval(g, x, -44.5, 0.9, 0.9, INK);
}

/* ---------- Picnic Decoy ---------- */

function paintDecoy(g: G): void {
  poly(g, "#f4ece0", -23, -2, -14, -17, 23, -17, 15, -2);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      if ((i + j) % 2) continue;
      const x = -23 + i * 9.5 + j * 3;
      const y = -2 - j * 5;
      poly(g, "#c4372a", x, y, x + 3, y - 5, x + 12.5, y - 5, x + 9.5, y);
    }
  }
  line(g, "#8a5a2c", 3, -13, -18, -12, -30, -2, -30, -1, -18);
  box(g, -17, -21, 20, 13, wood(g, -17, 3), 3);
  for (let x = -13; x < 2; x += 5) line(g, "#5e3a1c", 1, x, -19, x, -10);
  box(g, -18, -23, 22, 4, wood(g, -18, 4), 1.5);
  poly(g, "#f0c060", 4, -8, 19, -8, 12, -20);
  line(g, "#58a038", 2, 6, -10, 17, -10);
  oval(g, 12, -5, 4.2, 4, lit(g, 8, 16, "#ff8a70", "#d8301c", "#801408"));
}

/* ---------- assembly ---------- */

export interface YardPiece {
  /** Ground contact y; pieces draw back to front, interleaved with the fence rows. */
  base: number;
  draw: () => void;
}

/** Whether a piece shows: bought and placed, and, under Live Yard, switched on. Arrange yard shows every owned piece. */
function shows(state: GameState, id: LiveSlotKey, arranging: boolean): boolean {
  return arranging ? pieceCount(state, id) > 0 : defenseActive(state, id);
}

/** Flat things on the lawn: under every fence, piece and bug. */
export function drawYardDecals(ctx: G, state: GameState, arranging = false): void {
  const scale = drawScale(ctx);
  const range = (x: number, y: number, r: number, color: string) => {
    ctx.save();
    ctx.setLineDash([5, 8]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    // Sideways reach follows the wider lane; height stays the phone range.
    ctx.ellipse(x, y, r * laneScale(), r, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };
  if (shows(state, "zapPole", arranging)) {
    for (const pole of placedSpots(state, "zapPole")) if (pole) range(pole.x, pole.y, zapPoleRange(), "rgba(150,226,255,0.6)");
  }
  if (shows(state, "sprinkler", arranging)) {
    for (const head of placedSpots(state, "sprinkler")) if (head) range(head.x, head.y, sprinklerRange(), "rgba(214,242,255,0.6)");
  }
  const flat = (id: "glue" | "saltRing", key: string, paint: (g: G) => void) => {
    const art = PIECE_ART[id];
    for (const at of placedSpots(state, id)) {
      if (at) grown(ctx, at.x, at.ground, () => {
        put(ctx, bake(key, art.hw + 24, art.h, scale, paint, false), at.x, at.ground);
        drawTierMark(ctx, id, at.x, at.ground, tierOf(state, id));
      }, at.scale);
    }
  };
  if (shows(state, "glue", arranging)) {
    const tier = tierOf(state, "glue");
    flat("glue", `glue:${tier}`, (g) => paintGlue(g, tier));
  }
  if (shows(state, "saltRing", arranging)) flat("saltRing", "saltRing", paintSaltRing);
}

/** Every standing defense that is bought and placed, sorted back to front. */
export function yardPieces(ctx: G, state: GameState, bar: Bar, arranging = false): YardPiece[] {
  const scale = drawScale(ctx);
  const pieces: YardPiece[] = [];
  /** Every placed copy of `id`; `show` is the Live Yard and ownership gate for the whole piece. */
  const add = (id: PieceId, show: boolean, draw: (x: number, ground: number, copy: number) => void) => {
    if (!show) return;
    placedSpots(state, id).forEach((spot, copy) => {
      if (!spot) return;
      const base = spot.ground;
      const tier = tierOf(state, id);
      pieces.push({
        base,
        draw: () => {
          const paint = () =>
            grown(ctx, spot.x, base, () => {
              draw(spot.x, base, copy);
              drawTierMark(ctx, id, spot.x, base, tier);
            }, spot.scale);
          if (!spot.clip) {
            paint();
            return;
          }
          const [left, top, right, bottom] = spot.clip;
          ctx.save();
          ctx.beginPath();
          ctx.rect(left, top, right - left, bottom - top);
          ctx.clip();
          homeDrawing = true;
          try {
            paint();
          } finally {
            homeDrawing = false;
            ctx.restore();
          }
        },
      });
    });
  };
  const still = (key: string, id: PieceId, paint: (g: G) => void) => (x: number, y: number) => {
    const art = PIECE_ART[id];
    put(ctx, bake(key, art.hw, art.h, scale, paint), x, y);
  };
  const armed = (copy: number) => (state.snapReadys[copy] ?? 0) <= 0;
  const spent = (copy: number) => Boolean(state.popPotsSpent[copy]);

  add("snap", shows(state, "snap", arranging), (x, y, i) => still(armed(i) ? "snap" : "snapSprung", "snap", (g) => paintSnap(g, armed(i)))(x, y));
  add("popPots", shows(state, "popPots", arranging), (x, y, i) => still(spent(i) ? "popPotsUsed" : "popPots", "popPots", (g) => paintPopPots(g, spent(i)))(x, y));
  add("lobPot", shows(state, "lobPot", arranging), still("lobPot", "lobPot", paintLobPot));
  add("lookoutBell", state.lookoutBellOwned, still("bell", "lookoutBell", paintBell));
  add("repairBench", state.repairBenchOwned, still("bench", "repairBench", paintBench));
  add("thumper", shows(state, "thumper", arranging), (x, y) => drawThumper(ctx, state, x, y, scale));
  add("sprinkler", shows(state, "sprinkler", arranging), (x, y) => drawSprinkler(ctx, state, x, y, scale));
  add("zapPole", shows(state, "zapPole", arranging), (x, y) => drawZapPole(ctx, state, x, y, scale));
  add("burnerVent", shows(state, "burnerVent", arranging), (x, y) => drawBurner(ctx, state, x, y, scale));
  add("nail", shows(state, "nail", arranging), (x, y, i) => drawNail(ctx, state, x, y, scale, bar, state.nailHps[i]));
  add("tower", state.towerOwned, (x, y) => drawTower(ctx, state, x, y, scale));
  add("scarecrow", shows(state, "scarecrow", arranging), (x, y, i) => drawScarecrow(ctx, state.scarecrowHps[i] ?? scarecrowMax(state), x, y, scale, bar, scarecrowMax(state)));
  add("yardLamp", shows(state, "yardLamp", arranging), (x, y) => drawLamp(ctx, state, x, y, scale));
  add("beeBox", shows(state, "beeBox", arranging), (x, y) => drawBeeBox(ctx, state, x, y, scale));
  add("floodLight", state.floodLightOwned, (x, y) => drawFloodLight(ctx, state, x, y, scale));

  if (state.decoyLife > 0) {
    const decoy = decoyPosition(state.houseTier, fenceRow(state), state.decoyX, state.decoyY);
    const base = groundOf("decoy", decoy.y);
    pieces.push({
      base,
      draw: () => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, state.decoyLife / 2);
        grown(ctx, decoy.x, base, () => put(ctx, bake("decoy", PIECE_ART.decoy.hw, PIECE_ART.decoy.h, scale, paintDecoy), decoy.x, base));
        ctx.restore();
      },
    });
  }
  return pieces.sort((a, b) => a.base - b.base);
}
