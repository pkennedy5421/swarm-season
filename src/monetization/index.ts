import { Capacitor } from "@capacitor/core";
import { Monetization, type GameHost } from "./controller";

export { Monetization } from "./controller";

/** Store and ads for the native apps. On the web the result is disabled and the game shows no Store tab. */
export async function createMonetization(host: GameHost): Promise<Monetization> {
  const platform = Capacitor.getPlatform();
  if (platform === "ios" || platform === "android") {
    const native = await import("./native");
    return new Monetization(host, native.revenueCatBackend(platform), native.admobBackend(platform));
  }
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("store-demo")) {
    const demo = await import("./demo");
    const mode = new URLSearchParams(location.search).get("store-demo");
    return new Monetization(host, demo.demoStore(mode === "offline", mode === "paywall"), demo.demoAds());
  }
  return new Monetization(host, null, null);
}
