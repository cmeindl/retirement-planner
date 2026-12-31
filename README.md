# Retirement planner

A private website for retirement what-if analysis, using balances from PocketSmith. It runs on AWS in Singapore (`ap-southeast-1`): CloudFront and S3 for the site, sign-in with Google on the page all the apps share (auth.cmeindl.com), Lambda behind API Gateway, and DynamoDB. It also has its own MCP server, so Claude can read and change the plan without access to PocketSmith.

## Develop

    npm ci
    npm run check      # lint, format check, typecheck, tests
    npm run synth

`src/shared` holds the projection engine, `src/api` the Lambdas and MCP server, `src/web` the website and `infra` the AWS setup.

## Set up and deploy

You need Node 22 or later (CI and the functions use Node 26), and AWS credentials for your account.

1. **Store the PocketSmith key.** In the AWS console, in Singapore, open Systems Manager, then Parameter Store. Create a parameter named `/retirement-planner/pocketsmith-api-key`, type **SecureString**, with your PocketSmith developer key as the value. The key never goes in this repository, the website or the logs.
2. **Deploy.** The sign-in uses the Cognito user pool of the [weightbox](https://github.com/cmeindl/weightbox) repository, in `us-west-2`; its id, the sign-in address and the site's addresses are set in `infra/app.ts`. Change them for another account.

        npm ci
        npx cdk bootstrap aws://YOUR_ACCOUNT_ID/ap-southeast-1 aws://YOUR_ACCOUNT_ID/us-west-2   # first time only
        npm run deploy -- --all

   `RetirementPlannerSignIn` adds the planner's two app clients to the shared pool. `RetirementPlanner` is the app, and outputs `Website`, `McpUrl` and `McpClientId`.

3. **Allow yourself in.** In the shared pool, your Google user must be in the `owner` group. Everyone else is refused.
4. **Open `Website`** and sign in with Google. It stays signed in for 720 days. Then enter your plan and press **Sync balances**.
5. **Connect Claude.** In Claude, add a custom connector with the `McpUrl` as its address and, under advanced settings, the `McpClientId` as the OAuth client ID. There is no client secret.

## Checks

A commit runs ESLint and Prettier on the staged files. GitHub runs tests, types, lint, `npm audit` and `cfn-lint` on `main` and on pull requests that are not drafts; Snyk runs weekly (it needs a `SNYK_TOKEN` repository secret) and Dependabot opens one grouped pull request a week. After a deploy, run `npm run smoke`. Errors in a function raise a CloudWatch alarm on the `Alerts` SNS topic; subscribe your email to it in the console. See `CLAUDE.md` and `docs/PENTEST-PLAN.md`.

## Limits

- **Bank feeds.** The site reads the balances PocketSmith already has. It cannot ask PocketSmith to refresh your bank feeds, so do that in PocketSmith first.
- **Claude connector.** Sign-in from Claude through Cognito has not been tried against a live deployment. After the move to the shared pool the client ID is new, so remove an older connector and add it again.
- **Old user pool.** The planner's first pool is still in the stack, unused, so that going back is a redeploy of the earlier code.
- **Tax.** The property sale figure is an estimate, not tax advice.
