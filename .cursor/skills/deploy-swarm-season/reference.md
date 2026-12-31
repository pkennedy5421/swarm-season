# Deploy Swarm Seasons reference

Read [SKILL.md](SKILL.md) first. This file holds the longer command lists, smoke steps, and the report template.

## Environments

| Environment | Host | Stack | Build | Deploy |
| --- | --- | --- | --- | --- |
| grok.bot live | https://swarm-season.apps.grok.bot | none | `npm run build` | `publish-app` after Peter approves |
| AWS dev | https://dev.swarmseasons.com | `SwarmSeasonDevStack` | `npm run build` | `npm run infra:deploy:dev` |
| AWS QA | https://qa.swarmseasons.com | `SwarmSeasonQaStack` | `npm run build` | `npm run test:qa`, then `npm run infra:deploy:qa` |
| AWS prod | https://swarmseasons.com/play | `SwarmSeasonProdStack` | `npm run build` | QA first, then `npm run infra:deploy:prod`. `/play` also needs a later approved site-stack deploy after prod exists. |

Each AWS game stage has its own Cognito pool (`swarm-season-<stage>-players`), `PlayerSaves` table, S3 bucket, CloudFront distribution, ACM certificate, and Route 53 records. They share only the `swarmseasons.com` hosted zone (`Z0672804182O6NL9PF4L6`). Prod enables stack termination protection, Cognito and DynamoDB deletion protection, and RETAIN on the user pool, saves table, site bucket, and API logs.

Promotion order: dev, then `npm run test:qa` must pass before QA, then prod only after QA. Each AWS deploy or grok.bot publish still needs Peter's explicit approval.

## Confirm the release commit

```bash
git fetch origin main
git checkout main
git merge --ff-only origin/main
git rev-parse HEAD
git log -1 --format='%H %s'
git status -sb
```

`HEAD` must be the approved `origin/main` commit, the working tree must be clean, and the branch must be `main`. If Peter named a merge commit, confirm that commit is `HEAD` or an ancestor of `HEAD`. Do not deploy a feature branch.

## QA promotion suite

```bash
npm ci
npm run test:qa
```

`npm run test:qa` runs `npx tsc --noEmit`, `npm run build`, and every `scripts/sim-*.mjs` with `npx --yes tsx`. It runs `sim-difficulty.mjs` with no flags (all bands, six trials, targets enforced). Any failure exits non-zero. `tsx` is not a project dependency, so the suite passes `--yes` to keep `npx` from prompting.

For grok.bot or AWS **dev** only, the shorter check in SKILL.md is enough unless Peter asked for the full suite.

Current save version lives in `src/data.ts` (`SAVE_VERSION`). After a release that bumps it, a previous-version save loaded on the live site must come back as the new version, with progress kept.

## grok.bot publish

1. Confirm `npm run build` wrote `dist/`.
2. Serve that build locally, for example `npm run preview` at `http://127.0.0.1:4173`.
3. Publish the repo root as the existing public app `swarm-season`. Auto-Publish is on: the update is submitted without another confirmation and is not live until the publish result says so.
4. Wait until https://swarm-season.apps.grok.bot serves the new entry script from `dist/index.html`. The previous script name should stop being the live entry.
5. Confirm the live game chunk still contains the accounts loader (`account-config.json`) when that code is on `main`, and that `GET /account-config.json` is 404.
6. Open the live game. On the continue screen, wave result, and Seed Shed, there should be no Sign in or Account button.

`publish-app` packs the source folder and refuses more than 50 MB gzipped. `codereviews/**/*.png` is gitignored. Other screenshot PNGs stay off `main` and go on a never-merged screenshots branch.

Do not deploy AWS as part of a grok.bot-only publish, and do not publish grok.bot as part of an AWS-only deploy, unless Peter approved both.

## AWS deploy

Prerequisites: AWS CLI session, region `us-east-1`, CDK bootstrap already done. Check identity with `aws sts get-caller-identity` and do not print credentials.

