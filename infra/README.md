# Swarm Season AWS hosting (CDK)

Two stacks in `us-east-1`:

- `SwarmSeasonDevStack` serves the web build at https://dev.swarmseasons.com.
- `SwarmSeasonSiteStack` serves the home site in `site/` at https://swarmseasons.com: a landing page, the
  [Terms of Use](https://swarmseasons.com/terms), and the [Privacy Policy](https://swarmseasons.com/privacy).
  See [Home site](#home-site-swarmseasonscom).

## Dev site (dev.swarmseasons.com)

| Resource | Purpose |
|----------|---------|
| S3 bucket | Private, encrypted, TLS-only storage for `dist/` |
| CloudFront | Serves the bucket over HTTPS through Origin Access Control |
| ACM certificate | DNS-validated certificate for `dev.swarmseasons.com` |
| Route 53 records | A and AAAA aliases for `dev` in the existing `swarmseasons.com` hosted zone |
| Bucket deployment | Uploads `dist/` and invalidates `/*` on each deploy |

The site is public and has no backend. The deploy Lambda and auto-delete handler are CDK helpers that run only during stack changes.

## Prerequisites

1. An AWS CLI session: `aws sts get-caller-identity`, or `aws login` if it has expired.
2. A CDK bootstrap in the account's `us-east-1`: `npx cdk bootstrap aws://<account>/us-east-1` from `infra/`, once.

## Deploy

From the repo root:

```bash
npm ci
npm run infra:install
npm run infra:diff:dev     # builds the game, then shows the planned changes
npm run infra:deploy:dev   # builds the game and deploys only SwarmSeasonDevStack
```

`npm run infra:synth` writes the CloudFormation template to `infra/cdk.out/` without deploying. `npm run --prefix infra build` type-checks this code.

## Outputs

| Output | Value |
|--------|-------|
| `DeployStage` | `dev` |
| `SiteUrl` | `https://dev.swarmseasons.com` |
| `CloudFrontUrl` | The distribution's `cloudfront.net` URL |
| `SiteBucketName` | The S3 bucket holding the web build |

Deleting the stack also deletes its bucket and the `dev` DNS records. The hosted zone stays.

## Home site (swarmseasons.com)

`SwarmSeasonSiteStack` mirrors the dev stack: a private S3 bucket, CloudFront with Origin Access Control, an ACM
certificate for `swarmseasons.com` and `www.swarmseasons.com`, A and AAAA aliases for both names, and a bucket
deployment. It uploads `site/` plus `og.jpg` and `fonts/` from `public/`, so the landing page shares the game's link
preview art and fonts.

A CloudFront Function redirects `www` to the apex with a 301 and serves `/terms` and `/privacy` (with or without a
trailing slash) from `terms.html` and `privacy.html`. Missing pages return `site/404.html` with status 404.

The app stores and the RevenueCat paywall link to https://swarmseasons.com/terms and
https://swarmseasons.com/privacy, so keep those paths. When either policy changes, update its effective date.

```bash
npm run infra:diff:site     # builds the game (the CDK app needs dist/), then shows the planned changes
npm run infra:deploy:site   # deploys only SwarmSeasonSiteStack
```

Outputs: `SiteUrl`, `TermsUrl`, `PrivacyUrl`, `CloudFrontUrl`, and `SiteBucketName`. Deleting the stack removes the
apex and `www` records.
