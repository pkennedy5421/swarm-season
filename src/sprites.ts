/** Hand-painted PNG sprites loaded from /public/sprites. Falls back to paint.ts when missing. */

import { BUGS, H, W, type BugKind } from "./data";
import { bugHeading, drawCastSilhouette, drawPadded, groundShadow, makeSilhouette } from "./depth";

function softShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha = 0.28,
): void {
  groundShadow(ctx, x, y + ry * 0.35, rx * 1.1, ry * 0.75, alpha * 1.6);
}

type Silhouette = { canvas: HTMLCanvasElement; pad: number };

const silhouettes = new Map<string, Silhouette>();

function silhouetteOf(key: string, img: HTMLImageElement, maxSide = 96, blur = 3): Silhouette {
  let sil = silhouettes.get(key);
  if (!sil) {
    sil = makeSilhouette(img, img.width, img.height, maxSide, blur);
    silhouettes.set(key, sil);
  }
  return sil;
}

const glows = new Map<string, Silhouette>();

/** Sprite with its cyan glow baked in, so glow bugs skip per-frame shadowBlur. */
function glowOf(key: string, img: HTMLImageElement, destH: number): Silhouette {
  let glow = glows.get(key);
  if (!glow) {
    const side = 160;
    const scale = Math.min(1, side / Math.max(img.width, img.height));
    const blur = 10 * ((img.height * scale) / Math.max(8, destH));
    const pad = Math.ceil(blur * 1.6);
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(img.width * scale + pad * 2);
    canvas.height = Math.ceil(img.height * scale + pad * 2);
    const g = canvas.getContext("2d")!;
    g.shadowColor = "#6fe0d6aa";
    g.shadowBlur = blur;
    g.drawImage(img, pad, pad, img.width * scale, img.height * scale);
    glow = { canvas, pad };
    glows.set(key, glow);
  }
  return glow;
}

/** Side-view sprites painted with the head on the right; the rest face the viewer (head toward the house). */
const SIDE_VIEW = new Set<BugKind>(["nibbler", "dart", "pill", "flea", "gnat", "shield", "hauler", "queen", "roach", "glowDart"]);
/** Blobs that read as upright and should not spin. */
const UPRIGHT = new Set<BugKind>(["egg", "slime", "hive"]);

function bugPose(bug: { kind: BugKind; x: number; y: number }): { rot: number; flip: boolean } {
  if (UPRIGHT.has(bug.kind)) return { rot: 0, flip: false };
  const h = bugHeading(bug);
  if (SIDE_VIEW.has(bug.kind)) return { rot: h.angle, flip: h.flip };
  return { rot: h.angle - Math.PI / 2, flip: false };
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
    loaded = BUG_KEYS.every((k) => Boolean(images[k])) && Boolean(images.house1);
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

  const { rot, flip } = bugPose(bug);
  const flying = Boolean(def.flying);
  const lift = flying ? r * 0.9 : r * 0.22;
  if (!flying) groundShadow(ctx, bug.x + 1, bug.y + r * 0.25, r * 0.95, r * 0.5, 0.22);

  ctx.save();
  ctx.translate(bug.x + lift * 0.55, bug.y + lift);
  ctx.rotate(rot);
  if (flip) ctx.scale(1, -1);
  ctx.globalAlpha *= flying ? 0.26 : 0.42;
  drawPadded(ctx, silhouetteOf(key, img), -destW / 2, -destH / 2, destW, destH);
  ctx.restore();

  ctx.save();
  ctx.translate(bug.x, bug.y);
  ctx.rotate(rot);
  if (flip) ctx.scale(1, -1);
  if (def.glow) drawPadded(ctx, glowOf(key, img, destH), -destW / 2, -destH / 2, destW, destH);
  else ctx.drawImage(img, -destW / 2, -destH / 2, destW, destH);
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

const shadedHouses = new Map<string, HTMLCanvasElement>();

/** House sprite with a baked light-from-the-left wash and a darker foundation. */
function shadedHouse(key: string, img: HTMLImageElement): HTMLCanvasElement {
  let c = shadedHouses.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext("2d")!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-atop";
  const side = g.createLinearGradient(0, 0, img.width, 0);
  side.addColorStop(0, "rgba(255,236,190,0.16)");
  side.addColorStop(0.42, "rgba(255,236,190,0)");
  side.addColorStop(0.6, "rgba(20,12,4,0)");
  side.addColorStop(1, "rgba(20,12,4,0.32)");
  g.fillStyle = side;
  g.fillRect(0, 0, img.width, img.height);
  const foot = g.createLinearGradient(0, img.height * 0.72, 0, img.height);
  foot.addColorStop(0, "rgba(16,10,4,0)");
  foot.addColorStop(1, "rgba(16,10,4,0.3)");
  g.fillStyle = foot;
  g.fillRect(0, img.height * 0.72, img.width, img.height * 0.28);
  shadedHouses.set(key, c);
  return c;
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

  drawCastSilhouette(ctx, silhouetteOf(key, img, 160, 4), x, y, destW, destH, ground - 4, 0.3, 0.06);
  softShadow(ctx, W / 2, ground - 6, destW * 0.48, 16, 0.34);
  ctx.drawImage(shadedHouse(key, img), x, y, destW, destH);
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

function shadeHex(hex: string, amount: number): string {
  const n = hex.replace("#", "").slice(0, 6);
  if (n.length !== 6) return hex;
  const ch = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(n.slice(i, i + 2), 16) * amount)));
  return `rgb(${ch(0)},${ch(2)},${ch(4)})`;
}

