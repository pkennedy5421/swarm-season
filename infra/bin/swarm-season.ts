#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { SwarmSeasonSiteStack } from "../lib/swarm-season-site-stack";
import { SwarmSeasonStack, stageHost } from "../lib/swarm-season-stack";

const app = new cdk.App();

const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: "us-east-1",
};

// CloudFront only accepts ACM certificates issued in us-east-1, so the region is fixed.
new SwarmSeasonStack(app, "SwarmSeasonDevStack", {
  env,
  stage: "dev",
  description: "Swarm Season dev: static S3/CloudFront site at dev.swarmseasons.com",
});

new SwarmSeasonStack(app, "SwarmSeasonQaStack", {
  env,
  stage: "qa",
  description: `Swarm Season QA: static S3/CloudFront site at ${stageHost("qa")}`,
});

new SwarmSeasonStack(app, "SwarmSeasonProdStack", {
  env,
  stage: "prod",
  terminationProtection: true,
  description: `Swarm Season prod: static S3/CloudFront site at ${stageHost("prod")}`,
});

new SwarmSeasonSiteStack(app, "SwarmSeasonSiteStack", {
  env,
  description: "Swarm Season home site: landing page, Terms of Use, and Privacy Policy at swarmseasons.com",
});
