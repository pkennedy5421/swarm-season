// Builds the web game and deploys it to one AWS CDK stack in infra/.
// Usage: node scripts/deploy-stage.mjs <dev|qa|prod>
//   dev  SwarmSeasonDevStack  at https://dev.swarmseasons.com
//   qa   SwarmSeasonQaStack   at https://qa.swarmseasons.com
//   prod SwarmSeasonProdStack at https://prod.swarmseasons.com
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const stages = {
  dev: { stack: "SwarmSeasonDevStack", url: "https://dev.swarmseasons.com" },
  qa: { stack: "SwarmSeasonQaStack", url: "https://qa.swarmseasons.com" },
  prod: { stack: "SwarmSeasonProdStack", url: "https://prod.swarmseasons.com" },
};

const stage = (process.argv[2] ?? "").toLowerCase();
if (!Object.hasOwn(stages, stage)) {
  console.error(`Usage: node scripts/deploy-stage.mjs [${Object.keys(stages).join("|")}]`);
  process.exit(1);
}
const { stack, url } = stages[stage];

function run(cmd, args) {
  console.log(`\n$ ${cmd} ${args.join(" ")}`);
  const result = spawnSync(cmd, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

console.log(`[swarm-season] Deploying ${stack}`);
run("npm", ["run", "build"]);
run("npm", ["run", "--prefix", "infra", `deploy:${stage}`]);
console.log(`[swarm-season] Deployed ${url}`);
