// Builds the browser favicon and related web-app icons from the same hornet sprite
// and moss background used for the Android and iOS launcher icons.
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const HORNET = "public/sprites/hornet.png";
const ICO_SIZES = [16, 32, 48];

function mossBackground(size) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    <defs><radialGradient id="g" cx="50%" cy="38%" r="70%">
      <stop offset="0%" stop-color="#4c6232"/><stop offset="60%" stop-color="#24301c"/><stop offset="100%" stop-color="#141a12"/>
    </radialGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
  </svg>`);
}

async function launcherIcon(size) {
  const bugW = Math.round(size * (620 / 1024));
  const bug = await sharp(HORNET).resize({ width: bugW }).png().toBuffer();
  const { height: bugH } = await sharp(bug).metadata();
  const left = Math.round((size - bugW) / 2);
  const top = Math.round((size - bugH) / 2 + size * (10 / 1024));
  return sharp(mossBackground(size))
    .composite([{ input: bug, left, top }])
    .png()
    .toBuffer();
}

async function pngFile(size, path, palette = true) {
  const buf = await launcherIcon(size);
  const out = palette
    ? await sharp(buf).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer()
    : await sharp(buf).png({ compressionLevel: 9 }).toBuffer();
  writeFileSync(path, out);
  return out;
}

function encodeIco(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16;
    header[entry] = size;
    header[entry + 1] = size;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

const icoImages = [];
for (const size of ICO_SIZES) {
  icoImages.push({ size, data: await launcherIcon(size) });
}
writeFileSync("public/favicon.ico", encodeIco(icoImages));

await pngFile(32, "public/favicon-32x32.png", false);
await pngFile(180, "public/apple-touch-icon.png");
await pngFile(192, "public/icon-192.png");
await pngFile(512, "public/icon-512.png");

writeFileSync(
  "public/site.webmanifest",
  `${JSON.stringify(
    {
      name: "Swarm Seasons",
      short_name: "Swarm Seasons",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      theme_color: "#141a12",
      background_color: "#141a12",
      display: "standalone",
      start_url: "/",
    },
    null,
    2,
  )}\n`,
);

console.log("Wrote public/favicon.ico, favicon-32x32.png, apple-touch-icon.png, icon-192.png, icon-512.png, site.webmanifest");
