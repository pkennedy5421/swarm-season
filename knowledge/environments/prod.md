---
type: AWS Environment
title: Prod stage
description: SwarmSeasonProdStack, the production game origin served publicly at https://swarmseasons.com/play, with its data resources retained and protected.
resource: https://swarmseasons.com/play
tags: [aws, environments, prod]
generated: { by: "grok-build/claude-opus-5.5", at: "2027-01-01T18:40:48Z" }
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
---

`SwarmSeasonProdStack` in `us-east-1` is the game origin for the public URL https://swarmseasons.com/play. The stack still owns `prod.swarmseasons.com`.[^infra-readme] The [site stack](site.md) serves `/play` from the prod game bucket and depends on this stack.[^cdk-app]

Prod has termination protection.[^cdk-app] Its [player pool](../datasets/player-pool.md) and [PlayerSaves](../datasets/player-saves-table.md) table have deletion protection and RETAIN, and its site bucket and API logs are also retained.[^stack][^infra-readme] The prod pool and save API also accept the apex `https://swarmseasons.com` origin and the `/play` callback URLs.[^stack]

Prod is last in the [promotion order](../playbooks/promote-stage.md): deploy it only after QA, and deploy it before any site-stack change that adds `/play`. Run `npm run infra:deploy:prod` only when Peter asks or approves. A prod deploy invalidates the apex CloudFront cache.[^agents][^infra-readme]

[^infra-readme]: Swarm Seasons AWS hosting (CDK)
[^stack]: infra/lib/swarm-season-stack.ts
[^cdk-app]: infra/bin/swarm-season.ts
[^agents]: Swarm Seasons agent guide
