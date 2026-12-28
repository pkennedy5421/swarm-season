import { SAVE_VERSION } from "../data";
import { backupRaw, readRawSave, replaceSave } from "../save";
import { loadAccountConfig, type AccountConfig } from "./config";
import * as auth from "./cognito";
import { AuthError, type Session } from "./cognito";
import { carryPurchases, decide, fingerprint, metaFor, parseSave, summarize, type CloudSave, type SyncMeta } from "./sync";

/** What the account code needs from the game. */
export interface AccountHost {
  /** True while saving is off in this tab (another tab owns the save, or it couldn't be read). */
  savesBlocked(): boolean;
  /** True while a wave is being played; uploads and prompts wait for the wave to end. */
  inWave(): boolean;
  pause(): void;
  /** Links RevenueCat purchases to the signed-in player (null after sign-out or deletion). */
  setPurchasesUser(userId: string | null): void;
  /** Something the Seed Shed shows changed. */
  changed(): void;
}

export type SyncStatus = "off" | "idle" | "syncing" | "synced" | "offline" | "error" | "conflict" | "newer" | "paused";

export interface Conflict {
  cloud: CloudSave;
  recommend: "local" | "cloud";
}

const META_KEY = "swarm-season-sync";
const DEVICE_KEY = "swarm-season-device";
const RELOAD_NOTE_KEY = "swarm-season-sync-note";
const PUSH_GAP_MS = 10_000;
const PULL_GAP_MS = 20_000;

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly body: unknown = null,
  ) {
    super(message);
  }
}

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: sync falls back to asking when both saves have progress.
  }
}

function deviceId(): string {
  let id = "";
  try {
    id = localStorage.getItem(DEVICE_KEY) ?? "";
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
  } catch {
    id ||= "unknown";
  }
  return id;
}

function reloadWith(note: string): void {
  try {
    sessionStorage.setItem(RELOAD_NOTE_KEY, note);
  } catch {
    // No session storage: reload without the note.
  }
  location.reload();
}

export class Accounts {
  config: AccountConfig | null = null;
  session: Session | null = null;
  displayName = "";
  status: SyncStatus = "off";
  /** Last sync problem or outcome to show the player. */
  note = "";
  /** What the sync just did before reloading the game ("Loaded your cloud save."), shown once as a banner. */
  flash = "";
  conflict: Conflict | null = null;
  /** The player chose "Decide later"; the chooser stays closed until they open it from Account. */
  conflictDeferred = false;
  lastSyncedAt = 0;
  /** Set while a sign-in, sign-out or deletion request is running. */
  working = false;
  private meta: SyncMeta | null = readJson<SyncMeta>(META_KEY);
  private syncing: Promise<void> | null = null;
  private lastPushAt = 0;
  private lastPullAt = 0;
  private listeners: (() => void)[] = [];

  constructor(private readonly host: AccountHost) {}

  get enabled(): boolean {
    return this.config !== null;
  }

  get signedIn(): boolean {
    return this.session !== null;
  }

