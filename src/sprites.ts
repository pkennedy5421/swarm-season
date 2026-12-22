/** Hand-painted PNG sprites loaded from /public/sprites. Falls back to paint.ts when missing. */

import { BUGS, H, W, type BugKind } from "./data";

function softShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.28,
): void {
  ctx.save();
  ctx.fillStyle = `rgba(20, 16, 8, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.35, rx, ry * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const BUG_KEYS = [
  "nibbler",
  "dart",
  "pill",
  "flea",
  "gnat",
  "shield",
  "hauler",
  "jumbo",
  "queen",
  "spit",
  "stink",
  "hornet",
  "rammer",
  "twins",
  "sipper",
  "pop",
  "tunneler",
  "pack",
  "spiderling",
  "pinch",
  "jumper",
  "termite",
  "moth",
  "netter",
  "boots",
  "chirp",
  "cicada",
  "roach",
  "egg",
  "airlift",
  "granny",
  "rhino",
  "slime",
  "nurse",
  "shard",
  "hive",
  "worm",
  "phase",
  "crystal",
  "pouncer",
  "rumble",
  "magnet",
  "spore",
  "prism",
  "lantern",
  "glowDart",
  "glowHornet",
  "glowShield",
  "glowRammer",
] as const;

const HOUSE_KEYS = [
  "house1",
  "house2",
  "house3",
  "house4",
  "house5",
  "house6",
  "house7",
  "house8",
] as const;

const PROP_KEYS = [
  "fence",
  "turret",
  "pad",
  "parchment",
  "woodpanel",
  "grass",
  "cratergrass",
  "ovalpill",
  "coin",
] as const;

type SpriteKey =
  | (typeof BUG_KEYS)[number]
  | (typeof HOUSE_KEYS)[number]
  | (typeof PROP_KEYS)[number];

const images: Partial<Record<SpriteKey, HTMLImageElement>> = {};
let loaded = false;
let loadPromise: Promise<boolean> | null = null;

/** Each bug kind has its own hand-painted sprite. */
const BUG_SPRITE: Record<BugKind, SpriteKey> = {
  nibbler: "nibbler",
  dart: "dart",
  pill: "pill",
  flea: "flea",
  gnat: "gnat",
  shield: "shield",
  hauler: "hauler",
  jumbo: "jumbo",
  queen: "queen",
  spit: "spit",
  stink: "stink",
  hornet: "hornet",
  rammer: "rammer",
  twins: "twins",
  sipper: "sipper",
  pop: "pop",
  tunneler: "tunneler",
  pack: "pack",
  spiderling: "spiderling",
  pinch: "pinch",
  jumper: "jumper",
  termite: "termite",
  moth: "moth",
  netter: "netter",
  boots: "boots",
  chirp: "chirp",
  cicada: "cicada",
  roach: "roach",
  egg: "egg",
  airlift: "airlift",
  granny: "granny",
  rhino: "rhino",
  slime: "slime",
  nurse: "nurse",
  shard: "shard",
  hive: "hive",
  worm: "worm",
  phase: "phase",
  crystal: "crystal",
  pouncer: "pouncer",
  rumble: "rumble",
  magnet: "magnet",
  spore: "spore",
  prism: "prism",
  lantern: "lantern",
  glowDart: "glowDart",
  glowHornet: "glowHornet",
  glowShield: "glowShield",
  glowRammer: "glowRammer",
};

function loadOne(key: SpriteKey): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      images[key] = img;
      resolve();
    };
    img.onerror = () => resolve();
    img.src = `/sprites/${key}.png`;
  });
}

export function loadSprites(): Promise<boolean> {
  if (loadPromise) return loadPromise;
  const keys: SpriteKey[] = [...BUG_KEYS, ...HOUSE_KEYS, ...PROP_KEYS];
  loadPromise = Promise.all(keys.map(loadOne)).then(() => {
    loaded = BUG_KEYS.every((k) => Boolean(images[k])) && Boolean(images.fence) && Boolean(images.house1);
    return loaded;
  });
  return loadPromise;
}

export function spritesReady(): boolean {
  return loaded;
}

export function getSprite(key: SpriteKey): HTMLImageElement | null {
  return images[key] ?? null;
}

function drawCentered(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  destW: number,
  destH: number,
): void {
  ctx.drawImage(img, cx - destW / 2, cy - destH / 2, destW, destH);
}

export function drawSpriteBug(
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
  },
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): boolean {
  const key = BUG_SPRITE[bug.kind];
  if (!key) return false;
  const img = images[key];
  if (!img) return false;

  const def = BUGS[bug.kind];
  if (bug.kind === "rumble" && bug.dug) return true;
  if (bug.faded) ctx.globalAlpha = 0.25;

  const r = def.radius * (bug.kind === "gnat" ? Math.max(0.45, bug.hp / Math.max(bug.maxHp, 1)) : 1);
  const scale = bug.curled ? 0.85 : 1;
  const destH = r * 2.55 * scale;
  const destW = destH * (img.width / Math.max(1, img.height));

  softShadow(ctx, bug.x, bug.y + r * 0.35, destW * 0.42, destH * 0.18, 0.32);

  ctx.save();
  if (def.glow) {
    ctx.shadowColor = "#6fe0d6aa";
    ctx.shadowBlur = 10;
  }
  drawCentered(ctx, img, bug.x, bug.y, destW, destH);
  ctx.restore();

  if (bug.pebble && bug.pebble > 0) {
    ctx.fillStyle = "#b7b1a6";
    ctx.fillRect(bug.x - 12, bug.y + r * 0.45, 24, 8);
  }
  if (bug.kind === "pinch" && bug.shielded) {
    ctx.strokeStyle = "#9ed7ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, r + 6, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  if ((bug.crystalHp ?? 0) > 0 || def.glow) {
    ctx.strokeStyle = "#6fe0d688";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, Math.max(destW, destH) * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bug.kind === "nurse") {
    ctx.fillStyle = "#60c07066";
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, 36, 0, Math.PI * 2);
    ctx.fill();
  }
  if (bug.kind === "magnet") {
    ctx.strokeStyle = "#6ad0e888";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bug.x, bug.y, r + 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (bug.kind === "lantern" && (bug.lanternStage ?? 3) < 3) {
    barFn(bug.x - r, bug.y - r - 16, r * 2, (bug.wingHp ?? 0) / 120, "#c8e090");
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
  return true;
}

export function drawSpriteHouse(
  ctx: CanvasRenderingContext2D,
  tier: number,
  houseHp: number,
  houseMax: number,
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): boolean {
  const key = HOUSE_KEYS[Math.max(0, Math.min(7, tier - 1))];
  const img = images[key];
  if (!img) return false;

  // Keep a side margin so moss / eaves never clip the 390-wide playfield.
  const destW = Math.min(
    W - 36,
    tier >= 7 ? 220 : tier >= 5 ? 204 : tier >= 3 ? 196 : 178,
  );
  const destH = destW * (img.height / Math.max(1, img.width));
  const x = (W - destW) / 2;
  // Sit the foundation near the bottom; gameplay hit line stays HOUSE_Y.
  const ground = Math.min(H - 10, 768);
  const y = ground - destH;

  softShadow(ctx, W / 2, ground - 6, destW * 0.45, 14, 0.3);
  ctx.drawImage(img, x, y, destW, destH);
  barFn(x + 12, Math.max(8, y - 10), destW - 24, houseHp / houseMax, "#d4654a");
  return true;
}

type FenceDrawOpts = {
  material: string;
  tallNet: boolean;
  spikes: boolean;
  deepFoot: boolean;
  isMain: boolean;
  width: number;
};

type FenceBarFn = (x: number, y: number, w: number, ratio: number, color: string) => void;

function fenceHurt(hp: number, max: number): number {
  return 1 - hp / Math.max(1, max);
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function drawFenceOverlays(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  opts: FenceDrawOpts,
  barFn: FenceBarFn,
): void {
  if (opts.tallNet && opts.isMain) {
    ctx.strokeStyle = "#dfe8efaa";
    ctx.lineWidth = 1;
    for (let x = 20; x < opts.width - 10; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, y - 34);
      ctx.lineTo(x + 8, y - 18);
      ctx.stroke();
    }
  }
  if (opts.spikes && opts.isMain) {
    ctx.fillStyle = "#d0d4d8";
    for (let x = 22; x < opts.width - 10; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x + 4, y - 30);
      ctx.lineTo(x + 8, y - 20);
      ctx.fill();
    }
  }
  if (opts.deepFoot && opts.isMain) {
    ctx.fillStyle = "#6a5a40";
    ctx.fillRect(12, y + 4, opts.width - 24, 6);
  }
  barFn(18, y + 16, opts.width - 36, hp / Math.max(1, max), "#e0b15a");
}

function drawPlankWall(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  width: number,
): void {
  const hurt = fenceHurt(hp, max);
  const wallH = Math.max(16, 30 - hurt * 8);
  const top = y - wallH + 6;
  const left = 8;
  const right = width - 8;
  const dead = hp <= 0;

  ctx.fillStyle = dead ? "#4a3a28" : "#5a3e22";
  ctx.fillRect(left, y + 1, right - left, 5);

  for (let x = left; x < right - 4; x += 36) {
    ctx.fillStyle = dead ? "#4a3824" : "#6a4a28";
    ctx.fillRect(x, top - 2, 8, wallH + 5);
    ctx.fillStyle = dead ? "#5a4830" : "#8a6236";
    ctx.fillRect(x + 1.5, top - 1, 2.4, wallH + 3);
  }

  const boards = 3;
  const boardH = (wallH - 3) / boards;
  for (let i = 0; i < boards; i++) {
    const by = top + 1 + i * boardH;
    ctx.fillStyle = dead ? "#6a5644" : i % 2 ? "#a07840" : "#b88848";
    ctx.fillRect(left + 5, by, right - left - 10, boardH - 1.6);
    ctx.fillStyle = dead ? "#4a3a2c" : "#7a542c";
    ctx.fillRect(left + 5, by + boardH - 2.6, right - left - 10, 1.2);
    ctx.fillStyle = dead ? "#8a7460" : "#d0aa68";
    ctx.fillRect(left + 5, by, right - left - 10, 1.3);
  }

  ctx.fillStyle = dead ? "#4a3a28" : "#7a542c";
  ctx.fillRect(left, top - 3, right - left, 5);
  ctx.fillStyle = dead ? "#5a4a38" : "#9a6c38";
  ctx.fillRect(left, top - 3, right - left, 1.6);
}

function drawStoneWall(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  width: number,
): void {
  const hurt = fenceHurt(hp, max);
  const wallH = Math.max(16, 32 - hurt * 10);
  const top = y - wallH + 6;
  const left = 8;
  const right = width - 8;
  const dead = hp <= 0;

  ctx.fillStyle = dead ? "#3a3c40" : "#3e4248";
  ctx.fillRect(left, y + 1, right - left, 6);

  ctx.fillStyle = dead ? "#4a4c50" : "#555a62";
  ctx.fillRect(left, top, right - left, wallH);

  const rows = 3;
  const rowH = wallH / rows;
  const blockW = 20;
  for (let r = 0; r < rows; r++) {
    const by = top + r * rowH;
    const stagger = r % 2 === 0 ? 0 : blockW * 0.5;
    for (let x = left - stagger; x < right; x += blockW) {
      const shade = hash01(r * 37 + Math.round(x));
      const g = dead ? 88 + shade * 18 : 108 + shade * 36;
      ctx.fillStyle = `rgb(${Math.round(g - 8)},${Math.round(g)},${Math.round(g + 6)})`;
      const x0 = Math.max(left + 1, x + 1.4);
      const x1 = Math.min(right - 1, x + blockW - 1.4);
      if (x1 - x0 < 3) continue;
      ctx.fillRect(x0, by + 1.3, x1 - x0, rowH - 2.4);
      ctx.fillStyle = `rgba(236, 238, 242, ${dead ? 0.08 : 0.16 + shade * 0.12})`;
      ctx.fillRect(x0, by + 1.3, x1 - x0, 1.8);
      ctx.fillStyle = `rgba(28, 30, 34, ${dead ? 0.18 : 0.22})`;
      ctx.fillRect(x0, by + rowH - 2.4, x1 - x0, 1.2);
    }
  }

  ctx.fillStyle = dead ? "#5a5e64" : "#8a9098";
  ctx.fillRect(left, top - 3.5, right - left, 5);
  ctx.fillStyle = dead ? "#4a4e54" : "#6e747c";
  for (let x = left; x < right; x += 16) {
    ctx.fillRect(x + 1, top - 4.2, 13, 2.4);
  }

  if (hurt > 0.35) {
    ctx.strokeStyle = "#2a2c30cc";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(left + 54, top + 3);
    ctx.lineTo(left + 66, top + wallH * 0.5);
    ctx.lineTo(left + 58, top + wallH - 2);
    ctx.moveTo(right - 78, top + 5);
    ctx.lineTo(right - 70, top + wallH * 0.62);
    ctx.stroke();
  }
}

function drawSteelWall(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  width: number,
): void {
  const hurt = fenceHurt(hp, max);
  const wallH = Math.max(16, 32 - hurt * 9);
  const top = y - wallH + 6;
  const left = 8;
  const right = width - 8;
  const dead = hp <= 0;

  ctx.fillStyle = dead ? "#3a3e44" : "#2e343c";
  ctx.fillRect(left, y + 1, right - left, 5);

  ctx.fillStyle = dead ? "#5a6068" : "#8a94a0";
  for (let x = left + 10; x < right - 8; x += 9) {
    ctx.fillRect(x, top + 2, 2.4, wallH - 4);
  }

  ctx.fillStyle = dead ? "#4a5058" : "#6e7884";
  ctx.fillRect(left, top + 1, right - left, 4.2);
  ctx.fillRect(left, top + wallH * 0.48, right - left, 4.2);
  ctx.fillRect(left, top + wallH - 4.5, right - left, 4.2);
  ctx.fillStyle = dead ? "#6a7078" : "#c4ccd4";
  ctx.fillRect(left, top + 1, right - left, 1.2);
  ctx.fillRect(left, top + wallH * 0.48, right - left, 1.1);

  for (let x = left; x < right - 4; x += 30) {
    ctx.fillStyle = dead ? "#4a5058" : "#5a646e";
    ctx.fillRect(x, top - 3, 7, wallH + 6);
    ctx.fillStyle = dead ? "#5a6068" : "#9aa4b0";
    ctx.fillRect(x + 1.4, top - 2, 2.2, wallH + 4);
    ctx.fillStyle = dead ? "#7a8088" : "#d0d6dc";
    ctx.beginPath();
    ctx.arc(x + 3.5, top + 3, 1.3, 0, Math.PI * 2);
    ctx.arc(x + 3.5, top + wallH - 3, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGlowglassWall(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  width: number,
): void {
  const hurt = fenceHurt(hp, max);
  const wallH = Math.max(16, 32 - hurt * 9);
  const top = y - wallH + 6;
  const left = 8;
  const right = width - 8;
  const dead = hp <= 0;

  ctx.save();
  ctx.shadowColor = dead ? "#3a5854" : "#7ef0dc";
  ctx.shadowBlur = dead ? 2 : 10;

  for (let x = left; x < right - 4; x += 28) {
    const paneW = Math.min(22, right - 8 - x);
    const glass = ctx.createLinearGradient(0, top, 0, top + wallH);
    if (dead) {
      glass.addColorStop(0, "rgba(110, 140, 136, 0.35)");
      glass.addColorStop(1, "rgba(60, 80, 78, 0.4)");
    } else {
      glass.addColorStop(0, "rgba(190, 246, 236, 0.58)");
      glass.addColorStop(0.45, "rgba(96, 206, 196, 0.36)");
      glass.addColorStop(1, "rgba(46, 132, 140, 0.5)");
    }
    ctx.fillStyle = glass;
    ctx.fillRect(x + 6, top + 2, paneW, wallH - 3);
    ctx.fillStyle = dead ? "rgba(200, 220, 216, 0.12)" : "rgba(236, 255, 250, 0.38)";
    ctx.fillRect(x + 8, top + 4, 3.2, wallH - 8);
  }
  ctx.restore();

  ctx.fillStyle = dead ? "#3a4a48" : "#2a4a4c";
  ctx.fillRect(left, top + 1, right - left, 3.4);
  ctx.fillRect(left, top + wallH - 3.5, right - left, 3.4);
  ctx.fillStyle = dead ? "#5a706c" : "#9ee8dc";
  ctx.fillRect(left, top + 1, right - left, 1.2);

  for (let x = left; x < right - 4; x += 28) {
    ctx.fillStyle = dead ? "#3a4848" : "#3a5a5c";
    ctx.fillRect(x, top - 3, 6.5, wallH + 6);
    ctx.fillStyle = dead ? "#4a5c5a" : "#7ec8c0";
    ctx.fillRect(x + 1.4, top - 2, 1.8, wallH + 4);
  }

  ctx.fillStyle = dead ? "#2e3c3a" : "#245054";
  ctx.fillRect(left, y + 1, right - left, 5);
}

/** Draw plank / stone / steel / glowglass as their own shapes, not a tinted picket. */
export function drawMaterialFence(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  _color: string,
  opts: FenceDrawOpts,
  barFn: FenceBarFn,
): void {
  const hurt = fenceHurt(hp, max);
  softShadow(ctx, opts.width / 2, y + 6, opts.width * 0.42, 10, 0.2);

  ctx.save();
  if (hp <= 0) ctx.globalAlpha = 0.5;
  else if (hurt > 0.55) ctx.globalAlpha = 0.82;

  if (opts.material === "stone") drawStoneWall(ctx, y, hp, max, opts.width);
  else if (opts.material === "steel") drawSteelWall(ctx, y, hp, max, opts.width);
  else if (opts.material === "glowglass") drawGlowglassWall(ctx, y, hp, max, opts.width);
  else drawPlankWall(ctx, y, hp, max, opts.width);

  ctx.globalAlpha = 1;
  drawFenceOverlays(ctx, y, hp, max, opts, barFn);
  ctx.restore();
}

export function drawSpriteFence(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  color: string,
  opts: FenceDrawOpts,
  barFn: FenceBarFn,
): boolean {
  if (opts.material && opts.material !== "picket") {
    drawMaterialFence(ctx, y, hp, max, color, opts, barFn);
    return true;
  }

  const img = images.fence;
  if (!img) return false;

  const hurt = fenceHurt(hp, max);
  const destH = Math.max(22, 36 - hurt * 10);
  const destW = destH * (img.width / Math.max(1, img.height));
  const top = y - destH * 0.72 + hurt * 6;

  softShadow(ctx, opts.width / 2, y + 6, opts.width * 0.42, 10, 0.2);

  ctx.save();
  if (hp <= 0) ctx.globalAlpha = 0.45;

  for (let x = 8; x < opts.width - 8; x += destW * 0.92) {
    const w = Math.min(destW, opts.width - 8 - x);
    ctx.drawImage(img, 0, 0, img.width * (w / destW), img.height, x, top, w, destH);
  }
  ctx.globalAlpha = 1;

  drawFenceOverlays(ctx, y, hp, max, opts, barFn);
  ctx.restore();
  return true;
}

export function drawSpriteTurret(ctx: CanvasRenderingContext2D, x: number, y: number, dead: boolean): boolean {
  const img = images.turret;
  if (!img) return false;
  const destH = 46;
  const destW = destH * (img.width / Math.max(1, img.height));
  softShadow(ctx, x, y + 8, destW * 0.4, 8, 0.28);
  ctx.save();
  if (dead) ctx.globalAlpha = 0.45;
  ctx.drawImage(img, x - destW / 2, y - destH + 8, destW, destH);
  ctx.restore();
  return true;
}

export function drawSpritePad(ctx: CanvasRenderingContext2D, x: number, y: number): boolean {
  const img = images.pad;
  if (!img) return false;
  const destW = 44;
  const destH = destW * (img.height / Math.max(1, img.width));
  ctx.drawImage(img, x - destW / 2, y - destH / 2, destW, destH);
  return true;
}
