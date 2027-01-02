# Swarm Seasons agent guide

## Stack and code layout

Swarm Seasons is a Vite, TypeScript, and Canvas game for phones and desktop. Capacitor 8.7 wraps the same web build into Android and iOS apps. Use Node 22 (22.18 or newer, per `package.json`). See [README.md](README.md) for current gameplay.

- `src/boot.ts` restores the native save mirror, then loads `src/main.ts`, which handles the DOM UI, input, and rendering loop.
- `src/game.ts` contains game state, combat, purchases, and save migration. `src/data.ts` holds constants, bugs, guns, and prices.
- `src/seasons.ts`, `src/summer.ts`, `src/autumn.ts`, and `src/winter.ts` define the campaign. `src/modes.ts` and `src/weekly.ts` handle game modes and the weekly boss.
- `src/layout.ts` and `src/yard.ts` define the yard grid and phone/desktop views. `src/arrange.ts` holds placement rules, `src/tiers.ts` upgrades, and `src/sell.ts` selling and Undo.
- `src/sprites.ts`, `src/paint.ts`, and `src/defenses.ts` draw the art. Hand-painted PNG sprites in `public/sprites/` fall back to procedural painting.
- Keep game logic free of DOM dependencies so the simulations can run it directly.

## Knowledge bundle

`knowledge/` is an Open Knowledge Format (OKF) v0.3 bundle. Use it to answer questions about saves, cloud accounts, the save API, AWS environments, policies, playbooks, and simulation targets.

- Start at [knowledge/index.md](knowledge/index.md). Read only the directory `index.md` files and concept pages that the task needs. A concept is a Markdown file whose frontmatter has a `type`. Skip `index.md`, `log.md`, and files without `type`.
- Cite the page you used, and say whether it is unverified, stale, draft, or deprecated. A page with no current `verified` entry is unverified.
- If the bundle does not cover the question, say so. Check the source files the page cites when the code or docs may have changed since that page was written.
- When you change saves, accounts, infra, policies, playbooks, or simulation targets, update the matching concept pages and add an entry to [knowledge/log.md](knowledge/log.md). Follow the OKF rules: cite sources, keep `generated` current, and do not invent `verified` entries. A page that needs owner review can be marked `status: draft`.
- Validate the bundle after changing it. The `okf-generate` skill's `scripts/validate.py knowledge` is the check if that skill is available; otherwise confirm each concept has a non-empty `type` and that `index.md` / `log.md` have no frontmatter except the root `index.md`.

## Mobile apps and monetization

- The app ID is `com.pkennedy.swarmseason`, defined in `capacitor.config.ts`, `android/app/build.gradle`, and the Xcode project. Keep it unchanged; it is the permanent store identity.
- RevenueCat purchases and AdMob ads are native only (`src/monetization/`). The web build hides the Store tab in Seed Shed.
- Sync native projects after web changes with `npm run cap:sync`, or use `npm run android:build` or `npm run ios:sync`. For iOS, run `npm ci && npm run ios:sync && npm run ios:open` before opening Xcode.
- Preview the Store in the browser with `npm run dev` at `http://127.0.0.1:4173/?store-demo` (development only).
- See [docs/mobile-release.md](docs/mobile-release.md), [docs/monetization.md](docs/monetization.md), and [docs/store-listing.md](docs/store-listing.md). Never commit keystores, certificates, passwords, or secrets.
- Optional accounts (`src/account/`) sync the whole save and link RevenueCat purchases with `Purchases.logIn`/`logOut` through `Monetization.setUser`. Keep sign-in optional. Sync and conflict rules are in [docs/accounts.md](docs/accounts.md); a conflict must never drop purchased Credits. Accounts are 13+ only (the age question comes first). Run `npx tsx scripts/sim-account-sync.mjs` and `npx tsx scripts/sim-account-service.mjs` after changing them.

## AWS environments

