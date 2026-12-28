import "./settings.css";
import {
  AVATARS,
  DIFFICULTIES,
  GAME_SPEEDS,
  NAME_MAX,
  TEXT_SIZES,
  cleanName,
  type DeviceChoice,
  type Difficulty,
  type Settings,
  type TextSize,
} from "./settings";

export type SettingsTab = "profile" | "audio" | "access" | "gameplay";

export interface SettingsContext {
  tab: SettingsTab;
  /** A wave is running or paused: difficulty waits for the next wave. */
  midWave: boolean;
  audioAvailable: boolean;
  hapticsAvailable: boolean;
  device: { reducedMotion: boolean; highContrast: boolean };
}

export interface SettingsHandlers {
  /** Applies a change; `rerender` redraws the panel (buttons), sliders and the name field update in place. */
  change: (apply: (settings: Settings) => void, rerender: boolean) => void;
  tab: (tab: SettingsTab) => void;
  close: () => void;
  preview: (kind: "sfx" | "haptic") => void;
}

const TABS: [SettingsTab, string][] = [
  ["profile", "Profile"],
  ["audio", "Audio"],
  ["access", "Accessibility"],
  ["gameplay", "Gameplay"],
];

export function avatarSrc(id: string): string {
  const avatar = AVATARS.find((entry) => entry.id === id) ?? AVATARS[0];
  return `/sprites/${avatar.sprite}.png`;
}

export function displayName(settings: Settings): string {
  return settings.profile.name || "Gardener";
}

export function settingsHtml(settings: Settings, view: SettingsContext): string {
  const tabs = TABS.map(
    ([id, label]) =>
      `<button type="button" role="tab" id="settings-tab-${id}" aria-selected="${view.tab === id}" aria-controls="settings-body" class="${view.tab === id ? "" : "secondary"}" data-set-tab="${id}">${label}</button>`,
  ).join("");
  const body =
    view.tab === "profile" ? profileHtml(settings) :
    view.tab === "audio" ? audioHtml(settings, view) :
    view.tab === "access" ? accessHtml(settings, view) :
    gameplayHtml(settings, view);
  return `<div class="panel settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <div class="settings-head">
      <h1 id="settings-title" tabindex="-1">Settings</h1>
      <button type="button" class="settings-done" data-set-close>Done</button>
    </div>
    <div class="settings-tabs" role="tablist" aria-label="Settings sections">${tabs}</div>
    <div class="settings-body" id="settings-body" role="tabpanel" aria-labelledby="settings-tab-${view.tab}" tabindex="-1">${body}</div>
  </div>`;
}

function profileHtml(settings: Settings): string {
  const avatars = AVATARS.map(
    (avatar) => `<button type="button" role="radio" class="avatar-option" aria-checked="${settings.profile.avatar === avatar.id}" aria-label="${avatar.label}" title="${avatar.label}" data-set-avatar="${avatar.id}">
      <img src="${avatarSrc(avatar.id)}" alt="" draggable="false">
    </button>`,
  ).join("");
  return `<section class="settings-group">
      <label class="settings-label" for="settings-name">Player name</label>
      <input id="settings-name" class="settings-input" type="text" maxlength="${NAME_MAX}" autocomplete="nickname" spellcheck="false" placeholder="Gardener" value="${escapeAttr(settings.profile.name)}">
      <p class="settings-note">Up to ${NAME_MAX} characters. Shown in Seed Shed and when you come back to a paused wave. It stays on this device.</p>
    </section>
    <section class="settings-group">
      <h2 class="settings-label" id="avatar-label">Avatar</h2>
      <div class="avatar-grid" role="radiogroup" aria-labelledby="avatar-label">${avatars}</div>
    </section>`;
}

