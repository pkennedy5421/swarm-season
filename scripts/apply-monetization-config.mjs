// Copies the AdMob app IDs from src/monetization/config.ts into the native projects, which read them
// before any JavaScript runs. `--check` only reports drift (exit 1) without writing.
import { readFileSync, writeFileSync } from "node:fs";
import { MONETIZATION } from "../src/monetization/config.ts";

const check = process.argv.includes("--check");
const root = new URL("../", import.meta.url);

const targets = [
  {
    file: "android/app/src/main/res/values/strings.xml",
    pattern: /(<string name="admob_app_id">)([^<]*)(<\/string>)/,
    value: MONETIZATION.admob.appId.android,
  },
  {
    file: "ios/App/App/Info.plist",
    pattern: /(<key>GADApplicationIdentifier<\/key>\s*<string>)([^<]*)(<\/string>)/,
    value: MONETIZATION.admob.appId.ios,
  },
];

let drift = 0;
for (const { file, pattern, value } of targets) {
  const path = new URL(file, root);
  const text = readFileSync(path, "utf8");
  const match = text.match(pattern);
  if (!match) {
    console.error(`${file}: AdMob app ID entry not found`);
    process.exit(1);
  }
  if (match[2] === value) continue;
  drift += 1;
  if (check) {
    console.error(`${file}: AdMob app ID is ${match[2]}, config says ${value}`);
  } else {
    writeFileSync(path, text.replace(pattern, `$1${value}$3`));
    console.log(`${file}: AdMob app ID set to ${value}`);
  }
}
if (check && drift) process.exit(1);
