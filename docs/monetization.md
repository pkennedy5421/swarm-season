# Purchases and ads (Android and iOS)

The native apps sell Credit packs, a Remove ads unlock and the **Swarm Seasons Pro** tier through
[RevenueCat](https://www.revenuecat.com) (`@revenuecat/purchases-capacitor` 15.5.2, with
`@revenuecat/purchases-capacitor-ui` 15.5.2 for the Paywall and Customer Center; the UI package pins the
same core version, and both need `@capacitor/core` 8 or newer), and show Google AdMob ads
(`@capacitor-community/admob`). The web build has none of this: the Store tab is hidden, no plugin code
runs, and the game plays exactly as before.

Development builds use RevenueCat's **Test Store** (`revenueCat.useTestStore` with the `test_…` key in the
config), which simulates purchases without Apple or Google accounts. The App Store and Play keys are still
placeholders, and ads use Google's public test IDs, which only ever serve test ads.

## What the player sees

Seed Shed gets a **Store** tab (native only):

| Item | Type | Product ID | US price | Gives (Season 1) | Bonus |
| --- | --- | --- | --- | --- | --- |
| Pocket of Credits | Consumable | `swarm_credits_pocket` | $0.99 | 1,200 Credits × season | — |
| Pouch of Credits | Consumable | `swarm_credits_pouch` | $4.99 | 6,600 Credits × season | +9% |
| Crate of Credits | Consumable | `swarm_credits_crate` | $9.99 | 14,500 Credits × season | +20% |
| Barrel of Credits | Consumable | `swarm_credits_barrel` | $19.99 | 31,500 Credits × season | +30% |
| Barn of Credits | Consumable | `swarm_credits_barn` | $49.99 | 85,000 Credits × season | +40% |
| Silo of Credits | Consumable | `swarm_credits_silo` | $99.99 | 180,000 Credits × season | +49% |
| Starter Bundle | Non-consumable | `swarm_starter_bundle` | $2.99 | 5,000 Credits, 3 Bug Bombs, 3 Patch Kits, Dot's garden gnome | about 3× |
| Remove ads | Non-consumable, entitlement `no_ads` | `swarm_remove_ads` | $2.99 | No interstitials | — |
| Pro Monthly | Auto-renewing subscription (1 month), entitlement `swarm_season_pro` | `monthly` | $9.99 | No interstitials + daily Credit bonus | — |
| Pro Yearly | Auto-renewing subscription (1 year), entitlement `swarm_season_pro` | `yearly` | $79.99 | Same as monthly | 33% less than 12 months |
| Pro Lifetime | Non-consumable, entitlement `swarm_season_pro` | `lifetime` | $99.99 | Same, for good | — |
| Watch an ad | Rewarded ad | — | — | 300 × season, or 10% of the wave's clear bonus if more (rounded to 50); 5 per day (UTC) | — |
| Restore purchases | Button | — | — | Brings back Pro, Remove ads and the gnome | — |
| Privacy choices | Button, only where Google's consent rules apply (never under 13) | — | — | Reopens the consent form | — |
| Your age | Button | — | — | Asks the age question again | — |
| Terms of Use · Privacy Policy | Links at the end of the Store tab | — | — | Open swarmseasons.com | — |

Bonus is against the base rate of 1,200 Credits for $0.99. Prices shown in the game come from the store
(localized); the US prices above must be set in both stores (the game warns in the console when a store's
US price differs).

- **Seasons:** each pack grants its Season 1 amount × the season multiplier: Spring ×1, Summer ×2.5,
  Autumn ×5, Winter ×8.5 (`seasonMultipliers` in the config). Seasons arrive in a later PR, so today every
  player is in Spring (×1). The card always shows the exact number the purchase grants, and the Store says
  "Credit packs scale with your season". A pending purchase grants the amount its card showed when it was
  bought (`store.quotes`), even if the season changes before it clears. Use "Credits scale with your current
  season" in each pack's store description.
- **Confirm step:** packs at $19.99 and up (`confirmFromUsd`) need a second tap ("Confirm $19.99") before the
  store sheet opens; any other action cancels it.
