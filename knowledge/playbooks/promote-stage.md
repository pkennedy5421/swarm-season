---
type: Playbook
title: "Deploy: promote a build from dev to QA to prod"
description: Use this playbook when Peter has approved deploying the current checkout to an AWS game stage.
tags: [deploy, aws, playbook]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
sources:
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
---

# Trigger

Peter explicitly asks for or approves a deploy of [dev](../environments/dev.md), [QA](../environments/qa.md), [prod](../environments/prod.md), or the [home site](../environments/site.md). Without that approval, stop; see [Change approval](../policies/change-approval.md).

# Steps

1. Confirm an AWS CLI session with `aws sts get-caller-identity`, or run `aws login` if it has expired.[^infra-readme]
2. Run `npm ci` and `npm run infra:install`.[^infra-readme]
3. After any infrastructure change, run `npm run --prefix infra build` and `npm run infra:synth`.[^agents]
4. Run the matching diff, for example `npm run infra:diff:dev`. On dev or QA, look for `[-]` removals of the user pool or saves table; removing them deletes every account and cloud save on that stage.[^agents]
5. Deploy **dev** with `npm run infra:deploy:dev`.[^agents]
6. Run the [QA promotion suite](qa-promotion-suite.md) with `npm run test:qa`. It must pass before QA.[^agents]
7. Deploy **QA** with `npm run infra:deploy:qa`.[^agents]
8. Deploy **prod** with `npm run infra:deploy:prod`, only after QA. Deploy prod before a site-stack update that adds `/play`.[^agents]
9. Deploy the site stack with `npm run infra:deploy:site` only when Peter asks or approves.[^agents]

`scripts/deploy-stage.mjs` builds the current checkout, replaces that stage's site, and applies changes without a confirmation prompt, so review the diff first.[^agents]

[^agents]: Swarm Seasons agent guide
[^infra-readme]: Swarm Seasons AWS hosting (CDK)
