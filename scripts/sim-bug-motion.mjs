// Checks that bug gait follows travel and settles when a bug stops.
// Also checks sprite segmentation keeps a body and, for walkers and flyers, moving parts.
// Usage: npx tsx scripts/sim-bug-motion.mjs
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { segmentBug } from "../src/bugArt.ts";
import { bugHeading, setBugMotionClock, walkGait } from "../src/depth.ts";

let failed = 0;
function check(name, ok, detail) {
  if (ok) console.log(`ok  ${name}`);
  else {
    failed++;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let clock = 0;
setBugMotionClock(clock);

const walker = { id: 9001, x: 40, y: 80 };
bugHeading(walker);
for (let i = 0; i < 12; i++) {
  walker.y += 3;
  clock += 0.016;
  setBugMotionClock(clock);
  bugHeading(walker);
}
clock += 0.008;
setBugMotionClock(clock);
const walked = bugHeading(walker);
check("walking bug builds an odometer", walked.odometer > 20, `odometer ${walked.odometer}`);
check("walking bug reads as moving", walked.moving > 0.4, `moving ${walked.moving}`);
const gait = walkGait(walked, 16);
check("gait swings while walking", Math.abs(gait.left) + Math.abs(gait.right) > 0.05, JSON.stringify(gait));

const pausedPose = { odometer: walked.odometer, moving: walked.moving, left: gait.left, right: gait.right };
await sleep(40);
const frozen = bugHeading(walker);
const frozenGait = walkGait(frozen, 16);
check(
  "paused clock freezes the stride",
  frozen.odometer === pausedPose.odometer && frozen.moving === pausedPose.moving && frozenGait.left === pausedPose.left && frozenGait.right === pausedPose.right,
  JSON.stringify({ frozen: frozen.moving, gait: frozenGait }),
);

for (let i = 0; i < 24; i++) {
  clock += 0.016;
  setBugMotionClock(clock);
  bugHeading(walker);
}
clock += 0.008;
setBugMotionClock(clock);
const stopped = bugHeading(walker);
check("stopped bug eases out of the walk", stopped.moving < 0.08, `moving ${stopped.moving}`);
const rest = walkGait(stopped, 16);
check("stopped gait is nearly still", Math.abs(rest.left) < 0.08 && Math.abs(rest.right) < 0.08, JSON.stringify(rest));

const iron = { id: 9002, x: 10, y: 10 };
bugHeading(iron);
const copy = { ...iron, gunOnly: true };
copy.y = 28;
clock += 0.02;
setBugMotionClock(clock);
const tracked = bugHeading(copy);
check("motion follows a bug id across redraw copies", tracked.odometer > 10, `odometer ${tracked.odometer}`);

async function labels(name, flying) {
  const file = new URL(`../public/sprites/${name}.png`, import.meta.url);
  const { data, info } = await sharp(readFileSync(file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const kind = segmentBug(new Uint8ClampedArray(data), info.width, info.height, flying);
  const counts = [0, 0, 0, 0, 0, 0];
  for (const label of kind) counts[label]++;
  return counts;
}

const nibbler = await labels("nibbler", false);
check("nibbler keeps a body and legs", nibbler[1] > 1000 && nibbler[2] + nibbler[3] > 400, nibbler.slice(1).join("/"));
check("nibbler is not given wings", nibbler[4] + nibbler[5] === 0, String(nibbler[4] + nibbler[5]));

const moth = await labels("moth", true);
check("moth has wings to flap", moth[4] > 800 && moth[5] > 800, moth.slice(1).join("/"));
check("moth keeps legs", moth[2] + moth[3] > 400, moth.slice(1).join("/"));

const hornet = await labels("hornet", true);
check("hornet has wings and legs", hornet[4] > 800 && hornet[5] > 800 && hornet[2] + hornet[3] > 400, hornet.slice(1).join("/"));

const cicada = await labels("cicada", false);
check("cicada legs stay legs", cicada[2] + cicada[3] > 400, cicada.slice(1).join("/"));
check("cicada folded wings are not treated as legs", cicada[2] < cicada[1] * 0.35, `left leg ${cicada[2]} body ${cicada[1]}`);

const egg = await labels("egg", false);
check("egg stays one piece", egg[2] + egg[3] + egg[4] + egg[5] === 0 && egg[1] > 1000, egg.slice(1).join("/"));

const hive = await labels("hive", true);
check("hive has no fake wings", hive[4] + hive[5] === 0, hive.slice(1).join("/"));
check("hive stays one hovering piece", hive[2] + hive[3] === 0 && hive[1] > 1000, hive.slice(1).join("/"));

const twins = await labels("twins", false);
check("twins keep both bodies", twins[1] > twins[2] + twins[3], twins.slice(1).join("/"));
check("twins still have legs to step", twins[2] + twins[3] > 400, twins.slice(1).join("/"));

const pinch = await labels("pinch", false);
check("pinch claws stay on the body", pinch[1] > pinch[2] + pinch[3] * 2, pinch.slice(1).join("/"));
check("pinch still has walking legs", pinch[2] + pinch[3] > 400, pinch.slice(1).join("/"));

const netter = await labels("netter", false);
check("netter web stays on the body", netter[1] > netter[2] + netter[3], netter.slice(1).join("/"));
check("netter still has legs to step", netter[2] + netter[3] > 400, netter.slice(1).join("/"));

// Summer washes and Ironback silver flatten wing color, so the yard labels the painted sprite
// and cuts the washed or plated copy from that mask. The painted moth must still split into wings.
check("painted moth wings stay available as a label mask", moth[4] > 800 && moth[5] > 800, moth.slice(1).join("/"));

if (failed) {
  console.error(`${failed} checks failed`);
  process.exit(1);
}
console.log("bug motion checks passed");