function drawFenceOverlays(ctx: CanvasRenderingContext2D, y: number, opts: FenceDrawOpts): void {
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
    for (let x = 22; x < opts.width - 10; x += 28) {
      ctx.fillStyle = "#e8ecf0";
      ctx.beginPath();
      ctx.moveTo(x, y - 20);
      ctx.lineTo(x + 4, y - 30);
      ctx.lineTo(x + 4, y - 20);
      ctx.fill();
      ctx.fillStyle = "#8a9098";
      ctx.beginPath();
      ctx.moveTo(x + 4, y - 20);
      ctx.lineTo(x + 4, y - 30);
      ctx.lineTo(x + 8, y - 20);
      ctx.fill();
    }
  }
  if (opts.deepFoot && opts.isMain) {
    ctx.fillStyle = "#6a5a40";
    ctx.fillRect(12, y + 4, opts.width - 24, 6);
    ctx.fillStyle = "#8a7a58";
    ctx.fillRect(12, y + 4, opts.width - 24, 1.4);
  }
}

function drawPicketWall(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  width: number,
  color: string,
): void {
  const hurt = fenceHurt(hp, max);
  const dead = hp <= 0;
  const base = y + 6;
  const h = Math.max(18, 34 - hurt * 10);
  const top = base - h;
  const left = 8;
  const right = width - 8;
  const wood = dead ? "#7a6a58" : color;
  const light = shadeHex(wood, 1.2);
  const dark = shadeHex(wood, 0.62);

  for (const ry of [top + h * 0.3, top + h * 0.68]) {
    ctx.fillStyle = shadeHex(wood, 0.78);
    ctx.fillRect(left, ry, right - left, 5);
    ctx.fillStyle = shadeHex(wood, 1.05);
    ctx.fillRect(left, ry, right - left, 1.4);
    ctx.fillStyle = shadeHex(wood, 0.45);
    ctx.fillRect(left, ry + 4, right - left, 1.3);
  }

  const pw = 8;
  let i = 0;
  for (let x = left + 6; x < right - pw - 4; x += 13, i++) {
    const n = hash01(i * 7.3 + 1);
    if (hurt > 0.2 && n < (hurt - 0.2) * 0.45) continue;
    const ph = dead ? h * (0.35 + n * 0.4) : h + (n - 0.5) * 1.6 - (hurt > 0.4 && n > 0.82 ? 7 : 0);
    const tilt = hurt > 0.3 ? (hash01(i * 3.1) - 0.5) * hurt * 0.14 : 0;
    ctx.save();
    ctx.translate(x + pw / 2, base);
    ctx.rotate(tilt);
    // Picket's shadow on the rails behind it.
    ctx.fillStyle = "rgba(24,14,6,0.32)";
    ctx.fillRect(pw / 2, -ph + 5, 2.4, ph - 5);
    const body = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
    body.addColorStop(0, light);
    body.addColorStop(0.4, wood);
    body.addColorStop(1, dark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-pw / 2, 0);
    ctx.lineTo(-pw / 2, -ph + 4.5);
    ctx.lineTo(0, -ph);
    ctx.lineTo(pw / 2, -ph + 4.5);
    ctx.lineTo(pw / 2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(44,26,12,0.75)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,244,214,0.4)";
    ctx.beginPath();
    ctx.moveTo(-pw / 2 + 0.6, -ph + 4.5);
    ctx.lineTo(0, -ph + 0.6);
    ctx.lineTo(0, -ph + 4.5);
    ctx.fill();
    ctx.fillStyle = "rgba(24,14,6,0.28)";
    ctx.beginPath();
    ctx.moveTo(0, -ph + 0.6);
    ctx.lineTo(pw / 2 - 0.6, -ph + 4.5);
    ctx.lineTo(0, -ph + 4.5);
    ctx.fill();
    ctx.fillStyle = "rgba(44,26,12,0.22)";
    ctx.fillRect(-1.5 + n * 3, -ph + 7, 0.8, ph - 10);
    ctx.fillStyle = "rgba(30,20,10,0.6)";
    ctx.fillRect(-0.7, -h * 0.68 + 1.6, 1.4, 1.4);
    ctx.fillRect(-0.7, -h * 0.3 + 1.6, 1.4, 1.4);
    if (dead || (hurt > 0.5 && n > 0.6)) {
      ctx.strokeStyle = "rgba(30,18,8,0.7)";
      ctx.beginPath();
      ctx.moveTo(-pw / 2 + 1, -ph * 0.6);
      ctx.lineTo(1, -ph * 0.45);
      ctx.lineTo(-1, -ph * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  const spans = Math.max(1, Math.round((right - left - 10) / 74));
  for (let k = 0; k <= spans; k++) {
    const x = left + ((right - left - 10) * k) / spans;
    const pt = top - 3;
    const post = ctx.createLinearGradient(x, 0, x + 10, 0);
    post.addColorStop(0, shadeHex(wood, 1.05));
    post.addColorStop(0.45, shadeHex(wood, 0.82));
    post.addColorStop(1, shadeHex(wood, 0.48));
    ctx.fillStyle = post;
    ctx.fillRect(x, pt, 10, base - pt + 1);
    ctx.fillStyle = shadeHex(wood, 1.3);
    ctx.fillRect(x - 1, pt - 2, 12, 2.4);
    ctx.fillStyle = shadeHex(wood, 0.5);
    ctx.fillRect(x - 1, pt + 0.4, 12, 1);
    ctx.strokeStyle = "rgba(44,26,12,0.8)";
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, pt, 10, base - pt + 1);
  }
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
    ctx.fillStyle = "rgba(24,14,6,0.4)";
    ctx.fillRect(x + 5.6, top - 2, 2.4, wallH + 5);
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
    ctx.fillStyle = "rgba(10,14,20,0.4)";
    ctx.fillRect(x + 4.8, top - 3, 2.2, wallH + 6);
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
    ctx.fillStyle = "rgba(6,20,22,0.42)";
    ctx.fillRect(x + 4.4, top - 3, 2.1, wallH + 6);
  }

  ctx.fillStyle = dead ? "#2e3c3a" : "#245054";
  ctx.fillRect(left, y + 1, right - left, 5);
}

/** Fence art spans this far above / below its line y; the cast shadow lands inside FENCE_BELOW. */
const FENCE_ABOVE = 46;
const FENCE_BELOW = 30;
const HURT_STEPS = 20;
const fenceCache = new Map<string, HTMLCanvasElement>();

function buildFence(hp: number, max: number, color: string, opts: FenceDrawOpts, scale: number): HTMLCanvasElement {
  const width = opts.width;
  const height = FENCE_ABOVE + FENCE_BELOW;
  const y = FENCE_ABOVE;
  const hurt = fenceHurt(hp, max);

  const art = document.createElement("canvas");
  art.width = Math.ceil(width * scale);
  art.height = Math.ceil(height * scale);
  const a = art.getContext("2d")!;
  a.setTransform(scale, 0, 0, scale, 0, 0);
  if (hp <= 0) a.globalAlpha = 0.5;
  else if (hurt > 0.55) a.globalAlpha = 0.82;
  if (opts.material === "stone") drawStoneWall(a, y, hp, max, width);
  else if (opts.material === "steel") drawSteelWall(a, y, hp, max, width);
  else if (opts.material === "glowglass") drawGlowglassWall(a, y, hp, max, width);
  else if (opts.material === "plank") drawPlankWall(a, y, hp, max, width);
  else drawPicketWall(a, y, hp, max, width, color);
  a.globalAlpha = 1;
  drawFenceOverlays(a, y, opts);
  // Ambient occlusion where the fence meets the lawn.
  a.globalCompositeOperation = "source-atop";
  const ao = a.createLinearGradient(0, y - 10, 0, y + 7);
  ao.addColorStop(0, "rgba(16,10,4,0)");
  ao.addColorStop(1, "rgba(16,10,4,0.38)");
  a.fillStyle = ao;
  a.fillRect(0, y - 10, width, 17);

  const out = document.createElement("canvas");
  out.width = art.width;
  out.height = art.height;
  const g = out.getContext("2d")!;
  g.setTransform(scale, 0, 0, scale, 0, 0);
  groundShadow(g, width / 2, y + 7, width * 0.5, 7, 0.32);
  const sil = makeSilhouette(art, art.width, art.height, art.width, 2.5 * scale);
  drawCastSilhouette(g, sil, 0, 0, width, height, y + 6, hp <= 0 ? 0.3 : 0.6, 0.36);
  g.drawImage(art, 0, 0, width, height);
  return out;
}

/** Every fence material, pre-rendered with its cast shadow and re-rendered only when its damage step changes. */
export function drawMaterialFence(
  ctx: CanvasRenderingContext2D,
  y: number,
  hp: number,
  max: number,
  color: string,
  opts: FenceDrawOpts,
  barFn: FenceBarFn,
): void {
  const step = hp <= 0 ? -1 : Math.round(fenceHurt(hp, max) * HURT_STEPS);
  const scale = Math.max(1, Math.min(3, Math.abs(ctx.getTransform().a) || 1));
  const main = opts.isMain;
  const key = [opts.material || "picket", opts.width, step, color, main && opts.tallNet, main && opts.spikes, main && opts.deepFoot, scale].join("|");
  let canvas = fenceCache.get(key);
  if (!canvas) {
    const qMax = 1000;
    const qHp = step < 0 ? 0 : qMax * (1 - step / HURT_STEPS);
    canvas = buildFence(Math.max(step < 0 ? 0 : 0.001, qHp), qMax, color, opts, scale);
    if (fenceCache.size >= 24) fenceCache.delete(fenceCache.keys().next().value!);
    fenceCache.set(key, canvas);
  }
  ctx.drawImage(canvas, 0, y - FENCE_ABOVE, opts.width, FENCE_ABOVE + FENCE_BELOW);
  barFn(18, y + 16, opts.width - 36, hp / Math.max(1, max), "#e0b15a");
}

export function drawSpriteTurret(ctx: CanvasRenderingContext2D, x: number, y: number, dead: boolean): boolean {
  const img = images.turret;
  if (!img) return false;
  const destH = 46;
  const destW = destH * (img.width / Math.max(1, img.height));
  const top = y - destH + 8;
  ctx.save();
  if (dead) ctx.globalAlpha = 0.45;
  drawCastSilhouette(ctx, silhouetteOf("turret", img, 96, 2), x - destW / 2, top, destW, destH, y + 7, 0.34);
  softShadow(ctx, x, y + 6, destW * 0.42, 7, 0.34);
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
