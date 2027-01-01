# Store listing copy (App Store and Google Play)

Finished English listing text for Swarm Seasons. Paste these fields into App Store Connect and Play Console.
Nothing in this file submits a build or listing. Character counts are for the English strings below.

Stable IDs, unchanged:

| ID | Value |
| --- | --- |
| Bundle / application ID | `com.pkennedy.swarmseason` |
| Pro entitlement | `swarm_season_pro` |
| Remove ads entitlement | `no_ads` |
| Product name | Swarm Seasons |

Native display names already match: `CFBundleDisplayName` in `ios/App/App/Info.plist`, `app_name` in
`android/app/src/main/res/values/strings.xml`, and `appName` in `capacitor.config.ts`.

The live privacy policy and terms still contain `[DEVELOPER LEGAL NAME — TO BE CONFIRMED]` and
`[MAILING ADDRESS — TO BE CONFIRMED]`. Finish those pages before a store submission. This file does not
rewrite them.

## What Peter still supplies

These are required for a listing and are not invented here:

- **Keywords:** approve or edit the proposed App Store keyword string below.
- **Copyright and seller name:** legal name for App Store copyright (`2026 [legal name]`) and the Play
  developer name.
- **Support URL:** confirm `https://swarmseasons.com` is enough, or publish a support page. Apple requires
  a URL that leads to contact information. The marketing footer already lists `contact@13thsun.com`.
- **Screenshots and graphics from devices:** Play icon 512×512, feature graphic 1024×500, phone (and
  optional tablet) screenshots; App Store iPhone and iPad screenshots. Use real gameplay from a store
  build. Guideline 4.2 expects the listing to show the game in use.
