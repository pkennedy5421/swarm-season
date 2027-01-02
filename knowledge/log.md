# Bundle history

## 2027-01-02

* **Update**: Recorded in [Change approval](policies/change-approval.md) that every pull request must increase the app version in `package.json` as a major, minor, or enhancement bump, following the new rule in `AGENTS.md`. Native store versions and `SAVE_VERSION` stay separate.

## 2027-01-01

* **Update**: Noted that https://swarm-season.apps.grok.bot redirects visitors to the [dev stage](environments/dev.md), and that the redirect does not copy grok.bot local saves onto AWS dev. See [environments](environments/index.md) and [local storage keys](datasets/local-storage-keys.md).
* **Live sources**: Recorded live AWS identifiers for [dev](environments/dev.md), [QA](environments/qa.md), [prod](environments/prod.md), and the [home site](environments/site.md); added [Monetization config](datasets/monetization-config.md), [Legal pages](policies/legal-pages.md), and [Ownership named in the repo](policies/ownership.md); and recorded a partial simulation rerun on checkout `1a4cefe`. RevenueCat and AdMob dashboards were still unread. No concept is verified yet.
* **Creation**: Added the bundle with [data assets](datasets/index.md), the [save API](apis/save-api.md), [environments](environments/index.md), [policies](policies/index.md), [playbooks](playbooks/index.md), and [metrics](metrics/index.md), sourced from `AGENTS.md`, `README.md`, `docs/`, `infra/`, `src/data.ts`, `src/save.ts`, and the simulation scripts on `main` at `1e347da`. No concept is verified yet.
