---
okf_version: "0.3"
title: Swarm Seasons knowledge
description: Data assets, AWS environments, policies, playbooks, and balance metrics for the Swarm Seasons game; use it to answer questions about saves, cloud accounts, deploys, store releases, monetization rules, and simulation targets.
---

# Swarm Seasons knowledge

Swarm Seasons is a Vite, TypeScript, and Canvas game for phones and desktop, wrapped for Android and iOS with Capacitor. This bundle describes what the game stores, where it runs, the rules for changing it, and the targets its simulations enforce.

* [Data assets](datasets/index.md) - The game save, local storage keys, the per-stage Cognito pool and PlayerSaves table, and the monetization config.
* [APIs](apis/index.md) - The per-stage save API for cloud saves and account deletion.
* [Environments](environments/index.md) - The live dev and QA game stacks, the undeployed prod stack, and the home site stack.
* [Policies](policies/index.md) - Save migration, economy, purchase, ad, account, legal-page, ownership, and change-approval rules.
* [Playbooks](playbooks/index.md) - Promoting a stage, running the QA suite, adding a save version, and building store apps.
* [Metrics](metrics/index.md) - Difficulty win rates and economy pacing targets from the simulations.
