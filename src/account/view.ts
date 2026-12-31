import "./account.css";
import { ageGroupFor, storeAgeGroup, storedAgeGroup } from "../age";
import { readRawSave } from "../save";
import { AuthError } from "./cognito";
import type { Accounts } from "./service";
import { parseSave, summarize, type SaveSummary } from "./sync";

type Screen = "home" | "code" | "forgot" | "reset" | "signout" | "delete" | "age";

const PROVIDER_LABEL: Record<string, string> = { SignInWithApple: "Apple", Google: "Google", email: "email" };
const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

function esc(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function when(ms: number): string {
  if (!ms) return "never";
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function summaryCard(title: string, summary: SaveSummary, recommended: boolean, act: string, label: string, available: boolean): string {
  return `<div class="account-save${recommended ? " recommended" : ""}">
    <h2>${title}${recommended ? ` <span class="account-tag">Further along</span>` : ""}</h2>
    <p>${SEASONS[Math.max(0, Math.min(3, summary.season - 1))]} · wave ${summary.wave}</p>
    <p class="muted">${summary.stars} stars · ${summary.trophies} trophies · ${summary.credits.toLocaleString("en-US")} Credits${summary.boughtCredits ? ` (${summary.boughtCredits.toLocaleString("en-US")} bought)` : ""}</p>
    <p class="muted">Last played ${when(summary.lastActiveAt)}</p>
    <button class="${recommended ? "" : "secondary"}" data-acc="${act}"${available ? "" : " disabled data-unavailable"}>${label}</button>
    ${available ? "" : `<p class="muted small">Not available: the purchases in the other yard come from an older version and can't be added exactly.</p>`}
  </div>`;
}

/** The Account panel and the save chooser, drawn above the game in their own layer. */
export class AccountView {
  private readonly layer: HTMLDivElement;
  private screen: Screen = "home";
  private open = false;
  private error = "";
  private info = "";
  private email = "";
  private password = "";
  private values: Record<string, string> = {};

  constructor(
    private readonly accounts: Accounts,
    private readonly onClose: () => void,
  ) {
    this.layer = document.createElement("div");
    this.layer.className = "account-layer";
    this.layer.hidden = true;
    document.querySelector("#app")!.append(this.layer);
    // The game's shortcuts (Space, B, P...) listen on window; typing here must not reach them.
    this.layer.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.key === "Escape" && !this.choosing) this.close();
    });
    this.layer.addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>("button[data-acc]");
      if (button && !button.disabled) {
        event.preventDefault();
        void this.act(button.dataset.acc!);
      }
    });
    this.layer.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      void this.act(form.dataset.submit ?? "");
    });
    accounts.onChange(() => this.render());
  }

  get visible(): boolean {
    return this.open || this.choosing;
  }

  private get choosing(): boolean {
    return Boolean(this.accounts.conflict) && !this.accounts.conflictDeferred;
  }

  show(): void {
    this.open = true;
    this.screen = "home";
    this.error = "";
    this.info = "";
    this.render();
    void this.accounts.sync();
  }

  close(): void {
    this.open = false;
    this.render();
    this.onClose();
  }

  private capture(): void {
    this.layer.querySelectorAll<HTMLInputElement>("input[name]").forEach((input) => {
      this.values[input.name] = input.value;
    });
  }

  private field(name: string): string {
    return (this.layer.querySelector<HTMLInputElement>(`input[name="${name}"]`)?.value ?? "").trim();
  }

  private showFlash(text: string): void {
    const banner = document.createElement("div");
    banner.className = "account-flash";
    banner.setAttribute("role", "status");
    banner.textContent = text;
    this.layer.before(banner);
    window.setTimeout(() => banner.remove(), 6000);
  }

  render(): void {
    if (this.accounts.flash) {
      this.showFlash(this.accounts.flash);
      this.accounts.flash = "";
    }
    const show = this.visible;
    const focused = (document.activeElement as HTMLInputElement | null)?.name;
    if (show && !this.layer.hidden) this.capture();
    this.layer.hidden = !show;
    if (!show) {
      this.layer.innerHTML = "";
      return;
    }
    this.layer.innerHTML = `<div class="panel account" role="dialog" aria-modal="true" aria-labelledby="account-title">${this.choosing ? this.conflictHtml() : this.screenHtml()}</div>`;
    this.layer.querySelectorAll<HTMLInputElement>("input[name]").forEach((input) => {
      if (this.values[input.name] !== undefined && input.type !== "password") input.value = this.values[input.name];
    });
    const busy = this.accounts.working;
    this.layer.querySelectorAll<HTMLButtonElement>("button[data-acc]").forEach((button) => {
      if (busy && button.dataset.acc !== "close") button.disabled = true;
    });
    const month = this.layer.querySelector<HTMLSelectElement>("#account-age-month");
    const year = this.layer.querySelector<HTMLSelectElement>("#account-age-year");
    const ageSubmit = this.layer.querySelector<HTMLButtonElement>('button[data-acc="age-continue"]');
    if (month && year && ageSubmit) {
      const update = () => (ageSubmit.disabled = !month.value || !year.value);
      month.addEventListener("change", update);
      year.addEventListener("change", update);
      update();
    }
    this.layer.querySelectorAll<HTMLButtonElement>("button[data-arm]").forEach((button) => {
      button.disabled = true;
      window.setTimeout(() => (button.disabled = this.accounts.working), 700);
    });
    const again = focused ? this.layer.querySelector<HTMLInputElement>(`input[name="${focused}"]`) : null;
    (again ?? this.layer.querySelector<HTMLElement>("[data-autofocus]"))?.focus({ preventScroll: true });
  }

  private messages(): string {
    const note = this.error || this.info || this.accounts.note;
    return note ? `<p class="account-note${this.error ? " error" : ""}" role="status">${esc(note)}</p>` : `<p class="account-note" role="status"></p>`;
  }

  private screenHtml(): string {
    const a = this.accounts;
    if (this.screen === "code") {
      return `<h1 id="account-title">Check your email</h1>
        <p>We sent a 6-digit code to <strong>${esc(this.email)}</strong>.</p>
        <form class="account-form" data-submit="confirm">
          <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" data-autofocus required></label>
          <button type="submit">Confirm and sign in</button>
        </form>
        ${this.messages()}
        <div class="panel-actions">
          <button class="secondary" data-acc="resend">Send a new code</button>
          <button class="secondary" data-acc="back">Back</button>
        </div>`;
    }
    if (this.screen === "forgot") {
      return `<h1 id="account-title">Reset password</h1>
        <p>We'll email you a code to set a new password.</p>
        <form class="account-form" data-submit="forgot-send">
          <label>Email<input name="email" type="email" autocomplete="email" data-autofocus required></label>
          <button type="submit">Send code</button>
        </form>
        ${this.messages()}
        <div class="panel-actions"><button class="secondary" data-acc="back">Back</button></div>`;
    }
    if (this.screen === "reset") {
      return `<h1 id="account-title">New password</h1>
        <p>Enter the code we sent to <strong>${esc(this.email)}</strong> and a new password.</p>
        <form class="account-form" data-submit="reset">
          <label>Code<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" data-autofocus required></label>
          <label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
          <p class="muted small">At least 8 characters, with a lowercase letter and a number.</p>
          <button type="submit">Set password and sign in</button>
        </form>
        ${this.messages()}
        <div class="panel-actions"><button class="secondary" data-acc="back">Back</button></div>`;
    }
    if (this.screen === "signout" && a.session) {
      return `<h1 id="account-title">Sign out?</h1>
        <p>Your yard stays on this device and in your account.</p>
        <p class="muted">On this device, sync stops, and in the app, Pro and purchases linked to your account are off until you sign in again.</p>
        ${this.messages()}
        <div class="panel-actions">
          <button data-acc="signout-confirm" data-autofocus>Sign out</button>
          <button class="secondary" data-acc="back">Cancel</button>
        </div>`;
    }
    if (this.screen === "delete" && a.session) {
      return `<h1 id="account-title">Delete account?</h1>
        <p>This permanently deletes your Swarm Seasons account (<strong>${esc(a.session.email)}</strong>) and its cloud save. It can't be undone.</p>
        <p class="muted">Your yard on this device stays. Store purchases belong to your Apple or Google account: use Restore purchases to get them back. Deleting the account doesn't cancel a subscription; manage that in the App Store or Google Play.</p>
        ${this.messages()}
        <div class="panel-actions">
          <button class="danger" data-acc="delete-confirm" data-arm>Delete my account</button>
          <button data-acc="back" data-autofocus>Keep my account</button>
        </div>`;
    }
    if (a.session) {
      const via = a.session.provider === "email" ? "" : ` with ${PROVIDER_LABEL[a.session.provider] ?? a.session.provider}`;
      const status = a.statusText();
      return `<h1 id="account-title">Account</h1>
        <p>Signed in${via} as <strong>${esc(a.session.email || "your account")}</strong>.</p>
        <p class="account-status" data-status="${a.status}">${esc(status)}${a.status === "synced" ? ` · ${when(a.lastSyncedAt)}` : ""}</p>
        <p class="muted">Your yard, purchases, and Settings (name, avatar and options) follow you to any device where you sign in.</p>
        ${this.messages()}
        <div class="panel-actions">
          ${a.conflict ? `<button data-acc="choose">Choose a save</button>` : `<button data-acc="sync"${a.status === "syncing" ? " disabled" : ""}>Sync now</button>`}
          <div class="row account-row">
            <button class="secondary" data-acc="signout">Sign out</button>
            <button class="secondary danger-text" data-acc="delete">Delete account</button>
          </div>
          <button class="secondary" data-acc="close">Close</button>
        </div>`;
    }
    const age = storedAgeGroup();
    if (!age || this.screen === "age") return this.ageHtml();
    if (age === "under13") {
      return `<h1 id="account-title">Playing as a guest</h1>
        <p>Accounts are for players 13 and older. You can keep playing as you are: your yard is saved on this device.</p>
        <p class="muted">Nothing you entered was sent anywhere.</p>
        ${this.messages()}
        <div class="panel-actions">
          <button data-acc="close" data-autofocus>Keep playing</button>
          <button class="secondary" data-acc="age-change">Change my answer</button>
        </div>`;
    }
    const providers = a.config?.providers ?? [];
    const providerButtons = providers
      .map((p) => `<button class="account-provider ${p === "SignInWithApple" ? "apple" : "google"}" data-acc="provider:${p}">Continue with ${PROVIDER_LABEL[p]}</button>`)
      .join("");
    return `<h1 id="account-title">Account</h1>
      <p>Optional. Sign in to keep your yard, settings and purchases on all your devices. <span class="muted">You can keep playing without an account.</span></p>
      ${providerButtons ? `<div class="account-providers">${providerButtons}</div><p class="account-or">or use email</p>` : ""}
      <form class="account-form" data-submit="signin">
        <label>Email<input name="email" type="email" autocomplete="email" data-autofocus required></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" minlength="8" required></label>
        <div class="row account-row">
          <button type="submit">Sign in</button>
          <button type="button" class="secondary" data-acc="signup">Create account</button>
        </div>
        <button type="button" class="account-link" data-acc="forgot">Forgot password?</button>
      </form>
      ${this.messages()}
      <div class="panel-actions"><button class="secondary" data-acc="close">Not now</button></div>`;
  }

  /** The same neutral birth month and year question the apps ask, before any sign-in field is shown. */
  private ageHtml(): string {
    const thisYear = new Date().getFullYear();
    const months = MONTHS.map((name, i) => `<option value="${i + 1}">${name}</option>`).join("");
    const years = Array.from({ length: 101 }, (_, i) => thisYear - i)
      .map((y) => `<option value="${y}">${y}</option>`)
      .join("");
    return `<h1 id="account-title">When were you born?</h1>
      <p>Choose your birth month and year.</p>
      <div class="age-fields account-age">
        <label>Month<select id="account-age-month"><option value="" selected>Month</option>${months}</select></label>
        <label>Year<select id="account-age-year"><option value="" selected>Year</option>${years}</select></label>
      </div>
      <p class="muted">Your answer isn't sent to us.</p>
      ${this.messages()}
      <div class="panel-actions">
        <button data-acc="age-continue" disabled>Continue</button>
        <button class="secondary" data-acc="close">Not now</button>
      </div>`;
  }

  private conflictHtml(): string {
    const conflict = this.accounts.conflict!;
    const local = parseSave(readRawSave());
    const cloud = parseSave(conflict.cloud.save);
    if (!local || !cloud) return `<h1 id="account-title">Choose a save</h1>${this.messages()}`;
    return `<h1 id="account-title">Choose a save</h1>
      <p>This device and your account both have progress. Which yard do you want to keep?</p>
      <div class="account-saves">
        ${summaryCard("This device", summarize(local), conflict.recommend === "local", "keep-local", "Keep this device's save", this.accounts.canChoose("local"))}
        ${summaryCard("Your account", summarize(cloud), conflict.recommend === "cloud", "keep-cloud", "Use account save", this.accounts.canChoose("cloud"))}
      </div>
      <p class="muted">The other yard is kept as a backup on this device. Credits you bought in it are added to the yard you keep.</p>
      ${this.accounts.working ? `<p class="account-note" role="status">Saving your choice…</p>` : this.messages()}
      <div class="panel-actions"><button class="secondary" data-acc="later">Decide later</button></div>`;
  }

  private async act(action: string): Promise<void> {
    const a = this.accounts;
    this.error = "";
    this.info = "";
    try {
      if (action === "close") return this.close();
      if (action === "back") {
        this.screen = "home";
        return this.render();
      }
      if (action === "later") {
        this.open = true;
        this.screen = "home";
        this.info = "Sync is paused until you choose a save. Tap Choose a save when you're ready.";
        return a.postpone();
      }
      if (action === "choose") return a.reopenConflict();
      if (action === "age-change") {
        this.screen = "age";
        return this.render();
      }
      if (action === "age-continue") {
        const month = Number(this.layer.querySelector<HTMLSelectElement>("#account-age-month")?.value);
        const year = Number(this.layer.querySelector<HTMLSelectElement>("#account-age-year")?.value);
        if (!month || !year) return;
        storeAgeGroup(ageGroupFor(year, month, new Date()));
        this.screen = "home";
        a.ageChanged();
        return this.render();
      }
      if (action === "keep-local" || action === "keep-cloud") return await a.resolve(action === "keep-local" ? "local" : "cloud");
      if (action.startsWith("provider:")) return await a.signInWithProvider(action.slice("provider:".length));
      if (action === "signin") {
        this.email = this.field("email");
        this.password = this.layer.querySelector<HTMLInputElement>('input[name="password"]')?.value ?? "";
        await a.signIn(this.email, this.password);
        this.password = "";
        return this.afterSignIn();
      }
      if (action === "signup") {
        const form = this.layer.querySelector<HTMLFormElement>("form[data-submit=signin]")!;
        if (!form.reportValidity()) return;
        this.email = this.field("email");
        this.password = this.layer.querySelector<HTMLInputElement>('input[name="password"]')?.value ?? "";
        const { confirmed } = await a.signUp(this.email, this.password);
        if (confirmed) {
          await a.signIn(this.email, this.password);
          return this.afterSignIn();
        }
        this.screen = "code";
        this.values.code = "";
        return this.render();
      }
      if (action === "confirm") {
        await a.confirmSignUp(this.email, this.field("code"));
        await a.signIn(this.email, this.password);
        this.password = "";
        return this.afterSignIn();
      }
      if (action === "resend") {
        await a.resendCode(this.email);
        this.info = "We sent a new code.";
        return this.render();
      }
      if (action === "forgot") {
        this.screen = "forgot";
        return this.render();
      }
      if (action === "forgot-send") {
        this.email = this.field("email");
        await a.forgotPassword(this.email);
        this.screen = "reset";
        this.values.code = "";
        return this.render();
      }
      if (action === "reset") {
        const password = this.layer.querySelector<HTMLInputElement>('input[name="password"]')?.value ?? "";
        await a.confirmForgotPassword(this.email, this.field("code"), password);
        await a.signIn(this.email, password);
        return this.afterSignIn();
      }
      if (action === "sync") return await a.sync(true);
      if (action === "signout" || action === "delete") {
        this.screen = action;
        return this.render();
      }
      if (action === "signout-confirm") {
        await a.signOut("Signed out. Your yard is still on this device.");
        this.screen = "home";
        return this.render();
      }
      if (action === "delete-confirm") {
        await a.deleteAccount();
        this.screen = "home";
        return this.render();
      }
    } catch (error) {
      if (error instanceof AuthError && error.code === "UserNotConfirmedException") {
        await a.resendCode(this.email).catch(() => {});
        this.screen = "code";
        this.info = "Confirm your email to finish. We sent a new code.";
        return this.render();
      }
      this.error = error instanceof Error && error.message && error.message !== "offline" ? error.message : "No connection. Try again.";
      this.render();
    }
  }

  private afterSignIn(): void {
    this.screen = "home";
    this.values = {};
    this.render();
  }
}
