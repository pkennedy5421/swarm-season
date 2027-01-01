/** Hand-painted PNG sprites loaded from /public/sprites. Falls back to paint.ts when missing. */

import { BUGS, H, type BugKind } from "./data";
import { articulateBug, bugLayersReady, type BugLayers } from "./bugArt";
import { bugHeading, bugMotionClock, drawCastSilhouette, drawPadded, groundShadow, makeSilhouette, walkGait } from "./depth";
import { HOUSE_GROUND, grownHouseWidth, houseHealthY } from "./layout";
import { armoredCopy, drawOutlinedArmor, outlinedArmor, type OutlinedArmor } from "./armor";
import { laneCenterX, laneWidth, pieceScale } from "./yard";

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

/** Blobs that read as upright and should not spin. */
const UPRIGHT = new Set<BugKind>(["egg", "slime", "hive"]);

/** Every bug sprite is painted facing the viewer (head toward the house), so turn it from "down" to its heading. */
function bugRotation(bug: { kind: BugKind; x: number; y: number }): number {
  if (UPRIGHT.has(bug.kind)) return 0;
  return bugHeading(bug).angle - Math.PI / 2;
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
  sandFlea: "flea",
  strider: "dart",
  dung: "pill",
  cornBorer: "tunneler",
  cricket: "chirp",
  katydid: "jumper",
  mosquito: "sipper",
  earwig: "pouncer",
  horsefly: "hornet",
  firefly: "moth",
  sunBeetle: "crystal",
  locust: "hornet",
  duneCrab: "twins",
  husk: "boots",
  floatBeetle: "hive",
  carousel: "prism",
  stormMantis: "shard",
  sandQueen: "queen",
  thunderCicada: "cicada",
  matriarch: "lantern",
  ringmaster: "roach",
  locustKing: "airlift",
  weevil: "pill",
  mite: "pack",
  acorn: "rammer",
  leafMimic: "moth",
  woolly: "worm",
  barkBeetle: "termite",
  ciderWasp: "hornet",
  ciderSlug: "slime",
  batMoth: "moth",
  orbWeaver: "netter",
  frostGnat: "gnat",
  emberBeetle: "shield",
  gourdGuard: "twins",
  leafColossus: "boots",
  barnOwl: "hive",
  ciderVat: "prism",
  frostStag: "rhino",
  gourdGolem: "jumbo",
  scarecrowMantis: "shard",
  batwing: "lantern",
  headlessStag: "rammer",
  frostWidow: "granny",
  springtail: "flea",
  iceBorer: "termite",
  snowMoth: "moth",
  iceSkater: "dart",
  frostTick: "pack",
  glacierBeetle: "shield",
  aphid: "nibbler",
  orchidBee: "hornet",
  silverfish: "worm",
  cobweb: "netter",
  hiveDrone: "hornet",
  hiveWorker: "shield",
  snowplow: "rhino",
  iceMantis: "shard",
  thornBeetle: "boots",
  atticRoach: "twins",
  royalGuard: "prism",
  yetiWeevil: "jumbo",
  pondSkater: "granny",
  orchidMantis: "shard",
  dustQueen: "lantern",
  hiveMother: "queen",
};