  onChange(listener: () => void): void {
    this.listeners.push(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
    this.host.changed();
  }

  async init(): Promise<void> {
    this.config = await loadAccountConfig();
    if (!this.config) return;
    this.status = "idle";
    try {
      this.flash = sessionStorage.getItem(RELOAD_NOTE_KEY) ?? "";
      sessionStorage.removeItem(RELOAD_NOTE_KEY);
    } catch {
      // No session storage: no note.
    }
    try {
      const returned = await auth.finishProviderSignIn(this.config);
      if (returned) this.session = returned;
    } catch (error) {
      this.note = error instanceof Error ? error.message : "Sign-in didn't finish.";
    }
    this.session ??= auth.loadSession();
    auth.storeSession(this.session);
    if (this.session) this.host.setPurchasesUser(this.session.userId);
    this.emit();
    if (this.session) void this.sync();
  }

  // ---- Sign-in -------------------------------------------------------------------------------------------

  private async run<T>(task: () => Promise<T>): Promise<T> {
    this.working = true;
    this.emit();
    try {
      return await task();
    } finally {
      this.working = false;
      this.emit();
    }
  }

  signUp(email: string, password: string): Promise<{ confirmed: boolean }> {
    return this.run(() => auth.signUp(this.config!, email, password));
  }

  confirmSignUp(email: string, code: string): Promise<void> {
    return this.run(() => auth.confirmSignUp(this.config!, email, code));
  }

  resendCode(email: string): Promise<void> {
    return this.run(() => auth.resendCode(this.config!, email));
  }

  forgotPassword(email: string): Promise<void> {
    return this.run(() => auth.forgotPassword(this.config!, email));
  }

  confirmForgotPassword(email: string, code: string, password: string): Promise<void> {
    return this.run(() => auth.confirmForgotPassword(this.config!, email, code, password));
  }

  signInWithProvider(provider: string): Promise<void> {
    return this.run(() => auth.startProviderSignIn(this.config!, provider));
  }

  async signIn(email: string, password: string): Promise<void> {
    const session = await this.run(() => auth.signIn(this.config!, email, password));
    this.adopt(session);
    await this.sync(true);
  }

  private adopt(session: Session): void {
    this.session = session;
    this.note = "";
    auth.storeSession(session);
    this.host.setPurchasesUser(session.userId);
    this.emit();
  }

  /** Signs out on this device. The yard stays here and in the cloud. */
  async signOut(note = ""): Promise<void> {
    const session = this.session;
    if (!session) return;
    await this.run(async () => {
      if (this.dirty() && !this.conflict && this.status !== "newer") await this.push(false, undefined, false).catch(() => {});
      await auth.revoke(this.config!, session);
    });
    this.endSession(note);
  }

  private endSession(note: string): void {
    this.session = null;
    this.displayName = "";
    this.conflict = null;
    this.conflictDeferred = false;
    this.status = "idle";
    this.note = note;
    auth.storeSession(null);
    this.host.setPurchasesUser(null);
    this.emit();
  }

  /** Deletes the Cognito user and its cloud save. The save on this device stays. */
  async deleteAccount(): Promise<void> {
    if (!this.session) return;
    await this.run(() => this.api("/account", { method: "DELETE" }));
    this.meta = null;
    writeJson(META_KEY, null);
    this.endSession("Your account and its cloud save were deleted. Your yard on this device is still here.");
  }

  async setDisplayName(name: string): Promise<void> {
    const result = await this.run(() => this.api<{ profile: { displayName?: string } }>("/profile", { method: "PUT", body: JSON.stringify({ displayName: name }) }));
    this.displayName = result.profile.displayName ?? "";
    this.emit();
  }

  // ---- API -----------------------------------------------------------------------------------------------

  private async freshSession(force = false): Promise<Session> {
    const session = this.session;
    if (!session) throw new ApiError(401, "Not signed in");
    if (!force && session.expiresAt - Date.now() > 120_000) return session;
    try {
      const next = await auth.refresh(this.config!, session);
      if (this.session?.userId === next.userId) {
        this.session = next;
        auth.storeSession(next);
      }
      return next;
    } catch (error) {
      if (error instanceof AuthError && error.code === "NotAuthorizedException") {
        this.endSession("You were signed out. Sign in again to keep syncing.");
        throw new ApiError(401, "Signed out");
      }
      throw error;
    }
  }

  private async api<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
    const session = await this.freshSession(retried);
    let res: Response;
    try {
      res = await fetch(`${this.config!.apiUrl}${path}`, {
        ...init,
        headers: { authorization: `Bearer ${session.idToken}`, "content-type": "application/json", ...init.headers },
      });
    } catch {
      // The authorizer's 401 for an expired token has no CORS headers and fails like a network error here.
      if (!retried) return this.api(path, init, true);
      throw new ApiError(0, "offline");
    }
    if (res.status === 401 && !retried) return this.api(path, init, true);
    const body = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, (body as { message?: string } | null)?.message ?? `HTTP ${res.status}`, body);
    return body as T;
  }

  // ---- Sync ----------------------------------------------------------------------------------------------

  private setMeta(meta: SyncMeta | null): void {
    this.meta = meta;
    writeJson(META_KEY, meta);
  }

  /** The local save differs from the last cloud revision this device matched. */
  private dirty(): boolean {
    if (!this.session || !this.meta || this.meta.userId !== this.session.userId) return false;
    return fingerprint(parseSave(readRawSave())) !== this.meta.fingerprint;
  }

  /** Checks the cloud and pushes, pulls or asks. Overlapping calls share one run. */
  sync(force = false): Promise<void> {
    if (!this.session || this.conflict || this.status === "newer") return Promise.resolve();
    if (!force && Date.now() - this.lastPullAt < PULL_GAP_MS) return Promise.resolve();
    if (this.syncing) return this.syncing;
    this.syncing = this.runSync().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  private async runSync(): Promise<void> {
    if (this.host.savesBlocked()) {
      this.status = "paused";
      this.note = "Saving is off in this tab, so sync waits for the tab that saves your game.";
      this.emit();
      return;
    }
    this.status = "syncing";
    this.emit();
    this.lastPullAt = Date.now();
    try {
      const cloud = await this.api<CloudSave>("/save");
      this.displayName = cloud.profile?.displayName ?? "";
      await this.apply(cloud);
    } catch (error) {
      this.fail(error);
    }
    this.emit();
  }

  private async apply(cloud: CloudSave): Promise<void> {
    const userId = this.session!.userId;
    const local = readRawSave();
    const decision = decide(local, cloud, this.meta, userId, SAVE_VERSION);
    switch (decision.kind) {
      case "none":
        if (cloud.exists && (this.meta?.userId !== userId || this.meta.rev !== cloud.rev)) {
          this.setMeta(metaFor(userId, cloud.rev, parseSave(cloud.save), Date.now()));
        }
        this.synced();
        return;
      case "push":
        await this.push(false, decision.baseRev);
        return;
      case "pull":
        await this.pull(cloud);
        return;
      case "newer":
        this.status = "newer";
        this.note = `Your cloud save is from a newer version of Swarm Season (save v${decision.version}). Update the game on this device to keep syncing.`;
        return;
      case "ask":
        this.conflict = { cloud, recommend: decision.recommend };
        this.conflictDeferred = false;
        this.status = "conflict";
        this.host.pause();
        return;
    }
  }

  private synced(): void {
    this.status = "synced";
    this.lastSyncedAt = Date.now();
    this.note = "";
  }

  private fail(error: unknown): void {
    if (error instanceof ApiError && error.status === 401) return;
    this.status = error instanceof ApiError && error.status === 0 ? "offline" : "error";
    this.note = this.status === "offline" ? "Offline. Your yard syncs when you're back online." : "Sync didn't work this time. It will try again.";
    if (this.status === "error") console.warn("Sync failed:", error);
  }

  /**
   * Uploads the local save on top of `baseRev` (the matched revision by default). When another device saved first,
   * decides again against its save, except while the page closes or the player signs out (the next sync decides).
   */
  private async push(keepalive: boolean, baseRev = this.meta?.userId === this.session?.userId ? (this.meta?.rev ?? 0) : 0, decideOnConflict = !keepalive): Promise<void> {
    const raw = readRawSave();
    const save = parseSave(raw);
    if (!raw || !save || !this.session) return;
    this.lastPushAt = Date.now();
    try {
      const result = await this.api<{ rev: number }>("/save", {
        method: "PUT",
        keepalive,
        body: JSON.stringify({ save: raw, baseRev, deviceId: deviceId(), summary: summarize(save) }),
      });
      this.setMeta(metaFor(this.session.userId, result.rev, save, Date.now()));
      this.synced();
    } catch (error) {
      // Another device saved first: decide again against what it saved.
      if (error instanceof ApiError && error.status === 409 && decideOnConflict) {
        const current = (error.body as { current?: CloudSave } | null)?.current;
        if (current) return this.apply(current);
      }
      throw error;
    }
  }

  /** Puts the cloud save on this device and reloads the game with it. */
  private async pull(cloud: CloudSave): Promise<void> {
    if (!cloud.save) return;
    const meta = metaFor(this.session!.userId, cloud.rev, parseSave(cloud.save), Date.now());
    if (!(await replaceSave(cloud.save))) {
      this.status = "error";
      this.note = "This device couldn't store the cloud save.";
      return;
    }
    this.setMeta({ ...meta, adoptNext: true });
    reloadWith("Loaded your cloud save.");
  }

  /** The player chose which save to keep. The other one is backed up on this device. */
  async resolve(choice: "local" | "cloud"): Promise<void> {
    const conflict = this.conflict;
    const session = this.session;
    if (!conflict || !session) return;
    const localRaw = readRawSave();
    const local = parseSave(localRaw);
    const remote = parseSave(conflict.cloud.save);
    if (!local || !remote) return;
    const base = this.meta?.userId === session.userId ? this.meta : null;
    const [kept, other] = choice === "cloud" ? [remote, local] : [local, remote];
    const carried = carryPurchases(kept, other, base);
    backupRaw(choice === "cloud" ? localRaw! : conflict.cloud.save!);
    const keptRaw = JSON.stringify(kept);
    this.conflict = null;
    this.conflictDeferred = false;
    this.status = "syncing";
    this.emit();
    let rev = 0;
    try {
      const result = await this.api<{ rev: number }>("/save", {
        method: "PUT",
        body: JSON.stringify({ save: keptRaw, baseRev: conflict.cloud.rev, deviceId: deviceId(), summary: summarize(kept) }),
      });
      rev = result.rev;
    } catch (error) {
      this.fail(error);
    }
    // After a failed upload the cloud revision stays the match, so the kept save uploads on the next sync.
    const meta = rev ? metaFor(session.userId, rev, kept, Date.now()) : metaFor(session.userId, conflict.cloud.rev, remote, Date.now());
    if (choice === "local" && carried === 0) {
      this.setMeta(meta);
      if (rev) this.synced();
      this.emit();
      return;
    }
    if (!(await replaceSave(keptRaw))) {
      this.status = "error";
      this.note = "This device couldn't store the save.";
      this.emit();
      return;
    }
    this.setMeta(rev || (choice === "cloud" && carried === 0) ? { ...meta, adoptNext: true } : meta);
    const outcome = choice === "cloud" ? "Loaded your cloud save." : "Kept this device's save.";
    reloadWith(carried > 0 ? `${outcome} ${carried.toLocaleString("en-US")} purchased Credits from the other save were added.` : outcome);
  }

  /** Leaves the choice for later; uploads wait until the player picks a save in Account. */
  postpone(): void {
    this.conflictDeferred = true;
    this.emit();
  }

  /** Shows the save chooser again. */
  reopenConflict(): void {
    this.conflictDeferred = false;
    this.emit();
  }

  /** Called after every local save. Uploads changes between waves, at most every few seconds. */
  noteSaved(): void {
    if (!this.session || !this.meta || this.meta.userId !== this.session.userId) return;
    if (this.meta.adoptNext) {
      this.setMeta({ ...this.meta, fingerprint: fingerprint(parseSave(readRawSave())), adoptNext: undefined });
      return;
    }
    if (this.syncing || this.conflict || this.status === "newer" || this.host.savesBlocked() || this.host.inWave()) return;
    if (Date.now() - this.lastPushAt < PUSH_GAP_MS || !this.dirty()) return;
    this.syncing = this.push(false)
      .catch((error) => this.fail(error))
      .finally(() => {
        this.syncing = null;
        this.emit();
      });
  }

  /** The page is being hidden or closed: upload unsent changes. */
  flush(): void {
    if (!this.session || this.syncing || this.conflict || this.status === "newer" || this.host.savesBlocked() || !this.dirty()) return;
    void this.push(true).catch(() => {});
  }

  /** The page became visible again: check for progress made on another device. */
  resume(): void {
    void this.sync();
  }

  statusText(): string {
    if (!this.session) return "";
    switch (this.status) {
      case "syncing":
        return "Syncing…";
      case "synced":
        return "Synced";
      case "offline":
        return "Offline";
      case "conflict":
        return "Choose a save";
      case "newer":
        return "Update to sync";
      case "paused":
        return "Sync paused";
      case "error":
        return "Sync failed";
      default:
        return "Signed in";
    }
  }
}
