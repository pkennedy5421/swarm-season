# Swarm Seasons AWS hosting (CDK)

Stacks in `us-east-1`. Game hostnames follow `<stage>.swarmseasons.com` in hosted zone `Z0672804182O6NL9PF4L6`:

| Stack | Hostname | Notes |
|-------|----------|-------|
| `SwarmSeasonDevStack` | https://dev.swarmseasons.com | Live. Destroying the stack deletes the pool and saves table. |
| `SwarmSeasonQaStack` | https://qa.swarmseasons.com | Defined in CDK. Not created until a first deploy is approved. |
| `SwarmSeasonProdStack` | https://swarmseasons.com/play | Public game URL. The stack still owns `prod.swarmseasons.com`. Termination protection, deletion protection, and RETAIN on the pool, saves table, site bucket, and API logs. |
| `SwarmSeasonSiteStack` | https://swarmseasons.com | Apex and www owner. `/` is the marketing page; `/play` serves the prod game. Also [Terms of Use](https://swarmseasons.com/terms) and [Privacy Policy](https://swarmseasons.com/privacy). See [Home site](#home-site-swarmseasonscom). |

Each game stack is a copy of the others: its own Cognito pool, `PlayerSaves` table, bucket, distribution, certificate, and DNS records. They share only the hosted zone. QA and prod are not deployed by merging this change.

Promotion order: deploy **dev**, run `npm run test:qa` until it passes, deploy **QA**, then deploy **prod**. Each deploy still needs explicit approval.

## Game site (`<stage>.swarmseasons.com`)

Shown for **dev**. QA and prod use the same resources with `qa` or `prod` in the names.

| Resource | Purpose |
|----------|---------|
| S3 bucket | Private, encrypted, TLS-only storage for `dist/` |
| CloudFront | Serves the bucket over HTTPS through Origin Access Control |
| ACM certificate | DNS-validated certificate for `dev.swarmseasons.com` |
| Route 53 records | A and AAAA aliases for `dev` in the existing `swarmseasons.com` hosted zone |
| Bucket deployment | Uploads `dist/` plus a generated `account-config.json`, and invalidates `/*` on each deploy |
| Cognito user pool `swarm-season-dev-players` | Player accounts: email sign-up with a code now; Apple and Google once configured (below). Lite plan |
| Cognito domain `swarm-season-dev-players` | Hosted sign-in pages that Apple and Google return to |
| Cognito app client `swarm-season-dev-game` | Public client (no secret) used by the game |
| DynamoDB table `PlayerSaves` | One item per player: the whole save (including Settings) and its revision. On-demand. Physical table names are generated per stack. |
| Lambda `SaveApiHandler` | Node.js 22 on Arm, no dependencies (`lambda/save-api/index.mjs`). Logs kept one month |
| HTTP API `swarm-season-dev-saves` | `GET /save`, `PUT /save`, `DELETE /account`, all behind a Cognito JWT authorizer. Throttled to 20 requests/s |

The site itself is public. The deploy Lambda and auto-delete handler are CDK helpers that run only during stack changes. Prod does not create the auto-delete handler.

## QA promotion suite

```bash
npm run test:qa
```

Runs `npx tsc --noEmit`, `npm run build`, and every `scripts/sim-*.mjs` with `npx tsx`, including the full `sim-difficulty.mjs`. Any failure exits non-zero. Required before deploying QA or prod.

## Prerequisites

1. An AWS CLI session: `aws sts get-caller-identity`, or `aws login` if it has expired.
2. A CDK bootstrap in the account's `us-east-1`: `npx cdk bootstrap aws://<account>/us-east-1` from `infra/`, once.

## Deploy

From the repo root:

```bash
npm ci
npm run infra:install
npm run infra:diff:dev     # builds the game, then shows the planned changes
npm run infra:deploy:dev   # builds the game and deploys only SwarmSeasonDevStack
```

QA and prod use the same pattern: `infra:diff:qa` / `infra:deploy:qa` and `infra:diff:prod` / `infra:deploy:prod`. Do not run those deploys unless they were approved. First deploy of a new hostname creates an ACM certificate and waits for DNS validation in the existing hosted zone. Cognito domain prefixes `swarm-season-qa-players` and `swarm-season-prod-players` must still be free. Deploy `SwarmSeasonProdStack` before a site-stack change that serves `/play`. A prod deploy invalidates the apex CloudFront cache.

