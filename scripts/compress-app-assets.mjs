// Re-encodes the generated launcher icons and splash screens as palette PNGs so the native
// projects stay small in the repo (the web publish has a 50 MB limit).
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const ROOTS = ["android/app/src/main/res", "ios/App/App/Assets.xcassets"];

function pngs(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pngs(path);
    return name.endsWith(".png") ? [path] : [];
  });
}

let before = 0;
let after = 0;
for (const file of ROOTS.flatMap(pngs)) {
  const input = readFileSync(file);
  const output = await sharp(input).png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toBuffer();
  before += input.length;
  if (output.length < input.length) {
    writeFileSync(file, output);
    after += output.length;
  } else {
    after += input.length;
  }
}
console.log(`App icons and splashes: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
