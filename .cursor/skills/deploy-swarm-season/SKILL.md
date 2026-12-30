---
name: deploy-swarm-season
description: >-
  Deploys or publishes Swarm Season after the user explicitly approves. Use when
  asked to deploy, publish, or release the game, including grok.bot
  (https://swarm-season.apps.grok.bot), the AWS dev site
  (https://dev.swarmseasons.com), SwarmSeasonDevStack, native app builds, or
  account-config.json sign-in. Covers main-only releases, web vs native build
  modes, CDK diff safety, and the post-deploy smoke test.
---

# Deploy Swarm Season

Use this when the user asks to deploy, publish, or release Swarm Season. Longer command lists, smoke steps, and the report template are in [reference.md](reference.md). Existing docs: [AGENTS.md](../../../AGENTS.md), [infra/README.md](../../../infra/README.md), [docs/accounts.md](../../../docs/accounts.md), [docs/mobile-release.md](../../../docs/mobile-release.md).

## Approval and source

- Deploy or publish only after the user **explicitly** asks or approves that release. Do not treat a merged PR as approval.
- Release from an up-to-date `main` checkout. Fetch `origin/main`, confirm `HEAD` matches the approved commit, and do not publish a feature branch or a checkout that is on another branch.
- Do not merge, push to `main`, or deploy `SwarmSeasonSiteStack` unless the user asked for that separately.
- Publishing grok.bot does not update https://dev.swarmseasons.com, and the reverse is also true. Each origin keeps its own saves.
- Keep AWS credentials, keystores, and tokens out of the repo and out of `dist/`. Do not print secrets.

## Hosts and sign-in

Sign-in appears only when the game can load account settings:

| Host or build | Sign-in |
| --- | --- |
| https://dev.swarmseasons.com | Shows. CDK writes `/account-config.json` next to the web build. |
| https://swarm-season.apps.grok.bot | Hidden. This host does not serve `account-config.json`. |
| Local `npm run dev` | Hidden, unless a Store demo flag is in use. |
| iOS / Android | Hidden unless `npm run account:native-config` ran and the app was built with `vite build --mode native`. |

A missing or unreadable `account-config.json` hides sign-in. Do not bake the web config into the grok.bot or AWS web build. Details: [docs/accounts.md](../../../docs/accounts.md) and [reference.md](reference.md).

## Build modes

Use Node 22.18 or newer.

- **Web (grok.bot and AWS dev):** `npm run build` (`tsc --noEmit && vite build`). AWS deploy uses this same mode through `scripts/deploy-stage.mjs`. Do not use `--mode native` for those sites.
- **Native apps:** `npm run account:native-config` (writes gitignored `.env.native.local` from the deployed dev `account-config.json`), then `npm run build:native` or the `cap:sync` / `ios:sync` / Android scripts. See [docs/mobile-release.md](../../../docs/mobile-release.md).

## Checks before a release

From the `main` checkout:

1. `npm ci`
2. `npx tsc --noEmit`
3. `npm run build`
4. Simulations: `npx tsx` on the `scripts/sim-*.mjs` files that match the change. For a full release, run every `scripts/sim-*.mjs`. Always include `sim-save.mjs`, `sim-integration.mjs`, `sim-account-sync.mjs`, and `sim-account-service.mjs` when saves or accounts changed.
5. AWS only: `npm run infra:install`, then `npm run infra:diff:dev`. Review the whole diff. **Stop and do not deploy** if it deletes or replaces the Cognito user pool (`PlayerPool` / `swarm-season-dev-players`) or the DynamoDB table `PlayerSaves`. Those resources use removal policy DESTROY; replacing them deletes every dev account and cloud save. Also stop if the diff would destroy the stack.

If `infra/` changed, also run `npm run --prefix infra build` and `npm run infra:synth`.

## grok.bot publish

Target: https://swarm-season.apps.grok.bot (`swarm-season`, public). Auto-Publish is on, so an approved update goes to production without a second confirmation. It is not live until the publish result says so.

- Work from the approved `main` commit. The publish packs the source tree, not a feature branch.
- `publish-app` refuses a folder over 50 MB gzipped. Keep screenshot PNGs off `main`. Put PR screenshots on a never-merged branch.
- Have `npm run build` passing and a local preview running, then publish. After it is live, confirm the served entry script changed and the new bundle matches this `main`.
- Expect `/account-config.json` to 404 and Sign in to stay hidden.

## AWS dev deploy

Target: https://dev.swarmseasons.com, stack `SwarmSeasonDevStack` in `us-east-1` only.

```bash
aws sts get-caller-identity
npm ci
npm run infra:install
npm run infra:diff:dev
npm run infra:deploy:dev
```

- Use the existing AWS CLI session. If it is missing or expired, stop and report that. Do not start `aws login` unless the user confirmed it.
- If this machine has no AWS session, use a machine that already has one. Do not change someone else's checkout; deploy from a separate worktree of the approved `main` commit.
- `npm run infra:deploy:dev` rebuilds with `npm run build` and deploys without a prompt. Leave other stacks and the `swarmseasons.com` hosted zone alone.
- After deploy, `/account-config.json` must still return 200 so sign-in stays available.

## Smoke test

After each live host is actually serving the new build:

- The game loads (canvas and the continue / shed UI).
- A save from the previous `SAVE_VERSION` migrates to the current version in `src/data.ts` and keeps progress.
- grok.bot: Sign in stays hidden; `/account-config.json` is absent.
- AWS dev: Sign in shows on the continue screen, wave result, or Seed Shed; `/account-config.json` is present.
- AWS dev: an existing signed-in account save still loads. Do not create throwaway accounts unless the user asked. Do not put passwords in the report.

Then report as in [reference.md](reference.md).
