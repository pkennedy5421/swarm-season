# Purchases and ads (Android and iOS)

The native apps sell Credit packs and a Remove ads unlock through [RevenueCat](https://www.revenuecat.com)
(`@revenuecat/purchases-capacitor`), and show Google AdMob ads (`@capacitor-community/admob`). The web
build has none of this: the Store tab is hidden, no plugin code runs, and the game plays exactly as before.

Everything ships with placeholders. Purchases stay "Unavailable" until the RevenueCat keys are set, and
ads use Google's public test IDs, which only ever serve test ads.

## What the player sees

Dot's Shed gets a **Store** tab (native only):

| Item | Type | Product ID | Suggested price | Gives |
| --- | --- | --- | --- | --- |
| Pocket of Credits | Consumable | `swarm_credits_small` | $0.99 | 2,500 Credits |
| Crate of Credits | Consumable | `swarm_credits_medium` | $4.99 | 15,000 Credits |
| Barn of Credits | Consumable | `swarm_credits_large` | $9.99 | 40,000 Credits |
| Remove ads | Non-consumable, entitlement `no_ads` | `swarm_remove_ads` | $2.99 | No interstitials |
| Watch an ad | Rewarded ad | — | — | 300 Credits, 5 per day (UTC) |
| Restore purchases | Button | — | — | Brings back Remove ads |
| Privacy choices | Button, only where Google's consent rules apply | — | — | Reopens the consent form |

Prices shown in the game come from the store (localized); the suggested prices above are only a starting
point for the store listings.

- **Interstitials** play only after a wave ends, when the player presses Next wave / Retry: never during a
  wave and never on the resume screen. The first can come after wave 6, then at most one every 4 waves
  and 4 minutes.
- **Remove ads** stops every interstitial. Rewarded ads stay available because the player chooses each
  one; an ad-free player isn't asked for ad consent until they tap Watch an ad.
- **Android Back** on the Store tab returns to Offense. While a purchase sheet or an ad is open, the game
  ignores Back (the native sheet or ad handles it) and waits for the result.
- **Saves:** the purchase ledger is part of the save, so it is also kept in the app's native save mirror.
- **Consent:** on launch (unless Remove ads is owned) the game shows Google's UMP consent form where
  required (EEA, UK, Switzerland), then Apple's App Tracking Transparency prompt on iOS, and starts the
  AdMob SDK only if ads may be requested.

## How purchases are granted

- Credits are added from the purchase's store transaction ID, and every granted ID is stored in the save
  (`store.grantedTx`, save version 14). Retries, the RevenueCat update listener, launches and Restore
  all replay the same history, and an ID already in the list adds nothing.
- If the app closes after paying but before adding Credits, or a purchase was **pending** (Ask to Buy,
  slow card), the Credits arrive at the next launch or as soon as RevenueCat reports the cleared
  transaction.
- Credit packs bought on another install aren't granted again: only transactions newer than the save's
  ledger (with an hour of clock slack) are reconciled. Apple and Google treat consumables as used once
  delivered, so Restore brings back Remove ads only.
- **Start over** keeps the ledger and Remove ads; Credits from packs go with the old yard, and the confirm
  dialog says so.
- Remove ads mirrors the RevenueCat entitlement, cached in the save so an offline launch stays ad-free.

## Configuration

All IDs and keys are in `src/monetization/config.ts`: RevenueCat SDK keys, product IDs and Credit amounts,
the `no_ads` entitlement, AdMob app and ad unit IDs, and the reward and interstitial limits.

The AdMob **app** IDs must also be in the native projects (`android/app/src/main/res/values/strings.xml`
and `ios/App/App/Info.plist`). `npm run monetization:apply` copies them there from the config file;
`cap:sync`, `android:build`, `android:bundle` and `ios:sync` run it first. `npx tsx scripts/sim-monetization.mjs`
fails if they drift.

`admob.testing` must stay `true` until real ad unit IDs are in place, and should only be set to `false`
for a release build. Clicking your own live ads can get the AdMob account suspended; add your phones to
`admob.testDevices` (the ID is printed in the device log on the first ad request).

Try the Store tab in a browser with `npm run dev` and `http://127.0.0.1:4173/?store-demo`: a fake store and
fake ads stand in for the plugins (dev server only; production builds don't include it).

## Testing

- `npx tsx scripts/sim-monetization.mjs` checks granting, idempotency, pending and failed purchases,
  restore, Start over, save migration, rewarded caps, consent, interstitial timing, and the web no-op path
  with both plugins replaced by fakes.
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
   - three **Consumable** items `swarm_credits_small`, `swarm_credits_medium`, `swarm_credits_large`;
   - one **Non-Consumable** `swarm_remove_ads`;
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
3. **Monetize > Products > In-app products:** create `swarm_credits_small`, `swarm_credits_medium`,
   `swarm_credits_large` and `swarm_remove_ads`, set prices, and **activate** them. (Play doesn't mark
   consumable vs one-time; RevenueCat consumes the Credit packs.)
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
3. **Product catalog > Products:** import all four products on both apps.
4. **Entitlements:** create `no_ads` and attach `swarm_remove_ads` from both stores. The Credit packs get
   no entitlement.
5. **Offerings:** optional (the game fetches products by ID). If you want one for the dashboard, make a
   `default` offering with the four products.
6. **API keys:** copy the public SDK keys (`appl_…` and `goog_…`) into `revenueCat.iosApiKey` and
   `revenueCat.androidApiKey` in `src/monetization/config.ts`. These are public keys and are fine to commit;
   never commit the secret (`sk_…`) key.

### 4. AdMob

1. Create an AdMob account (sign in with Google) and add payment and tax info under **Payments**.
2. **Apps > Add app** twice: Android and iOS ("not published yet" is fine; link the store listings after
   release).
3. In each app create two ad units: **Rewarded** (reward 300, item "Credits"; the game grants its own
   amount from the config) and **Interstitial**.
4. Put the two **app IDs** (`ca-app-pub-…~…`) and four **unit IDs** (`ca-app-pub-…/…`) in
   `src/monetization/config.ts`, run `npm run monetization:apply`, and set `admob.testing` to `false`
   only for release builds.
5. **Privacy & messaging:** create and publish a **European regulations (GDPR)** message, and an **IDFA
   explainer** message for iOS. Without a published GDPR message the consent form can't show and ads in
   the EEA/UK won't serve.
6. Publish an **app-ads.txt** file (AdMob shows its contents) at the root of the developer website listed
   on both store listings.
7. In `ios/App/App/Info.plist`, extend `SKAdNetworkItems` with the full list from Google's
   [iOS quick start](https://developers.google.com/admob/ios/quick-start#update_your_infoplist) (only
   Google's own ID is there now).

### 5. Privacy policy, labels and forms

The current policy text in `docs/mobile-release.md` ("no ads or analytics") is no longer true. Update it to
say:

- AdMob shows ads and may collect device identifiers (IDFA/advertising ID), IP address and approximate
  location, and ad interaction data, for advertising, analytics and fraud prevention; personalized ads
  only with consent (UMP, ATT). Link Google's [partner sites policy](https://policies.google.com/technologies/partner-sites).
- Purchases are processed by Apple or Google; RevenueCat receives an anonymous app user ID and purchase
  history to validate them. No account, name or email is collected by the game.
- Progress is still saved only on the device.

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
- **Target audience:** keep it 13+ (not designed for children). Choosing under-13 brings the Families
  policy, which needs certified ad SDK settings.
- **Content rating:** answer yes to in-app purchases and ads.

App Store age rating: mark "In-App Purchases" and keep the rest as before.

### 6. Before release

- Buy each pack and Remove ads with sandbox/license testers, kill the app mid-purchase once, test Restore on
  a second device, and check an EEA VPN shows the consent form.
- Replace the test IDs, set `admob.testing` to `false`, bump the app versions, and rebuild.