function audioHtml(settings: Settings, view: SettingsContext): string {
  const { audio } = settings;
  const sound = view.audioAvailable
    ? `${toggleRow("sfx", "Sound effects", "Shots, hits, Bug Bombs, purchases, and wave results.", audio.sfx)}
      ${sliderRow("sfxVolume", "Effects volume", audio.sfxVolume, !audio.sfx)}
      ${toggleRow("music", "Music", "A quiet garden tune that plays while the game is open.", audio.music)}
      ${sliderRow("musicVolume", "Music volume", audio.musicVolume, !audio.music)}`
    : `<p class="settings-note">This browser can't play game audio.</p>`;
  const vibration = view.hapticsAvailable
    ? toggleRow("vibration", "Vibration", "Short haptic taps when the house is hit, a Bug Bomb goes off, and a wave ends. Your device's system haptics setting still applies.", audio.vibration)
    : `<div class="settings-row is-off"><div><strong>Vibration</strong><small>Not available on this device or browser.</small></div></div>`;
  return `<section class="settings-group">${sound}</section><section class="settings-group">${vibration}</section>`;
}

function accessHtml(settings: Settings, view: SettingsContext): string {
  const { accessibility: access } = settings;
  const deviceWord = (on: boolean) => (on ? "on" : "off");
  const sizes = (Object.keys(TEXT_SIZES) as TextSize[]).map((id) => [id, TEXT_SIZES[id].label] as [string, string]);
  return `<section class="settings-group">
      ${segmentRow("highContrast", "High contrast", deviceChoices(), access.highContrast,
        `Solid panels, darker text, outlined HUD buttons, and a dark-and-light ring around every bug. Your device setting is ${deviceWord(view.device.highContrast)}.`)}
    </section>
    <section class="settings-group">
      ${segmentRow("textSize", "Text size", sizes, access.textSize, "Enlarges menu, Seed Shed, and wave-info text. Gun and helper buttons keep their size so the yard stays clear.")}
    </section>
    <section class="settings-group">
      ${segmentRow("reducedMotion", "Reduced motion", deviceChoices(), access.reducedMotion,
        `Turns off screen shake, softens the Bug Bomb flash, and stops the SWARM! banner from pulsing. Bugs still move. Your device setting is ${deviceWord(view.device.reducedMotion)}.`)}
    </section>`;
}

function gameplayHtml(settings: Settings, view: SettingsContext): string {
  const play = settings.gameplay;
  const levels = (Object.keys(DIFFICULTIES) as Difficulty[]).map((id) => [id, DIFFICULTIES[id].label] as [string, string]);
  const speeds = GAME_SPEEDS.map((speed) => [String(speed.value), `${speed.label} ${speed.value}×`] as [string, string]);
  const speed = GAME_SPEEDS.find((entry) => entry.value === play.gameSpeed) ?? GAME_SPEEDS[1];
  const lock = view.midWave ? `<p class="settings-note settings-lock">Difficulty can change between waves. Finish or leave this wave first.</p>` : "";
  return `<section class="settings-group">
      ${segmentRow("difficulty", "Difficulty", levels, play.difficulty, DIFFICULTIES[play.difficulty].detail, view.midWave)}
      ${lock}
    </section>
    <section class="settings-group">
      ${segmentRow("gameSpeed", "Game speed", speeds, String(play.gameSpeed), speed.detail)}
    </section>
    <section class="settings-group">
      ${toggleRow("hints", "Hints", "Suggests a next upgrade on the result screen and in Seed Shed, and explains Ironbacks after they break through.", play.hints)}
    </section>`;
}

function deviceChoices(): [DeviceChoice, string][] {
  return [
    ["system", "Match device"],
    ["on", "On"],
    ["off", "Off"],
  ];
}

function toggleRow(key: string, label: string, detail: string, on: boolean): string {
  return `<div class="settings-row">
    <div><strong id="set-${key}-label">${label}</strong><small id="set-${key}-detail">${detail}</small></div>
    <button type="button" role="switch" class="settings-switch" aria-checked="${on}" aria-labelledby="set-${key}-label" aria-describedby="set-${key}-detail" data-set-toggle="${key}"><span>${on ? "On" : "Off"}</span></button>
  </div>`;
}

