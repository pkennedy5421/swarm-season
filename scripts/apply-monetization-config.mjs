// Copies the AdMob app IDs from src/monetization/config.ts into the native projects, which read them
// before any JavaScript runs. `--check` only reports drift (exit 1) without writing. `--release` also
// fails while the config still has placeholder RevenueCat keys, Google's test ad IDs, or testing on
// (set ALLOW_TEST_MONETIZATION=1 to build a test release anyway), and always fails while the RevenueCat
// Test Store key is in use, even with ALLOW_TEST_MONETIZATION=1.
import { readFileSync, writeFileSync } from "node:fs";
import { MONETIZATION, catalogProblems, releaseProblems, testStoreProblems } from "../src/monetization/config.ts";

const check = process.argv.includes("--check");
const release = process.argv.includes("--release");

// The product list must be valid in every mode: price points, ladder order and bonuses, product IDs.
const catalog = catalogProblems(MONETIZATION);
if (catalog.length) {
  console.error(`Product list problems in src/monetization/config.ts:\n  - ${catalog.join("\n  - ")}`);
  process.exit(1);
}

if (release) {
  const testStore = testStoreProblems(MONETIZATION);
  if (testStore.length) {
    console.error(`Not a store-ready build: src/monetization/config.ts\n  - ${testStore.join("\n  - ")}`);
    console.error("Set revenueCat.useTestStore to false and use the appl_/goog_ keys (docs/monetization.md). ALLOW_TEST_MONETIZATION doesn't override this.");
    process.exit(1);
  }
  const problems = releaseProblems(MONETIZATION);
  if (problems.length) {
    const allowed = process.env.ALLOW_TEST_MONETIZATION === "1";
    console.error(`${allowed ? "Warning" : "Not a store-ready build"}: src/monetization/config.ts\n  - ${problems.join("\n  - ")}`);
    if (!allowed) {
      console.error("Fill in the real IDs (docs/monetization.md), or set ALLOW_TEST_MONETIZATION=1 for a test build.");
      process.exit(1);
    }
  }
}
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
