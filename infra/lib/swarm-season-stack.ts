import * as fs from "node:fs";
import * as path from "node:path";
import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as apigwAuth from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as apigwIntegrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as route53Targets from "aws-cdk-lib/aws-route53-targets";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import { Construct } from "constructs";

/** Registered domain. Each stage is served from `<stage>.swarmseasons.com`. */
export const SITE_DOMAIN = "swarmseasons.com";
/** Route 53 hosted zone that Amazon Registrar created for SITE_DOMAIN. */
export const HOSTED_ZONE_ID = "Z0672804182O6NL9PF4L6";

export type DeployStage = "dev" | "qa" | "prod";

/** Hostname for a stage. Follows the existing `dev.swarmseasons.com` pattern. */
export function stageHost(stage: DeployStage): string {
  return `${stage}.${SITE_DOMAIN}`;
}

/** Native app redirect for Apple and Google sign-in (registered now; the apps don't use it yet). */
const APP_AUTH_REDIRECT = "com.pkennedy.swarmseason://auth";

/**
 * Optional Apple and Google sign-in, from the `swarmSeason:<stage>:auth` context in cdk.json. A provider is added
 * only when its IDs are set; its secret is read from Secrets Manager at deploy time. See infra/README.md.
 */
interface AuthProviderContext {
  googleClientId?: string;
  appleServicesId?: string;
  appleTeamId?: string;
  appleKeyId?: string;
}

export interface SwarmSeasonStackProps extends cdk.StackProps {
  stage: DeployStage;
}

