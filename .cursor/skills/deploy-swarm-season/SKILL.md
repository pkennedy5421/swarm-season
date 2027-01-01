---
name: deploy-swarm-season
description: >-
  Deploys or publishes Swarm Seasons after Peter explicitly approves. Use when
  asked to deploy, publish, or release the game, including grok.bot
  (https://swarm-season.apps.grok.bot), AWS dev (https://dev.swarmseasons.com),
  AWS QA (https://qa.swarmseasons.com), AWS prod (https://swarmseasons.com/play),
  SwarmSeasonDevStack, SwarmSeasonQaStack, SwarmSeasonProdStack, native app
  builds, or account-config.json sign-in. Covers main-only releases, the
  promotion order, web vs native build modes, CDK diff safety, and the
  post-deploy smoke test.
---

# Deploy Swarm Seasons

Use this when Peter asks to deploy, publish, or release Swarm Seasons. Commands, smoke steps, and the report template are in [reference.md](reference.md). Existing docs: [AGENTS.md](../../../AGENTS.md), [infra/README.md](../../../infra/README.md), [docs/accounts.md](../../../docs/accounts.md), [docs/mobile-release.md](../../../docs/mobile-release.md).

## Approval and source

- Deploy or publish only after Peter **explicitly** asks or approves that release. Do not treat a merged PR as approval.
- Release from an up-to-date `main` checkout. Fetch `origin/main`, confirm `HEAD` matches the approved commit, and do not publish a feature branch.
- Do not merge, push to `main`, or deploy `SwarmSeasonSiteStack` unless Peter asked for that separately.
- Each origin keeps its own saves. Publishing grok.bot does not update AWS, and deploying one AWS stage does not update another.
- Keep AWS credentials, keystores, and tokens out of the repo and out of `dist/`. Do not print secrets.

## Environments

| Environment | Host | Stack | Build mode |
| --- | --- | --- | --- |
| grok.bot live | https://swarm-season.apps.grok.bot (redirects to AWS dev) | none (publish-app) | `npm run build` |
| AWS dev | https://dev.swarmseasons.com | `SwarmSeasonDevStack` | `npm run build` |
| AWS QA | https://qa.swarmseasons.com | `SwarmSeasonQaStack` | `npm run build` |
| AWS prod | https://swarmseasons.com/play | `SwarmSeasonProdStack` plus `SwarmSeasonSiteStack` | `npm run build` |
| Home site | https://swarmseasons.com | `SwarmSeasonSiteStack` | `site/` (separate approval) |

AWS stacks are in `us-east-1`. Dev and QA follow `<stage>.swarmseasons.com`. Prod's public game URL is https://swarmseasons.com/play; `SwarmSeasonSiteStack` keeps `/` as the marketing page and remains the apex and www owner. `prod.swarmseasons.com` stays the prod stack hostname. Native apps use `npm run build:native` (`vite build --mode native`), not the web deploys above.

## Promotion order

1. AWS **dev**, only with Peter's explicit approval.
2. `npm run test:qa` must pass (tsc, production build, every `scripts/sim-*.mjs` including full `sim-difficulty`). Then AWS **QA**, only with Peter's explicit approval.
3. AWS **prod** only after QA is deployed and verified, and only with Peter's explicit approval. Deploy `SwarmSeasonProdStack` before any `SwarmSeasonSiteStack` update that serves `/play`.

grok.bot publish is a separate approval. It is not a substitute for QA or prod.

## Hosts and sign-in

Sign-in appears only when the game can load account settings:

| Host or build | Sign-in |
| --- | --- |
| https://dev.swarmseasons.com, https://qa.swarmseasons.com, https://prod.swarmseasons.com, https://swarmseasons.com/play | Shows once that game host is deployed. CDK writes `/account-config.json` next to the web build. On the apex, `/account-config.json` is read from the prod bucket. |
| https://swarm-season.apps.grok.bot | Redirects to https://dev.swarmseasons.com. After the redirect, sign-in follows AWS dev. |
| Local `npm run dev` | Hidden, unless a Store demo flag is in use. |
| iOS / Android | Hidden unless `npm run account:native-config` ran and the app was built with `vite build --mode native`. |

A missing or unreadable `account-config.json` hides sign-in. Do not bake the web config into the grok.bot or AWS web build.

## Checks before a release

From the `main` checkout:

1. `npm ci`
2. `npm run test:qa` before QA or prod. For a grok.bot or AWS **dev** release, at least `npx tsc --noEmit`, `npm run build`, and the simulations that match the change. Always include `sim-save.mjs`, `sim-integration.mjs`, `sim-account-sync.mjs`, and `sim-account-service.mjs` when saves or accounts changed.
3. AWS only: `npm run infra:install`, then the stage's `infra:diff:*`. Review the whole diff. **Stop and do not deploy** if it deletes or replaces the Cognito user pool or the DynamoDB table `PlayerSaves`. Dev and QA pools and tables use removal policy DESTROY. Prod retains those resources and enables deletion protection; still stop on any replacement. Also stop if the diff would destroy the stack.

If `infra/` changed, also run `npm run --prefix infra build` and `npm run infra:synth`.

## grok.bot publish

Target: https://swarm-season.apps.grok.bot (`swarm-season`, public). Auto-Publish is on, so an approved update goes to production without a second confirmation. It is not live until the publish result says so.

- Work from the approved `main` commit. The publish packs the source tree, not a feature branch.
- `publish-app` refuses a folder over 50 MB gzipped. Keep screenshot PNGs off `main`.
- Have `npm run build` passing, then publish. After it is live, confirm https://swarm-season.apps.grok.bot sends a visitor to https://dev.swarmseasons.com.
- The redirect does not move grok.bot local saves onto AWS dev. Those saves remain on the grok.bot origin.

## AWS deploy

Use the existing AWS CLI session. If it is missing or expired, stop and report that. Do not start `aws login` unless Peter confirmed it.

```bash
aws sts get-caller-identity
npm ci
npm run infra:install
npm run infra:diff:dev    # or infra:diff:qa / infra:diff:prod
npm run infra:deploy:dev  # or infra:deploy:qa / infra:deploy:prod
```

Each deploy rebuilds with `npm run build` and deploys only that stack. Leave other stacks and the `swarmseasons.com` hosted zone alone. After deploy, `/account-config.json` must still return 200 so sign-in stays available.

QA and prod stacks are prepared in CDK. Do not create them until Peter approves that first deploy. First deploy of a new hostname waits on ACM DNS validation in the existing hosted zone.

`https://swarmseasons.com/` stays the marketing page. After prod exists, a separately approved `SwarmSeasonSiteStack` deploy can route `/play` and the game root paths to the prod bucket. Do not deploy the site stack for `/play` until `SwarmSeasonProdStack` exists. A prod deploy invalidates the apex CloudFront cache so `/play` picks up the new build.

## Smoke test

After each live host is actually serving the new build:

- The game loads (canvas and the continue / shed UI).
- A save from the previous `SAVE_VERSION` migrates and keeps progress.
- grok.bot: opening the game URL lands on https://dev.swarmseasons.com. grok.bot local saves are not copied by that redirect.
- AWS: Sign in shows; `/account-config.json` is present; an existing signed-in account save still loads on that stage.
- Apex: `https://swarmseasons.com/` is still the marketing page; `https://swarmseasons.com/play` loads the game after prod and the site stack are both deployed.

Then report as in [reference.md](reference.md).
