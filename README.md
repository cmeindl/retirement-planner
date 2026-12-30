# Retirement planner

A private website for retirement what-if analysis, using balances from PocketSmith. It runs on AWS in Singapore (`ap-southeast-1`): CloudFront and S3 for the site, Cognito for sign-in (password plus authenticator app), Lambda behind API Gateway, and DynamoDB. It also has its own MCP server, so Claude can read and change the plan without access to PocketSmith.

## Develop

    npm ci
    npm test
    npm run typecheck
    npm run synth

`src/shared` holds the projection engine, `src/api` the Lambdas and MCP server, `src/web` the website and `infra` the AWS setup.

## Set up and deploy

You need Node 22 or later, and AWS credentials for your account.

1. **Store the PocketSmith key.** In the AWS console, in Singapore, open Systems Manager, then Parameter Store. Create a parameter named `/retirement-planner/pocketsmith-api-key`, type **SecureString**, with your PocketSmith developer key as the value. The key never goes in this repository, the website or the logs.
2. **Deploy.**

        npm ci
        npx cdk bootstrap aws://YOUR_ACCOUNT_ID/ap-southeast-1   # first time only
        npm run deploy

   The output lists `Website`, `UserPoolId`, `McpUrl`, `McpClientId` and `SignInDomain`.
3. **Create your sign-in.** In the Cognito console, open the user pool, then Users, then Create user. Use your email address and have Cognito email a temporary password. Nobody can sign themselves up. Then open Groups, then `owner`, and add that user: everyone else is refused. If you were already signed in, sign out and in again.
4. **Open `Website`.** The custom address and its certificate are set in `infra/app.ts`; change or remove them for another account. Set a new password and add an authenticator app. Then enter your plan and press **Sync balances**.
5. **Connect Claude.** In Claude, add a custom connector with the `McpUrl` as its address and, under advanced settings, the `McpClientId` as the OAuth client ID. There is no client secret.

## Limits

- **Bank feeds.** The site reads the balances PocketSmith already has. It cannot ask PocketSmith to refresh your bank feeds, so do that in PocketSmith first.
- **Claude connector.** Sign-in from Claude through Cognito has not been tried against a live deployment.
- **Tax.** The property sale figure is an estimate, not tax advice.