export class SwarmSeasonStack extends cdk.Stack {
  /** Web-build bucket. The site stack reads the prod bucket for https://swarmseasons.com/play. */
  public readonly siteBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: SwarmSeasonStackProps) {
    super(scope, id, props);

    const { stage } = props;
    const siteHost = stageHost(stage);
    const retainOnDelete = stage === "prod";
    const dist = path.join(__dirname, "../../dist");
    if (!fs.existsSync(path.join(dist, "index.html"))) {
      throw new Error(`No web build in ${dist}. Run \`npm run build\` from the repo root first.`);
    }

    const siteBucket = new s3.Bucket(this, "SiteBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: retainOnDelete ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: !retainOnDelete,
    });
    this.siteBucket = siteBucket;
    // Site CloudFront lives in another stack, so it cannot attach this policy itself without a cycle.
    // SourceAccount avoids hard-coding the site distribution ID before that stack exists.
    if (stage === "prod") {
      siteBucket.addToResourcePolicy(new iam.PolicyStatement({
        sid: "AllowApexCloudFrontRead",
        principals: [new iam.ServicePrincipal("cloudfront.amazonaws.com")],
        actions: ["s3:GetObject"],
        resources: [siteBucket.arnForObjects("*")],
        conditions: { StringEquals: { "AWS:SourceAccount": this.account } },
      }));
    }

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
      comment: `Swarm Seasons ${stage} site`,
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

    const accounts = this.addAccounts(stage, `https://${siteHost}`);

    new s3deploy.BucketDeployment(this, "DeploySite", {
      // The game reads account-config.json at startup; without it (other hosts, local dev) sign-in stays hidden.
      sources: [s3deploy.Source.asset(dist), s3deploy.Source.jsonData("account-config.json", accounts.config)],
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
    new cdk.CfnOutput(this, "UserPoolId", { value: accounts.userPool.userPoolId });
    new cdk.CfnOutput(this, "UserPoolClientId", { value: accounts.client.userPoolClientId });
    new cdk.CfnOutput(this, "AuthDomain", {
      value: accounts.authDomain,
      description: "Hosted sign-in domain; Apple and Google redirect to <AuthDomain>/oauth2/idpresponse",
    });
    new cdk.CfnOutput(this, "SaveApiUrl", { value: accounts.apiUrl });
    new cdk.CfnOutput(this, "AuthProviders", { value: accounts.providers.join(",") || "email only" });
  }

  /**
   * Optional player accounts: a Cognito user pool (email now; Apple and Google once configured), a DynamoDB table
   * holding one save per player, and an HTTP API that only accepts the pool's ID tokens. All pay per use.
   */
  private addAccounts(stage: DeployStage, siteOrigin: string) {
    const auth = (this.node.tryGetContext(`swarmSeason:${stage}:auth`) ?? {}) as AuthProviderContext;
    const localOrigins = ["http://127.0.0.1:4173", "http://localhost:4173"];

    const userPool = new cognito.UserPool(this, "PlayerPool", {
      userPoolName: `swarm-season-${stage}-players`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      autoVerify: { email: true },
      userVerification: {
        emailSubject: `Your Swarm Seasons ${stage} code`,
        emailBody: "Your Swarm Seasons verification code is {####}.",
        emailStyle: cognito.VerificationEmailStyle.CODE,
      },
      standardAttributes: { email: { required: true, mutable: true } },
      passwordPolicy: { minLength: 8, requireLowercase: true, requireDigits: true, requireUppercase: false, requireSymbols: false },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      // Lite has no per-user charge below 10,000 monthly active users and covers everything used here.
      featurePlan: cognito.FeaturePlan.LITE,
      removalPolicy: stage === "prod" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      ...(stage === "prod" ? { deletionProtection: true } : {}),
    });

    const domain = userPool.addDomain("PlayerAuthDomain", {
      cognitoDomain: { domainPrefix: `swarm-season-${stage}-players` },
    });

    const providers: cognito.UserPoolClientIdentityProvider[] = [cognito.UserPoolClientIdentityProvider.COGNITO];
    const idps: Construct[] = [];
    if (auth.googleClientId) {
      idps.push(
        new cognito.UserPoolIdentityProviderGoogle(this, "GoogleSignIn", {
          userPool,
          clientId: auth.googleClientId,
          clientSecretValue: cdk.SecretValue.secretsManager(`swarm-season/${stage}/google-oauth`, { jsonField: "clientSecret" }),
          scopes: ["openid", "email", "profile"],
          attributeMapping: {
            email: cognito.ProviderAttribute.GOOGLE_EMAIL,
            emailVerified: cognito.ProviderAttribute.GOOGLE_EMAIL_VERIFIED,
            givenName: cognito.ProviderAttribute.GOOGLE_GIVEN_NAME,
          },
        }),
      );
      providers.push(cognito.UserPoolClientIdentityProvider.GOOGLE);
    }
    if (auth.appleServicesId && auth.appleTeamId && auth.appleKeyId) {
      idps.push(
        new cognito.UserPoolIdentityProviderApple(this, "AppleSignIn", {
          userPool,
          clientId: auth.appleServicesId,
          teamId: auth.appleTeamId,
          keyId: auth.appleKeyId,
          privateKeyValue: cdk.SecretValue.secretsManager(`swarm-season/${stage}/apple-sign-in`, { jsonField: "privateKey" }),
          scopes: ["email", "name"],
          attributeMapping: {
            email: cognito.ProviderAttribute.APPLE_EMAIL,
            emailVerified: cognito.ProviderAttribute.APPLE_EMAIL_VERIFIED,
            givenName: cognito.ProviderAttribute.APPLE_FIRST_NAME,
          },
        }),
      );
      providers.push(cognito.UserPoolClientIdentityProvider.APPLE);
    }

    // Prod is also played at https://swarmseasons.com/play/; keep the stage host callback for prod.swarmseasons.com.
    const apexPlayRedirects = stage === "prod" ? [`https://${SITE_DOMAIN}/play/`, `https://${SITE_DOMAIN}/play`] : [];
    const redirects = [`${siteOrigin}/`, ...apexPlayRedirects, ...localOrigins.map((origin) => `${origin}/`), APP_AUTH_REDIRECT];
    const client = userPool.addClient("GameClient", {
      userPoolClientName: `swarm-season-${stage}-game`,
      generateSecret: false,
      // Email sign-in goes straight to Cognito from the game; Apple and Google use the hosted pages.
      authFlows: { userPassword: true, userSrp: true },
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      idTokenValidity: cdk.Duration.hours(1),
      accessTokenValidity: cdk.Duration.hours(1),
      refreshTokenValidity: cdk.Duration.days(365),
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: redirects,
        logoutUrls: redirects,
      },
      supportedIdentityProviders: providers,
    });
    for (const idp of idps) client.node.addDependency(idp);

    const saves = new dynamodb.Table(this, "PlayerSaves", {
      partitionKey: { name: "userId", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: stage === "prod" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      ...(stage === "prod" ? { deletionProtection: true } : {}),
    });

    const saveFn = new lambda.Function(this, "SaveApiHandler", {
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      handler: "index.handler",
      code: lambda.Code.fromAsset(path.join(__dirname, "../lambda/save-api")),
      memorySize: 256,
      timeout: cdk.Duration.seconds(10),
      environment: {
        TABLE_NAME: saves.tableName,
        USER_POOL_ID: userPool.userPoolId,
        // capacitor://localhost and https://localhost are the iOS and Android app origins.
        ALLOWED_ORIGINS: [siteOrigin, ...(stage === "prod" ? [`https://${SITE_DOMAIN}`] : []), ...localOrigins, "capacitor://localhost", "https://localhost"].join(","),
      },
      logGroup: new logs.LogGroup(this, "SaveApiLogs", {
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: stage === "prod" ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      }),
    });
    saves.grantReadWriteData(saveFn);
    saveFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["cognito-idp:AdminDeleteUser"], resources: [userPool.userPoolArn] }));

    // The Lambda answers CORS itself: API Gateway's CORS settings reject the iOS app's capacitor:// origin.
    const api = new apigwv2.HttpApi(this, "SaveApi", { apiName: `swarm-season-${stage}-saves` });
    const stageCfn = api.defaultStage?.node.defaultChild as apigwv2.CfnStage;
    stageCfn.defaultRouteSettings = { throttlingRateLimit: 20, throttlingBurstLimit: 40 };

    const authorizer = new apigwAuth.HttpJwtAuthorizer("PlayerJwt", userPool.userPoolProviderUrl, {
      jwtAudience: [client.userPoolClientId],
    });
    const integration = new apigwIntegrations.HttpLambdaIntegration("SaveApiIntegration", saveFn);
    const routes: [string, apigwv2.HttpMethod][] = [
      ["/save", apigwv2.HttpMethod.GET],
      ["/save", apigwv2.HttpMethod.PUT],
      ["/account", apigwv2.HttpMethod.DELETE],
    ];
    for (const [routePath, method] of routes) api.addRoutes({ path: routePath, methods: [method], integration, authorizer });
    api.addRoutes({ path: "/{proxy+}", methods: [apigwv2.HttpMethod.OPTIONS], integration });

    const authDomain = `${domain.domainName}.auth.${this.region}.amazoncognito.com`;
    const providerNames = providers.filter((p) => p !== cognito.UserPoolClientIdentityProvider.COGNITO).map((p) => p.name);
    return {
      userPool,
      client,
      apiUrl: api.apiEndpoint,
      authDomain,
      providers: providerNames,
      config: {
        region: this.region,
        userPoolId: userPool.userPoolId,
        clientId: client.userPoolClientId,
        authDomain,
        apiUrl: api.apiEndpoint,
        providers: providerNames,
      },
    };
  }
}
