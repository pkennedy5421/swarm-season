import type { GameState } from "./game";
import { suggestPurchase } from "./suggestions";
import "./suggestions.css";

export function suggestionHtml(state: GameState): string {
  const suggestion = suggestPurchase(state);
  if (!suggestion) return "";
  const missing = Math.max(0, Math.ceil(suggestion.price - state.credits));
  const price = suggestion.price === 0 ? "Free" : `${suggestion.price} Credits`;
  const button = state.phase === "shed" ? "Show item" : "Show in Shed";
  return `<section class="suggestion" aria-label="Suggested purchase" data-suggestion="${suggestion.id}">
    <div class="suggestion-text">
      <div class="suggestion-title"><span class="suggestion-label">Suggested</span><strong>${suggestion.title}</strong></div>
      <p>${suggestion.reason}${missing > 0 ? `${/[.!?]$/.test(suggestion.reason) ? "" : "."} <span class="suggestion-missing">Need ${missing} more Credits.</span>` : ""}</p>
    </div>
    <span class="suggestion-price">${price}</span>
    <button class="secondary" data-act="suggest:${suggestion.id}" aria-label="Show ${suggestion.title} in Dot's Shed">${button}</button>
  </section>`;
}

/** Scrolls to the suggested card and marks it. Focus stays off the buy button so a key press can't buy it. */
export function revealSuggestion(root: HTMLElement, id: string): void {
  const button = Array.from(root.querySelectorAll<HTMLButtonElement>('.panel.shed .shop button[data-act^="buy:"]')).find(
    (el) => el.dataset.act === `buy:${id}`,
  );
  const card = button?.closest<HTMLElement>(".item");
  const shop = card?.closest<HTMLElement>(".shop");
  if (!card || !shop) return;
  card.classList.add("suggested-item");
  card.setAttribute("tabindex", "-1");
  card.focus({ preventScroll: true });
  const box = shop.getBoundingClientRect();
  const rect = card.getBoundingClientRect();
  shop.scrollTop += rect.top - box.top - Math.max(4, (shop.clientHeight - rect.height) / 2);
}
