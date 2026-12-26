import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";

/** True inside the Android or iOS app; false on the web, where none of this runs. */
export const isNativeApp = Capacitor.isNativePlatform();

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
