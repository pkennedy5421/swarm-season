import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { isNativeApp } from "./native";

export type Buzz = "light" | "heavy" | "success" | "error";

/** Shortest gap between two buzzes of one kind, so a long fight doesn't hum. */
const SPACING: Record<Buzz, number> = { light: 600, heavy: 300, success: 1000, error: 1000 };
const WEB_PATTERN: Record<Buzz, number | number[]> = { light: 12, heavy: 40, success: [18, 60, 18], error: [50, 40, 50] };
const lastBuzz: Partial<Record<Buzz, number>> = {};

/**
 * Native apps use the platform haptics engine, which iOS turns off with System Haptics and Android with
 * its vibration settings. Browsers only buzz where the Vibration API exists (Android Chrome; not iOS Safari).
 */
export function hapticsAvailable(): boolean {
  if (isNativeApp) return true;
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function" && matchMedia("(pointer: coarse)").matches;
}

export function buzz(kind: Buzz, enabled: boolean): void {
  if (!enabled || !hapticsAvailable()) return;
  const now = performance.now();
  if (now - (lastBuzz[kind] ?? -1e9) < SPACING[kind]) return;
  lastBuzz[kind] = now;
  if (isNativeApp) {
    const done =
      kind === "light" ? Haptics.impact({ style: ImpactStyle.Light }) :
      kind === "heavy" ? Haptics.impact({ style: ImpactStyle.Heavy }) :
      Haptics.notification({ type: kind === "success" ? NotificationType.Success : NotificationType.Error });
    void done.catch(() => {});
    return;
  }
  try {
    navigator.vibrate(WEB_PATTERN[kind]);
  } catch {
    // Some browsers throw before the first user gesture; skip this buzz.
  }
}
