// Builds the web game and deploys it to one AWS CDK stack in infra/.
// Usage: node scripts/deploy-stage.mjs <dev|qa|prod>
//   dev  SwarmSeasonDevStack  at https://dev.swarmseasons.com
//   qa   SwarmSeasonQaStack   at https://qa.swarmseasons.com
//   prod SwarmSeasonProdStack; public game URL https://swarmseasons.com/play
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const stages = {
  dev: { stack: "SwarmSeasonDevStack", url: "https://dev.swarmseasons.com" },
  qa: { stack: "SwarmSeasonQaStack", url: "https://qa.swarmseasons.com" },
  prod: { stack: "SwarmSeasonProdStack", url: "https://swarmseasons.com/play" },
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

function awsJson(args) {
  const result = spawnSync("aws", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    console.error(result.stderr || result.stdout || `aws ${args.join(" ")} failed`);
    process.exit(result.status ?? 1);
  }
  return result.stdout.trim();
}

/** Prod files are also served from the apex CloudFront cache, which the prod stack does not own. */
function invalidateApexGameCache() {
  const listed = awsJson([
    "cloudfront",
    "list-distributions",
    "--query",
    "DistributionList.Items[?Aliases.Items && contains(Aliases.Items, 'swarmseasons.com')].Id",
    "--output",
    "text",
  ]);
  const ids = listed.split(/\s+/).filter((id) => id && id !== "None");
  if (ids.length === 0) {
    console.log("[swarm-season] Apex distribution not found; skip swarmseasons.com invalidation");
    return;
  }
  for (const id of ids) {
    run("aws", ["cloudfront", "create-invalidation", "--distribution-id", id, "--paths", "/*"]);
  }
}

console.log(`[swarm-season] Deploying ${stack}`);
run("npm", ["run", "build"]);
run("npm", ["run", "--prefix", "infra", `deploy:${stage}`]);
if (stage === "prod") invalidateApexGameCache();
console.log(`[swarm-season] Deployed ${url}`);
