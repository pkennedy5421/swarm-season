# Player accounts and cloud saves

Sign-in is optional. Without it the game plays exactly as before, with the save on the device. A signed-in player's whole save (yard, progress, Credits, purchase ledger, and Settings, including the name and avatar) follows them to every device where they sign in.

Accounts appear only where the host serves `account-config.json`. Today that is https://dev.swarmseasons.com. CDK also defines QA at https://qa.swarmseasons.com and prod at https://swarmseasons.com/play; those hosts serve the file only after their stacks are deployed. App builds bundle a stage only when you pass it: `npm run account:native-config -- dev|qa|prod`. `guest` removes any bundled config and hides sign-in. A store release must be guest-only or `prod`; a leftover `dev` or `qa` file fails the release check. Backend setup and the Apple and Google steps are in [infra/README.md](../infra/README.md).

**Accounts are for players 13 and older.** Before any sign-in field appears, the Account panel asks the same neutral birth month and year question the apps ask for ads (stored in `swarm-season-age`; the apps already have the answer from their first launch). Players under 13 see a guest message and no email, password, Apple or Google sign-in, and the Sign in button disappears for them. A saved session is ended on a device whose answer is under 13, at launch or when the answer is changed. The service refuses sign-up and sign-in steps for that answer too. Guest play is unchanged.

## Where players find it

- **Sign in** (or **Account** once signed in) sits on the "Tap to continue" screen, in the wave result's second row, and in the Seed Shed's bottom row. A new device plays wave 1 before it reaches a button.
- Sign-in options: email with a password and a 6-digit email code, plus **Continue with Apple** and **Continue with Google** on the web once those providers are configured. Forgot password resets with an emailed code.
- The signed-in panel shows the sync status, **Sync now**, **Sign out** and **Delete account**. The player's name and avatar are the Settings profile, which is part of the save and syncs with it. The Seed Shed shows "Account: Synced" (or Offline, Sync failed...).

## How syncing works

The cloud keeps one copy of the save per player, with a revision number. Each device remembers the revision it last matched (`swarm-season-sync` in local storage) and a fingerprint of that save's progress. The fingerprint ignores fields that change just by opening the game: the activity clock, the current screen, an Overnight Catch not yet collected, and the Undo list.

- **Uploads:** between waves, at most every 10 seconds when the save changed, and when the page is hidden or closed. Never during a wave.
- **Checks:** at launch, when the game comes back to the foreground (at most every 20 seconds), after sign-in, and with **Sync now**.
- An upload must start from the revision the device last matched; otherwise the server refuses it and the device decides again with the newer cloud copy.

| This device | Cloud | Result |
|-------------|-------|--------|
| Any save | Nothing yet | Upload this device's save |
| Changed since the last match | Unchanged | Upload |
| Unchanged | Newer progress from another device | Load the cloud save (the game reloads and shows "Loaded your cloud save.") |
| A new game (wave 1 or 2, no trophies or purchases) | Has a save | Load the cloud save |
| Same progress as the cloud | Same | Nothing to do |
| Changed | Also changed, or first sign-in with progress on both | **Ask the player** |
| Any | From a newer game version | Neither loaded nor replaced; the panel asks the player to update |

When the player is asked, both yards are shown (season and wave, stars, trophies, Credits and bought Credits, last played), and the one further along is marked. The game pauses meanwhile. **Decide later** keeps uploads paused until they choose from the Account panel.

Whichever yard is kept:

