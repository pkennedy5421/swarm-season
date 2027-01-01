---
type: AWS Environment
title: Home site
description: SwarmSeasonSiteStack, the apex and www owner that serves the marketing page, the legal pages, and the prod game at /play.
resource: https://swarmseasons.com
tags: [aws, environments, site, legal]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
---

`SwarmSeasonSiteStack` owns `swarmseasons.com` and `www.swarmseasons.com`: a private S3 bucket, CloudFront with Origin Access Control, an ACM certificate for both names, A and AAAA aliases, and a bucket deployment of `site/` plus `og.jpg` and `fonts/` from `public/`.[^infra-readme]

# Routes

| Path | Served from |
|---|---|
| `/` | The marketing page.[^infra-readme] |
| `/terms`, `/privacy` | `site/terms.html` and `site/privacy.html`, with or without a trailing slash.[^infra-readme] |
| `/play`, `/play/` | The [prod](prod.md) game's `index.html`. Game assets, `/account-config.json`, favicons, and app icons are also read from the prod bucket.[^infra-readme] |
| `www.*` | 301 redirect to the apex.[^infra-readme] |
| Missing pages | `site/404.html` with status 404.[^infra-readme] |

The app stores and the RevenueCat paywall link to `/terms` and `/privacy`, so keep those paths. When purchases, ads, saves, or data handling change, keep both pages accurate and update their effective dates. Deploy with `npm run infra:deploy:site` only when Peter asks or approves.[^infra-readme][^agents] Deploy prod before a site-stack update that adds `/play`.[^infra-readme]

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^agents]: Swarm Seasons agent guide
