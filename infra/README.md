# Swarm Season AWS hosting (CDK)

`SwarmSeasonDevStack` serves the web build at https://dev.swarmseasons.com in `us-east-1`. It is the only stack.

| Resource | Purpose |
|----------|---------|
| S3 bucket | Private, encrypted, TLS-only storage for `dist/` |
| CloudFront | Serves the bucket over HTTPS through Origin Access Control |
| ACM certificate | DNS-validated certificate for `dev.swarmseasons.com` |
| Route 53 records | A and AAAA aliases for `dev` in the existing `swarmseasons.com` hosted zone |
| Bucket deployment | Uploads `dist/` and invalidates `/*` on each deploy |

The site is public and has no backend. The deploy Lambda and auto-delete handler are CDK helpers that run only during stack changes.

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

`npm run infra:synth` writes the CloudFormation template to `infra/cdk.out/` without deploying. `npm run --prefix infra build` type-checks this code.

## Outputs

| Output | Value |
|--------|-------|
| `DeployStage` | `dev` |
| `SiteUrl` | `https://dev.swarmseasons.com` |
| `CloudFrontUrl` | The distribution's `cloudfront.net` URL |
| `SiteBucketName` | The S3 bucket holding the web build |

Deleting the stack also deletes its bucket and the `dev` DNS records. The hosted zone stays.
