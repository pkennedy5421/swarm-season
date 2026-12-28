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
 * Loads the account settings. Hosts without account-config.json (local dev, the published preview site) and the
 * apps without VITE_ACCOUNT_CONFIG_URL get null, and the game hides sign-in. Single-page hosts may answer an
 * unknown path with index.html, which fails to parse and also means null.
 */
export async function loadAccountConfig(): Promise<AccountConfig | null> {
  const url = (import.meta.env.VITE_ACCOUNT_CONFIG_URL as string | undefined)?.trim() || (isNativeApp ? "" : "/account-config.json");
  if (!url) return null;
  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return null;
    const raw = (await res.json()) as Partial<AccountConfig>;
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
  } catch {
    return null;
  }
}