/** Summer bugs reuse a Spring sprite washed in their own color until they get art of their own. */
const TINT: Partial<Record<BugKind, string>> = {
  sandFlea: "#e8c878",
  strider: "#5a8ab8",
  dung: "#7a5028",
  cornBorer: "#d8c060",
  cricket: "#6a9a30",
  katydid: "#50b050",
  mosquito: "#a07060",
  earwig: "#a04028",
  horsefly: "#404860",
  firefly: "#f0e040",
  sunBeetle: "#f0a020",
  locust: "#a0b040",
  duneCrab: "#d8a060",
  husk: "#c8b050",
  floatBeetle: "#f080a8",
  carousel: "#e8b0f0",
  stormMantis: "#7080c0",
  sandQueen: "#d8b068",
  thunderCicada: "#5a8a3a",
  matriarch: "#a06070",
  ringmaster: "#c03838",
  locustKing: "#8a9a20",
  weevil: "#e88030",
  mite: "#d03030",
  acorn: "#a07030",
  leafMimic: "#e07828",
  woolly: "#7a4018",
  barkBeetle: "#6a4020",
  ciderWasp: "#e0a820",
  ciderSlug: "#d09830",
  batMoth: "#3a2a40",
  orbWeaver: "#d0a830",
  frostGnat: "#c0e0f0",
  emberBeetle: "#d04820",
  gourdGuard: "#e87828",
  leafColossus: "#c86820",
  barnOwl: "#c8a888",
  ciderVat: "#d89838",
  frostStag: "#b0d0e8",
  gourdGolem: "#e86a18",
  scarecrowMantis: "#b89858",
  batwing: "#2a1a30",
  headlessStag: "#4a3020",
  frostWidow: "#d0e8f8",
  springtail: "#e8f0f8",
  iceBorer: "#8ab8d8",
  snowMoth: "#f0f4f8",
  iceSkater: "#6a9ac8",
  frostTick: "#9ab8d0",
  glacierBeetle: "#a8d8f0",
  aphid: "#8ac848",
  orchidBee: "#d060c0",
  silverfish: "#b8c0c8",
  cobweb: "#5a5048",
  hiveDrone: "#e8b020",
  hiveWorker: "#d89820",
  snowplow: "#d8e4f0",
  iceMantis: "#98c8e8",
  thornBeetle: "#4a8a3a",
  atticRoach: "#6a5040",
  royalGuard: "#c89020",
  yetiWeevil: "#f0f4f8",
  pondSkater: "#5a8ab8",
  orchidMantis: "#e8a0d8",
  dustQueen: "#a89888",
  hiveMother: "#e0a018",
};
const tinted = new Map<BugKind, HTMLCanvasElement>();

/** The bug's sprite, washed in its Summer color if it has one. */
function spriteFor(kind: BugKind, img: HTMLImageElement): CanvasImageSource {
  const color = TINT[kind];
  if (!color) return img;
  let canvas = tinted.get(kind);
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const g = canvas.getContext("2d")!;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = 0.45;
    g.fillStyle = color;
    g.fillRect(0, 0, img.width, img.height);
    tinted.set(kind, canvas);
  }
  return canvas;
}

const armored = new Map<SpriteKey, OutlinedArmor>();

function armoredSprite(key: SpriteKey, img: HTMLImageElement): OutlinedArmor {
  let art = armored.get(key);
  if (!art) {
    art = outlinedArmor(armoredCopy(img, img.width, img.height), img.height * 0.04);
    armored.set(key, art);
  }
  return art;
}

const plainLayers = new Map<string, BugLayers>();
const ironLayers = new Map<string, BugLayers>();
const ironOutlines = new Map<string, Partial<Record<"body" | "leftLeg" | "rightLeg" | "leftWing" | "rightWing", OutlinedArmor>>>();

function sourceSize(source: CanvasImageSource): { w: number; h: number } {
  if (source instanceof HTMLImageElement) return { w: source.width, h: source.height };
  if (source instanceof HTMLCanvasElement) return { w: source.width, h: source.height };
  return { w: 1, h: 1 };
}

function layersFor(bugKind: BugKind, key: SpriteKey, img: HTMLImageElement, iron: boolean): BugLayers {
  const flying = Boolean(BUGS[bugKind].flying);
  if (iron) {
    const ironKey = `${key}:${flying ? "fly" : "walk"}`;
    let layers = ironLayers.get(ironKey);
    if (!layers) {
      const plated = armoredCopy(img, img.width, img.height);
      layers = articulateBug(`iron:${ironKey}`, plated, img.width, img.height, flying, img);
      ironLayers.set(ironKey, layers);
    }
    return layers;
  }
  const cacheKey = `${bugKind}:${key}`;
  let layers = plainLayers.get(cacheKey);
  if (!layers) {
    const source = spriteFor(bugKind, img);
    const size = sourceSize(source);
    // Label the painted sprite. Summer washes and Ironback silver flatten wing color.
    layers = articulateBug(`plain:${cacheKey}`, source, size.w, size.h, flying, img);
    plainLayers.set(cacheKey, layers);
  }
  return layers;
}

function outlineOf(key: string, part: "body" | "leftLeg" | "rightLeg" | "leftWing" | "rightWing", canvas: HTMLCanvasElement): OutlinedArmor {
  let bag = ironOutlines.get(key);
  if (!bag) {
    bag = {};
    ironOutlines.set(key, bag);
  }
  let art = bag[part];
  if (!art) {
    art = outlinedArmor(canvas, Math.max(1, canvas.height * 0.035));
    bag[part] = art;
  }
  return art;
}

