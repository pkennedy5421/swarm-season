// Bundles the account settings into the iOS and Android builds. The apps can't fetch account-config.json from the
// site (another origin), so this copies it into .env.native.local, which `npm run build:native` (used by cap:sync,
// ios:sync and the Android scripts) reads as VITE_ACCOUNT_CONFIG. Without the file, the apps hide sign-in.
// Usage: node scripts/account-native-config.mjs <guest|dev|qa|prod>
// A store release must be guest-only (no file) or prod. Debug builds may use dev or qa.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sites = {
  dev: "https://dev.swarmseasons.com",
  qa: "https://qa.swarmseasons.com",
  prod: "https://swarmseasons.com/play",
};
const stage = (process.argv[2] ?? "").toLowerCase();
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, ".env.native.local");

if (stage === "guest") {
  if (fs.existsSync(file)) fs.unlinkSync(file);
  console.log("Removed .env.native.local. Native builds stay guest-only and hide sign-in.");
  process.exit(0);
}

if (!Object.hasOwn(sites, stage)) {
  console.error("Usage: node scripts/account-native-config.mjs <guest|dev|qa|prod>");
  console.error("Pass the stage explicitly. Store releases use guest or prod.");
  process.exit(1);
}
const url = `${sites[stage]}/account-config.json`;
const res = await fetch(url, { cache: "no-store" });
if (!res.ok) {
  console.error(`${url} answered ${res.status}. Deploy the stack first.`);
  process.exit(1);
}
const config = await res.json();
for (const key of ["region", "userPoolId", "clientId", "authDomain", "apiUrl"]) {
  if (typeof config[key] !== "string" || !config[key]) {
    console.error(`${url} has no ${key}.`);
    process.exit(1);
  }
}
fs.writeFileSync(file, `# Written by scripts/account-native-config.mjs from ${url} (${stage})\nVITE_ACCOUNT_CONFIG='${JSON.stringify(config)}'\n`);
console.log(`Wrote ${path.relative(root, file)} (${stage}). Native builds now include sign-in.`);
