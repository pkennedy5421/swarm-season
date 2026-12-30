# Player accounts and cloud saves

Sign-in is optional. Without it the game plays exactly as before, with the save on the device. A signed-in player's whole save (yard, progress, Credits, purchase ledger, and Settings, including the name and avatar) follows them to every device where they sign in.

Accounts appear only where the host serves `account-config.json`, which today is https://dev.swarmseasons.com. Backend setup and the Apple and Google steps are in [infra/README.md](../infra/README.md).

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
- **Purchased Credits are never dropped.** Purchase transaction IDs that the kept save lacks are added to its ledger, so they're never granted again, along with the Credits they brought. The ledger stores only totals, so the amount is what the other save's `boughtCredits` gained since the last match. When both saves granted some of the same new purchases, it's how far the other save is ahead. Remove ads, the Starter Bundle and cosmetics are combined. The banner after the reload says how many Credits were added.

**Start over** while signed in also starts the cloud save over, and its confirmation says so.

## Purchases (apps)

- At sign-in the store calls RevenueCat `Purchases.logIn(<Cognito user ID>)`, and at sign-out or deletion `Purchases.logOut()` (skipped when the user is already anonymous). Remove ads, Pro and the purchase history then follow the account, and **Restore purchases** on another device restores them.
- RevenueCat's customer info after `logIn` goes through the same `reconcile` as every other update. Purchases already in the synced ledger aren't granted twice.
- On sign-out the device returns to an anonymous RevenueCat user. Pro and Remove ads linked to the account stop on that device until the player signs in again; Credits already in the save stay.
- The link is applied once the store has started and re-applied if the player signs in or out while a request runs (`Monetization.setUser` in `src/monetization/controller.ts`).

## Sign out and account deletion

- **Sign out** uploads unsent changes, revokes the refresh token, and leaves the yard on the device.
- **Delete account** asks for confirmation, then deletes the cloud save and the Cognito user (the in-app account deletion that Apple requires). The yard on the device stays. The confirmation explains that store purchases stay with the Apple or Google account (Restore purchases) and that subscriptions are cancelled in the App Store or Google Play.

## Save version

Accounts don't change the save format: the session (`swarm-season-account`), the sync match (`swarm-season-sync`) and the device ID (`swarm-season-device`) are separate local storage keys. The save syncs at whatever `SAVE_VERSION` it has (26 on `main` with Settings and Pro), and a device never loads or overwrites a cloud save from a newer version.

## Code

| File | Role |
|------|------|
| `src/account/sync.ts` | The rules above, free of DOM and network code |
| `src/account/service.ts` | Session, save API calls, sync scheduling, conflict resolution, sign-out and deletion |
| `src/account/cognito.ts` | Cognito user pool API and hosted sign-in (PKCE) with `fetch`; no SDK |
| `src/account/view.ts`, `account.css` | Account panel, save chooser, and the post-reload banner |
| `src/save.ts` | `readRawSave` and `replaceSave` (backs up the current save, blocks this page's writes, waits for the native mirror) |
| `infra/lambda/save-api/index.mjs` | The save API |

Checks: `npx tsx scripts/sim-account-sync.mjs` covers the decisions, the purchased-Credit carry-over and the RevenueCat link.

## Not done yet

- Apple and Google sign-in in the iOS and Android apps (email works there); see the end of [infra/README.md](../infra/README.md).
- Linking an Apple or Google sign-in to an email account with the same address.
- A production stage and an SES email sender.