`npm run infra:synth` writes CloudFormation templates for every stack to `infra/cdk.out/` without deploying. `npm run --prefix infra build` type-checks this code.

## Outputs

Shown for **dev**. QA and prod emit the same names with their stage hostname, pool, and API. Prod's public game URL is https://swarmseasons.com/play.

| Output | Value |
|--------|-------|
| `DeployStage` | `dev` |
| `SiteUrl` | `https://dev.swarmseasons.com` |
| `CloudFrontUrl` | The distribution's `cloudfront.net` URL |
| `SiteBucketName` | The S3 bucket holding the web build |
| `UserPoolId`, `UserPoolClientId` | The player pool and the game's app client |
| `AuthDomain` | `swarm-season-dev-players.auth.us-east-1.amazoncognito.com` |
| `SaveApiUrl` | The save API's base URL |
| `AuthProviders` | Apple and Google providers in use, or `email only` |

Deleting the **dev** or **QA** stack also deletes its bucket, DNS records, the user pool and the saves table. The hosted zone stays. Deleting **prod** is blocked by termination protection; after that is turned off, the pool, saves table, site bucket, and API logs are retained.

## Player accounts

The game reads `/account-config.json`, which the deploy writes from the stack's resources, so there is nothing to bake into the build. Hosts without that file (local `npm run dev`) hide sign-in, and the game plays as before. https://swarm-season.apps.grok.bot redirects visitors to https://dev.swarmseasons.com, where sign-in is available. See [docs/accounts.md](../docs/accounts.md) for how syncing and conflicts work. Apple and Google IDs for each stage live under `swarmSeason:<stage>:auth` in `cdk.json`.

- **Email** works now. Cognito sends the verification and password-reset codes from its default sender, which is limited to 50 emails a day. Before a public launch, verify a domain in Amazon SES and set the pool's `email` to `UserPoolEmail.withSES(...)`.
- **Account deletion** (`DELETE /account`) deletes the player's save item, then the Cognito user (`AdminDeleteUser`).
- **The apps** can't fetch `account-config.json` from this site (another origin), so app builds bundle it: run `npm run account:native-config -- dev|qa|prod` (writes the gitignored `.env.native.local` from that stage). `guest` removes the file. A store release must be guest-only or `prod`. Then the usual `cap:sync`, `ios:sync` or Android scripts, which build with `vite build --mode native`. Not verified on a device yet. The save API allows the app origins `capacitor://localhost` (iOS) and `https://localhost` (Android); the Lambda answers CORS itself because API Gateway's CORS settings reject `capacitor://`. Apple and Google stay hidden in the apps until they handle the browser return (see the end of this file).
- **Cost:** Cognito Lite has no per-user charge below 10,000 monthly active users. DynamoDB, Lambda and the HTTP API are billed per request, which is cents at dev traffic. Each Secrets Manager secret below adds $0.40 a month.

### Add Google sign-in

You need a Google Cloud project. The *auth domain* is the `AuthDomain` output: `swarm-season-dev-players.auth.us-east-1.amazoncognito.com`.

