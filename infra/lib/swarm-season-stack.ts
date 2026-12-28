import * as fs from "node:fs";
import * as path from "node:path";
import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as route53Targets from "aws-cdk-lib/aws-route53-targets";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";

/** Registered domain. Each stage is served from `<stage>.swarmseasons.com`. */
export const SITE_DOMAIN = "swarmseasons.com";
/** Route 53 hosted zone that Amazon Registrar created for SITE_DOMAIN. */
export const HOSTED_ZONE_ID = "Z0672804182O6NL9PF4L6";

export type DeployStage = "dev";

export interface SwarmSeasonStackProps extends cdk.StackProps {
  stage: DeployStage;
}

export class SwarmSeasonStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: SwarmSeasonStackProps) {
    super(scope, id, props);

    const { stage } = props;
    const siteHost = `${stage}.${SITE_DOMAIN}`;
    const dist = path.join(__dirname, "../../dist");
    if (!fs.existsSync(path.join(dist, "index.html"))) {
      throw new Error(`No web build in ${dist}. Run \`npm run build\` from the repo root first.`);
    }

    const siteBucket = new s3.Bucket(this, "SiteBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, "SiteZone", {
      hostedZoneId: HOSTED_ZONE_ID,
      zoneName: SITE_DOMAIN,
    });

    const certificate = new acm.Certificate(this, "SiteCert", {
      domainName: siteHost,
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    const distribution = new cloudfront.Distribution(this, "SiteCdn", {
      defaultRootObject: "index.html",
      comment: `Swarm Season ${stage} site`,
      domainNames: [siteHost],
      certificate,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      },
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 200,
        responsePagePath: "/index.html",
        ttl: cdk.Duration.minutes(1),
      })),
    });

    const cfTarget = route53.RecordTarget.fromAlias(new route53Targets.CloudFrontTarget(distribution));
    new route53.ARecord(this, "SiteA", { zone: hostedZone, recordName: stage, target: cfTarget });
    new route53.AaaaRecord(this, "SiteAaaa", { zone: hostedZone, recordName: stage, target: cfTarget });

    new s3deploy.BucketDeployment(this, "DeploySite", {
      sources: [s3deploy.Source.asset(dist)],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ["/*"],
      memoryLimit: 512,
    });

    new cdk.CfnOutput(this, "DeployStage", { value: stage });
    new cdk.CfnOutput(this, "SiteUrl", { value: `https://${siteHost}` });
    new cdk.CfnOutput(this, "CloudFrontUrl", {
      value: `https://${distribution.distributionDomainName}`,
      description: "CloudFront URL (still valid; prefer SiteUrl)",
    });
    new cdk.CfnOutput(this, "SiteBucketName", { value: siteBucket.bucketName });
  }
}
