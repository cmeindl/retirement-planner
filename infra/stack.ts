import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2'
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch'
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions'
import * as sns from 'aws-cdk-lib/aws-sns'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as acm from 'aws-cdk-lib/aws-certificatemanager'
import * as cognito from 'aws-cdk-lib/aws-cognito'
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb'
import * as events from 'aws-cdk-lib/aws-events'
import * as targets from 'aws-cdk-lib/aws-events-targets'
import * as iam from 'aws-cdk-lib/aws-iam'
import { Architecture, Runtime } from 'aws-cdk-lib/aws-lambda'
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import * as s3 from 'aws-cdk-lib/aws-s3'
import * as deploy from 'aws-cdk-lib/aws-s3-deployment'
import * as route53 from 'aws-cdk-lib/aws-route53'
import { CloudFrontTarget } from 'aws-cdk-lib/aws-route53-targets'
import type { Construct } from 'constructs'
import type { SharedSignIn } from './sign-in.ts'
import { fileURLToPath } from 'node:url'

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))
const KEY_PARAMETER = 'retirement-planner/pocketsmith-api-key'

export interface Domain {
  name: string
  zoneName: string
  zoneId: string
  certificateArn: string
}

export class PlannerStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: StackProps & { signIn: SharedSignIn; domain?: Domain; webDir?: string },
  ) {
    super(scope, id, props)

    const table = new dynamodb.Table(this, 'Data', {
      partitionKey: { name: 'pk', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'sk', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      removalPolicy: RemovalPolicy.RETAIN,
      deletionProtection: true,
    })

    // The planner's own user pool from before the shared sign-in. Nothing uses it now. It stays for
    // one release, so going back is a redeploy of the old code; then it can be removed.
    const pool = new cognito.UserPool(this, 'Users', {
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      mfa: cognito.Mfa.REQUIRED,
      mfaSecondFactor: { otp: true, sms: false },
      passwordPolicy: { minLength: 14 },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      removalPolicy: RemovalPolicy.RETAIN,
    })
    new cognito.CfnUserPoolGroup(this, 'OwnerGroup', { userPoolId: pool.userPoolId, groupName: 'owner' })
    pool.addClient('Web', { authFlows: { userSrp: true }, preventUserExistenceErrors: true, generateSecret: false })

    const read = new cognito.ResourceServerScope({ scopeName: 'read', scopeDescription: 'Read the plan and balances' })
    const write = new cognito.ResourceServerScope({ scopeName: 'write', scopeDescription: 'Change the plan' })
    const resource = pool.addResourceServer('Planner', { identifier: 'planner', scopes: [read, write] })
    pool.addClient('Claude', {
      generateSecret: false,
      preventUserExistenceErrors: true,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.resourceServer(resource, read), cognito.OAuthScope.resourceServer(resource, write)],
        callbackUrls: ['https://claude.ai/api/mcp/auth_callback'],
      },
    })
    pool.addDomain('SignIn', { cognitoDomain: { domainPrefix: `retirement-planner-${this.account}` } })

    const fn = (name: string, entry: string, memorySize: number, environment: Record<string, string> = {}) =>
      new NodejsFunction(this, name, {
        entry: path(`../src/api/${entry}`),
        runtime: Runtime.NODEJS_26_X,
        architecture: Architecture.ARM_64,
        memorySize,
        timeout: Duration.seconds(29),
        environment: { TABLE: table.tableName, ...environment },
        logGroup: new LogGroup(this, `${name}Logs`, { retention: RetentionDays.ONE_MONTH }),
        bundling: {
          format: OutputFormat.ESM,
          target: 'node26',
          banner: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
        },
      })

    const apiFn = fn('Api', 'http.ts', 512)
    const { userPoolId, region, signInUrl, webClientId, mcpClientId } = props.signIn
    const issuer = `https://cognito-idp.${region}.amazonaws.com/${userPoolId}`
    const mcpFn = fn('Mcp', 'mcp.ts', 512, { USER_POOL_ID: userPoolId, MCP_CLIENT_ID: mcpClientId, ISSUER: issuer })
    const snapshotFn = fn('Snapshot', 'snapshot.ts', 256) // nobody waits for this one

    const readKey = new iam.PolicyStatement({
      actions: ['ssm:GetParameter'],
      resources: [this.formatArn({ service: 'ssm', resource: 'parameter', resourceName: KEY_PARAMETER })],
    })
    for (const f of [apiFn, mcpFn, snapshotFn]) {
      table.grantReadWriteData(f)
      f.addToRolePolicy(readKey)
    }

    const http = new apigw.HttpApi(this, 'Http')
    http.addRoutes({
      path: '/api/{proxy+}',
      methods: [apigw.HttpMethod.GET, apigw.HttpMethod.POST, apigw.HttpMethod.PUT],
      integration: new HttpLambdaIntegration('ApiRoute', apiFn),
      authorizer: new HttpJwtAuthorizer('SharedUsers', issuer, { jwtAudience: [webClientId] }),
    })
    // The MCP function checks the token itself, so it can answer 401 the way Claude expects.
    const mcp = new HttpLambdaIntegration('McpRoute', mcpFn)
    http.addRoutes({ path: '/mcp', methods: [apigw.HttpMethod.ANY], integration: mcp })
    http.addRoutes({ path: '/.well-known/oauth-protected-resource', methods: [apigw.HttpMethod.GET], integration: mcp })
    http.addRoutes({
      path: '/.well-known/oauth-protected-resource/mcp',
      methods: [apigw.HttpMethod.GET],
      integration: mcp,
    })
    ;(http.defaultStage!.node.defaultChild as apigw.CfnStage).defaultRouteSettings = {
      throttlingRateLimit: 10,
      throttlingBurstLimit: 20,
    }

    new events.Rule(this, 'DailySync', {
      // Daily at 00:00 UTC, which is 7 am in Thailand.
      schedule: events.Schedule.cron({ hour: '0', minute: '0' }),
      targets: [new targets.LambdaFunction(snapshotFn)],
    })

    // Free: within the always-free alarm allowance. Subscribe an email address to the topic in the console.
    const alerts = new sns.Topic(this, 'Alerts', { enforceSSL: true })
    const functions = { Api: apiFn, Mcp: mcpFn, Snapshot: snapshotFn }
    for (const [name, f] of Object.entries(functions)) {
      new cloudwatch.Alarm(this, `${name}Errors`, {
        metric: f.metricErrors({ period: Duration.minutes(5) }),
        threshold: 1,
        evaluationPeriods: 1,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(new actions.SnsAction(alerts))
    }

    const bucket = new s3.Bucket(this, 'Site', {
      // A bad release can be undone; old copies go after 30 days.
      versioned: true,
      lifecycleRules: [{ noncurrentVersionExpiration: Duration.days(30) }],
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    })
    const headers = new cloudfront.ResponseHeadersPolicy(this, 'SiteHeaders', {
      securityHeadersBehavior: {
        contentSecurityPolicy: {
          contentSecurityPolicy: [
            "default-src 'self'",
            `connect-src 'self' ${signInUrl}`,
            "img-src 'self' data:",
            // The pages colour their chart keys with style attributes.
            "style-src 'self' 'unsafe-inline'",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
          ].join('; '),
          override: true,
        },
        strictTransportSecurity: { accessControlMaxAge: Duration.days(365), override: true },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
      },
    })
    const site = new cloudfront.Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      ...(props.domain && {
        domainNames: [props.domain.name],
        certificate: acm.Certificate.fromCertificateArn(this, 'SiteCertificate', props.domain.certificateArn),
      }),
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: headers,
      },
      additionalBehaviors: {
        '/api/*': {
          origin: new origins.HttpOrigin(`${http.apiId}.execute-api.${this.region}.amazonaws.com`),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    })
    if (props.domain) {
      const zone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
        hostedZoneId: props.domain.zoneId,
        zoneName: props.domain.zoneName,
      })
      const target = route53.RecordTarget.fromAlias(new CloudFrontTarget(site))
      new route53.ARecord(this, 'SiteAddress', { zone, recordName: props.domain.name, target })
      new route53.AaaaRecord(this, 'SiteAddressV6', { zone, recordName: props.domain.name, target })
    }

    new deploy.BucketDeployment(this, 'Publish', {
      destinationBucket: bucket,
      distribution: site,
      sources: [
        deploy.Source.asset(props.webDir ?? path('../dist/web')),
        deploy.Source.jsonData('config.json', {
          signInUrl,
          clientId: webClientId,
          mcpUrl: `${http.apiEndpoint}/mcp`,
          mcpClientId,
        }),
      ],
    })

    new CfnOutput(this, 'UserPoolId', { value: userPoolId })
    new CfnOutput(this, 'Website', { value: `https://${props.domain?.name ?? site.distributionDomainName}` })
    new CfnOutput(this, 'McpUrl', { value: `${http.apiEndpoint}/mcp` })
    new CfnOutput(this, 'McpClientId', { value: mcpClientId })
    new CfnOutput(this, 'SignInDomain', { value: signInUrl })
  }
}
