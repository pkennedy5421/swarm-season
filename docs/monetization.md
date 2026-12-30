# Purchases and ads (Android and iOS)

The native apps sell Credit packs and a Remove ads unlock through [RevenueCat](https://www.revenuecat.com)
(`@revenuecat/purchases-capacitor`), and show Google AdMob ads (`@capacitor-community/admob`). The web
build has none of this: the Store tab is hidden, no plugin code runs, and the game plays exactly as before.

Everything ships with placeholders. Purchases stay "Unavailable" until the RevenueCat keys are set, and
ads use Google's public test IDs, which only ever serve test ads.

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
| Watch an ad | Rewarded ad | — | — | 300 × season, or 10% of the wave's clear bonus if more (rounded to 50); 5 per day (UTC) | — |
| Restore purchases | Button | — | — | Brings back Remove ads and the gnome | — |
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
- **Unlocks never depend on Credits:** a pack speeds up gear but can't open a yard, gun or house tier
  early, so even the $99.99 pack can't skip content.

- **Interstitials** play only after a wave ends, when the player presses a button that starts the next
  wave (Next wave, Retry, Retry wave / Next wave in the Shed): never during a wave, never on the resume
  screen, and not before "Repair first" or "Done". The first can come after wave 6, then at most one every
  4 waves and 4 minutes. While one loads or shows, every button is off and taps are ignored; the wave
  starts once it closes (or after 10 s without a fill, or 135 s at most). Ads are capped at the
  Parental Guidance content rating.
- **Remove ads** stops every interstitial. Rewarded ads stay available because the player chooses each
  one; an ad-free player isn't asked for ad consent until they tap Watch an ad.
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
- Remove ads mirrors the RevenueCat entitlement, cached in the save so an offline launch stays ad-free.

## Configuration

All IDs and keys are in `src/monetization/config.ts`: RevenueCat SDK keys, product IDs and Credit amounts,
the `no_ads` entitlement, AdMob app and ad unit IDs, and the reward and interstitial limits.

The AdMob **app** IDs must also be in the native projects (`android/app/src/main/res/values/strings.xml`
and `ios/App/App/Info.plist`). `npm run monetization:apply` copies them there from the config file;
`cap:sync`, `android:build`, `android:bundle` and `ios:sync` run it first. `npx tsx scripts/sim-monetization.mjs`
fails if they drift.

`admob.testing` must stay `true` until real ad unit IDs are in place, and should only be set to `false`
for a release build. `npm run monetization:release-check` (run by `android:bundle`; run it yourself before
an iOS archive) fails while any RevenueCat key is a placeholder, any AdMob ID is Google's test ID, or
`admob.testing` is on. For a test-track build with test ads, set `ALLOW_TEST_MONETIZATION=1`.
The scripts need Node 22.18 or newer (`engines` in `package.json`). Clicking your own live ads can get the AdMob account suspended; add your phones to
`admob.testDevices` (the ID is printed in the device log on the first ad request).

Try the Store tab in a browser with `npm run dev` and `http://127.0.0.1:4173/?store-demo`: a fake store and
fake ads stand in for the plugins (dev server only; production builds don't include it).

## Testing

- `npx tsx scripts/sim-monetization.mjs` checks granting, idempotency, pending and failed purchases,
  restore, Start over, save migration, rewarded caps, consent, interstitial timing, and the web no-op path
  with both plugins replaced by fakes. It also checks the ladder (six standard price points, rising bonuses,
  the plan's amounts), season scaling (card amount = grant), quoted amounts for pending purchases, the
  $19.99+ confirm step, the Starter Bundle window and grants, rewarded scaling, and store price mismatches.
- `npm run monetization:apply` (and so every sync and build script) refuses an invalid product list: a
  price that isn't a standard .99 point, a ladder out of order, bonuses that don't rise, duplicate IDs.
- On devices, use StoreKit sandbox testers (App Store Connect > Users and Access > Sandbox) and Play
  license testers (Play Console > Settings > License testing). Purchases by testers aren't charged.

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
   - two **Non-Consumable** items `swarm_starter_bundle` ($2.99) and `swarm_remove_ads` ($2.99);
   - pick each price from Apple's price-point list with the US as the base storefront;
   - for each: price, display name and description, and a review screenshot of the Store tab. The first
     in-app purchases must be submitted together with an app version.
5. **Users and Access > Integrations > In-App Purchase:** generate an **In-App Purchase key** (.p8) for
   RevenueCat, and note the Issuer ID and Key ID. Also create an **App Store Connect API key** (App
   Manager role) so RevenueCat can import the products.
6. **Users and Access > Sandbox:** add sandbox tester accounts.

### 2. Google Play Console (Android)

1. **Settings > Payments profile:** create or link a payments profile (merchant account) with bank and tax
   details. Without it, the app can't sell in-app products.
2. Upload a build that includes the billing library (any build from this branch) to a testing track; Play
   enables in-app products only after that.
3. **Monetize > Products > In-app products:** create the eight products from the table above with the same
   IDs and US base prices (let Play convert other countries), and **activate** them. Play doesn't mark
   consumable vs non-consumable; that is set in RevenueCat (step 3.3), and it matters.
4. **Settings > License testing:** add tester Google accounts.
5. Give RevenueCat access: in Google Cloud, enable the **Google Play Android Developer API**, create a
   **service account** with a JSON key, then in Play Console **Users and permissions** invite it with
   "View financial data" and "Manage orders and subscriptions". (Google can take up to a day to accept the
   credentials.)

### 3. RevenueCat

1. Create a free account and a project "Swarm Season".
2. Add an **App Store app** (bundle ID, the In-App Purchase key .p8 with Issuer and Key IDs, and the App
   Store Connect API key) and a **Play Store app** (package `com.pkennedy.swarmseason`, the service account
   JSON).
3. **Product catalog > Products:** import all eight products on both apps, then set each product's type
   **before the first test purchase**: the six Credit packs **Consumable**, `swarm_starter_bundle` and
   `swarm_remove_ads` **Non-consumable**. RevenueCat consumes any Play product not marked Non-consumable, and Play Billing
   can't find consumed purchases, so with anonymous users a reinstall could never restore Remove ads.
4. **Entitlements:** create `no_ads` and attach `swarm_remove_ads` from both stores. The Starter Bundle and Credit packs get
   no entitlement.
5. **Offerings:** optional (the game fetches products by ID). If you want one for the dashboard, make a
   `default` offering with the eight products.
6. **API keys:** copy the public SDK keys (`appl_…` and `goog_…`) into `revenueCat.iosApiKey` and
   `revenueCat.androidApiKey` in `src/monetization/config.ts`. These are public keys and are fine to commit;
   never commit the secret (`sk_…`) key.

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
https://swarmseasons.com/terms. The Store tab and the age question link to both. It must say:

- AdMob shows ads and may collect device identifiers (IDFA/advertising ID), IP address and approximate
  location, and ad interaction data, for advertising, analytics and fraud prevention; personalized ads
  only with consent (UMP, ATT). Link Google's [partner sites policy](https://policies.google.com/technologies/partner-sites).
- Purchases are processed by Apple or Google; RevenueCat receives an anonymous app user ID and purchase
  history to validate them. No account, name or email is collected by the game.
- Progress is saved on the device, and Android Auto Backup and iCloud or computer backups can include the save
  and the age answer (backups stay on; the policy discloses them).
- The age question, and the child-directed, non-personalized, G-rated ads for players under 13.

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

### 6. Before release

- Buy each pack and Remove ads with sandbox/license testers, kill the app mid-purchase once, test Restore on
  a second device, and check an EEA VPN shows the consent form.
- On Android, buy Remove ads, uninstall, reinstall, and tap Restore purchases: ads must stay off.
- Replace the test IDs, set `admob.testing` to `false`, run `npm run monetization:release-check`, bump the
  app versions, and rebuild.
