import { isNativeApp, readMirror, writeMirror } from "./native";

/**
 * Which ads a player may get. Under 13: child-directed, non-personalized ads only, with no consent form or
 * tracking prompt. 13 and older: the normal consent flow.
 */
export type AgeGroup = "under13" | "13plus";

/** Kept apart from the game save so the answer survives Start over and needs no save migration. */
export const AGE_KEY = "swarm-season-age";
export const TERMS_URL = "https://swarmseasons.com/terms";
export const PRIVACY_URL = "https://swarmseasons.com/privacy";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const OLDEST_YEARS = 100;

/** The age question only matters where ads can run: the apps, and the dev Store demo. */
export function ageGateApplies(): boolean {
  return isNativeApp || (import.meta.env?.DEV === true && new URLSearchParams(location.search).has("store-demo"));
}

function parse(raw: string | null | undefined): AgeGroup | null {
  return raw === "under13" || raw === "13plus" ? raw : null;
}

/** The stored answer, from local storage only (safe to call before the first frame). */
export function storedAgeGroup(): AgeGroup | null {
  try {
    return parse(localStorage.getItem(AGE_KEY));
  } catch {
    return null;
  }
}

/** In the app, the answer is mirrored natively in case the WebView's storage is cleared. */
export async function restoreAgeGroup(): Promise<AgeGroup | null> {
  const local = storedAgeGroup();
  if (local || !isNativeApp) return local;
  try {
    const mirrored = parse(await readMirror(AGE_KEY));
    if (mirrored) localStorage.setItem(AGE_KEY, mirrored);
    return mirrored;
  } catch {
    return null;
  }
}

export function storeAgeGroup(group: AgeGroup): void {
  try {
    localStorage.setItem(AGE_KEY, group);
  } catch {
    // Storage unavailable: the question comes back next launch.
  }
  writeMirror(AGE_KEY, group).catch(() => {});
}

/**
 * 13 or older only once the whole birth month is 13 years past, so an unknown day within the month never
 * counts a 12-year-old as 13. `month` is 1-12.
 */
export function ageGroupFor(year: number, month: number, now: Date): AgeGroup {
  const thirteenth = new Date(year + 13, month, 1);
  return now.getTime() >= thirteenth.getTime() ? "13plus" : "under13";
}

/**
 * A neutral question: both fields start empty, years run from this year down, and nothing says which
 * answer changes what.
 */
export function ageGateHtml(now: Date, changing: boolean): string {
  const thisYear = now.getFullYear();
  const months = MONTHS.map((name, i) => `<option value="${i + 1}">${name}</option>`).join("");
  const years = Array.from({ length: OLDEST_YEARS + 1 }, (_, i) => thisYear - i)
    .map((year) => `<option value="${year}">${year}</option>`)
    .join("");
  return `<div class="panel notice age-gate" role="dialog" aria-modal="true" aria-labelledby="age-title">
    <h1 id="age-title">When were you born?</h1>
    <p>Choose your birth month and year.</p>
    <div class="age-fields">
      <label>Month<select id="age-month"><option value="" selected>Month</option>${months}</select></label>
      <label>Year<select id="age-year"><option value="" selected>Year</option>${years}</select></label>
    </div>
    <p class="muted">Your answer stays on this device.</p>
    <div class="panel-actions">
      <button data-act="age-submit" disabled>Continue</button>
      ${changing ? `<button class="secondary" data-act="age-cancel">Cancel</button>` : ""}
    </div>
    ${legalLinksHtml()}
  </div>`;
}

/** Links to the Terms of Use and Privacy Policy, which open in the system browser. */
export function legalLinksHtml(): string {
  return `<p class="legal-links"><a href="${TERMS_URL}" target="_blank" rel="noopener">Terms of Use</a> · <a href="${PRIVACY_URL}" target="_blank" rel="noopener">Privacy Policy</a></p>`;
}

/** Enables Continue once both fields are chosen. */
export function wireAgeGate(root: HTMLElement): void {
  const month = root.querySelector<HTMLSelectElement>("#age-month");
  const year = root.querySelector<HTMLSelectElement>("#age-year");
  const submit = root.querySelector<HTMLButtonElement>('button[data-act="age-submit"]');
  if (!month || !year || !submit) return;
  const update = () => {
    submit.disabled = !month.value || !year.value;
  };
  month.addEventListener("change", update);
  year.addEventListener("change", update);
  update();
}

/** The chosen answer, or null until both fields are set. */
export function readAgeGate(root: HTMLElement, now: Date): AgeGroup | null {
  const month = Number(root.querySelector<HTMLSelectElement>("#age-month")?.value);
  const year = Number(root.querySelector<HTMLSelectElement>("#age-year")?.value);
  if (!month || !year) return null;
  return ageGroupFor(year, month, now);
}
