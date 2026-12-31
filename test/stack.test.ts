import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { describe, expect, it } from 'vitest'
import { PlannerStack } from '../infra/stack.ts'

const webDir = mkdtempSync(join(tmpdir(), 'web-'))
writeFileSync(join(webDir, 'index.html'), '<!doctype html>')
// Skip bundling the functions: these tests read the template only.
const app = new App({ context: { 'aws:cdk:bundling-stacks': [] } })
const stack = new PlannerStack(app, 'Planner', {
  env: { account: '111111111111', region: 'ap-southeast-1' },
  signIn: {
    userPoolId: 'us-west-2_test',
    region: 'us-west-2',
    signInUrl: 'https://auth.example.test',
    webClientId: 'web',
    mcpClientId: 'mcp',
  },
  webDir,
})
const template = Template.fromStack(stack)
type Resource = { Properties: Record<string, unknown>; DeletionPolicy?: string }
const all = (type: string) => Object.values(template.findResources(type)) as Resource[]

/** Routes that answer without API Gateway checking a token: the MCP function checks its own. */
const OPEN = ['ANY /mcp', 'GET /.well-known/oauth-protected-resource', 'GET /.well-known/oauth-protected-resource/mcp']

describe('template', () => {
  it('F1 every route outside the known open ones needs a signed token', () => {
    const routes = all('AWS::ApiGatewayV2::Route').map((r) => r.Properties)
    expect(
      routes
        .filter((r) => r.AuthorizationType !== 'JWT')
        .map((r) => r.RouteKey)
        .sort(),
    ).toEqual([...OPEN].sort())
    expect(routes.length).toBeGreaterThan(OPEN.length)
  })
  it('F2 every stage has a default throttle', () => {
    const stages = all('AWS::ApiGatewayV2::Stage')
    expect(stages).toHaveLength(1)
    expect(stages[0]!.Properties.DefaultRouteSettings).toEqual({ ThrottlingRateLimit: 10, ThrottlingBurstLimit: 20 })
  })
  it('F3 the data table is kept, protected, recoverable and on demand', () => {
    template.hasResource('AWS::DynamoDB::Table', {
      DeletionPolicy: 'Retain',
      Properties: Match.objectLike({
        BillingMode: 'PAY_PER_REQUEST',
        DeletionProtectionEnabled: true,
        PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      }),
    })
  })
  it('F4 the site bucket is private and versioned, and only HTTPS is served', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, RestrictPublicBuckets: true },
      VersioningConfiguration: { Status: 'Enabled' },
    })
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
      }),
    })
  })
  it('F5 the site sends the security headers', () => {
    const [policy] = all('AWS::CloudFront::ResponseHeadersPolicy')
    const headers = (policy!.Properties.ResponseHeadersPolicyConfig as { SecurityHeadersConfig: object })
      .SecurityHeadersConfig
    expect(Object.keys(headers).sort()).toEqual([
      'ContentSecurityPolicy',
      'ContentTypeOptions',
      'FrameOptions',
      'ReferrerPolicy',
      'StrictTransportSecurity',
    ])
  })
  it('F6 every function is arm64 with its own log group that expires, and an error alarm', () => {
    const own = all('AWS::Lambda::Function').filter(
      (f) => (f.Properties.Environment as object | undefined) !== undefined,
    )
    const ours = own.filter((f) => 'TABLE' in (f.Properties.Environment as { Variables: object }).Variables)
    expect(ours).toHaveLength(3)
    for (const f of ours) {
      expect(f.Properties.Architectures).toEqual(['arm64'])
      expect(f.Properties.LoggingConfig).toBeDefined()
    }
    for (const g of all('AWS::Logs::LogGroup')) expect(g.Properties.RetentionInDays).toBeDefined()
    template.resourceCountIs('AWS::CloudWatch::Alarm', 3)
  })
  it('F7 no function may act on every resource', () => {
    for (const policy of all('AWS::IAM::Policy')) {
      const { Statement } = policy.Properties.PolicyDocument as { Statement: { Action: unknown; Resource: unknown }[] }
      for (const s of Statement) {
        const actions = [s.Action].flat() as string[]
        if (actions.some((a) => /^(dynamodb|ssm):/.test(a))) expect(s.Resource).not.toBe('*')
      }
    }
  })
})
