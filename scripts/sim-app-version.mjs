// Player-visible version label: web package version, native version/build, and local/debug tags.
// npx tsx scripts/sim-app-version.mjs
import { readFileSync } from "node:fs";
import { formatAppVersion, isLocalWebHost } from "../src/appVersion.ts";

let failures = 0;
function check(ok, label, detail) {
  if (!ok) {
    failures += 1;
    console.error("FAIL", label, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const gradle = readFileSync(new URL("../android/app/build.gradle", import.meta.url), "utf8");
const pbx = readFileSync(new URL("../ios/App/App.xcodeproj/project.pbxproj", import.meta.url), "utf8");
const plist = readFileSync(new URL("../ios/App/App/Info.plist", import.meta.url), "utf8");

const versionName = gradle.match(/versionName\s+"([^"]+)"/)?.[1];
const versionCode = gradle.match(/versionCode\s+(\d+)/)?.[1];
const marketing = [...pbx.matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((match) => match[1].trim());
const builds = [...pbx.matchAll(/CURRENT_PROJECT_VERSION = ([^;]+);/g)].map((match) => match[1].trim());

check(typeof pkg.version === "string" && pkg.version.length > 0, "package.json has a version", pkg.version);
check(Boolean(versionName) && Boolean(versionCode), "Android versionName and versionCode are set", { versionName, versionCode });
check(marketing.length >= 2 && marketing.every((value) => value === marketing[0]), "iOS Debug and Release share MARKETING_VERSION", marketing);
check(builds.length >= 2 && builds.every((value) => value === builds[0]), "iOS Debug and Release share CURRENT_PROJECT_VERSION", builds);
check(plist.includes("$(MARKETING_VERSION)") && plist.includes("$(CURRENT_PROJECT_VERSION)"), "Info.plist reads the Xcode version settings");

check(isLocalWebHost("127.0.0.1") && isLocalWebHost("localhost") && !isLocalWebHost("swarmseasons.com"), "localhost is treated as a local web build");

const webLocal = formatAppVersion({
  platform: "web",
  webVersion: pkg.version,
  localWeb: true,
  debugNative: false,
  commit: "abc1234",
});
check(webLocal === `${pkg.version} · web · local · abc1234`, "local web label", webLocal);

const webDeployed = formatAppVersion({
  platform: "web",
  webVersion: pkg.version,
  localWeb: false,
  debugNative: false,
  commit: "abc1234",
});
check(webDeployed === `${pkg.version} · web · abc1234`, "deployed web label has no local tag", webDeployed);

const iosDebug = formatAppVersion({
  platform: "ios",
  webVersion: pkg.version,
  native: { version: marketing[0], build: builds[0] },
  localWeb: false,
  debugNative: true,
  commit: "abc1234",
});
check(
  iosDebug === `${marketing[0]} (${builds[0]}) · iOS · debug · web ${pkg.version} · abc1234`,
  "iOS simulator/debug label uses MARKETING_VERSION and CURRENT_PROJECT_VERSION",
  iosDebug,
);

const iosRelease = formatAppVersion({
  platform: "ios",
  webVersion: pkg.version,
  native: { version: marketing[0], build: builds[0] },
  localWeb: false,
  debugNative: false,
  commit: "abc1234",
});
check(
  iosRelease === `${marketing[0]} (${builds[0]}) · iOS · web ${pkg.version} · abc1234`,
  "iOS release label omits the debug tag",
  iosRelease,
);

const androidDebug = formatAppVersion({
  platform: "android",
  webVersion: pkg.version,
  native: { version: versionName, build: versionCode },
  localWeb: false,
  debugNative: true,
  commit: "",
});
check(
  androidDebug === `${versionName} (${versionCode}) · Android · debug · web ${pkg.version}`,
  "Android debug label uses versionName and versionCode",
  androidDebug,
);

if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log("sim-app-version: ok");