```bash
npm ci
npm run infra:install
npm run --prefix infra build    # when infra/ changed
npm run infra:synth             # when infra/ changed; synthesizes every stack
```

Then the stage Peter approved:

```bash
npm run infra:diff:dev     # SwarmSeasonDevStack
npm run infra:diff:qa      # SwarmSeasonQaStack; requires a passing npm run test:qa
npm run infra:diff:prod    # SwarmSeasonProdStack; only after QA
```

Read the diff before deploying:

- Safe: web asset upload, CloudFront invalidation, Lambda code updates, additive resources.
- Stop: `[-]` removal or replacement of `AWS::Cognito::UserPool` / `PlayerPool` / `swarm-season-<stage>-players`.
- Stop: `[-]` removal or replacement of `AWS::DynamoDB::Table` / `PlayerSaves`.
- Stop: stack deletion, or a deploy of a tree that no longer contains the accounts stack.

If the diff is safe and Peter approved that stage:

```bash
npm run infra:deploy:dev
npm run infra:deploy:qa
npm run infra:deploy:prod
```

Each of those runs `scripts/deploy-stage.mjs`, which runs `npm run build` (web mode) and `cdk deploy` for that one stack with `--require-approval never`. It uploads `dist/` and writes `account-config.json` from the stack outputs.

QA (`qa.swarmseasons.com`) follows the existing `dev.swarmseasons.com` pattern. Prod still creates `prod.swarmseasons.com` on `SwarmSeasonProdStack`; the public game URL is https://swarmseasons.com/play after the site stack routes that path to the prod bucket. First deploy creates the ACM certificate and waits for DNS validation in the existing hosted zone. Cognito hosted-domain prefixes `swarm-season-qa-players` and `swarm-season-prod-players` must be unused. Do not deploy these stacks until Peter approves.

Do not run `npm run infra:deploy:site` unless Peter asked to publish https://swarmseasons.com. Deploy `SwarmSeasonProdStack` before a site-stack update that adds `/play`. `https://swarmseasons.com/` remains the marketing page.

If the AWS CLI is missing or the session expired (`aws login` required), stop and report the blocker. Ask before starting an interactive login.

When the deploy has to run on another machine, use a separate git worktree of the approved `main` SHA. Leave the original checkout, branch, and uncommitted work unchanged.

## Native builds

Native sign-in needs a deployed account config. Today `npm run account:native-config` reads the **dev** site:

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

### AWS (dev, QA, or prod)

- Prod public game URL is https://swarmseasons.com/play. `https://swarmseasons.com/` still returns the marketing page, and `/terms` plus `/privacy` still return the legal pages.
- `/account-config.json` is 200 and includes `userPoolId`, `clientId`, and `apiUrl`. Do not paste secret values into a report; those three fields are public client settings. On the apex this file is served from the prod bucket.
- Sign in (or Account, if a session is already stored) shows on Tap to continue, the wave result, and Seed Shed, for a player who is not under 13.
- Sign in with an existing account and confirm the cloud save still loads: same progress, no forced new game, no missing purchases. If no existing account is available, report that this check was not run.
- Confirm the Cognito pool id in `account-config.json` is unchanged from before the deploy, unless Peter approved a pool replacement.

## Report back

Include:

- The `main` commit SHA and subject that was released.
- Which targets were published or deployed, and which were skipped.
- grok.bot: live entry script name, whether the old script is gone, whether sign-in stayed hidden, save-migration result.
- AWS: stage, stack, hostname, CDK diff result for the Cognito pool and `PlayerSaves` (no delete/replace, or the destructive lines), whether deploy ran, live script name, whether `account-config.json` is still served, whether Sign in showed, whether an existing account save loaded.
- Check results: `tsc`, build, sims, and `npm run test:qa` when QA or prod was in scope.
- Blockers, especially a missing AWS session, a destructive diff, or QA not yet deployed before prod.
- Confirmation that `main` was not pushed to and nothing else was merged.

Do not include passwords, tokens, or AWS secret values.
