---
type: Policy
title: Change approval
description: Which repository and release actions need Peter's explicit approval, which are never allowed, and that every pull request must bump the app version.
tags: [workflow, deploy, policy]
generated: { by: "grok-build/composer", at: "2027-01-02T14:10:00Z" }
sources:
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: mobile-release
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/docs/mobile-release.md
    title: Mobile release (Android and iOS)
---

# Never

- Push straight to `main`. Work on a feature branch and open a pull request.[^agents]
- Open a pull request that does not increase the app version in `package.json` as a major, minor, or enhancement bump. The third number of `MAJOR.MINOR.PATCH` is the enhancement tier.[^agents]
- Commit keystores, certificates, passwords, secrets, or AWS credentials, or put credentials in `dist/`.[^agents]
- Change the app ID `com.pkennedy.swarmseason`. It is the permanent store identity.[^agents]
- Submit a store listing from the repo.[^mobile-release]

# Only with explicit approval

- Merging a pull request, and publishing to https://swarm-season.apps.grok.bot.[^agents]
- Any `infra:deploy:*` command, including dev, QA, prod, and the site stack.[^agents]
- Starting an item from the enhancements list.[^agents]

Deploys follow [Promote a stage](../playbooks/promote-stage.md). Leave other stacks and the `swarmseasons.com` hosted zone alone.[^agents]

[^agents]: Swarm Seasons agent guide
[^mobile-release]: Mobile release (Android and iOS)
