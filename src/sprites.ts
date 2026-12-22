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

export function drawSpriteFence(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  color: string,
  opts: {
    material: string;
    tallNet: boolean;
    spikes: boolean;
    deepFoot: boolean;
    isMain: boolean;
    width: number;
  },
  barFn: (x: number, y: number, w: number, ratio: number, color: string) => void,
): boolean {
  const img = images.fence;
  if (!img) return false;

  const hurt = 1 - hp / max;
  const destH = Math.max(22, 36 - hurt * 10);
  const destW = destH * (img.width / Math.max(1, img.height));
  const top = y - destH * 0.72 + hurt * 6;

  softShadow(ctx, opts.width / 2, y + 6, opts.width * 0.42, 10, 0.2);

  ctx.save();
  if (hp <= 0) ctx.globalAlpha = 0.45;
  else if (opts.material === "steel") ctx.filter = "grayscale(0.35) brightness(1.05)";
  else if (opts.material === "stone") ctx.filter = "grayscale(0.5) contrast(1.05)";
  else if (opts.material === "glowglass") ctx.filter = "hue-rotate(140deg) saturate(1.2)";
  else if (opts.material === "plank") ctx.filter = "saturate(1.15) brightness(0.95)";

  for (let x = 8; x < opts.width - 8; x += destW * 0.92) {
    const w = Math.min(destW, opts.width - 8 - x);
    ctx.drawImage(img, 0, 0, img.width * (w / destW), img.height, x, top, w, destH);
  }
  ctx.filter = "none";
  ctx.globalAlpha = 1;

  // Mild material wash so damaged / upgraded fences still read
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = hp <= 0 ? "#6a5644" : color;
  ctx.fillRect(10, y - 8, opts.width - 20, 7);
  ctx.globalAlpha = 1;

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
  barFn(18, y + 16, opts.width - 36, hp / max, "#e0b15a");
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
