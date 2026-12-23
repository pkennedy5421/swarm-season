import { chromium } from "playwright";
import { mkdir } from "fs/promises";
import path from "path";

const OUT = process.env.OUT_DIR ?? "/cursor/stores/bc-3115435c-c393-4610-a1d9-9096bd0bd1a7/media/fence-depth";
const PREFIX = process.env.CAPTURE_PREFIX ?? "after";
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:4173";

const materials = ["picket", "plank", "stone", "steel", "glowglass"];
const states = [
  ["intact", 1],
  ["cracked", 0.62],
  ["nearly-broken", 0.14],
  ["rubble", 0],
];

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();

async function shot(page, file) {
  await page.waitForTimeout(180);
  await page.screenshot({ path: file, fullPage: false });
}

const stillContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
});
const page = await stillContext.newPage();
await page.goto(`${BASE}/?capture=1`, { waitUntil: "networkidle" });
await page.waitForFunction(() => typeof window.__swarmCapture !== "undefined");
await page.evaluate(() => window.__swarmCapture.ready());

for (const mat of materials) {
  const wave = mat === "glowglass" ? 42 : mat === "stone" ? 14 : 4;
  for (const [name, ratio] of states) {
    await page.evaluate(
      ([m, r, w]) => {
        window.__swarmCapture.setupFenceScene(m, r, w);
      },
      [mat, ratio, wave],
    );
    const file = path.join(OUT, `${PREFIX}-phone-${mat}-${name}.png`);
    await shot(page, file);
    console.log("wrote", file);
  }
}
await stillContext.close();

const videoContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  hasTouch: true,
  isMobile: true,
  recordVideo: { dir: OUT, size: { width: 390, height: 844 } },
});
const vpage = await videoContext.newPage();
await vpage.goto(`${BASE}/?capture=1`, { waitUntil: "networkidle" });
await vpage.waitForFunction(() => typeof window.__swarmCapture !== "undefined");
await vpage.evaluate(() => window.__swarmCapture.ready());
await vpage.evaluate(() => {
  window.__swarmCapture.startFenceGameplay("picket");
});
for (let i = 0; i < 720; i++) {
  await vpage.evaluate(() => window.__swarmCapture.tick(1 / 60));
  if (i % 60 === 0) await vpage.waitForTimeout(8);
}
const video = await vpage.video();
await videoContext.close();
const videoPath = path.join(OUT, `${PREFIX}-phone-picket-wave6-play.webm`);
await video.saveAs(videoPath);
console.log("wrote", videoPath);

await browser.close();
console.log("done", PREFIX);