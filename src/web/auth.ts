import { CognitoAuth, sessionStorageAdapter, type SignInOutput } from 'amazon-cognito-identity-js';

export interface Config { userPoolId: string; clientId: string; mcpUrl?: string; mcpClientId?: string }

export type Step =
  | { kind: 'done' }
  | { kind: 'newPassword'; submit: (password: string) => Promise<Step> }
  | { kind: 'setupTotp'; secret: string; uri: string; submit: (code: string) => Promise<Step> }
  | { kind: 'totp'; submit: (code: string) => Promise<Step> };

export function createAuth(config: Config) {
  // Tokens are cleared when the tab closes.
  const cognito = new CognitoAuth({ userPoolId: config.userPoolId, clientId: config.clientId, tokenStorage: sessionStorageAdapter });

  let account = '';

  const answer = async (challengeResponse: string) => step(await cognito.confirmSignIn({ challengeResponse }));

  function step({ isSignedIn, nextStep }: SignInOutput): Step {
    if (isSignedIn) return { kind: 'done' };
    switch (nextStep.signInStep) {
      case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED': return { kind: 'newPassword', submit: answer };
      case 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP': return { kind: 'setupTotp', secret: nextStep.totpSetupDetails.sharedSecret, uri: nextStep.totpSetupDetails.getSetupUri('Retirement Planner', account).toString(), submit: answer };
      case 'CONFIRM_SIGN_IN_WITH_TOTP_CODE': return { kind: 'totp', submit: answer };
      default: throw new Error(`This account needs a step the app does not support: ${nextStep.signInStep}`);
    }
  }

  const token = async () => (await cognito.fetchAuthSession()).tokens?.idToken?.toString() ?? null;
  const signIn = async (email: string, password: string) => {
    account = email;
    return step(await cognito.signIn({ username: email, password }));
  };

  return { signIn, token: () => token().catch(() => null), signOut: () => cognito.signOut() };
}

export type Auth = ReturnType<typeof createAuth>;
