import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { describe, expect, it } from 'vitest'
import { SignInStack } from '../infra/sign-in.ts'

const stack = new SignInStack(new App(), 'SignIn', {
  env: { account: '111111111111', region: 'us-west-2' },
  userPoolId: 'us-west-2_test',
  signInUrl: 'https://auth.example.test',
  siteUrls: ['https://planner.example.test/'],
})
const template = Template.fromStack(stack)

describe('planner clients in the shared pool', () => {
  it('I1 adds to the shared pool and never creates or changes a pool, group or domain', () => {
    for (const type of ['AWS::Cognito::UserPool', 'AWS::Cognito::UserPoolGroup', 'AWS::Cognito::UserPoolDomain'])
      template.resourceCountIs(type, 0)
    template.resourceCountIs('AWS::Cognito::UserPoolClient', 2)
    template.allResourcesProperties('AWS::Cognito::UserPoolClient', {
      UserPoolId: 'us-west-2_test',
      SupportedIdentityProviders: ['Google'],
      AllowedOAuthFlows: ['code'],
      GenerateSecret: false,
    })
  })
  it('I2 returns only to the planner, and keeps it signed in for 720 days', () => {
    template.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      ClientName: 'retirement-planner-web',
      CallbackURLs: ['https://planner.example.test/'],
      LogoutURLs: ['https://planner.example.test/'],
      RefreshTokenValidity: 720 * 24 * 60,
      TokenValidityUnits: Match.objectLike({ RefreshToken: 'minutes' }),
    })
  })
})
