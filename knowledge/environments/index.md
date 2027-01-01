# Environments

All stacks are in `us-east-1`. Each origin keeps its own saves. https://swarm-season.apps.grok.bot is a separate host that is not part of these stacks. It redirects visitors to the [dev stage](dev.md). That redirect does not copy grok.bot local saves onto AWS dev.

## Game stages

* [Dev stage](dev.md) - SwarmSeasonDevStack, the live development game stage at https://dev.swarmseasons.com with its own accounts and cloud saves.
* [QA stage](qa.md) - SwarmSeasonQaStack, the QA game stage for https://qa.swarmseasons.com, defined in CDK and created only on an approved first deploy.
* [Prod stage](prod.md) - SwarmSeasonProdStack, the production game origin served publicly at https://swarmseasons.com/play, with its data resources retained and protected.

## Site

* [Home site](site.md) - SwarmSeasonSiteStack, the apex and www owner that serves the marketing page, the legal pages, and the prod game at /play.