- `infra/` is an AWS CDK app in `us-east-1`. `SwarmSeasonDevStack` is at https://dev.swarmseasons.com and `SwarmSeasonQaStack` is at https://qa.swarmseasons.com. `SwarmSeasonProdStack` keeps `prod.swarmseasons.com` and is the game origin for the public prod URL https://swarmseasons.com/play. Each game stack has its own S3/CloudFront site, Cognito user pool, DynamoDB `PlayerSaves` table, Lambda and HTTP API. `SwarmSeasonSiteStack` remains the apex and www owner: https://swarmseasons.com/ is the marketing page, `/terms` and `/privacy` are the legal pages, and `/play` serves the prod game. See [infra/README.md](infra/README.md). QA and prod stacks are defined in CDK; do not deploy them unless the user explicitly asks or approves. Deploy prod before a site-stack update that adds `/play`.
- Keep `site/terms.html` and `site/privacy.html` accurate when purchases, ads, saves, or data handling change, and update their effective dates. Deploy them with `npm run infra:deploy:site` only when the user asks or approves.
- The AWS sites are separate from https://swarm-season.apps.grok.bot and from each other. Each origin keeps its own saves, and publishing one does not update the others. Sign-in appears only where the host serves `account-config.json` (an AWS game stage); elsewhere the game plays without it.
- https://swarm-season.apps.grok.bot sends visitors to https://dev.swarmseasons.com. That redirect does not copy grok.bot local saves onto AWS dev. Those saves stay in the browser for the grok.bot origin and are unreachable while the redirect is live.
- Deploying a `SwarmSeasonDevStack` or `SwarmSeasonQaStack` without the accounts code removes the user pool and saves table (removal policy DESTROY), deleting every account and cloud save on that stage. Prod retains those resources and enables deletion protection. Check the matching `infra:diff:*` for `[-]` removals first.
- `infra/` has its own dependencies (`npm run infra:install`). The root type check covers only `src/`, so after changing infrastructure run `npm run --prefix infra build` and `npm run infra:synth`. With an AWS session, `npm run infra:diff:dev` (or `:qa` / `:prod`) previews what a deploy would change.
- Deploys are manual. Run `npm run infra:deploy:dev`, `infra:deploy:qa`, or `infra:deploy:prod` only when the user explicitly asks or approves. Promotion order is dev, then `npm run test:qa` must pass before QA, then prod only after QA. `scripts/deploy-stage.mjs` builds the current checkout, replaces that stage's site, and applies changes without a confirmation prompt. Review the diff first.
- Use the existing AWS CLI session. Keep AWS credentials out of the repo and out of `dist/`, and leave other stacks and the `swarmseasons.com` hosted zone alone.

## Workflow

