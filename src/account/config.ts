import { isNativeApp } from "../native";

/** Cognito and save API settings, written by the CDK stack to account-config.json next to the web build. */
export interface AccountConfig {
  region: string;
  userPoolId: string;
  clientId: string;
  /** Hosted sign-in domain, used for Apple and Google. */
  authDomain: string;
  apiUrl: string;
  /** Cognito provider names: "Google", "SignInWithApple". Email is always offered. */
  providers: string[];
}

/**
 * Loads the account settings. The web reads `/account-config.json` from its own site. The apps can't fetch it from
 * another origin, so it is bundled at build time as `VITE_ACCOUNT_CONFIG` (`npm run account:native-config`). Hosts
 * and builds without it (local dev, the published preview site, apps built without it) get null, and the game hides
 * sign-in. Single-page hosts may answer an unknown path with index.html, which fails to parse and also means null.
 */
export async function loadAccountConfig(): Promise<AccountConfig | null> {
  const bundled = (import.meta.env?.VITE_ACCOUNT_CONFIG as string | undefined)?.trim();
  if (bundled) {
    try {
      return parseConfig(JSON.parse(bundled));
    } catch {
      return null;
    }
  }
  if (isNativeApp) return null;
  try {
    const res = await fetch("/account-config.json", { cache: "no-cache" });
    if (!res.ok) return null;
    return parseConfig(await res.json());
  } catch {
    return null;
  }
}

function parseConfig(raw: Partial<AccountConfig>): AccountConfig | null {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const config: AccountConfig = {
    region: text(raw.region) || "us-east-1",
    userPoolId: text(raw.userPoolId),
    clientId: text(raw.clientId),
    authDomain: text(raw.authDomain),
    apiUrl: text(raw.apiUrl).replace(/\/$/, ""),
    // Apple and Google return through a browser redirect, which the apps don't handle yet.
    providers: isNativeApp || !Array.isArray(raw.providers) ? [] : raw.providers.filter((p) => p === "Google" || p === "SignInWithApple"),
  };
  if (!config.userPoolId || !config.clientId || !config.apiUrl) return null;
  return config;
}
