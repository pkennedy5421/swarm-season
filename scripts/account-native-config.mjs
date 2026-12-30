// Bundles the account settings into the iOS and Android builds. The apps can't fetch account-config.json from the
// site (another origin), so this copies it into .env.native.local, which `npm run build:native` (used by cap:sync,
// ios:sync and the Android scripts) reads as VITE_ACCOUNT_CONFIG. Without the file, the apps hide sign-in.
// Usage: node scripts/account-native-config.mjs [dev]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sites = { dev: "https://dev.swarmseasons.com" };
const stage = (process.argv[2] ?? "dev").toLowerCase();
if (!Object.hasOwn(sites, stage)) {
  console.error(`Usage: node scripts/account-native-config.mjs [${Object.keys(sites).join("|")}]`);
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
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, ".env.native.local");
fs.writeFileSync(file, `# Written by scripts/account-native-config.mjs from ${url}\nVITE_ACCOUNT_CONFIG='${JSON.stringify(config)}'\n`);
console.log(`Wrote ${path.relative(root, file)} (${stage}). Native builds now include sign-in.`);
