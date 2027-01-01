---
type: AWS Environment
title: Home site
description: SwarmSeasonSiteStack, the live apex and www owner that serves the marketing page and the legal pages; /play returned 404 on 2027-01-01.
resource: https://swarmseasons.com
tags: [aws, environments, site, legal]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: aws-live
    resource: AWS account 759256059140, CloudFormation stack SwarmSeasonSiteStack in us-east-1, queried 2027-01-01
    title: Live SwarmSeasonSiteStack
  - id: live-site
    resource: https://swarmseasons.com
    title: Public swarmseasons.com on 2027-01-01
  - id: legal
    resource: /policies/legal-pages.md
    title: Legal pages
---

`SwarmSeasonSiteStack` owns `swarmseasons.com` and `www.swarmseasons.com`: a private S3 bucket, CloudFront with Origin Access Control, an ACM certificate for both names, A and AAAA aliases, and a bucket deployment of `site/` plus `og.jpg` and `fonts/` from `public/`.[^infra-readme]

On 2027-01-01 the stack status was `UPDATE_COMPLETE`, last updated `2026-12-28T23:19:23Z`. Its outputs were `SiteUrl`, `TermsUrl`, `PrivacyUrl`, `CloudFrontUrl`, and `SiteBucketName`. There was no `PlayUrl` output.[^aws-live] The live site bucket was `swarmseasonsitestack-sitebucket397a1860-l9n7n9l5eyxn`, and the CloudFront URL was `https://d9oon6937nmeb.cloudfront.net`.[^aws-live]

# Routes

| Path | Intended source | Live result on 2027-01-01 |
|---|---|---|
| `/` | The marketing page.[^infra-readme] | HTTP 200.[^live-site] |
| `/terms`, `/privacy` | `site/terms.html` and `site/privacy.html`.[^infra-readme] | HTTP 200. See [Legal pages](../policies/legal-pages.md).[^live-site][^legal] |
| `/play`, `/play/` | The [prod](prod.md) game's `index.html`.[^infra-readme] | HTTP 404. Prod is not deployed.[^live-site] |
| `www.*` | 301 redirect to the apex.[^infra-readme] | Not rechecked in this update. |
| Missing pages | `site/404.html` with status 404.[^infra-readme] | `/play` returned the site 404 page.[^live-site] |

The app stores and the RevenueCat paywall link to `/terms` and `/privacy`, so keep those paths. When purchases, ads, saves, or data handling change, keep both pages accurate and update their effective dates. Deploy with `npm run infra:deploy:site` only when Peter asks or approves.[^infra-readme][^agents] Deploy prod before a site-stack update that adds `/play`.[^infra-readme]

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^agents]: Swarm Seasons agent guide
[^aws-live]: Live SwarmSeasonSiteStack
[^live-site]: Public swarmseasons.com on 2027-01-01
[^legal]: Legal pages
