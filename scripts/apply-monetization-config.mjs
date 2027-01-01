// Copies the AdMob app IDs from src/monetization/config.ts into the native projects, which read them
// before any JavaScript runs. `--check` only reports drift (exit 1) without writing. `--release` also
// fails while the config still has placeholder RevenueCat keys, Google's test ad IDs, or testing on
// (set ALLOW_TEST_MONETIZATION=1 to build a test release anyway), and always fails while the RevenueCat
// Test Store key is in use, even with ALLOW_TEST_MONETIZATION=1. `--packaged` also checks the native
// web build in dist/ and that a bundled account config, if present, is the production stage.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MONETIZATION, catalogProblems, releaseProblems, testStoreProblems } from "../src/monetization/config.ts";

const check = process.argv.includes("--check");
const release = process.argv.includes("--release");
const packaged = process.argv.includes("--packaged");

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
  const accountProblems = nativeAccountProblems();
  if (accountProblems.length) {
    console.error(`Not a store-ready account build:\n  - ${accountProblems.join("\n  - ")}`);
    process.exit(1);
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

if (release && packaged) {
  const packagedProblems = packagedReleaseProblems();
  if (packagedProblems.length) {
    const allowed = process.env.ALLOW_TEST_MONETIZATION === "1";
    console.error(`${allowed ? "Warning" : "Packaged build is not store-ready"}:\n  - ${packagedProblems.join("\n  - ")}`);
    if (!allowed) process.exit(1);
  }
}

function nativeAccountProblems() {
  const envPath = new URL(".env.native.local", root);
  if (!existsSync(envPath)) return [];
  const text = readFileSync(envPath, "utf8");
  const stage = text.match(/account-config\.mjs from \S+ \((guest|dev|qa|prod)\)/)?.[1]
    ?? text.match(/\((guest|dev|qa|prod)\)/)?.[1];
  if (stage === "prod") return [];
  if (!stage) return ["`.env.native.local` does not name an account stage; rebuild it with `npm run account:native-config -- prod`, or remove it for a guest-only release"];
  return [`native accounts are bundled from the ${stage} stage; a store release needs prod, or guest-only with no .env.native.local`];
}

function packagedReleaseProblems() {
  const problems = [];
  const dist = new URL("dist/", root);
  if (!existsSync(dist)) {
    problems.push("dist/ is missing; run the native web build before packaging");
    return problems;
  }
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(js|html|css)$/.test(entry.name)) files.push(path);
    }
  };
  walk(dist.pathname);
  const blob = files.map((file) => readFileSync(file, "utf8")).join("\n");
  if (MONETIZATION.revenueCat.useTestStore || blob.includes(MONETIZATION.revenueCat.testStoreApiKey) || /useTestStore:\s*!0/.test(blob) || /useTestStore:\s*true/.test(blob)) {
    problems.push("the packaged web build still selects the RevenueCat Test Store");
  }
  if (blob.includes("REPLACE_WITH_REVENUECAT")) problems.push("the packaged web build still has placeholder RevenueCat keys");
  if (blob.includes("ca-app-pub-3940256099942544")) problems.push("the packaged web build still has Google's test AdMob IDs");
  for (const { file, pattern, value } of targets) {
    const text = readFileSync(new URL(file, root), "utf8");
    const match = text.match(pattern);
    if (!match || match[2] !== value) problems.push(`${file} does not match the AdMob app ID in config`);
  }
  return problems;
}
