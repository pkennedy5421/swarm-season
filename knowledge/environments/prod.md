---
type: AWS Environment
title: Prod stage
description: SwarmSeasonProdStack, the CDK definition for the production game origin at https://swarmseasons.com/play; the stack was not in the AWS account on 2027-01-01.
resource: https://swarmseasons.com/play
tags: [aws, environments, prod]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T19:11:53Z" }
sources:
  - id: infra-readme
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/README.md
    title: Swarm Seasons AWS hosting (CDK)
  - id: stack
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/lib/swarm-season-stack.ts
    title: infra/lib/swarm-season-stack.ts
  - id: cdk-app
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/infra/bin/swarm-season.ts
    title: infra/bin/swarm-season.ts
  - id: agents
    resource: https://github.com/pkennedy5421/swarm-season/blob/main/AGENTS.md
    title: Swarm Seasons agent guide
  - id: aws-live
    resource: AWS account 759256059140, CloudFormation and public DNS in us-east-1, queried 2027-01-01
    title: Live prod stack check
---

`SwarmSeasonProdStack` in `us-east-1` is defined in CDK as the game origin for the public URL https://swarmseasons.com/play. The stack is meant to own `prod.swarmseasons.com`.[^infra-readme] The [site stack](site.md) is written to serve `/play` from the prod game bucket and to depend on this stack.[^cdk-app]

On 2027-01-01 CloudFormation reported that `SwarmSeasonProdStack` does not exist. `prod.swarmseasons.com` did not resolve, and there was no prod `PlayerSaves` table or `swarm-season-prod-players` pool.[^aws-live] The intended public URL https://swarmseasons.com/play returned HTTP 404.[^aws-live]

When the stack is created, the CDK app gives it termination protection.[^cdk-app] Its [player pool](../datasets/player-pool.md) and [PlayerSaves](../datasets/player-saves-table.md) table are defined with deletion protection and RETAIN, and its site bucket and API logs are also retained.[^stack][^infra-readme] The prod pool and save API are defined to accept the apex `https://swarmseasons.com` origin and the `/play` callback URLs.[^stack]

Prod is last in the [promotion order](../playbooks/promote-stage.md): deploy it only after QA, and deploy it before any site-stack change that adds `/play`. Run `npm run infra:deploy:prod` only when Peter asks or approves. A prod deploy is meant to invalidate the apex CloudFront cache.[^agents][^infra-readme]

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^stack]: infra/lib/swarm-season-stack.ts
[^cdk-app]: infra/bin/swarm-season.ts
[^agents]: Swarm Seasons agent guide
[^aws-live]: Live prod stack check
