# Deploy Swarm Season reference

Read [SKILL.md](SKILL.md) first. This file holds the longer command lists, smoke steps, and the report template.

## Confirm the release commit

```bash
git fetch origin main
git checkout main
git merge --ff-only origin/main
git rev-parse HEAD
git log -1 --format='%H %s'
git status -sb
```

`HEAD` must be the approved `origin/main` commit, the working tree must be clean, and the branch must be `main`. If the user named a merge commit, confirm that commit is `HEAD` or an ancestor of `HEAD`. Do not deploy a feature branch.

## Install, typecheck, build, sims

```bash
npm ci
npx tsc --noEmit
npm run build
npx tsx scripts/sim-save.mjs
npx tsx scripts/sim-integration.mjs
npx tsx scripts/sim-account-sync.mjs
npx tsx scripts/sim-account-service.mjs
```

For a full release of `main`:

```bash
failed=0
for f in scripts/sim-*.mjs; do npx tsx "$f" || { echo "FAILED: $f"; failed=1; }; done
test "$failed" -eq 0
```

`sim-difficulty.mjs` can take many minutes. `tsx` is not a project dependency; run simulations with `npx tsx`.

Current save version lives in `src/data.ts` (`SAVE_VERSION`). After a release that bumps it, a previous-version save loaded on the live site must come back as the new version, with progress kept.

## grok.bot publish

1. Confirm `npm run build` wrote `dist/`.
2. Serve that build locally, for example `npm run preview` at `http://127.0.0.1:4173`.
3. Publish the repo root as the existing public app `swarm-season`. Auto-Publish is on: the update is submitted without another confirmation and is not live until the publish result says so.
4. Wait until https://swarm-season.apps.grok.bot serves the new entry script from `dist/index.html`. The previous script name should stop being the live entry.
5. Confirm the live game chunk still contains the accounts loader (`account-config.json`) when that code is on `main`, and that `GET /account-config.json` is 404.
6. Open the live game. On the continue screen, wave result, and Seed Shed, there should be no Sign in or Account button.

`publish-app` packs the source folder and refuses more than 50 MB gzipped. `codereviews/**/*.png` is gitignored. Other screenshot PNGs stay off `main` and go on a never-merged screenshots branch.

Do not deploy AWS as part of a grok.bot-only publish, and do not publish grok.bot as part of an AWS-only deploy, unless the user approved both.

## AWS dev deploy

Prerequisites: AWS CLI session, region `us-east-1`, CDK bootstrap already done. Check identity with `aws sts get-caller-identity` and do not print credentials.

```bash
npm ci
npm run infra:install
npm run --prefix infra build    # when infra/ changed
npm run infra:synth             # when infra/ changed
npm run infra:diff:dev          # builds the web game, then diffs SwarmSeasonDevStack
```

Read the diff before deploying:

- Safe: web asset upload, CloudFront invalidation, Lambda code updates, additive resources.
- Stop: `[-]` removal or replacement of `AWS::Cognito::UserPool` / `PlayerPool` / `swarm-season-dev-players`.
- Stop: `[-]` removal or replacement of `AWS::DynamoDB::Table` / `PlayerSaves`.
- Stop: stack deletion, or a deploy of a tree that no longer contains the accounts stack. That path deletes the pool and the saves table.

If the diff is safe and the user approved the deploy:

```bash
npm run infra:deploy:dev
```

That runs `scripts/deploy-stage.mjs dev`, which runs `npm run build` (web mode) and `cdk deploy SwarmSeasonDevStack --require-approval never`. It uploads `dist/` and writes `account-config.json` from the stack outputs.

Do not run `npm run infra:deploy:site` unless the user asked to publish https://swarmseasons.com.

If the AWS CLI is missing or the session expired (`aws login` required), stop and report the blocker. Ask before starting an interactive login.

When the deploy has to run on another machine, use a separate git worktree of the approved `main` SHA. Leave the original checkout, branch, and uncommitted work unchanged.

## Native builds

Native sign-in needs the deployed dev config:

```bash
npm run account:native-config    # writes gitignored .env.native.local
npm run build:native             # vite build --mode native
npm run cap:sync                 # or ios:sync / android:build
```

Without `.env.native.local`, the apps hide sign-in. Do not commit `.env.native.local`, keystores, or passwords. iOS builds need a Mac with Xcode. Details: [docs/mobile-release.md](../../../docs/mobile-release.md).

## Smoke test

Use a real browser against the live URL, not only `curl`.

### Both sites

1. `GET /` returns the game HTML and a new `assets/index-*.js` entry.
2. The canvas loads and the continue screen, a wave, or Seed Shed is usable.
3. Load a save whose `version` is older than current `SAVE_VERSION`. After reload, `localStorage["swarm-season-save"]` has the current version and the same wave, Credits, and yard progress.
4. Reload again and confirm the migrated save stays.

`npx tsx scripts/debug-everything-save.mjs` can print a filled save. Its header explains how to load it. For a migration check, set that save's `version` back to the previous number before loading it.

### grok.bot

- `/account-config.json` is 404 (or the SPA HTML fallback that fails to parse).
- Sign in stays hidden.
- The live entry script is no longer the previous publish's filename.

### AWS dev

- `/account-config.json` is 200 and includes `userPoolId`, `clientId`, and `apiUrl`. Do not paste secret values into a report; those three fields are public client settings.
- Sign in (or Account, if a session is already stored) shows on Tap to continue, the wave result, and Seed Shed, for a player who is not under 13.
- Sign in with an existing account and confirm the cloud save still loads: same progress, no forced new game, no missing purchases. If no existing account is available, report that this check was not run.
- Confirm the Cognito pool id in `account-config.json` is unchanged from before the deploy, unless the user approved a pool replacement.

## Report back

Include:

- The `main` commit SHA and subject that was released.
- Which targets were published or deployed, and which were skipped.
- grok.bot: live entry script name, whether the old script is gone, whether sign-in stayed hidden, save-migration result.
- AWS dev: CDK diff result for the Cognito pool and `PlayerSaves` (no delete/replace, or the destructive lines), whether deploy ran, live script name, whether `account-config.json` is still served, whether Sign in showed, whether an existing account save loaded.
- Check results: `tsc`, build, sims.
- Blockers, especially a missing AWS session or a destructive diff.
- Confirmation that `main` was not pushed to and nothing else was merged.

Do not include passwords, tokens, or AWS secret values.