1. In the [Google Cloud console](https://console.cloud.google.com/), open **Google Auth Platform**, then **Branding**. Set the app name (Swarm Seasons), a support email and the logo, and add `amazoncognito.com` and `swarmseasons.com` under **Authorized domains**.
2. Under **Audience**, choose **External**. While the app is in **Testing**, only the test users listed there can sign in; select **Publish app** when it's ready for everyone.
3. Under **Data Access**, add the scopes `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`.
4. Under **Clients**, select **Create client**, choose **Web application**, and set:
   - **Authorized JavaScript origins:** `https://swarm-season-dev-players.auth.us-east-1.amazoncognito.com`
   - **Authorized redirect URIs:** `https://swarm-season-dev-players.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`
5. Copy the **Client ID** and **Client secret**. Store the secret in Secrets Manager (never in the repo):

   ```bash
   aws secretsmanager create-secret --region us-east-1 \
     --name swarm-season/dev/google-oauth \
     --secret-string '{"clientSecret":"<client secret>"}'
   ```

6. Put the client ID in `infra/cdk.json` under `swarmSeason:dev:auth` → `googleClientId`.
7. Run `npm run infra:diff:dev`, check that it only adds `GoogleSignIn` and updates the app client, then run `npm run infra:deploy:dev`. **Continue with Google** appears in the game's Account panel.

### Add Sign in with Apple

You need the paid Apple Developer account that owns `com.pkennedy.swarmseason`. In [Certificates, Identifiers & Profiles](https://developer.apple.com/account/resources/identifiers/list):

1. **App ID:** open the `com.pkennedy.swarmseason` identifier, turn on **Sign in with Apple** (as a primary App ID), and save.
2. **Services ID:** select **+**, choose **Services IDs**, and register one, for example description "Swarm Seasons sign-in" and identifier `com.pkennedy.swarmseason.signin`. Open it, turn on **Sign in with Apple**, select **Configure**, and set:
   - **Primary App ID:** `com.pkennedy.swarmseason`
   - **Domains and Subdomains:** `swarm-season-dev-players.auth.us-east-1.amazoncognito.com`
   - **Return URLs:** `https://swarm-season-dev-players.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`

   Select **Next**, **Done**, **Continue**, then **Save**.
3. **Key:** under **Keys**, select **+**, name it (for example "Swarm Seasons sign-in"), turn on **Sign in with Apple**, select **Configure**, choose the primary App ID, and register it. Download the `.p8` file (Apple offers it only once) and note the **Key ID**.
4. **Team ID:** shown under **Membership details**, and at the top right of the developer site.
5. Store the private key in Secrets Manager:

   ```bash
   aws secretsmanager create-secret --region us-east-1 \
     --name swarm-season/dev/apple-sign-in \
     --secret-string "$(jq -n --rawfile key AuthKey_<KEYID>.p8 '{privateKey: $key}')"
   ```

6. In `infra/cdk.json`, under `swarmSeason:dev:auth`, set `appleServicesId` (the Services ID identifier, not the App ID), `appleTeamId` and `appleKeyId`.
7. Run `npm run infra:diff:dev`, check that it only adds `AppleSignIn` and updates the app client, then run `npm run infra:deploy:dev`. **Continue with Apple** appears in the game's Account panel.

A provider can be removed by clearing its IDs in `cdk.json` and deploying. Players who signed in with it keep their saves, but can't sign in with it until it's added back. Cognito keeps an Apple or Google sign-in separate from an email account with the same address; linking them would need a pre-sign-up Lambda.

### Apple and Google in the apps (not done yet)

The app client already allows the redirect `com.pkennedy.swarmseason://auth`. To offer Apple and Google in the apps: add `@capacitor/browser`, open the hosted sign-in URL in it with that redirect, register the `com.pkennedy.swarmseason` URL scheme in the iOS `Info.plist` and the Android manifest, finish the sign-in from `App.addListener("appUrlOpen")`, and stop filtering providers out in `src/account/config.ts`. On iOS, Apple's guidelines expect Sign in with Apple wherever Google sign-in is offered.

## Home site (swarmseasons.com)

`SwarmSeasonSiteStack` remains the apex and www owner: a private S3 bucket, CloudFront with Origin Access Control, an ACM
certificate for `swarmseasons.com` and `www.swarmseasons.com`, A and AAAA aliases for both names, and a bucket
deployment. It uploads `site/` plus `og.jpg` and `fonts/` from `public/`, so the landing page shares the game's link
preview art and fonts.

`https://swarmseasons.com/` stays the marketing page. `/play` and `/play/` serve the prod game `index.html`. The game
root paths `/assets/*`, `/sprites/*`, `/account-config.json`, favicons, `site.webmanifest`, and app icons are read from
the prod game bucket. `/`, `/terms`, `/privacy`, `/styles.css`, `/og.jpg`, and `/fonts/*` stay on the marketing origin.

A CloudFront Function redirects `www` to the apex with a 301, serves `/play` from the game without rewriting it to
`play.html`, and serves `/terms` and `/privacy` (with or without a trailing slash) from `terms.html` and `privacy.html`.
Missing marketing pages return `site/404.html` with status 404.

Deploy `SwarmSeasonProdStack` before updating this stack for `/play`. The prod bucket policy allows this account's
CloudFront distributions to read game objects.

The app stores and the RevenueCat paywall link to https://swarmseasons.com/terms and
https://swarmseasons.com/privacy, so keep those paths. When either policy changes, update its effective date.

```bash
npm run infra:diff:site     # builds the game (the CDK app needs dist/), then shows the planned changes
npm run infra:deploy:site   # deploys only SwarmSeasonSiteStack
```

Outputs: `SiteUrl`, `PlayUrl`, `TermsUrl`, `PrivacyUrl`, `CloudFrontUrl`, and `SiteBucketName`. Deleting the stack removes the
apex and `www` records.
