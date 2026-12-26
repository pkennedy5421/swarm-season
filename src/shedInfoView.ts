import type { GameState } from "./game";
import { shedInfo, type ShedInfo } from "./shedInfo";

/** The card whose description is open; kept across re-renders so buying doesn't close it. */
let openId = "";
let escapeBound = false;

function detailHtml(info: ShedInfo): string {
  const stats = info.stats.map((line) => `<li>${line}</li>`).join("");
  const tips = info.tipBugs?.length ? `<p class="info-tip">Field Guide tip for: ${info.tipBugs.join(", ")}</p>` : "";
  return `<p class="info-what">${info.what}</p>
    <ul>${stats}</ul>
    ${info.good ? `<p class="info-good"><b>Good against:</b> ${info.good}</p>` : ""}
    ${info.weak ? `<p class="info-weak"><b>Watch out:</b> ${info.weak}</p>` : ""}
    ${tips}`;
}

/** Keeps the opened card's description inside the scrolling list without moving its title off the top. */
function reveal(card: HTMLElement): void {
  const shop = card.closest<HTMLElement>(".shop");
  if (!shop) return;
  const box = shop.getBoundingClientRect();
  const rect = card.getBoundingClientRect();
  const below = rect.bottom - box.bottom;
  if (below > 0) shop.scrollTop += Math.min(below + 4, rect.top - box.top);
}

function showOpen(card: HTMLElement, open: boolean): void {
  card.classList.toggle("open", open);
  card.querySelector(".info-btn")?.setAttribute("aria-expanded", String(open));
}

let resizeObserver: ResizeObserver | undefined;
let relayout: (() => void) | undefined;
let fontsBound = false;

const WIDE_SHED = "(min-width: 960px) and (min-height: 540px) and (min-aspect-ratio: 6/5)";

/** Desktop cards in a tab share the height of the tallest one; only an open description adds height. */
function equalize(shop: HTMLElement): void {
  const cards = Array.from(shop.querySelectorAll<HTMLElement>(":scope > .item"));
  if (!cards.length) return;
  // The single-column phone list keeps its compact minimum height and grows only for longer text.
  if (!window.matchMedia(WIDE_SHED).matches) {
    for (const card of cards) card.style.minHeight = "";
    return;
  }
  const scroll = shop.scrollTop;
  const open = cards.find((card) => card.classList.contains("open"));
  open?.classList.remove("open");
  for (const card of cards) {
    card.style.minHeight = "";
    card.style.alignSelf = "start";
  }
  let height = 0;
  for (const card of cards) height = Math.max(height, card.getBoundingClientRect().height);
  open?.classList.add("open");
  for (const card of cards) {
    card.style.alignSelf = "";
    card.style.minHeight = `${Math.ceil(height)}px`;
  }
  shop.scrollTop = scroll;
}

/** Cards sharing the open card's grid row keep their own height instead of stretching to the description's. */
function markRow(cards: HTMLElement[], card: HTMLElement | null): void {
  const top = card?.getBoundingClientRect().top;
  for (const other of cards) other.classList.toggle("beside-open", top != null && other !== card && Math.abs(other.getBoundingClientRect().top - top) < 2);
}

function setOpen(cards: HTMLElement[], card: HTMLElement | null): void {
  for (const other of cards) showOpen(other, other === card);
  markRow(cards, card);
  openId = card?.dataset.info ?? "";
  if (card) reveal(card);
}

/**
 * Gives every Shed card that sells something an (i) button and a description that opens inside the card,
 * under the buy button. Tapping the card's name and line does the same, so a phone doesn't need the small button.
 */
export function decorateShed(root: HTMLElement, state: GameState): void {
  if (!escapeBound) {
    escapeBound = true;
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeShedInfo(root);
    });
  }
  const cards: HTMLElement[] = [];
  root.querySelectorAll<HTMLElement>(".panel.shed .item").forEach((card) => {
    card.classList.toggle("no-refund", !card.querySelector(".item-buttons .refund"));
    const id = card.querySelector<HTMLButtonElement>('button[data-act^="buy:"]')?.dataset.act?.slice(4);
    const info = id ? shedInfo(state, id) : null;
    const text = card.firstElementChild as HTMLElement | null;
    const title = text?.querySelector("strong");
    if (!id || !info || !text || !title) return;
    const name = title.textContent ?? "";
    card.dataset.info = id;
    card.classList.add("has-info");
    text.classList.add("item-text");
    text.title = info.what;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "secondary info-btn";
    button.textContent = "i";
    button.setAttribute("aria-label", `What ${name} does`);
    button.setAttribute("aria-expanded", "false");
    text.after(button);

    const detail = document.createElement("div");
    detail.className = "item-info";
    detail.innerHTML = detailHtml(info);
    card.append(detail);

    const toggle = (event: Event): void => {
      event.stopPropagation();
      setOpen(cards, card.classList.contains("open") ? null : card);
    };
    text.addEventListener("click", toggle);
    button.addEventListener("click", toggle);
    cards.push(card);
  });

  resizeObserver?.disconnect();
  resizeObserver = undefined;
  relayout = undefined;
  const shop = root.querySelector<HTMLElement>(".panel.shed .shop");
  if (shop) {
    equalize(shop);
    let width = shop.clientWidth;
    let wide = window.matchMedia(WIDE_SHED).matches;
    relayout = () => {
      if (!shop.isConnected) return;
      width = shop.clientWidth;
      wide = window.matchMedia(WIDE_SHED).matches;
      equalize(shop);
      const opened = cards.find((card) => card.classList.contains("open")) ?? null;
      markRow(cards, opened);
    };
    const observer = new ResizeObserver(() => {
      if (!shop.isConnected) {
        observer.disconnect();
        return;
      }
      const nowWide = window.matchMedia(WIDE_SHED).matches;
      if (shop.clientWidth !== width || nowWide !== wide) relayout?.();
    });
    resizeObserver = observer;
    observer.observe(shop);
    if (!fontsBound) {
      fontsBound = true;
      document.fonts?.addEventListener("loadingdone", () => relayout?.());
      window.addEventListener("resize", () => relayout?.());
    }
  }

  const open = cards.find((card) => card.dataset.info === openId);
  if (open) {
    showOpen(open, true);
    markRow(cards, open);
  } else openId = "";
}

function closeShedInfo(root: HTMLElement): void {
  const open = root.querySelector<HTMLElement>(".panel.shed .item.open");
  if (open) showOpen(open, false);
  root.querySelectorAll(".panel.shed .beside-open").forEach((card) => card.classList.remove("beside-open"));
  openId = "";
}
