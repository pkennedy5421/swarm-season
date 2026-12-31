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
import { HOSTED_ZONE_ID, SITE_DOMAIN } from "./swarm-season-stack";

const WWW_HOST = `www.${SITE_DOMAIN}`;

/** Root paths the web game requests. Marketing keeps /, /terms, /privacy, /styles.css, /og.jpg, and /fonts/*. */
const GAME_PATHS = [
  "/play*",
  "/assets/*",
  "/sprites/*",
  "/account-config.json",
  "/favicon.ico",
  "/favicon-32x32.png",
  "/apple-touch-icon.png",
  "/site.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
];

// Viewer-request function: www → apex, /play → game index.html, other extensionless paths → .html.
// /play must not become /play.html.
const ROUTER_CODE = `
function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value : "";
  if (host === "${WWW_HOST}") {
    var query = [];
    for (var key in request.querystring) {
      var param = request.querystring[key];
      var values = param.multiValue ? param.multiValue : [param];
      for (var i = 0; i < values.length; i++) {
        query.push(values[i].value === "" ? key : key + "=" + values[i].value);
      }
    }
    var location = "https://${SITE_DOMAIN}" + request.uri + (query.length ? "?" + query.join("&") : "");
    return { statusCode: 301, statusDescription: "Moved Permanently", headers: { location: { value: location } } };
  }
  var uri = request.uri;
  if (uri === "/play" || uri === "/play/") {
    request.uri = "/index.html";
    return request;
  }
  if (uri.indexOf("/play/") === 0) {
    request.uri = uri.substring(5);
    return request;
  }
  if (uri.length > 1 && uri.endsWith("/")) uri = uri.slice(0, -1);
  if (uri === "/" || uri === "") {
    request.uri = "/index.html";
  } else if (uri.lastIndexOf(".") <= uri.lastIndexOf("/")) {
    request.uri = uri + ".html";
  } else {
    request.uri = uri;
  }
  return request;
}
`;

export interface SwarmSeasonSiteStackProps extends cdk.StackProps {
  /** Prod game bucket name. Deploy SwarmSeasonProdStack before this stack. */
  prodGameBucketName: string;
}

/**
 * The public home site at swarmseasons.com: a landing page plus the Terms of Use and Privacy Policy that the
 * app stores and RevenueCat link to. www.swarmseasons.com redirects to the apex. The playable game is at /play.
 */
export class SwarmSeasonSiteStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: SwarmSeasonSiteStackProps) {
    super(scope, id, props);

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
      domainName: SITE_DOMAIN,
      subjectAlternativeNames: [WWW_HOST],
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    const router = new cloudfront.Function(this, "SiteRouter", {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(ROUTER_CODE),
      comment: "Redirects www to the apex, serves /play from the game, and maps other extensionless paths to .html",
    });

    const marketingOrigin = origins.S3BucketOrigin.withOriginAccessControl(siteBucket);
    // Import by name so this stack does not rewrite the prod bucket policy (that policy lives on the prod stack).
    const prodGameBucket = s3.Bucket.fromBucketAttributes(this, "ProdGameBucket", {
      bucketName: props.prodGameBucketName,
      region: "us-east-1",
    });
    const gameOrigin = origins.S3BucketOrigin.withOriginAccessControl(prodGameBucket);

    const viewerRequest = [{ function: router, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }];
    const marketingBehavior: cloudfront.BehaviorOptions = {
      origin: marketingOrigin,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
      functionAssociations: viewerRequest,
    };
    const gameBehavior: cloudfront.BehaviorOptions = {
      origin: gameOrigin,
      viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
      cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
      functionAssociations: viewerRequest,
    };
    const additionalBehaviors: Record<string, cloudfront.BehaviorOptions> = {};
    for (const pattern of GAME_PATHS) additionalBehaviors[pattern] = gameBehavior;

    const distribution = new cloudfront.Distribution(this, "SiteCdn", {
      comment: "Swarm Seasons home site",
      domainNames: [SITE_DOMAIN, WWW_HOST],
      certificate,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      defaultBehavior: marketingBehavior,
      additionalBehaviors,
      // Without ListBucket, S3 answers a missing key with 403.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: "/404.html",
        ttl: cdk.Duration.minutes(1),
      })),
    });
    cdk.Annotations.of(distribution).acknowledgeWarning(
      "@aws-cdk/aws-cloudfront-origins:updateImportedBucketPolicyOac",
      "Prod stack grants this account's CloudFront distributions read access to the game bucket.",
    );

    const cfTarget = route53.RecordTarget.fromAlias(new route53Targets.CloudFrontTarget(distribution));
    for (const [suffix, recordName] of [["Apex", SITE_DOMAIN], ["Www", WWW_HOST]] as const) {
      new route53.ARecord(this, `${suffix}A`, { zone: hostedZone, recordName, target: cfTarget });
      new route53.AaaaRecord(this, `${suffix}Aaaa`, { zone: hostedZone, recordName, target: cfTarget });
    }

    const publicDir = path.join(__dirname, "../../public");
    new s3deploy.BucketDeployment(this, "DeploySite", {
      sources: [
        s3deploy.Source.asset(path.join(__dirname, "../../site"), { exclude: [".DS_Store"] }),
        // The game's link preview image and fonts, shared rather than copied.
        s3deploy.Source.asset(publicDir, { exclude: ["sprites", "sprites/**", ".DS_Store"] }),
      ],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ["/*"],
      memoryLimit: 512,
    });

    new cdk.CfnOutput(this, "SiteUrl", { value: `https://${SITE_DOMAIN}` });
    new cdk.CfnOutput(this, "PlayUrl", { value: `https://${SITE_DOMAIN}/play` });
    new cdk.CfnOutput(this, "TermsUrl", { value: `https://${SITE_DOMAIN}/terms` });
    new cdk.CfnOutput(this, "PrivacyUrl", { value: `https://${SITE_DOMAIN}/privacy` });
    new cdk.CfnOutput(this, "CloudFrontUrl", { value: `https://${distribution.distributionDomainName}` });
    new cdk.CfnOutput(this, "SiteBucketName", { value: siteBucket.bucketName });
  }
}