- **Starter Bundle:** shows from campaign wave 4 (after wave 3 is cleared) and leaves when the player
  reaches wave 15 or 72 hours after it first showed, whichever comes first. One per store account: it is
  non-consumable, so the store refuses a second purchase. Its Credits and helpers come only with a purchase
  made on this install; Restore on a new install brings back the gnome and hides the offer. The gnome is
  recorded in the save (`store.cosmetics`); showing it in the yard needs art and comes in a later PR.
- **Swarm Seasons Pro** (entitlement `swarm_season_pro`): the Store's first cards. While Pro is inactive
  the Store lists one row per package in the default offering (Monthly, Yearly, Lifetime), bought with
  `purchasePackage`, under an auto-renewal notice with Terms and Privacy links. Above them:
  - **No published paywall** (the project today): a Swarm Seasons Pro header card that explains Pro, with
    no button; the plan rows are the way to buy. Without a published paywall the native SDK would show
    RevenueCat's generic fallback paywall, so the game doesn't open it.
  - **Published paywall**, signalled by the offering metadata `{"paywall_published": true}` (the SDK
    can't tell whether a paywall is published): the card gets **See Pro**, which opens the RevenueCat
    Paywall with `presentPaywallIfNeeded` (so it never shows to someone who already has Pro). If it fails
    to open, the note points to the plan rows. Turning the flag on or off needs no app update.

  While Pro is active the card shows the plan, the renewal or end date, and today's bonus, and **Manage**
  opens RevenueCat's Customer Center (manage or cancel the subscription, restore, get help). Where
  Customer Center can't open (it needs a RevenueCat Pro or Enterprise plan), Manage opens the store's own
  subscription page (`CustomerInfo.managementURL`); for Lifetime, which has none, the note says to use
  Restore purchases or the store account. Pro removes ads exactly like Remove ads (the Remove ads card
  reads "With Pro"), and adds a daily Credit bonus.
- **Pro daily bonus:** 500 Credits × the season multiplier (Spring 500, Summer 1,250, Autumn 2,500,
  Winter 4,250), once per UTC day while Pro is active. The day is RevenueCat's `CustomerInfo.requestDate`
  (server clock), recorded in the save (`store.proBonusDay`), so replays, reloads, Restore, Start over and a
  device clock moved ahead never pay a day twice. Missed days aren't paid later. It arrives at launch, on
  purchase, and when the Store tab opens, the app resumes or a wave ends on a new day (a CustomerInfo
  refresh at most once a minute), with a toast wherever the player is. Why 500: a 30-day month of claims
  is 15,000 Credits, about what the $9.99 Crate (14,500) gives for the same price as Pro Monthly, so Pro is
  "a Crate a month plus no ads" without undercutting the packs, and stays under the Barrel ($19.99,
  31,500), which the catalog check enforces. A year of claims is 182,500, about the $99.99 Silo, for the
  $79.99 Yearly plan. Against play income (about 2,700 Credits a wave in
  waves 1-10 and 10,000 by wave 50) it is a small daily boost for a player who opens the game, and like
  every Credit source it can't skip wave, trophy or blueprint unlocks.
- **Unlocks never depend on Credits:** a pack speeds up gear but can't open a yard, gun or house tier
  early, so even the $99.99 pack can't skip content.

- **Interstitials** play only after a level ends, when the player presses a button that starts the next
  wave (Next wave, Retry, Retry wave / Next wave in the Shed) or switches into another playable mode
  (a season, a Rematch, The Long Night, or the weekly boss): never during a wave, never on the resume
  screen, never while the age question or the consent form is still up, and not before "Repair first" or
  "Done". Finished levels are counted in the mode being played. Watching a replay of the wave just finished does not count as finishing a level and does not trigger or advance an interstitial. After every 5th finished level in that
  mode, at most one interstitial, and at most one every 4 minutes. A count that is waiting on the cooldown
  stays with that mode: starting or continuing another mode does not show it or clear it. While one loads or shows, every button
  is off and taps are ignored; the wave starts once it closes (or after 10 s without a fill, or 135 s at
  most). Players 13 and older get ads capped at the Parental Guidance rating. Under 13, the same cadence
  uses child-directed, non-personalized, G-rated ads.
- **Remove ads** and **Pro** stop every interstitial. Rewarded ads stay available because the player chooses
  each one; an ad-free player isn't asked for ad consent until they tap Watch an ad. If Pro lapses, the
  every-5 cadence comes back unless Remove ads is owned.
- **Android Back** on the Store tab returns to Offense. While a purchase sheet or an ad is open, the game
  ignores Back (the native sheet or ad handles it) and waits for the result.
- **Saves:** the purchase ledger is part of the save, so it is also kept in the app's native save mirror.
- **Age:** on first launch the apps ask for birth month and year (`src/age.ts`), with both fields empty and
  nothing saying which answer changes what. Only the result (`under13` or `13plus`) is stored, in
  `localStorage` key `swarm-season-age` and the native preferences mirror, outside the game save. Nothing
  asks for consent or requests an ad until it is answered. **Your age** in the Store tab asks again.
  `npx tsx scripts/sim-age.mjs` checks the boundary and the ad gating.
- **Under 13:** AdMob starts with `tagForChildDirectedTreatment` and `tagForUnderAgeOfConsent`, a **G**
  maximum content rating, and `npa` on every request; there is no UMP form, no ATT prompt, and no Privacy
  choices button. Changing the answer re-initializes AdMob with the new settings before the next ad.
- **Consent (13 and older):** on launch (unless Remove ads is owned) the game shows Google's UMP consent form where
  required (EEA, UK, Switzerland, and US states once the US states message below is published), then, only if
  ads may be requested, Apple's App Tracking Transparency prompt on iOS and the AdMob SDK.
- **Offline launch:** the Store tab says "The store isn't available right now" (details go to the
  console, never to players) and tries again when the tab is opened or the app comes back to the
  foreground.

## How purchases are granted

- Credits are added only from RevenueCat's purchase history (`CustomerInfo.nonSubscriptionTransactions`),
  keyed by **RevenueCat's** transaction ID, and every granted ID is stored in the save (`store.grantedTx`,
  save version 15). The purchase call's own transaction carries the store's ID (Google order ID or
  StoreKit ID) for the same purchase, so it is never used for granting. Retries, the update listener,
  launches and Restore all replay the same history, and an ID already in the list adds nothing.
