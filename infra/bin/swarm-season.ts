#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { SwarmSeasonStack } from "../lib/swarm-season-stack";

const app = new cdk.App();

// CloudFront only accepts ACM certificates issued in us-east-1, so the region is fixed.
new SwarmSeasonStack(app, "SwarmSeasonDevStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: "us-east-1",
  },
  stage: "dev",
  description: "Swarm Season dev: static S3/CloudFront site at dev.swarmseasons.com",
});
