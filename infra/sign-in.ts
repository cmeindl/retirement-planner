import { Duration, Stack, type StackProps } from 'aws-cdk-lib'
import * as cognito from 'aws-cdk-lib/aws-cognito'
import type { Construct } from 'constructs'

export interface SharedSignIn {
  userPoolId: string
  region: string
  signInUrl: string
  webClientId: string
  mcpClientId: string
}

/**
 * The planner's app clients in the user pool that all the apps share (WeightBox's). The pool, its
 * sign-in page, Google and the `owner` group belong to the weightbox repository; this stack only
 * adds to it.
 */
export class SignInStack extends Stack {
  readonly shared: SharedSignIn

  constructor(
    scope: Construct,
    id: string,
    props: StackProps & { userPoolId: string; signInUrl: string; siteUrls: string[] },
  ) {
    super(scope, id, props)
    const userPool = cognito.UserPool.fromUserPoolId(this, 'SharedPool', props.userPoolId)
    const supportedIdentityProviders = [cognito.UserPoolClientIdentityProvider.GOOGLE]

    const read = new cognito.ResourceServerScope({ scopeName: 'read', scopeDescription: 'Read the plan and balances' })
    const write = new cognito.ResourceServerScope({ scopeName: 'write', scopeDescription: 'Change the plan' })
    const resource = new cognito.UserPoolResourceServer(this, 'Planner', {
      userPool,
      identifier: 'planner',
      scopes: [read, write],
    })

    const web = new cognito.UserPoolClient(this, 'Web', {
      userPool,
      userPoolClientName: 'retirement-planner-web',
      generateSecret: false,
      preventUserExistenceErrors: true,
      supportedIdentityProviders,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL],
        callbackUrls: props.siteUrls,
        logoutUrls: props.siteUrls,
      },
      idTokenValidity: Duration.minutes(60),
      accessTokenValidity: Duration.minutes(60),
      refreshTokenValidity: Duration.days(720),
    })
    const claude = new cognito.UserPoolClient(this, 'Claude', {
      userPool,
      userPoolClientName: 'retirement-planner-claude',
      generateSecret: false,
      preventUserExistenceErrors: true,
      supportedIdentityProviders,
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.resourceServer(resource, read), cognito.OAuthScope.resourceServer(resource, write)],
        callbackUrls: ['https://claude.ai/api/mcp/auth_callback'],
      },
      refreshTokenValidity: Duration.days(720),
    })

    this.shared = {
      userPoolId: props.userPoolId,
      region: this.region,
      signInUrl: props.signInUrl,
      webClientId: web.userPoolClientId,
      mcpClientId: claude.userPoolClientId,
    }
  }
}
