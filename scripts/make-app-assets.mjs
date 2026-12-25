// Builds the source images in assets/ that `npm run cap:assets` turns into the Android and iOS
// launcher icons and splash screens. Uses the game's hornet sprite on the yard's moss background.
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const OUT = "assets";
const HORNET = "public/sprites/hornet.png";
const HOUSE = "public/sprites/house3.png";

mkdirSync(OUT, { recursive: true });

function mossBackground(size) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><radialGradient id="g" cx="50%" cy="38%" r="70%">
      <stop offset="0%" stop-color="#4c6232"/><stop offset="60%" stop-color="#24301c"/><stop offset="100%" stop-color="#141a12"/>
    </radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
  </svg>`);
}

async function sprite(path, width) {
  return sharp(path).resize({ width }).png().toBuffer();
}

async function centered(base, size, overlay, overlayW, overlayH, dy = 0) {
  return base.composite([{ input: overlay, left: Math.round((size - overlayW) / 2), top: Math.round((size - overlayH) / 2 + dy) }]);
}

async function icon() {
  const size = 1024;
  // Adaptive icons crop to a circle inside the middle ~66%, so the hornet stays within that.
  const w = 620;
  const bug = await sprite(HORNET, w);
  const { height: h } = await sharp(bug).metadata();
  const bg = sharp(mossBackground(size)).png();
  await (await centered(sharp(await bg.toBuffer()), size, bug, w, h, 10)).toFile(`${OUT}/icon-only.png`);
  await sharp(await bg.toBuffer()).toFile(`${OUT}/icon-background.png`);
  const clear = sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png();
  await (await centered(clear, size, bug, w, h, 10)).toFile(`${OUT}/icon-foreground.png`);
}

async function splash() {
  const size = 2732;
  const bugW = 760;
  const bug = await sprite(HORNET, bugW);
  const { height: bugH } = await sharp(bug).metadata();
  const houseW = 900;
  const house = await sprite(HOUSE, houseW);
  // Flat background keeps the dozen generated splash PNGs small (the web publish has a size limit).
  const flat = sharp({ create: { width: size, height: size, channels: 4, background: "#141a12" } });
  const img = flat.composite([
    { input: bug, left: Math.round((size - bugW) / 2), top: Math.round(size / 2 - bugH - 40) },
    { input: house, left: Math.round((size - houseW) / 2), top: Math.round(size / 2 + 80) },
  ]);
  const buf = await img.png().toBuffer();
  await sharp(buf).toFile(`${OUT}/splash.png`);
  await sharp(buf).toFile(`${OUT}/splash-dark.png`);
}

await icon();
await splash();
console.log("Wrote assets/icon-only.png, icon-foreground.png, icon-background.png, splash.png, splash-dark.png");
