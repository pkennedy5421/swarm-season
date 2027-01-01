# Environments

All stacks are in `us-east-1`, AWS account `759256059140`. Live stack state was checked on 2027-01-01. Each origin keeps its own saves. https://swarm-season.apps.grok.bot is a separate host that is not part of these stacks. It redirects visitors to the [dev stage](dev.md). That redirect does not copy grok.bot local saves onto AWS dev.

## Game stages

* [Dev stage](dev.md) - SwarmSeasonDevStack, the live development game stage at https://dev.swarmseasons.com with its own accounts and cloud saves.
* [QA stage](qa.md) - SwarmSeasonQaStack, the live QA game stage at https://qa.swarmseasons.com with its own accounts and cloud saves.
* [Prod stage](prod.md) - SwarmSeasonProdStack, the CDK definition for the production game origin at https://swarmseasons.com/play; the stack was not in the AWS account on 2027-01-01.

## Site

* [Home site](site.md) - SwarmSeasonSiteStack, the live apex and www owner that serves the marketing page and the legal pages; /play returned 404 on 2027-01-01.
