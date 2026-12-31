// QA promotion suite: typecheck, production web build, then every scripts/sim-*.mjs.
// sim-difficulty.mjs runs with its defaults (all bands, 6 trials, targets enforced).
// Usage: npm run test:qa
// Simulations run with `npx --yes tsx` because tsx is not a project dependency.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function run(command, args) {
  console.log(`\n$ ${command} ${args.join(" ")}`);
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", env: process.env });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  return result.status ?? 1;
}

if (run("npx", ["tsc", "--noEmit"]) !== 0) process.exit(1);
if (run("npm", ["run", "build"]) !== 0) process.exit(1);

const sims = fs.readdirSync(path.join(root, "scripts"))
  .filter((name) => name.startsWith("sim-") && name.endsWith(".mjs"))
  .sort();
if (!sims.includes("sim-difficulty.mjs")) {
  console.error("scripts/sim-difficulty.mjs is missing");
  process.exit(1);
}

let failed = 0;
for (const name of sims) {
  // No flags: full sim-difficulty, not --report or a subset of bands.
  // tsx is not a project dependency; --yes keeps npx from prompting.
  const status = run("npx", ["--yes", "tsx", `scripts/${name}`]);
  if (status !== 0) {
    console.error(`FAILED: scripts/${name}`);
    failed = 1;
  }
}
process.exit(failed);