- If the app closes after paying but before adding Credits, or a purchase was **pending** (Ask to Buy,
  slow card), the Credits arrive at the next launch or as soon as RevenueCat reports the cleared
  transaction.
- Credit packs bought on another install aren't granted again: only transactions newer than this
  install's start are reconciled. That start is RevenueCat's `firstSeen` for the install's anonymous
  user (server clock, so a phone clock set ahead or behind doesn't matter), with an hour of slack; until
  RevenueCat has answered once, the ledger's creation time stands in. Apple and Google treat consumables as
  used once delivered, so Restore brings back Remove ads only.
- Each unresolved Credit pack purchase keeps its own quote. Cancelling a checkout removes only that checkout's quote.
- Checkout requires a successful save before the store opens. If saving fails after payment, the game retries and shows a warning until the purchase is saved. Restore purchases remains available.
- Start over and starting a wave are disabled while a checkout, restore or rewarded ad is in progress.
- **Start over** keeps the ledger and Remove ads; Credits from packs go with the old yard, and the confirm
  dialog says so. "Start a new save" after an unreadable save carries the ledger over from its backup.
- Ads are off while either `no_ads` or `swarm_season_pro` is active (`store.adsRemoved`), cached in the save
  so an offline launch stays ad-free. `store.removeAdsOwned` and `store.pro` record each one (save version
  26 split them; older saves' `adsRemoved` becomes `removeAdsOwned`). When a Pro subscription lapses, ads
  come back unless Remove ads is owned.
- Pro is applied from every CustomerInfo the game sees: launch, the update listener (purchases made in
  the Paywall, renewals, Customer Center changes, pending purchases that clear), purchases and Restore.
  Lifetime is a non-subscription transaction, but it grants only the entitlement, never Credits.
- Purchase errors: a cancelled purchase says "Purchase cancelled." and changes nothing; pending ones
  (Ask to Buy, slow card) say Pro or the Credits arrive when it clears; network, not-allowed and
  unavailable errors get their own message; anything else gets a neutral message (details go to the
  console). "Already purchased" runs Restore.

## Configuration

All IDs and keys are in `src/monetization/config.ts`: RevenueCat SDK keys, product IDs and Credit amounts,
the `no_ads` and `swarm_season_pro` entitlements, the Pro plans and daily bonus, AdMob app and ad unit
IDs, the reward and interstitial limits, and the Terms of Use and Privacy Policy links (`legal`) shown
under the Pro plans with the auto-renewal notice the stores require: https://swarmseasons.com/terms and
https://swarmseasons.com/privacy. Use the same two URLs in App Store Connect (app description or the
custom EULA field) and in both store listings' privacy policy field.

RevenueCat is configured once per app run, the first time the store is used (`Purchases.isConfigured`
guards against a second `configure`), with debug logging while the Test Store is on.

**RevenueCat keys.** `revenueCat.useTestStore: true` (the default on this branch) makes both platforms use
`revenueCat.testStoreApiKey` (`test_LJNhKAJDXgGhCtHMUWxbcwposUO`). It is a public SDK key, but the Test
Store only simulates purchases, so it is for development and test builds only. For a store build, set
`useTestStore` to `false` and fill in `iosApiKey` (`appl_…`) and `androidApiKey` (`goog_…`).

The AdMob **app** IDs must also be in the native projects (`android/app/src/main/res/values/strings.xml`
and `ios/App/App/Info.plist`). `npm run monetization:apply` copies them there from the config file;
`cap:sync`, `android:build`, `android:bundle` and `ios:sync` run it first. `npx tsx scripts/sim-monetization.mjs`
fails if they drift.

`admob.testing` must stay `true` until real ad unit IDs are in place, and should only be set to `false`
for a release build. `npm run monetization:release-check` (run by `android:bundle` and `ios:release-sync`;
Android `bundleRelease` / `assembleRelease` and an Xcode Release build also run the packaged check against
`dist/` and the Capacitor-synced Android or iOS web assets) fails
while any RevenueCat key is blank, malformed, a placeholder, or the wrong platform prefix, any AdMob ID is
empty, malformed, Google's test ID, or copied onto both platforms, `admob.testing` is on, or the Terms or
Privacy URL is not https. For a test-track build with test ads, set `ALLOW_TEST_MONETIZATION=1`. It **always**
fails while `useTestStore` is on or either platform key starts with `test_`, even with
`ALLOW_TEST_MONETIZATION=1`. Test Store stays available in debug builds only.
The scripts need Node 22.18 or newer (`engines` in `package.json`). Clicking your own live ads can get the AdMob account suspended; add your phones to
`admob.testDevices` (the ID is printed in the device log on the first ad request).

Try the Store tab in a browser with `npm run dev` and `http://127.0.0.1:4173/?store-demo`: a fake store and
fake ads stand in for the plugins (dev server only; production builds don't include it). In the demo, See
Pro and Manage open browser confirm dialogs in place of the native Paywall and Customer Center, and the
fake customer lasts for the browser tab, so a reload keeps demo purchases. Like the real project today,
the demo offering has no published paywall, so Pro is bought from the plan rows; add `?store-demo=paywall`
to act as if one were published (See Pro appears).

## Testing

- `npx tsx scripts/sim-monetization.mjs` checks granting, idempotency, pending and failed purchases,
  restore, Start over, save migration, rewarded caps, consent, interstitial timing, and the web no-op path
  with both plugins replaced by fakes. It also checks the ladder (six standard price points, rising bonuses,
  the plan's amounts), season scaling (card amount = grant), quoted amounts for pending purchases, the
  $19.99+ confirm step, the Starter Bundle window and grants, rewarded scaling, and store price mismatches.
  For Pro it checks the plans and bonus size, purchase by package, the bonus once per server day (replays,
  reloads, a device clock ahead, missed days, season scaling), lapse and Remove ads together, lifetime,
  cancel/pending/network/already-owned, the Paywall outcomes and the no-published-paywall case, Customer
  Center and its failure, a missing offering, the v26
  save migration, Undo, and the release check refusing the Test Store key.
- `npm run monetization:apply` (and so every sync and build script) refuses an invalid product list: a
  price that isn't a standard .99 point, a ladder out of order, bonuses that don't rise, duplicate IDs.
- On devices, use StoreKit sandbox testers (App Store Connect > Users and Access > Sandbox) and Play
  license testers (Play Console > Settings > License testing). Purchases by testers aren't charged.
  See "7. Testing Pro" below.

## What Peter must set up

Nothing below costs money beyond the store developer accounts in `docs/mobile-release.md`. Store and
RevenueCat products must use exactly the IDs in the table above (or change them in the config file).

### 1. App Store Connect (iOS)

1. **Business > Agreements:** accept the **Paid Apps Agreement**. Until it's active, in-app purchases
   don't work, even in sandbox.
2. **Business > Banking:** add a bank account; **Tax forms:** complete the US tax form (W-9 for a US
   person) and any others asked for.
3. In Xcode, target App > Signing & Capabilities > **+ Capability > In-App Purchase**.
4. Create the app record (bundle ID `com.pkennedy.swarmseason`), then **Monetization > In-App Purchases**:
   - six **Consumable** items `swarm_credits_pocket` ($0.99), `swarm_credits_pouch` ($4.99),
     `swarm_credits_crate` ($9.99), `swarm_credits_barrel` ($19.99), `swarm_credits_barn` ($49.99),
     `swarm_credits_silo` ($99.99), each described with "Credits scale with your current season";
   - three **Non-Consumable** items `swarm_starter_bundle` ($2.99), `swarm_remove_ads` ($2.99) and
     `lifetime` ($99.99, display name "Swarm Seasons Pro Lifetime");
   - pick each price from Apple's price-point list with the US as the base storefront;
   - for each: price, display name and description from [store-listing.md](store-listing.md#in-app-purchase-listing-copy),
     and a review screenshot of the Store tab. The first in-app purchases must be submitted together
     with an app version.
5. **Monetization > Subscriptions:** create a subscription group **Swarm Seasons Pro**, then two
   auto-renewable subscriptions in it:
   - `monthly`: duration 1 month, $9.99, display name "Swarm Seasons Pro Monthly";
   - `yearly`: duration 1 year, $79.99, display name "Swarm Seasons Pro Yearly".
   Put Yearly at a higher level than Monthly in the group (level 1 is the highest) so switching between
   them is an upgrade or downgrade, not a second subscription. For each add the localized description
   from [store-listing.md](store-listing.md#in-app-purchase-listing-copy), a review screenshot of the
   Store tab, and the group's localized display name **Swarm Seasons Pro**. Add the App Store's required
   **Terms of Use (EULA)** and **Privacy Policy** links to the app description or metadata; the
   App Store description in [store-listing.md](store-listing.md) already includes those URLs, and the
   RevenueCat Paywall shows them too. Free trials or intro offers are
   optional; the paywall template shows them automatically if you add them.
   Product IDs can never be reused in the app once created, even after deletion.
6. **Users and Access > Integrations > In-App Purchase:** generate an **In-App Purchase key** (.p8) for
   RevenueCat, and note the Issuer ID and Key ID. Also create an **App Store Connect API key** (App
   Manager role) so RevenueCat can import the products.
7. **Users and Access > Sandbox:** add sandbox tester accounts. Sandbox subscriptions renew fast (a month
   lasts 5 minutes by default) and stop after a few renewals.
8. **App > App Information > App Store Server Notifications:** paste RevenueCat's URL (RevenueCat > the App
   Store app > Apple Server to Server notification settings) for Production and Sandbox, Version 2, so
   renewals, cancellations and refunds reach RevenueCat promptly.

### 2. Google Play Console (Android)

1. **Settings > Payments profile:** create or link a payments profile (merchant account) with bank and tax
   details. Without it, the app can't sell in-app products.
2. Upload a build that includes the billing library (any build from this branch) to a testing track; Play
   enables in-app products only after that.
3. **Monetize with Play > Products > One-time products:** create the nine one-time products from the table
   above (six packs, `swarm_starter_bundle`, `swarm_remove_ads` and `lifetime`) with the same IDs and US base
   prices (let Play convert other countries), using a backwards-compatible purchase option, and
   **activate** them. Use the titles and descriptions in
   [store-listing.md](store-listing.md#in-app-purchase-listing-copy). Play doesn't mark consumable vs
   non-consumable; that is set in RevenueCat (step 3.3), and it matters.
4. **Monetize with Play > Products > Subscriptions:** create subscription `monthly` with one
   auto-renewing base plan `monthly-autorenew` (billing period 1 month, $9.99), and subscription `yearly`
   with base plan `yearly-autorenew` (1 year, $79.99). Use the names and descriptions in
   [store-listing.md](store-listing.md#in-app-purchase-listing-copy). Mark each base plan backwards
   compatible and **activate** it. RevenueCat shows them as `monthly:monthly-autorenew` and
   `yearly:yearly-autorenew`; the game matches either form. Set a grace period if you want one (Play's
   default is fine).
5. **Settings > License testing:** add tester Google accounts. Test subscriptions renew every few minutes
   and lapse after a few renewals.
6. Give RevenueCat access: in Google Cloud, enable the **Google Play Android Developer API**, create a
   **service account** with a JSON key, then in Play Console **Users and permissions** invite it with
   the permissions in [RevenueCat's current guide](https://www.revenuecat.com/docs/service-credentials/creating-play-service-credentials)
   (view app information and download bulk reports, view financial data, manage orders and subscriptions,
   manage store presence). Google can take up to 36 hours to accept the credentials.
7. **Monetize with Play > Monetization setup > Real-time developer notifications:** set the Pub/Sub topic
   RevenueCat shows in the Play Store app's settings, so renewals and cancellations arrive promptly.

### 3. RevenueCat

1. Create a free account and a project "Swarm Seasons".
2. Add an **App Store app** (bundle ID, the In-App Purchase key .p8 with Issuer and Key IDs, and the App
   Store Connect API key) and a **Play Store app** (package `com.pkennedy.swarmseason`, the service account
   JSON).
3. **Product catalog > Products:** import all eleven products on both apps (the subscriptions arrive as
   `monthly`/`yearly` on iOS and `monthly:monthly-autorenew`/`yearly:yearly-autorenew` on Android), then set
   each one-time product's type **before the first test purchase**: the six Credit packs **Consumable**;
   `swarm_starter_bundle`, `swarm_remove_ads` and `lifetime` **Non-consumable**. RevenueCat consumes any
   Play one-time product not marked Non-consumable, and Play Billing can't find consumed purchases, so with
   anonymous users a reinstall could never restore Remove ads or Pro Lifetime.
4. **Entitlements:**
   - `no_ads`: attach `swarm_remove_ads` from both stores;
   - `swarm_season_pro` (display name "Swarm Seasons Pro"): attach `monthly`, `yearly` and `lifetime` from
     both stores (the Test Store's are already attached, step 6).
   The Starter Bundle and Credit packs get no entitlement.
5. **Offerings:** the offering `default` ("The standard set of packages") exists and is the current
   offering, which is what the game reads. Its three packages hold the Test Store products today; add the
   App Store and Play product to each:
   - **Monthly** (`$rc_monthly`): `monthly` (App Store), `monthly:monthly-autorenew` (Play);
   - **Annual** (`$rc_annual`): `yearly` / `yearly:yearly-autorenew`;
   - **Lifetime** (`$rc_lifetime`): `lifetime` on both.
   Credit packs, the Starter Bundle and Remove ads stay out of the offering; the game buys those by
   product ID. The Store shows one row per package, monthly first, with the store's localized price.
6. **Test Store** (already set up; its API key is the `test_…` key in the config): `monthly` (1-month
   subscription, $9.99, package `$rc_monthly`), `yearly` (1-year subscription, $79.99, `$rc_annual`) and
   `lifetime` (non-consumable, $99.99, `$rc_lifetime`), all attached to `swarm_season_pro`, with no trials
   or intro prices. The config's Pro prices match these. Test Store prices, durations and identifiers can't
   be edited after creation; to change one, create a new product and swap it into the package (and update
   `pro.plans` in the config). The Credit packs, Starter Bundle and Remove ads aren't in the Test Store, so
   in a Test Store build their cards say "Unavailable"; to try them there, add them with the same IDs and
   prices (consumable for packs, non-consumable for the other two) and attach `swarm_remove_ads` to
   `no_ads`.
7. **Paywall** (not published yet; the game sells Pro through its plan rows until step 7.6):
   1. Open the project's **Paywalls** page (**Flows and Paywalls** if Targeting by Checkpoint is on).
      Check for an unpublished draft first, for example one left by RevenueCat's agent setup; open it if
      there is one. Otherwise click **Create paywall** and pick a template with three packages (a plan
      picker), **Generate with AI**, or **Create from scratch**.
   2. Attach the `default` offering in the editor's settings.
   3. Design it to match the game: the dark green `#24301c` background and gold `#d9a63a` buttons from
      the app icon; the title "Swarm Seasons Pro"; feature lines "No ads between waves", "+500 Credits
      every day you play (more in later seasons)" and "Support a small indie game"; preselect **Annual**
      and show its saving against Monthly (the `{{ relative_discount }}` variable). Check device, light
      and dark previews.
   4. For app review ([RevenueCat's guidance](https://www.revenuecat.com/docs/tools/paywalls/creating-paywalls/app-review)):
      show each plan's full billed amount and period, keep a **Restore purchases** button and the close
      button (the game passes `displayCloseButton: true`), and add Terms and Privacy Policy links.
   5. **Save to draft**, then **Preview in app** and scan the QR code with the RevenueCat Mobile app.
   6. Click **Publish Paywall**. Then, in Offerings > `default` > **Metadata**, set
      `{"paywall_published": true}`. The next time the Store loads, the Pro card shows **See Pro**. Remove
      the key (or set it to `false`) to go back to the plan rows alone, for example while reworking the
      paywall. Publish before setting the flag: without a published paywall the SDK shows RevenueCat's
      generic fallback paywall instead.
8. **Customer Center** (stock defaults today: Restore past purchases, Change plans, Manage subscription
   with the default feedback survey, Request a refund; black and white; no support email). It requires a
   RevenueCat **Pro or Enterprise** plan; until then, Manage opens the App Store or Google Play
   subscription page instead.
   1. Open **Project Settings > Monetization Tools > Customer Center**.
   2. In **Configuration**, review the screens for customers with and without an active subscription
      (add, remove or reorder options; edit titles and surveys). The defaults are fine to start.
   3. In **Lifecycle > Support**, **Customer Center** tab, set the **support email** (without it, Contact
      support doesn't appear) and its visibility (default: customers without an active subscription).
   4. Optionally set colors to match the game and, in **Localization**, custom wording.
   5. Later, for retention discounts, create promotional offers in App Store Connect and Play Console and
      map them in **Lifecycle > Retention**, **Customer Center** tab.
   6. Save, then **Preview** and scan the QR code with RevenueCat Mobile.
9. **Integrations:** confirm App Store Server Notifications (step 1.8) and Play real-time notifications
   (step 2.7) show as connected.
10. **API keys:** copy the public SDK keys (`appl_…` and `goog_…`) into `revenueCat.iosApiKey` and
    `revenueCat.androidApiKey` in `src/monetization/config.ts`, and set `revenueCat.useTestStore` to
    `false` for sandbox and store builds. These are public keys and are fine to commit; never commit the
    secret (`sk_…`) key.

### 4. AdMob

1. Create an AdMob account (sign in with Google) and add payment and tax info under **Payments**.
2. **Apps > Add app** twice: Android and iOS ("not published yet" is fine; link the store listings after
   release).
3. In each app create two ad units: **Rewarded** (reward 300, item "Credits"; the game grants its own
   season-scaled
   amount from the config) and **Interstitial**.
4. Put the two **app IDs** (`ca-app-pub-…~…`) and four **unit IDs** (`ca-app-pub-…/…`) in
   `src/monetization/config.ts`, run `npm run monetization:apply`, and set `admob.testing` to `false`
   only for release builds.
5. **Privacy & messaging:** create and publish a **European regulations (GDPR)** message, a **US state
   regulations** message (the Privacy Policy tells US players they can opt out through Privacy choices), and an
   **IDFA explainer** message for iOS. Without a published GDPR message the consent form can't show and ads in
   the EEA/UK won't serve.
6. Publish an **app-ads.txt** file (AdMob shows its contents) at the root of the developer website listed
   on both store listings.
7. In `ios/App/App/Info.plist`, extend `SKAdNetworkItems` with the full list from Google's
   [iOS quick start](https://developers.google.com/admob/ios/quick-start#update_your_infoplist) (only
   Google's own ID is there now).

### 5. Privacy policy, labels and forms

The policy is published at https://swarmseasons.com/privacy (source `site/privacy.html`), with the Terms at
https://swarmseasons.com/terms. The Store tab, the Pro plans' renewal notice (`legal` in the config; the release check requires an https privacy URL) and the age question link to both. Put the same URLs in both store listings. It must say:

- AdMob shows ads and may collect device identifiers (IDFA/advertising ID), IP address and approximate
  location, and ad interaction data, for advertising, analytics and fraud prevention; personalized ads
  only with consent (UMP, ATT). Link Google's [partner sites policy](https://policies.google.com/technologies/partner-sites).
- Purchases are processed by Apple or Google; RevenueCat receives an anonymous app user ID and purchase
  history to validate them. No account, name or email is collected by the game.
- Progress is saved on the device, and Android Auto Backup and iCloud or computer backups can include the save
  and the age answer (backups stay on; the policy discloses them).
- The age question, and the child-directed, non-personalized, G-rated ads for players under 13. The consent request still tags under-13 players; the ad SDK uses child-directed treatment without also setting the under-age-of-consent tag.

**App Store Connect > App Privacy** (follow Google's [AdMob privacy label guide](https://developers.google.com/admob/ios/privacy/data-disclosure)):
Identifiers > Device ID (Third-Party Advertising; tracking), Usage Data > Product Interaction and
Advertising Data (Third-Party Advertising, Analytics), Diagnostics (App Functionality), Location > Coarse
Location (Third-Party Advertising), Purchases > Purchase History (App Functionality). Answer "Yes" to
tracking, since the ATT prompt can enable it.

**Play Console > App content:**

- **Ads:** "Yes, my app contains ads."
- **Advertising ID:** yes, used for advertising (the AdMob SDK adds the `AD_ID` permission).
- **Data safety** (follow Google's [AdMob data disclosure](https://developers.google.com/admob/android/privacy/play-data-disclosure)):
  collected and shared: Device or other IDs, App interactions, Crash logs and Diagnostics, Approximate
  location; collected: Purchase history. Encrypted in transit: yes. Data deletion: none stored by you.
- **Target audience:** the apps now ask every player's age and serve child-directed ads under 13, but
  choosing under-13 age groups here still brings the Families policy (certified ad SDKs, its ad rules); decide
  that separately and answer to match.
- **Content rating:** answer yes to in-app purchases and ads.

App Store age rating: mark "In-App Purchases" and keep the rest as before.

### 7. Testing Pro

1. **Test Store (no Apple or Google account needed):** with `useTestStore: true` and step 3.6 done, run
   `npm run android:build` or `npm run ios:sync`, install on a device or emulator, open Seed Shed > Store.
   Today, with no published paywall, buy from the Pro Monthly, Yearly or Lifetime rows; once step 3.7 is
   done, See Pro shows the paywall. The Test Store's purchase dialog lets you complete or fail each
   purchase. Check: Pro turns on, ads stop, a toast and the Store note show +500 Credits, the Remove ads
   card says "With Pro"; kill and relaunch (no second bonus that day); Manage opens Customer Center (or the store's
   subscription page without a Pro or Enterprise RevenueCat plan);
   Restore purchases brings Pro back after clearing app data. To see the next day's bonus, wait for the
   next UTC day (the device clock doesn't count) and reopen the Store tab.
2. **Sandbox:** set `useTestStore: false` with real `appl_`/`goog_` keys. On iOS sign in with a sandbox
   tester (Settings > Developer > Sandbox Apple Account); on Android use a license tester who has opted
   in to the testing track. Buy Monthly, let it renew (5 minutes on iOS), cancel it in Customer Center and
   confirm Pro stays until the period ends, then lapses and ads return. Buy Lifetime on a second tester,
   uninstall, reinstall and Restore. Try Ask to Buy (iOS) or a slow test card (Android) for a pending
   purchase: the Store says Pro turns on when it clears.
3. Open the RevenueCat dashboard > Customers to see each test customer's entitlement and transactions.

### 8. Before release

- Buy each pack and Remove ads with sandbox/license testers, kill the app mid-purchase once, test Restore on
  a second device, and check an EEA VPN shows the consent form.
- On Android, buy Remove ads, uninstall, reinstall, and tap Restore purchases: ads must stay off.
- Replace the test IDs, set `revenueCat.useTestStore` and `admob.testing` to `false`, run
  `npm run monetization:release-check` (it refuses the Test Store key in any form), bump the app versions,
  and rebuild. The RevenueCat SDK deliberately crashes a release build that uses a Test Store key, so this
  check keeps that from reaching players.