function sliderRow(key: string, label: string, value: number, disabled: boolean): string {
  const pct = Math.round(value * 100);
  return `<div class="settings-row settings-slider ${disabled ? "is-off" : ""}">
    <label for="set-${key}">Volume</label>
    <input id="set-${key}" type="range" aria-label="${label}" min="0" max="100" step="5" value="${pct}" data-set-range="${key}" ${disabled ? "disabled" : ""} aria-valuetext="${pct}%">
    <output for="set-${key}" data-set-output="${key}">${pct}%</output>
  </div>`;
}

function segmentRow(key: string, label: string, options: [string, string][], current: string, detail: string, disabled = false): string {
  const buttons = options
    .map(
      ([value, text]) =>
        `<button type="button" role="radio" aria-checked="${value === current}" class="${value === current ? "" : "secondary"}" data-set-choice="${key}" data-value="${value}" ${disabled ? "disabled" : ""}>${text}</button>`,
    )
    .join("");
  return `<div class="settings-choice">
    <h2 class="settings-label" id="set-${key}-label">${label}</h2>
    <div class="settings-segments" role="radiogroup" aria-labelledby="set-${key}-label" aria-describedby="set-${key}-detail">${buttons}</div>
    <p class="settings-note" id="set-${key}-detail">${detail}</p>
  </div>`;
}

export function bindSettings(root: HTMLElement, handlers: SettingsHandlers): void {
  root.querySelector("[data-set-close]")?.addEventListener("click", () => handlers.close());
  root.querySelectorAll<HTMLElement>("[data-set-tab]").forEach((button) => {
    button.addEventListener("click", () => handlers.tab(button.dataset.setTab as SettingsTab));
  });
  const name = root.querySelector<HTMLInputElement>("#settings-name");
  name?.addEventListener("input", () => handlers.change((s) => (s.profile.name = cleanName(name.value)), false));
  name?.addEventListener("change", () => {
    name.value = cleanName(name.value);
  });
  name?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") name.blur();
  });
  root.querySelectorAll<HTMLElement>("[data-set-avatar]").forEach((button) => {
    button.addEventListener("click", () => handlers.change((s) => (s.profile.avatar = button.dataset.setAvatar as Settings["profile"]["avatar"]), true));
  });
  root.querySelectorAll<HTMLElement>("[data-set-toggle]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.setToggle!;
      handlers.change((s) => {
        if (key === "sfx" || key === "music" || key === "vibration") s.audio[key] = !s.audio[key];
        if (key === "hints") s.gameplay.hints = !s.gameplay.hints;
      }, true);
      if (key === "vibration") handlers.preview("haptic");
      if (key === "sfx") handlers.preview("sfx");
    });
  });
  root.querySelectorAll<HTMLInputElement>("[data-set-range]").forEach((input) => {
    const key = input.dataset.setRange as "sfxVolume" | "musicVolume";
    const output = root.querySelector<HTMLOutputElement>(`[data-set-output="${key}"]`);
    input.addEventListener("input", () => {
      const pct = Number(input.value);
      if (output) output.textContent = `${pct}%`;
      input.setAttribute("aria-valuetext", `${pct}%`);
      handlers.change((s) => (s.audio[key] = pct / 100), false);
    });
    if (key === "sfxVolume") input.addEventListener("change", () => handlers.preview("sfx"));
  });
  root.querySelectorAll<HTMLButtonElement>("[data-set-choice]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.setChoice!;
      const value = button.dataset.value!;
      handlers.change((s) => {
        if (key === "highContrast" || key === "reducedMotion") s.accessibility[key] = value as DeviceChoice;
        if (key === "textSize") s.accessibility.textSize = value as TextSize;
        if (key === "difficulty") s.gameplay.difficulty = value as Difficulty;
        if (key === "gameSpeed") s.gameplay.gameSpeed = Number(value);
      }, true);
    });
  });
}

function escapeAttr(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