function motionCalm(): number {
  return typeof document !== "undefined" && document.documentElement.classList.contains("reduce-motion") ? 0.45 : 1;
}

function wingRate(kind: BugKind): number {
  if (kind === "moth" || kind === "phase" || kind === "lantern" || kind === "spore") return 26;
  if (kind === "gnat") return 62;
  if (kind === "hive") return 10;
  return 48;
}

/** Draw one sprite layer, optionally swung around a pivot in sprite pixels. */
function drawBugLayer(
  ctx: CanvasRenderingContext2D,
  layer: HTMLCanvasElement,
  destW: number,
  destH: number,
  pivot: { x: number; y: number },
  rot: number,
  shiftX: number,
  shiftY: number,
  scaleX: number,
  outline: OutlinedArmor | null,
): void {
  ctx.save();
  ctx.translate(-destW / 2, -destH / 2);
  const px = (pivot.x / Math.max(1, layer.width)) * destW;
  const py = (pivot.y / Math.max(1, layer.height)) * destH;
  ctx.translate(px + shiftX, py + shiftY);
  ctx.rotate(rot);
  ctx.scale(scaleX, 1);
  ctx.translate(-px, -py);
  if (outline) drawOutlinedArmor(ctx, outline, 0, 0, destW, destH);
  else ctx.drawImage(layer, 0, 0, destW, destH);
  ctx.restore();
}

