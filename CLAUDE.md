# Retirement planner

A private, single-owner website for retirement what-if analysis using PocketSmith balances, with its own MCP server.

## Working rules

- Low cost is a hard requirement. Name the monthly cost of anything new before adding it.
- Never change AWS production, deploy to production, delete data or send anything outside the project without the owner's go-ahead. Dev work and read-only checks are fine.
- Never commit secrets, tokens or real personal data, including in test fixtures. Balances and plan figures are personal data.
- Tests first: lock in current behaviour before changing it. Report failures honestly, with counts.
- Never skip, disable or weaken a test or a scan to get a green build. An accepted risk is written down with its reason and, where possible, an expiry date.
- CI minutes are limited: fewer, bigger pull requests, open them as drafts, push in batches.
- If two pieces of work touch the same files (lockfile, infrastructure), do them in one PR or one after the other.
- No commits that only update task or progress files.
- Names follow `docs/NAMING.md` and lint enforces it: camelCase for variables and functions, PascalCase for types and React components, booleans start with `is`/`has`/`can`/`should`, acronyms as words (`userId`). Never rename anything stored or sent (table attributes, API fields, MCP tool names, env vars).

## Commands

    npm ci
    npm run check                        # lint, format check, typecheck, tests
    npx vitest run test/engine.test.ts   # one file
    npx vitest run -t "P1"               # one test
    npm run synth                        # build the site and the CloudFormation templates
    npm run deploy -- --all              # production: only with the owner's go-ahead
    npm run smoke                        # read-only checks of the live site, after every deploy
    npm run pentest                      # live pen test, read-only: see docs/PENTEST-PLAN.md

## Architecture

- `src/shared`: projection engine and types (zod), used by both sides.
- `src/api`: three Lambdas (`http.ts` website API, `mcp.ts` MCP server, `snapshot.ts` daily sync) over `service.ts`; DynamoDB behind `store.ts`.
- `src/web`: React and Vite single page app.
- `infra`: CDK. `RetirementPlanner` (ap-southeast-1) is the app; `RetirementPlannerSignIn` (us-west-2) adds app clients to the pool owned by the weightbox repository.

There is one stack, which is production: there is no dev environment, and deploys are run by hand. This is a deliberate choice (CDK rather than SAM, one package rather than workspaces) made to keep a small live app simple.

## Must never change

- Only members of the `owner` group get in, checked in the website API and again in the MCP server. Identity comes only from the verified token.
- The PocketSmith key lives in SSM Parameter Store and is never returned, logged or committed.
- The data table is retained, deletion protected and recoverable. Stacks have termination protection.
- A failed PocketSmith fetch records nothing, never a zero.
