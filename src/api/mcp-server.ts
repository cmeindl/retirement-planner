import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { accountSetting } from '../shared/engine.ts'
import type { Case } from '../shared/types.ts'
import { PocketSmithError } from './pocketsmith.ts'
import { UserError, type Planner } from './service.ts'

const inflation = z.enum(['low', 'expected', 'high']).default('expected').describe('Inflation case')
const changes = z
  .record(z.string(), z.unknown())
  .describe(
    'Top-level plan fields to replace: dob, startYear, endYear, annualSpending, periods, returns, superAccessAge, incomes, properties, accounts. Read get_plan first; a list or object is replaced whole.',
  )

const json = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] })

async function answer(work: () => Promise<unknown>) {
  try {
    return json(await work())
  } catch (e) {
    const message = e instanceof UserError || e instanceof PocketSmithError ? e.message : 'Something went wrong'
    return { ...json({ error: message }), isError: true }
  }
}

/** Never returns the PocketSmith key or transactions: the planner holds neither. */
export function buildServer(planner: Planner, canWrite: boolean): McpServer {
  const server = new McpServer({ name: 'retirement-planner', version: '1.0.0' })
  const read = { readOnlyHint: true }

  server.registerTool(
    'get_summary',
    {
      description: 'Balance today, when the money runs out, most you can spend, and position against the baseline',
      inputSchema: { inflation },
      annotations: read,
    },
    ({ inflation }) =>
      answer(async () => {
        const [projection, state, progress] = [
          await planner.projection(undefined, inflation as Case),
          await planner.state(),
          await planner.progress(),
        ]
        const first = projection.rows[0]
        return {
          balancesAsAt: state.balances?.asAt,
          balanceAtEndOfFirstYear: first?.balance,
          runsOut: projection.runsOut,
          runsOutAge: projection.runsOutAge,
          yearsShort: projection.yearsShort,
          maxYearlySpendingTodaysDollars: projection.maxSpending,
          latestAgainstBaseline: progress.points.at(-1) ?? null,
        }
      }),
  )
  server.registerTool(
    'get_balances',
    { description: 'Account balances and when they were synced', annotations: read },
    () =>
      answer(async () => {
        const { plan, balances } = await planner.state()
        return {
          asAt: balances?.asAt,
          accounts: balances?.accounts.map((a) => ({ ...a, ...accountSetting(plan, a) })) ?? [],
        }
      }),
  )
  server.registerTool('get_plan', { description: 'The saved plan', annotations: read }, () =>
    answer(() => planner.plan()),
  )
  server.registerTool(
    'get_plan_versions',
    { description: 'Earlier versions of the plan, newest first', annotations: read },
    () => answer(async () => (await planner.versions()).map(({ id, by, savedAt }) => ({ id, by, savedAt }))),
  )
  server.registerTool(
    'get_projection',
    {
      description: 'Year by year earnings, spending and balance in future dollars',
      inputSchema: { inflation },
      annotations: read,
    },
    ({ inflation }) => answer(() => planner.projection(undefined, inflation as Case)),
  )
  server.registerTool(
    'get_progress',
    { description: 'Saved weekly balances against the baseline plan', annotations: read },
    () => answer(() => planner.progress()),
  )
  server.registerTool(
    'run_whatif',
    {
      description: 'Project with changes to the plan without saving them',
      inputSchema: { changes, inflation },
      annotations: read,
    },
    ({ changes, inflation }) =>
      answer(async () => planner.projection(planner.validate(await planner.mergePlan(changes)), inflation as Case)),
  )

  if (canWrite) {
    server.registerTool(
      'update_plan',
      { description: 'Change and save the plan. The previous version is kept.', inputSchema: { changes } },
      ({ changes }) => answer(async () => planner.savePlan(await planner.mergePlan(changes), 'claude')),
    )
    server.registerTool(
      'restore_plan',
      { description: 'Make an earlier version current again', inputSchema: { id: z.string() } },
      ({ id }) => answer(() => planner.restore(id, 'claude')),
    )
    server.registerTool(
      'sync_balances',
      { description: 'Fetch the latest balances PocketSmith holds. Does not refresh bank feeds.' },
      () => answer(() => planner.sync()),
    )
  }
  return server
}
