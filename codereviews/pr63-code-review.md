## 🔄 Request changes: [PR #63 — Swarm Season Pro](https://github.com/pkennedy5421/swarm-season/pull/63)

Reviewed local commit `98cc6fa` against `origin/main` and checked the additional commit at PR head `9054dc6`. The latter only updates the expected save version in `scripts/sim-sell.mjs`.

### Blocking

1. 🔴 **Interstitials stay disabled after Pro expires.** `src/monetization/controller.ts:178–181, 619–630` skips ad preparation when the app launches with Pro. After the listener confirmed a lapse, `adsRemoved` was false but consent was still null, so an otherwise eligible interstitial never became due. Prepare ads through the existing consent flow when the last ad-free entitlement ends. Test that permanent Remove ads owners still skip preparation.

2. 🔴 **Purchasable only hides subscription disclosures.** `src/main.ts:2228–2248, 2264–2267` keeps enabled plan buttons but hides the automatic-renewal notice, Terms of Use and Privacy Policy. Without a published paywall it also hides the explanation of Pro benefits. Keep those details alongside any visible subscription offers. Check both filter states with and without a published paywall.

### Important

3. 🟡 **Claiming today's bonus suppresses same-day entitlement refreshes.** `src/monetization/controller.ts:540–548` gates the entire refresh on `proBonusDue()`. After a simulated subscription expired later that day, reopening the Store made zero refresh calls and Pro remained active until a separate update arrived. Refresh entitlement status independently of bonus eligibility, retaining throttling and server-date deduplication.

4. 🟡 **A temporary offering failure hides Pro until restart.** `src/monetization/controller.ts:210–253` clears the plans on failure but marks the Store ready. With a backend configured to succeed on the second attempt, reopening the Store left zero offers and only one request. Retry failed offerings on Store reopen or resume while keeping Credit packs available.

5. 🟡 **Renewal changes can leave the saved and displayed status stale.** `src/monetization/ledger.ts:232–246` reports only changes to the active flag. A listener update that changed `willRenew` to false updated memory but triggered no save or redraw. Include product, expiration and renewal changes in the change detection used by `src/monetization/controller.ts:690–696, 729–731`. Test a cancellation while Pro remains active and confirm the end date survives reload.

### Verification

- The no-emit TypeScript check passed using the pinned RevenueCat dependencies in an isolated cache.
- `sim-monetization`, `sim-save` and `sim-integration` passed on Node 22, including daily bonus deduplication, v25 migration and preservation of permanent Remove ads ownership.
- Targeted controller checks reproduced findings 1, 3, 4 and 5. Finding 2 was identified by tracing the Store rendering conditions.
- Native Android and iOS builds were not verified. GitHub reported no CI checks at review time.

### Response

All five findings hold up and are fixed. Each one has a test in `scripts/sim-monetization.mjs`, and each test fails with its fix reverted. None is declined.

1. **Fixed: interstitials after Pro lapses.** The controller remembers whether ads were off at the last save. When the last ad-free entitlement ends (for example, a lapse reported by the listener after a launch with Pro), it runs the existing consent flow (`prepareAds`), so interstitials become due again. A player who owns Remove ads still never sees the consent prompts at launch or after Pro lapses.
2. **Fixed: Purchasable only.** Whenever a Pro plan button is visible, the Store also shows the Pro pitch (the header card when no paywall is published, or the See Pro card when one is) and the auto-renewal notice with Terms of Use and Privacy Policy links, whether the filter is on or off. Checked in the browser at 1280×800 and 390×844, with and without a published paywall.
3. **Fixed: same-day refreshes.** `refreshPro` now runs whenever Pro is active, still at most once a minute, instead of only when a day's bonus is due. A lapse later the same day is found the next time the Store opens. The bonus is still deduplicated by RevenueCat's server date, so these extra refreshes never pay twice.
4. **Fixed: failed offering.** A failed offering load is remembered and retried when the Store opens again or the app resumes. Credit packs stay available meanwhile, and a loaded offering isn't fetched again.
5. **Fixed: renewal changes.** `reconcile` now reports `proUpdated` when Pro's on/off state, product, expiry or renewal changes. The controller saves and redraws on it. Tested: a cancellation through the listener while Pro stays active saves, and the end date and renewal flag survive a reload.