- **Privacy and rating answers:** App Privacy, Play Data safety, Advertising ID, IARC / App Store age
  rating, Play target audience, DSA trader status. Draft answers that match the current policy are in
  [Privacy answers to confirm](#privacy-and-rating-answers-to-confirm). Peter files them.
- **App Review contact:** name, email, and phone number in international format.
- **IAP review screenshots** of the Store tab, after products exist.
- **SKU:** suggested `swarmseason` (internal, not shown to players). Create it when the app record is made.

Do not paste RevenueCat secret keys, AdMob account IDs, or store API keys into the listing.

## Shared listing facts

| Field | Value |
| --- | --- |
| Name | Swarm Seasons |
| Privacy policy | https://swarmseasons.com/privacy |
| Terms of Use | https://swarmseasons.com/terms |
| Marketing URL | https://swarmseasons.com |
| Support email | contact@13thsun.com |
| Suggested support URL | https://swarmseasons.com |
| Primary language | English (U.S.) |
| Price | Free, with in-app purchases and ads |
| Suggested App Store primary category | Games |
| Suggested App Store subcategory | Strategy |
| Suggested App Store secondary category | Games, Casual |
| Suggested Play category | Games > Strategy |
| Suggested Play tags | Tower defense, Strategy, Offline |

Strategy is the closer fit: place defenses, spend between waves, hold a house. Casual is a reasonable
second category. Peter can swap them.

## App Store Connect

Limits follow current App Store Connect help: name and subtitle 30 characters, promotional text 170,
description 4,000, keywords 100 bytes, What's New 4,000. Keywords are comma-separated, each longer than
two characters, with no spaces after commas. Do not repeat the app name or the company name.

| Field | Limit | Count | Copy |
| --- | --- | --- | --- |
| Name | 30 | 13 | Swarm Seasons |
| Subtitle | 30 | 28 | Four seasons of yard defense |
| Promotional text | 170 | 109 | Hold the house through Spring, Summer, Autumn, and Winter. Fortify the yard, aim your gun, and stop the bugs. |
| Keywords (proposed, needs approval) | 100 bytes | 80 | `tower,defense,bugs,backyard,hornet,offline,strategy,shooter,lawn,trap,night,boss` |

Promotional text can change later without a new binary. The first version has no What's New field.

### Description (2,046 characters)

```
Swarm Seasons is a backyard defense game. Bugs march on the house. You fortify the yard, aim your gun, and hold the lawn.

Four seasons, 200 waves
Spring, Summer, Autumn, and Winter each run 50 waves across five yards, from the Lawn to the Hive Core. Clear a season to open the next, then replay it as a Rematch.

Build the yard
Spend Credits in Seed Shed on fences, traps, turrets, lamps, and helpers. Arrange yard lets you move every piece. Later seasons unlock stronger tiers. Houses grow from a Cabin to a Winter Lodge.

Aim and fire
On a phone, hold and drag to aim. On a tablet, the gun follows your finger or pointer. Switch owned guns during a wave. Bug Bombs, Patch Kits, and Picnic Decoys sit on the other side of the screen.

Night attacks, bosses, and extra modes
Some waves go dark until bugs reach the outer fence. Flood Lights and Yard Lamps help you see. Each season ends with a boss. After Spring you can fight a weekly boss, and after wave 20 you can try The Long Night.

Play your way
Progress saves on the device. An optional account for players 13 and older can sync that save. Settings cover difficulty, game speed, high contrast, larger text, and reduced motion.

The app includes ads and optional in-app purchases. Credit packs can speed up gear. They do not skip waves, trophies, or blueprints. Remove ads is a one-time purchase. Swarm Seasons Pro is an optional auto-renewing subscription, offered monthly or yearly, or a one-time Lifetime purchase. Pro removes interstitial ads and adds a daily Credit bonus.

Payment is charged to your Apple ID account at confirmation of purchase. The subscription automatically renews unless it is canceled at least 24 hours before the end of the current period. Your account will be charged for renewal within 24 hours prior to the end of the current period. You can manage and cancel your subscriptions in your Apple ID account settings after purchase.

Terms of Use: https://swarmseasons.com/terms
Privacy Policy: https://swarmseasons.com/privacy
Support: https://swarmseasons.com
```

The Terms and Privacy URLs in the description satisfy the subscription metadata note in
[monetization.md](monetization.md). A custom EULA is optional; Apple's standard EULA is enough unless
Peter wants the site terms to replace it.

### App Review notes (850 characters)

Sign-in is optional, so leave the demo account fields empty unless review asks for one.

```
Swarm Seasons is a full offline backyard defense game. Gameplay, art, and fonts are bundled in the app. No sign-in is required to play, buy, or restore.

On first launch the app asks for birth month and year. The answer is stored only on the device. Players 13 and older may see a consent form and, on iOS, the App Tracking Transparency prompt before ads. Players under 13 get child-directed, non-personalized ads and no tracking prompt.

The Store tab in Seed Shed sells Credit packs, a Starter Bundle, Remove ads, and Swarm Seasons Pro (Monthly, Yearly, Lifetime). Restore purchases is on that tab. Optional accounts for players 13 and older can sync a save; they are not required.

Please use a sandbox account for purchases. Ads in a review build should be the production units after release-check, or clearly identified test ads on a test track.
```

### Screenshots and icon

The 1024×1024 App Store icon is already in the Xcode project. Screenshots must be captured on device or
simulator from a store build, with no alpha channel.

Current App Store Connect requirements:

- iPhone: at least one screenshot for iPhone with Dynamic Island (medium display). A 6.9-inch set at
  1320×2868 portrait is accepted and scales down.
- iPad: required because the app runs on iPad. Use 13-inch screenshots at 2064×2752 portrait (landscape
  2752×2064 is also accepted). iPad play can be landscape.

Capture three to eight real screens, in this order:

1. A Spring wave in progress, gun aiming, bugs on the lawn.
2. Seed Shed with defenses the player can buy.
3. Arrange yard, a piece selected and a green cell showing.
4. A night attack with a Flood Light or Yard Lamp lit.
5. A later season yard (Summer, Autumn, or Winter) so the listing is not only Spring.
6. The Field Guide, or a boss wave.
7. Optional: Settings accessibility, or the result card after a clear.

## Google Play

Play title limit is 30 characters. Short description is 80 characters. Full description is 4,000.
The short description is one sentence, so it has no trailing period, matching Play's short-description
formatting notes. Do not put ranking, price, or "play now" language in the listing.

| Field | Limit | Count | Copy |
| --- | --- | --- | --- |
| App name | 30 | 13 | Swarm Seasons |
| Short description | 80 | 65 | Fortify the yard, aim your gun, and hold off four seasons of bugs |

### Full description (1,704 characters)

```
Swarm Seasons is a backyard defense game. Bugs march on the house. You fortify the yard, aim your gun, and hold the lawn.

Four seasons, 200 waves
Spring, Summer, Autumn, and Winter each run 50 waves across five yards, from the Lawn to the Hive Core. Clear a season to open the next, then replay it as a Rematch.

Build the yard
Spend Credits in Seed Shed on fences, traps, turrets, lamps, and helpers. Arrange yard lets you move every piece. Later seasons unlock stronger tiers. Houses grow from a Cabin to a Winter Lodge.

Aim and fire
On a phone, hold and drag to aim. On a large screen, the gun follows your finger or pointer. Switch owned guns during a wave. Bug Bombs, Patch Kits, and Picnic Decoys sit on the other side of the screen.

Night attacks, bosses, and extra modes
Some waves go dark until bugs reach the outer fence. Flood Lights and Yard Lamps help you see. Each season ends with a boss. After Spring you can fight a weekly boss, and after wave 20 you can try The Long Night.

Play your way
Progress saves on the device. An optional account for players 13 and older can sync that save. Settings cover difficulty, game speed, high contrast, larger text, and reduced motion.

The app includes ads and optional in-app purchases. Credit packs can speed up gear. They do not skip waves, trophies, or blueprints. Remove ads is a one-time purchase. Swarm Seasons Pro is an optional subscription, offered monthly or yearly, or a one-time Lifetime purchase. Pro removes interstitial ads and adds a daily Credit bonus. Manage or cancel a subscription in Google Play.

Terms of Use: https://swarmseasons.com/terms
Privacy Policy: https://swarmseasons.com/privacy
Support: https://swarmseasons.com
```

### Graphics

Peter captures these from a store build:

- High-res icon: 512×512, 32-bit PNG with alpha, at most 1024 KB. No ranking or price badges.
- Feature graphic: 1024×500, JPEG or 24-bit PNG with no alpha. Keep the focal point near the center.
  Suggested alt text (under 140 characters): `A fortified backyard house under attack by bugs.`
- Phone screenshots: 2 to 8, PNG or JPEG, each side 320 to 3840 px, and the long side no more than 2.3
  times the short side. Prefer 9:16 portrait. For game recommendations, Play asks for at least three
  9:16 shots at 1080×1920 or larger. Use the same shot list as the App Store.
- 7-inch and 10-inch tablet screenshots are optional. Add them if you want the listing to show the wide
  yard.

## In-app purchase listing copy

Product IDs and US prices stay as in [monetization.md](monetization.md). Display names match the Store
tab. Apple IAP display names are limited to 30 characters and descriptions to 45, which is the tighter
of Apple's two published limits. Play one-time titles are 55 characters (25 recommended) and descriptions
200. Play subscription names are 55 and descriptions 80.

Credit-pack descriptions use the required phrase "Credits scale with your current season".

### App Store

| Product ID | Type | Display name | Description (≤45) |
| --- | --- | --- | --- |
| `swarm_credits_pocket` | Consumable | Pocket of Credits | Credits scale with your current season |
| `swarm_credits_pouch` | Consumable | Pouch of Credits | Credits scale with your current season |
| `swarm_credits_crate` | Consumable | Crate of Credits | Credits scale with your current season |
| `swarm_credits_barrel` | Consumable | Barrel of Credits | Credits scale with your current season |
| `swarm_credits_barn` | Consumable | Barn of Credits | Credits scale with your current season |
| `swarm_credits_silo` | Consumable | Silo of Credits | Credits scale with your current season |
| `swarm_starter_bundle` | Non-consumable | Starter Bundle | Credits, Bug Bombs, and Patch Kits |
| `swarm_remove_ads` | Non-consumable | Remove ads | Stops interstitial ads between waves |
| `lifetime` | Non-consumable | Swarm Seasons Pro Lifetime | No ads between waves, plus daily Credits |
| `monthly` | Auto-renew, 1 month | Swarm Seasons Pro Monthly | No ads between waves, plus daily Credits |
| `yearly` | Auto-renew, 1 year | Swarm Seasons Pro Yearly | No ads between waves, plus daily Credits |

Subscription group display name: **Swarm Seasons Pro**. Put Yearly at a higher level than Monthly, as
[monetization.md](monetization.md) already says.

The Starter Bundle also grants Dot's garden gnome in the purchase ledger. Yard art for that gnome is not
in this listing copy.

### Google Play

Use the same titles. Longer descriptions:

| Product ID | Title | Description |
| --- | --- | --- |
| `swarm_credits_pocket` | Pocket of Credits | A small pack of Credits for Seed Shed. Credits scale with your current season. |
| `swarm_credits_pouch` | Pouch of Credits | A pack of Credits for Seed Shed. Credits scale with your current season. |
| `swarm_credits_crate` | Crate of Credits | A larger pack of Credits for Seed Shed. Credits scale with your current season. |
| `swarm_credits_barrel` | Barrel of Credits | A big pack of Credits for Seed Shed. Credits scale with your current season. |
| `swarm_credits_barn` | Barn of Credits | A very large pack of Credits for Seed Shed. Credits scale with your current season. |
| `swarm_credits_silo` | Silo of Credits | The largest pack of Credits for Seed Shed. Credits scale with your current season. |
| `swarm_starter_bundle` | Starter Bundle | One-time offer: Credits, Bug Bombs, and Patch Kits. |
| `swarm_remove_ads` | Remove ads | Removes interstitial ads between waves. Rewarded ads stay optional. |
| `lifetime` | Swarm Seasons Pro Lifetime | No interstitial ads, plus a daily Credit bonus, with no renewal. |
| `monthly` | Swarm Seasons Pro Monthly | No interstitial ads and a daily Credit bonus. |
| `yearly` | Swarm Seasons Pro Yearly | No interstitial ads and a daily Credit bonus. |

Play base plan IDs stay `monthly-autorenew` and `yearly-autorenew`.

## Privacy and rating answers to confirm

These drafts match the current app and [privacy policy](https://swarmseasons.com/privacy). Peter files
them. They are not a legal opinion, and they change if ads, accounts, or the policy change.

**Both stores**

- Contains ads: yes.
- In-app purchases: yes.
- Made for Kids / Designed for Families: no, unless Peter later chooses a children's listing and accepts
  those extra rules. The game is a general-audience title with an age question.

**App Store age rating:** mark In-App Purchases. Cartoon bugs chew fences and the house; there is no
realistic violence, gore, or horror text beyond seasonal yard names such as Haunted Barn. Answer the
questionnaire from the shipping build.

**App Store App Privacy** (see [monetization.md](monetization.md#5-privacy-policy-labels-and-forms)):
Device ID used for third-party advertising and tracking; product interaction and advertising data;
diagnostics; coarse location for ads; purchase history for app functionality. Tracking: yes, because
the ATT prompt can enable it. If optional accounts are in the submitted build, also declare email
address and user ID for app functionality, linked to the user. Confirm whether the native build you
submit includes account sign-in.

**Play App content**

- Ads: yes.
- Advertising ID: yes, used for advertising.
- Data safety: collected and shared Device or other IDs, App interactions, Crash logs and diagnostics,
  Approximate location; collected Purchase history. Encrypted in transit: yes. If accounts ship in that
  build, also declare email address and account IDs, and that users can request deletion in the app.
- Content rating: yes to in-app purchases and ads.
- Target audience: decide whether any under-13 age groups are selected. That choice brings Families
  policy. The apps already ask age and serve child-directed ads under 13.

## After the listing is pasted

1. Finish the legal name and mailing address on the privacy policy and terms, then deploy those pages
   only when Peter asks.
2. Capture screenshots on a phone, a 6.9-inch iPhone or simulator, an iPad, and a Play phone.
3. Create the store records with bundle ID `com.pkennedy.swarmseason`.
4. Create the in-app products with the IDs and copy above.
5. Fill privacy, ads, and rating forms.
6. Submit only when Peter asks. This document does not upload a build.
