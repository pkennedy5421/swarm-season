---
type: Policy
title: Ownership named in the repo
description: The repo names Peter as the person who approves deploys, listing copy, and remaining store setup; it does not name an owner for each knowledge area.
tags: [ownership, workflow, policy]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: store-listing
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/store-listing.md
    title: Store listing copy
  - id: mobile-release
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/mobile-release.md
    title: Mobile release (Android and iOS)
  - id: monetization-doc
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/monetization.md
    title: Purchases and ads (Android and iOS)
  - id: legal
    resource: /policies/legal-pages.md
    title: Legal pages
---

No source in this repo assigns a named owner to each OKF concept, AWS resource, or dashboard. The claims below are only the ownership statements the docs do make.

# Named owner

| Area | What the source says |
|---|---|
| Deploys and publishes | Merge, grok.bot publish, and every `infra:deploy:*` command need the user's explicit approval. The AWS and store docs call that person Peter.[^agents] |
| Store listing | Peter still supplies keywords approval, copyright and seller name, screenshots, privacy and rating answers, App Review contact, and IAP screenshots. He files the privacy forms.[^store-listing] |
| Mobile release leftovers | Peter still captures device screenshots and files the privacy forms. The owner still has to fill the unfinished Terms fields.[^mobile-release] |
| RevenueCat, AdMob, App Store, and Play setup | The monetization doc has a section "What Peter must set up".[^monetization-doc] |

# Not recorded

- No source names an owner for the [PlayerSaves](../datasets/player-saves-table.md) tables, the [player pools](../datasets/player-pool.md), or the [save API](../apis/save-api.md).
- No source names a review cycle or `stale_after` date for these concepts.
- The remaining legal-name, mailing-address, and governing-state fields are listed on [Legal pages](legal-pages.md).[^legal]

[^agents]: Swarm Seasons agent guide
[^store-listing]: Store listing copy
[^mobile-release]: Mobile release (Android and iOS)
[^monetization-doc]: Purchases and ads (Android and iOS)
[^legal]: Legal pages
