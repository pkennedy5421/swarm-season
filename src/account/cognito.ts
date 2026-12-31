import type { AccountConfig } from "./config";

// Cognito's public user pool API and hosted sign-in endpoints, called with fetch so the game needs no SDK.

export interface Session {
  /** Cognito user ID (`sub`): the save's key and the RevenueCat app user ID. */
  userId: string;
  email: string;
  /** "email", "Google" or "SignInWithApple". */
  provider: string;
  idToken: string;
  accessToken: string;
  refreshToken: string;
  /** When the ID token expires, in ms since the epoch. */
  expiresAt: number;
}

export class AuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const SESSION_KEY = "swarm-season-account";
const PKCE_KEY = "swarm-season-account-pkce";

export function loadSession(): Session | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null") as Session | null;
    return raw && typeof raw.userId === "string" && typeof raw.refreshToken === "string" ? raw : null;
  } catch {
    return null;
  }
}

export function storeSession(session: Session | null): void {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage blocked: the session lasts until the page closes.
  }
}

async function idp<T>(config: AccountConfig, action: string, body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://cognito-idp.${config.region}.amazonaws.com/`, {
      method: "POST",
      headers: { "content-type": "application/x-amz-json-1.1", "x-amz-target": `AWSCognitoIdentityProviderService.${action}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new AuthError("Network", "No connection. Check your internet and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { __type?: string; message?: string };
  if (!res.ok) {
    const code = (data.__type ?? "Error").split("#").pop() ?? "Error";
    throw new AuthError(code, friendly(code, data.message));
  }
  return data;
}

function friendly(code: string, message = ""): string {
  switch (code) {
    case "UsernameExistsException":
      return "An account with this email already exists. Sign in instead.";
    case "NotAuthorizedException":
      return /password attempts exceeded/i.test(message) ? "Too many tries. Wait a few minutes and try again." : "Wrong email or password.";
    case "UserNotFoundException":
      return "Wrong email or password.";
    case "UserNotConfirmedException":
      return "Confirm your email first. We can send a new code.";
    case "CodeMismatchException":
      return "That code isn't right. Check the email and try again.";
    case "ExpiredCodeException":
      return "That code has expired. Send a new one.";
    case "InvalidPasswordException":
      return "Use at least 8 characters, with a lowercase letter and a number.";
    case "InvalidParameterException":
      return /email/i.test(message) ? "Enter a valid email address." : message || "Check what you entered.";
    case "LimitExceededException":
    case "TooManyRequestsException":
    case "TooManyFailedAttemptsException":
      return "Too many tries. Wait a few minutes and try again.";
    default:
      return message || "Something went wrong. Try again.";
  }
}

interface AuthResult {
  AuthenticationResult?: { IdToken: string; AccessToken: string; RefreshToken?: string; ExpiresIn: number };
  ChallengeName?: string;
}

function claimsOf(idToken: string): Record<string, unknown> {
  const part = idToken.split(".")[1] ?? "";
  const binary = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)))) as Record<string, unknown>;
}

function toSession(tokens: { IdToken: string; AccessToken: string; RefreshToken: string; ExpiresIn: number }): Session {
  const claims = claimsOf(tokens.IdToken);
  const identities = claims.identities as { providerName?: string }[] | string | undefined;
  const list = typeof identities === "string" ? (JSON.parse(identities) as { providerName?: string }[]) : identities;
  return {
    userId: String(claims.sub),
    email: typeof claims.email === "string" ? claims.email : "",
    provider: list?.[0]?.providerName ?? "email",
    idToken: tokens.IdToken,
    accessToken: tokens.AccessToken,
    refreshToken: tokens.RefreshToken,
    expiresAt: typeof claims.exp === "number" ? claims.exp * 1000 : Date.now() + tokens.ExpiresIn * 1000,
  };
}

export async function signUp(config: AccountConfig, email: string, password: string): Promise<{ confirmed: boolean }> {
  const result = await idp<{ UserConfirmed?: boolean }>(config, "SignUp", {
    ClientId: config.clientId,
    Username: email,
    Password: password,
    UserAttributes: [{ Name: "email", Value: email }],
  });
  return { confirmed: result.UserConfirmed === true };
}

export async function confirmSignUp(config: AccountConfig, email: string, code: string): Promise<void> {
  await idp(config, "ConfirmSignUp", { ClientId: config.clientId, Username: email, ConfirmationCode: code });
}

export async function resendCode(config: AccountConfig, email: string): Promise<void> {
  await idp(config, "ResendConfirmationCode", { ClientId: config.clientId, Username: email });
}

export async function signIn(config: AccountConfig, email: string, password: string): Promise<Session> {
  const result = await idp<AuthResult>(config, "InitiateAuth", {
    AuthFlow: "USER_PASSWORD_AUTH",
    ClientId: config.clientId,
    AuthParameters: { USERNAME: email, PASSWORD: password },
  });
  const tokens = result.AuthenticationResult;
  if (!tokens?.RefreshToken) throw new AuthError(result.ChallengeName ?? "Challenge", "This account needs a step the game doesn't support yet.");
  return toSession({ ...tokens, RefreshToken: tokens.RefreshToken });
}

/** New ID and access tokens from the refresh token. Rejects with NotAuthorizedException once it is revoked or the user is gone. */
export async function refresh(config: AccountConfig, session: Session): Promise<Session> {
  const result = await idp<AuthResult>(config, "InitiateAuth", {
    AuthFlow: "REFRESH_TOKEN_AUTH",
    ClientId: config.clientId,
    AuthParameters: { REFRESH_TOKEN: session.refreshToken },
  });
  const tokens = result.AuthenticationResult;
  if (!tokens) throw new AuthError("NotAuthorizedException", "Your session ended. Sign in again.");
  const next = toSession({ ...tokens, RefreshToken: tokens.RefreshToken ?? session.refreshToken });
  // Refreshed ID tokens can omit the provider; keep the one from sign-in.
  return { ...next, provider: session.provider, email: next.email || session.email };
}

export async function forgotPassword(config: AccountConfig, email: string): Promise<void> {
  await idp(config, "ForgotPassword", { ClientId: config.clientId, Username: email });
}

export async function confirmForgotPassword(config: AccountConfig, email: string, code: string, password: string): Promise<void> {
  await idp(config, "ConfirmForgotPassword", { ClientId: config.clientId, Username: email, ConfirmationCode: code, Password: password });
}

/** Ends the refresh token everywhere it was copied. Best effort: signing out locally never waits on it. */
export async function revoke(config: AccountConfig, session: Session): Promise<void> {
  await idp(config, "RevokeToken", { ClientId: config.clientId, Token: session.refreshToken }).catch(() => {});
}

function redirectUri(): string {
  // Apex play lives under /play/; stage hosts and local previews still return to /.
  if (location.pathname === "/play" || location.pathname.startsWith("/play/")) {
    return `${location.origin}/play/`;
  }
  return `${location.origin}/`;
}

function randomString(bytes: number): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function challengeOf(verifier: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Sends the page to Apple or Google through Cognito's hosted sign-in (authorization code with PKCE). */
export async function startProviderSignIn(config: AccountConfig, provider: string): Promise<void> {
  const verifier = randomString(48);
  const state = randomString(16);
  sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state }));
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: redirectUri(),
    identity_provider: provider,
    scope: "openid email profile",
    state,
    code_challenge: await challengeOf(verifier),
    code_challenge_method: "S256",
  });
  location.assign(`https://${config.authDomain}/oauth2/authorize?${params}`);
}

/**
 * Finishes an Apple or Google sign-in when the page loads with ?code= from the hosted pages. Returns null when this
 * load isn't a sign-in return. Removes the code from the address bar either way.
 */
export async function finishProviderSignIn(config: AccountConfig): Promise<Session | null> {
  const params = new URLSearchParams(location.search);
  const code = params.get("code");
  const error = params.get("error_description") ?? params.get("error");
  if (!code && !error) return null;
  const returnedState = params.get("state");
  let pending: { verifier: string; state: string } | null = null;
  try {
    pending = JSON.parse(sessionStorage.getItem(PKCE_KEY) ?? "null");
  } catch {
    pending = null;
  }
  sessionStorage.removeItem(PKCE_KEY);
  for (const key of ["code", "state", "error", "error_description"]) params.delete(key);
  history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}${location.hash}`);
  if (error) throw new AuthError("ProviderError", "Sign-in was cancelled or didn't finish.");
  if (!pending || pending.state !== returnedState) throw new AuthError("ProviderError", "Sign-in didn't finish. Try again.");
  const res = await fetch(`https://${config.authDomain}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: config.clientId,
      code: code!,
      redirect_uri: redirectUri(),
      code_verifier: pending.verifier,
    }),
  }).catch(() => null);
  if (!res?.ok) throw new AuthError("ProviderError", "Sign-in didn't finish. Try again.");
  const tokens = (await res.json()) as { id_token: string; access_token: string; refresh_token: string; expires_in: number };
  return toSession({ IdToken: tokens.id_token, AccessToken: tokens.access_token, RefreshToken: tokens.refresh_token, ExpiresIn: tokens.expires_in });
}