- The other is saved as a local backup (`swarm-season-save-backup-<time>`), the same backups the game makes for unreadable saves.
- **Purchased Credits are never dropped.** Purchases are merged by RevenueCat transaction ID. Since save v27 the ledger records what each transaction granted (`store.grants`: its Credits, including the amount quoted at purchase time, and the Starter Bundle's helpers). Each transaction the kept save lacks is added with exactly that grant, so overlapping histories add up correctly, and the ID is never granted again on reload or replay. Remove ads, the Starter Bundle, cosmetics and the last Pro bonus day are combined, even when no Credits move.
- Purchases from before v27 have no recorded amount. Together they're the part of `boughtCredits` not covered by `grants`, and that lump is carried only when none of those older purchases is also in the kept save. Otherwise the amounts can't be told apart: that choice is shown as unavailable, and the conflict stays open until the player keeps the other yard.
- Unresolved Credit-pack quotes (save v29 checkout IDs) carry with the other yard when the kept yard has none for that pack. If both yards still have a pending checkout of the same pack and the checkouts are not the same IDs, that choice stays unavailable until one purchase clears. Carrying Starter Bundle helpers rebases Undo snapshots so Undo cannot remove the paid helpers.
- The choice runs as the only sync operation, and the chooser stays busy until the server accepts the merged save. If another device saved first (HTTP 409), the device decides again against that newer save, including the newer-version check. If the device is offline or the server fails, nothing is installed or recorded, the chooser stays open, and it reopens after a reload. A purchase that clears on this device while the choice uploads is merged into the accepted save and uploaded too.
- A tab that loses the save to another tab (the game's storage event) doesn't apply a response, finish a choice, write the save slot, or update the sync record.

**Start over** while signed in also starts the cloud save over, and its confirmation says so.

## Purchases (apps)

- At sign-in the store calls RevenueCat `Purchases.logIn(<Cognito user ID>)`, and at sign-out or deletion `Purchases.logOut()` (skipped when the user is already anonymous). Remove ads, Pro and the purchase history then follow the account, and **Restore purchases** on another device restores them.
- RevenueCat's customer info after `logIn` goes through the same `reconcile` as every other update. Purchases already in the synced ledger aren't granted twice.
- On sign-out the device returns to an anonymous RevenueCat user. Pro and Remove ads linked to the account stop on that device until the player signs in again; Credits already in the save stay.
- The link is applied once the store has started and re-applied if the player signs in or out while a request runs (`Monetization.setUser` in `src/monetization/controller.ts`).
- Purchases, Pro checkout, the paywall and Restore purchases wait for the store to use the intended account. If linking failed (for example offline), they retry once, then stop with "The store isn't connected to your account yet" instead of buying under another or an anonymous identity. Opening the Store or resuming the app retries the link.

## Sign out and account deletion

- **Sign out** uploads unsent changes, revokes the refresh token, and leaves the yard on the device.
- **Delete account** asks for confirmation, then deletes the cloud save and the Cognito user (the in-app account deletion that Apple requires). The yard on the device stays. The confirmation explains that store purchases stay with the Apple or Google account (Restore purchases) and that subscriptions are cancelled in the App Store or Google Play.

## Save version

**v27** adds `store.grants` (what each purchase granted). Older saves migrate with an empty map: their purchase IDs and totals stay, and no amounts are invented. **v28** then seeds `store.adLevelsByMode` from the older global interstitial tally. **v29** adds `store.quoteIds` for pending pack checkouts. Those ad counters change when a level finishes or an ad shows, so they count as a real save change. Opening the game does not rewrite them. The session (`swarm-season-account`), the sync match (`swarm-season-sync`), the device ID (`swarm-season-device`) and the age answer (`swarm-season-age`) are separate local storage keys. A device never loads or overwrites a cloud save from a newer version.

## Code

| File | Role |
|------|------|
| `src/account/sync.ts` | The rules above, free of DOM and network code |
| `src/account/service.ts` | Session, save API calls, sync scheduling, conflict resolution, sign-out and deletion |
| `src/account/cognito.ts` | Cognito user pool API and hosted sign-in (PKCE) with `fetch`; no SDK |
| `src/account/view.ts`, `account.css` | Account panel, save chooser, and the post-reload banner |
| `src/save.ts` | `readRawSave` and `replaceSave` (refuses when this page may not save; backs up the current save; blocks this page's writes only once the slot holds the new save; waits for the native mirror) |
| `src/account/config.ts`, `scripts/account-native-config.mjs` | The web reads `/account-config.json`; app builds bundle it as `VITE_ACCOUNT_CONFIG` from `.env.native.local` (`vite build --mode native`) |
| `infra/lambda/save-api/index.mjs` | The save API |

Checks:

- `npx tsx scripts/sim-account-sync.mjs`: the decisions, merging by transaction ID (overlapping histories, both choices, reload and replay, older saves, ownership-only and cosmetic-only), the v27 migration, and the RevenueCat link (including failed login and logout, retry, and a switch while linking).
- `npx tsx scripts/sim-account-service.mjs`: the service with in-memory storage, a fake save API and delayed responses. Covers 409 and offline choices through a reload, a purchase during a choice, a second tab taking over during a GET and during a choice, failed replacements, the under-13 rule, and unavailable choices.

## Not done yet

- Apple and Google sign-in in the iOS and Android apps (email works there); see the end of [infra/README.md](../infra/README.md).
- Linking an Apple or Google sign-in to an email account with the same address.
- A public account-deletion request path for Play (in-app deletion already exists). The owner still needs to publish that URL or instructions; this change does not invent an email address.
- An SES email sender. Prod account hosting is defined in CDK; bundling it into a native build still needs that stack deployed and `npm run account:native-config -- prod`.
