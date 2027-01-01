/**
 * Player-visible app version. Native apps read CFBundleShortVersionString / CFBundleVersion
 * (iOS) or versionName / versionCode (Android) through Capacitor App.getInfo(). The web
 * build shows the package.json version. A short git SHA identifies the web bundle when
 * those store numbers have not changed.
 */

export type AppPlatform = "web" | "ios" | "android";

export interface NativeAppInfo {
  version: string;
  build: string;
}

export interface VersionView {
  platform: AppPlatform;
  webVersion: string;
  native?: NativeAppInfo | null;
  /** Vite dev server, or a production web build opened on localhost. */
  localWeb: boolean;
  /** Capacitor DEBUG: Xcode/Android debug and the simulator. Release/store builds leave this off. */
  debugNative: boolean;
  commit: string;
}

export function isLocalWebHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1" || host.endsWith(".local");
}

export function webBuildVersion(): string {
  return typeof __WEB_VERSION__ === "string" && __WEB_VERSION__ ? __WEB_VERSION__ : "0.0.0";
}

export function webBuildCommit(): string {
  return typeof __GIT_SHA__ === "string" ? __GIT_SHA__ : "";
}

/** One line a player can read at a glance, e.g. `1.0 (1) · iOS · debug · web 0.1.0 · b7fd16f`. */
export function formatAppVersion(view: VersionView): string {
  const parts: string[] = [];
  if (view.platform === "web") {
    parts.push(view.webVersion);
    parts.push("web");
    if (view.localWeb) parts.push("local");
  } else {
    const version = view.native?.version?.trim() || view.webVersion;
    const build = view.native?.build?.trim();
    parts.push(build ? `${version} (${build})` : version);
    parts.push(view.platform === "ios" ? "iOS" : "Android");
    if (view.debugNative) parts.push("debug");
    parts.push(`web ${view.webVersion}`);
  }
  if (view.commit) parts.push(view.commit);
  return parts.join(" · ");
}

export function appVersionHtml(label: string): string {
  const safe = label.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
  return `<p class="app-version" aria-label="App version">${safe}</p>`;
}
