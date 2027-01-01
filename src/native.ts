import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";
import type { NativeAppInfo } from "./appVersion";

/** True inside the Android or iOS app; false on the web, where none of this runs. */
export const isNativeApp = Capacitor.isNativePlatform();

/** `ios`, `android`, or `web`. */
export const nativePlatform = Capacitor.getPlatform();

/** True for Xcode/Android debug builds, including the simulator. Store/release builds are false. */
export const nativeDebug = Capacitor.DEBUG === true;

/** iOS CFBundleShortVersionString + CFBundleVersion, or Android versionName + versionCode. */
export async function readNativeAppInfo(): Promise<NativeAppInfo | null> {
  if (!isNativeApp) return null;
  try {
    const info = await App.getInfo();
    return { version: info.version, build: info.build };
  } catch {
    return null;
  }
}

/** Android Back (button or edge swipe). Registering a listener replaces the default "leave the app". */
export function onBackButton(handler: () => void): void {
  if (!isNativeApp) return;
  void App.addListener("backButton", handler);
}

/** Sends the app to the background, like Home. The save is already written. */
export function leaveApp(): void {
  if (!isNativeApp) return;
  void App.minimizeApp();
}

export async function readMirror(key: string): Promise<string | null> {
  if (!isNativeApp) return null;
  return (await Preferences.get({ key })).value;
}

export function writeMirror(key: string, value: string | null): Promise<void> {
  if (!isNativeApp) return Promise.resolve();
  return value === null ? Preferences.remove({ key }) : Preferences.set({ key, value });
}
