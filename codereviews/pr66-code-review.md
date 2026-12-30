## 🔄 Request changes: [PR #66 — Optional player accounts and cloud save sync](https://github.com/pkennedy5421/swarm-season/pull/66)

Reviewed `cursor/player-accounts-sync-8181` at `e8a3732` against `main` at `4ae4198`. The conditional DynamoDB writes and the separation of sync decisions from the UI are good foundations. The current conflict path can still lose purchased Credits, even when the server correctly rejects a stale write.

### 🔴 Blocking

**1. Overlapping purchase histories can permanently lose a paid pack.** `src/account/sync.ts:163–184`, `src/monetization/ledger.ts:194–212`

I used the game's pack grants with an empty common ledger. Both devices received the same 1,200-Credit Pocket. One also received a 14,500-Credit Crate and the other a 6,600-Credit Pouch. Keeping the Crate save added **zero** Credits but recorded all three IDs. The total was 15,700 instead of 22,300. Replaying the Pouch returned zero because its ID was already marked granted.

Subtracting totals cannot recover amounts when each side has unique transactions and they also share a new one. Preserve each transaction's actual grant, including the amount quoted at purchase time, and merge by ID. For older histories with ambiguous totals, keep the conflict unresolved until the grants can be reconciled. Test both choices, reload, and replay all three IDs.

**2. A rejected cloud choice is recorded as a successful match.** `src/account/service.ts:397–440`

`carryPurchases()` mutates `remote` when the player chooses the cloud yard. If the PUT fails, the fallback fingerprint is computed from that modified object, not the original server revision. Unlike the normal push path, `resolve()` also ignores the current save returned with HTTP 409.

I chose cloud revision 2 with a local 1,200-Credit pack and simulated a 409 from revision 3. The chooser closed, the merged save was marked clean against revision 2, and the next sync loaded revision 3 with **zero purchased Credits** and no prompt.

Keep an immutable copy of the server revision. On 409, rerun the decision against the returned save, including the newer-version guard. On offline or server failure, preserve the choice as pending and never record a match for an unacknowledged merge. Test 409 and offline failures through reload.

**3. A local change during conflict resolution can be overwritten.** `src/account/service.ts:401–439`, `src/account/view.ts:78–80, 277`

`resolve()` hides the chooser before awaiting the PUT, without registering the operation in `syncing` or setting `working`. It later installs the snapshot taken before that request. I delayed the PUT, saved a newly cleared 1,200-Credit purchase, then completed the request. The replacement save contained neither the Credits nor the transaction ID.

Serialize resolution with other sync operations and keep the chooser busy until completion. Recheck the local snapshot before replacement; if it changed, reconcile those changes against the acknowledged revision. Include a delayed purchase callback in the test, since disabling buttons alone cannot prevent it.

**4. A stale tab can overwrite the active tab's save.** `src/account/service.ts:293–306, 384–393, 397–439`, `src/save.ts:138–151`

`runSync()` checks `savesBlocked()` before fetching, but `replaceSave()` writes unconditionally. I started a GET at wave 15, called `blockSaves()` as the storage-event handler does, then returned a wave 30 cloud save. The blocked tab replaced the slot with wave 30. A chooser left open during a tab takeover can also proceed.

Check ownership immediately before applying a response, resolving a choice, and writing the slot. Make `replaceSave()` refuse already-blocked writes. Test a second tab taking ownership during both GET and conflict resolution; the old tab must leave the save and sync metadata untouched.

**5. Account enrollment contradicts the game's child and privacy disclosures.** `src/main.ts:218–229, 294–308, 1997–2000`, `src/account/view.ts:224–241`, `site/privacy.html:35–38, 75–78, 207–212`, `site/terms.html:77–79`

The sign-in button checks only whether accounts are configured. The native under-13 answer does not restrict enrollment, and ordinary web play does not run the ad age gate. The account form requests email and password, while the published copy says there are no accounts, progress stays on-device, and children are not asked for personal information.

Before enabling enrollment for this audience, define and enforce an age-appropriate account flow, including provider sign-in and returning sessions. Update the Terms and Privacy Policy, effective dates, cloud retention/deletion details, and RevenueCat linkage. Verify guest play remains available. This finding is based on the code and disclosures, not a legal determination.

### 🟡 Important

**6. Keeping local can undo an ownership-only merge.** `src/account/service.ts:405–431`, `src/account/sync.ts:169–175`

The `carried === 0` shortcut means no Credits were added, not that the save is unchanged. With only Remove ads on the cloud side, I observed the merge upload `removeAdsOwned: true`, leave local ownership false, then upload false on the next autosave. Compare the full merged state with the original and apply changed ownership or cosmetics locally before declaring it synced. Test a cosmetic-only merge too.

**7. A failed replacement disables subsequent local saves.** `src/save.ts:138–146`

I simulated a storage write failure and restored storage. `replaceSave()` returned false, but the next normal write still returned `blocked`. Set the reload guard only after the slot write succeeds, preserving any pre-existing block. Test quota exhaustion followed by a successful local save without reloading.

**8. Checkout can proceed after RevenueCat account linking fails.** `src/monetization/controller.ts:230–236, 268–300`

With a fake store that failed the initial login, the store became `ready`. Reopening it and buying a pack produced one link attempt followed by checkout, with no retry. A purchase can therefore go to the previous or anonymous store identity. Track pending identity changes, retry on resume or Store open, and wait for the intended identity before checkout. Test failed login and logout, including a switch while linking.

**9. The native config fetch lacks the cross-origin setup documented for the apps.** `src/account/config.ts:20–25`, `infra/lib/swarm-season-stack.ts:57–63, 76–101`, `infra/README.md` (“Player accounts”)

The native setup fetches `https://dev.swarmseasons.com/account-config.json` from a Capacitor origin. The Lambda handles CORS for the save API, but the config is a separate CloudFront/S3 response. The stack declares neither a response headers policy nor bucket CORS for that file. With standard WebView fetch, a rejected config read silently hides sign-in. Serve the public config with appropriate cross-origin headers or bundle it for native builds. Verify on both native origins; I did not test this on devices.

### Verification and limits

- Passed on Node 22: `sim-account-sync`, `sim-save`, `sim-integration`, `sim-monetization`, `sim-age`, and `sim-settings`.
- Application and infrastructure TypeScript checks, an in-memory Vite production build, Lambda syntax check, and `git diff --check` passed. GitHub reported no CI checks.
- Additional local checks used real ledger functions and the account service with in-memory storage, delayed responses, and fake store calls. The existing account simulation tests pure decisions and successful linking, not the asynchronous resolution and replacement paths above.
- No live account changes, AWS deployment, browser walkthrough, native build, or real purchases. The PR describes its deployed end-to-end test as covering an earlier build.
