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
  description: "Swarm Seasons dev: static S3/CloudFront site at dev.swarmseasons.com",
});

new SwarmSeasonStack(app, "SwarmSeasonQaStack", {
  env,
  stage: "qa",
  description: `Swarm Seasons QA: static S3/CloudFront site at ${stageHost("qa")}`,
});

const prod = new SwarmSeasonStack(app, "SwarmSeasonProdStack", {
  env,
  stage: "prod",
  terminationProtection: true,
  description: `Swarm Seasons prod: game bucket for ${stageHost("prod")} and https://swarmseasons.com/play`,
});

const site = new SwarmSeasonSiteStack(app, "SwarmSeasonSiteStack", {
  env,
  prodGameBucketName: prod.siteBucket.bucketName,
  description: "Swarm Seasons home site: marketing page at swarmseasons.com, game at swarmseasons.com/play",
});
site.addStackDependency(prod);