function drawArticulatedBug(
  ctx: CanvasRenderingContext2D,
  bug: { kind: BugKind; x: number; y: number; id?: number; curled?: boolean },
  layers: BugLayers,
  destW: number,
  destH: number,
  ironKey: string | null,
): void {
  const motion = bugHeading(bug);
  const flying = Boolean(BUGS[bug.kind].flying);
  const calm = motionCalm();
  const stride = Math.max(10, destH * 0.42);
  const gait = walkGait(motion, stride);
  const clock = bugMotionClock();
  const id = bug.id ?? 0;
  const flap = flying ? Math.sin(clock * wingRate(bug.kind) + id * 0.73) : 0;
  const hover = flying ? Math.sin(clock * 5.2 + id * 0.4) * destH * 0.018 * calm : 0;
  const curled = bug.curled ? 0.35 : 1;

  ctx.save();
  ctx.translate(0, hover);

  const wingFlap = flap * 0.42 * calm;
  const wingScale = 1 - Math.abs(flap) * 0.16 * calm;
  if (layers.leftWing) {
    drawBugLayer(
      ctx,
      layers.leftWing,
      destW,
      destH,
      layers.leftWingPivot,
      wingFlap,
      0,
      0,
      wingScale,
      ironKey ? outlineOf(ironKey, "leftWing", layers.leftWing) : null,
    );
  }
  if (layers.rightWing) {
    drawBugLayer(
      ctx,
      layers.rightWing,
      destW,
      destH,
      layers.rightWingPivot,
      -wingFlap,
      0,
      0,
      wingScale,
      ironKey ? outlineOf(ironKey, "rightWing", layers.rightWing) : null,
    );
  }

  const idle = flying ? Math.sin(clock * 3.1 + id) * 0.12 * (1 - motion.moving) * calm : 0;
  const leftSwing = (flying ? gait.left * 0.35 + idle : gait.left) * curled * calm;
  const rightSwing = (flying ? gait.right * 0.35 - idle : gait.right) * curled * calm;
  const step = destH * 0.045;
  if (layers.leftLeg) {
    drawBugLayer(
      ctx,
      layers.leftLeg,
      destW,
      destH,
      layers.leftLegPivot,
      leftSwing * 0.34,
      leftSwing * destW * 0.012,
      leftSwing * step,
      1,
      ironKey ? outlineOf(ironKey, "leftLeg", layers.leftLeg) : null,
    );
  }
  if (layers.rightLeg) {
    drawBugLayer(
      ctx,
      layers.rightLeg,
      destW,
      destH,
      layers.rightLegPivot,
      rightSwing * 0.34,
      rightSwing * destW * 0.012,
      rightSwing * step,
      1,
      ironKey ? outlineOf(ironKey, "rightLeg", layers.rightLeg) : null,
    );
  }

  const bob = flying ? 0 : gait.bob * destH * 0.012 * calm;
  ctx.save();
  ctx.translate(0, -bob);
  if (ironKey) drawOutlinedArmor(ctx, outlineOf(ironKey, "body", layers.body), -destW / 2, -destH / 2, destW, destH);
  else ctx.drawImage(layers.body, -destW / 2, -destH / 2, destW, destH);
  ctx.restore();
  ctx.restore();
}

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
    id?: number;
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
    ironback?: boolean;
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

  const r = def.radius * pieceScale() * (bug.kind === "gnat" ? Math.max(0.45, bug.hp / Math.max(bug.maxHp, 1)) : 1);
  const scale = bug.curled ? 0.85 : 1;
  const destH = r * 2.55 * scale;
  const destW = destH * (img.width / Math.max(1, img.height));

  const rot = bugRotation(bug);
  const flying = Boolean(def.flying);
  const lift = flying ? r * 0.9 : r * 0.22;
  if (!flying) groundShadow(ctx, bug.x + 1, bug.y + r * 0.25, r * 0.95, r * 0.5, 0.22);

  ctx.save();
  ctx.translate(bug.x + lift * 0.55, bug.y + lift);
  ctx.rotate(rot);
  ctx.globalAlpha *= flying ? 0.26 : 0.42;
  drawPadded(ctx, silhouetteOf(key, img), -destW / 2, -destH / 2, destW, destH);
  ctx.restore();

  ctx.save();
  ctx.translate(bug.x, bug.y);
  ctx.rotate(rot);
  const iron = Boolean(bug.ironback);
  const layers = layersFor(bug.kind, key, img, iron);
  if (def.glow && !iron) drawPadded(ctx, glowOf(key, img, destH), -destW / 2, -destH / 2, destW, destH);
  const slimy = Boolean(def.slime);
  if (bugLayersReady(layers) || slimy || flying) {
    if (!bugLayersReady(layers)) {
      const motion = bugHeading(bug);
      const calm = motionCalm();
      const clock = bugMotionClock();
      const squash = slimy ? 1 + Math.sin(motion.odometer * 0.22) * 0.05 * motion.moving * calm : 1;
      const hover = BUGS[bug.kind].flying ? Math.sin(clock * 5.2 + (bug.id ?? 0) * 0.4) * destH * 0.02 * calm : 0;
      ctx.save();
      ctx.translate(0, hover);
      ctx.scale(1 / squash, squash);
      if (iron) drawOutlinedArmor(ctx, armoredSprite(key, img), -destW / 2, -destH / 2, destW, destH);
      else ctx.drawImage(spriteFor(bug.kind, img), -destW / 2, -destH / 2, destW, destH);
      ctx.restore();
    } else {
      drawArticulatedBug(ctx, bug, layers, destW, destH, iron ? key : null);
    }
  } else if (iron) drawOutlinedArmor(ctx, armoredSprite(key, img), -destW / 2, -destH / 2, destW, destH);
  else ctx.drawImage(spriteFor(bug.kind, img), -destW / 2, -destH / 2, destW, destH);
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

/** Where the house art lands for a tier, or null until its sprite loads. */
export function houseArtRect(tier: number): { x: number; y: number; w: number; h: number } | null {
  const img = images[HOUSE_KEYS[Math.max(0, Math.min(7, tier - 1))]];
  if (!img) return null;
  const aspect = img.height / Math.max(1, img.width);
  const w = Math.min(laneWidth() - 36, grownHouseWidth(tier, aspect, pieceScale()));
  const h = w * aspect;
  return { x: laneCenterX() - w / 2, y: HOUSE_GROUND - h, w, h };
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
  const rect = houseArtRect(tier);
  if (!img || !rect) return false;

  const { x, y, w: destW, h: destH } = rect;
  const ground = HOUSE_GROUND;
  drawCastSilhouette(ctx, silhouetteOf(key, img, 160, 4), x, y, destW, destH, ground - 4, 0.3, 0.06);
  softShadow(ctx, laneCenterX(), ground - 6, destW * 0.48, 16, 0.34);
  ctx.drawImage(shadedHouse(key, img), x, y, destW, destH);
  // Tall houses carry the bar on the roof so it stays clear of the main fence's HP bar.
  barFn(x + 12, houseHealthY(tier, y), destW - 24, houseHp / houseMax, "#d4654a");
  return true;
}