- Never push straight to `main`. Work on a feature branch and open a pull request for review.
- Every pull request must increase the app version as a major, minor, or enhancement bump. See [App version](#app-version).
- Merge and publish only when the user explicitly approves. The grok.bot URL https://swarm-season.apps.grok.bot redirects to AWS dev at https://dev.swarmseasons.com.
- Store code reviews on the PR branch as `codereviews/prNN-code-review.md`, for example `codereviews/pr59-code-review.md`.
- Items added to the enhancements list wait until the user approves starting them.

## App version

The app version that every pull request must bump is `"version"` in `package.json`. It currently uses three numbers, `MAJOR.MINOR.PATCH` (today `0.1.1`). This repo has no separate enhancement field: the third number is the enhancement tier. Vite copies that field into the web build (`vite.config.ts`); the continue screen and Settings show it through `src/appVersion.ts`. Keep the matching `"version"` fields in `package-lock.json` in sync.

- **Major:** increase the first number and set minor and enhancement to `0` (`0.1.3` → `1.0.0`). Use this for a large campaign, progression, or other player-facing break.
- **Minor:** increase the second number and set enhancement to `0` (`0.1.3` → `0.2.0`). Use this for a new feature or other notable player-facing addition that is not a major bump.
- **Enhancement:** increase the third number only (`0.1.3` → `0.1.4`). Use this for every other pull request, including fixes, smaller improvements, and documentation.

Compare against the version on the latest `main`. If another change lands a bump first, rebase and take the next unused number. Do not reuse a version that `main` already has.

Native store versions are separate and are not the per-PR bump: Android `versionName` and `versionCode` in `android/app/build.gradle` (today `1.0` and `1`), and iOS `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` in `ios/App/App.xcodeproj/project.pbxproj` (today `1.0` and `1`). Bump those before a store upload, as in [docs/mobile-release.md](docs/mobile-release.md). `SAVE_VERSION` in `src/data.ts` is the save schema version, not the app version.

## Screenshots

- On commits that change UI, save screenshots of those UI changes under the project store `media/` and/or as PR artifacts. Apply this on follow-up commits for open PRs too.
- As a standard, put screenshots of the change in the GitHub pull request description and in pull request comments, not only in the project store or as hidden artifacts. Use images that show on GitHub. Apply this on follow-up commits for open PRs too.
- Keep screenshot PNGs off `main` (`publish-app` has a 50 MB limit). Push PR screenshots to a separate never-merged branch, such as `cursor/<feature>-screenshots-<id>`, and link them by `raw.githubusercontent.com` commit URL:
  `![description](https://raw.githubusercontent.com/pkennedy5421/swarm-season/<full-commit-sha>/<path>.png)`
- `codereviews/**/*.png` is gitignored; review `.md` files stay.

## Game conventions

- **Phone layout:** guns are on the left and helpers (Bug Bomb, Patch Kit, Picnic Decoy) on the right; both stack up from the bottom. Keep controls clear of the yard and respect mobile safe areas (`env(safe-area-inset-*)`). Desktop uses the wide layout at the breakpoints in `src/style.css`.
- **Controls:** on desktop, the gun follows the mouse and fires automatically. On phones, hold and drag to aim; the gun fires only while touching. Keep HUD buttons stable during a wave so rebuilds don't swallow taps.
- **Shop:** the shop is called **Seed Shed**. Keep existing internal identifiers such as the `shed` phase and save keys. Every card needs a description in `src/shedInfo.ts`; update it when mechanics or prices change.
- **Yard grid:** 3 rows of 8 above the wall; below the wall, 3 columns × 3 rows on each side of the house (42 cells). Any grid piece fits any cell. Glue Patches and Salt Rings lie flat under other pieces. Check changes with `sim-layout.mjs` and `sim-arrange.mjs`.
- **Defense copies:** grid defenses have no copy limits. Each additional copy costs more, and copies beyond the free cells wait in the shed. Exceptions: Flood Lights are limited to the two house mounts; there are at most three fence rows; fence materials, Spikes, and house upgrades are single purchases. See `defenseLock` and `buyItem` in `src/game.ts`.
- **Progression:** four seasons of 50 waves each: Spring (1–50), Summer (51–100), Autumn (101–150), and Winter (151–200). The endgame adds a Rematch for each cleared season, The Long Night (endless, after wave 20), and a weekly boss.
- **Economy:** unlocks depend on waves, trophies, and blueprints; paid Credit packs must not skip them. When rebalancing, preserve players' existing Credits and refund removed items. Make sure a player who loses can still continue.
- **Combat:** new damage sources must respect existing damage rules such as armor, shields, and Ironbacks. Ironbacks are gun-only only on campaign wave 8, the first round they appear; after that, yard defenses can hurt them. See `ironbacksGunOnly`, `hitBug` and `chainHit` in `src/game.ts`.
- **Link preview:** the browser title and link preview title in `index.html` are **Swarm Seasons (Beta)**. When game art changes, update the preview art in `public/og.jpg` (1200×630).
- **Browser icons:** the tab favicon and web-app icons come from the hornet sprite via `npm run web:icons`. Keep `public/favicon.ico` and the related `public/` icon files in the web build.

## Saves

- `SAVE_VERSION` in `src/data.ts` is currently **29**. Check the latest `main` before changing it.
- When the saved data changes, increment `SAVE_VERSION` by one and add a chained migration to `migrateSave` in `src/game.ts`. Retain earlier migrations so every older save upgrades in order to the current version. Each migration must run only once.
- If another change lands a new save version first, rebase and renumber your migration to follow it. Update the version history comment and the simulations that pin the version.
- Preserve existing progress, Credits, items, yard layout, and purchase records. Never reset a save to handle a schema change.
- Use `src/save.ts` for persistence and keep `SAVE_KEY` (`swarm-season-save`). Preserve the protections for unreadable saves, saves from newer versions, write errors, and other tabs. Native apps also mirror saves to native preferences; keep the Capacitor origin settings unchanged so those saves remain accessible.
- Test migrations with `npx tsx scripts/sim-save.mjs` and `npx tsx scripts/sim-integration.mjs`, adding fixtures to `scripts/fixtures/` as needed.

## Checks

```bash
npm ci
npm run dev                 # http://127.0.0.1:4173
npx tsc --noEmit
npm run build               # runs tsc --noEmit, then vite build
npx tsx scripts/sim-wave.mjs
```

Run simulations in `scripts/sim-*.mjs` with `npx tsx`; `tsx` is not a project dependency, and plain `node` cannot resolve the extensionless TypeScript imports. Read the comment at the top of each script for its options.

- Layout and placement: `sim-layout.mjs`, `sim-arrange.mjs`, `sim-copies.mjs`, `sim-house-columns.mjs`, `sim-desktop-lane.mjs`.
- Shop and economy: `sim-shed-info.mjs`, `sim-shed-filter.mjs`, `sim-sell.mjs`, `sim-suggestions.mjs`, `sim-economy.mjs` (also `npm run sim:economy`).
- Combat and progression: `sim-difficulty.mjs`, `sim-late-defense.mjs`, `sim-night.mjs`, `sim-summer.mjs`, `sim-autumn.mjs`, `sim-winter.mjs`, `sim-endgame.mjs`.
- Monetization: `npm run test:monetization`. Accounts and cloud saves: `sim-account-sync.mjs`, `sim-account-service.mjs`.
- Settings (profile, audio, accessibility, difficulty, speed, hints): `sim-settings.mjs`.

Run the type check, build, and relevant simulations before opening or updating a PR. For broad gameplay changes, or before promoting to AWS QA, run the QA promotion suite:

```bash
npm run test:qa
```

That runs `npx tsc --noEmit`, `npm run build`, and every `scripts/sim-*.mjs` with `npx tsx`, including the full `sim-difficulty.mjs` (all bands, six trials, targets enforced). It exits non-zero on any failure.

## Browser verification

- Exercise changed features end to end in the browser as a player would: click, type, and navigate. A screenshot alone does not verify behavior.
- Check every page and screen that shares the changed state, data, or components, such as the wave, result card, Seed Shed, Arrange yard, Field Guide, and Seasons. Reload to confirm saved state persists.
- Check edge states, including a new game, empty inventories, a full yard, locked items, errors, pause and resume, and relevant game modes.
- Test both desktop (for example 1280×800 and 1024×659) and mobile with touch emulation (for example 390×844 and a small 360×640 phone). Check for overlaps and unreachable controls.
- `npx tsx scripts/debug-everything-save.mjs` prints a fully equipped save for testing; its header explains how to load it into a local browser.
