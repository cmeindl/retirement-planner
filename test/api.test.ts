import { describe, expect, it } from 'vitest'
import type { APIGatewayProxyEventV2 } from 'aws-lambda'
import { route } from '../src/api/http.ts'
import { handler } from '../src/api/http.ts'
import { isOwner } from '../src/api/owner.ts'
import { handle } from '../src/api/mcp.ts'
import { buildServer } from '../src/api/mcp-server.ts'
import { fetchBalances, PocketSmithError, toAccounts } from '../src/api/pocketsmith.ts'
import { Planner } from '../src/api/service.ts'
import { MemoryStore } from '../src/api/store.ts'
import { defaultPlan } from '../src/shared/defaults.ts'

const balances = {
  asAt: '2026-12-29T10:00:00Z',
  accounts: [{ id: '1', title: 'Savings', type: 'bank', balance: 1_000_000 }],
}
function setup(fetchImpl = async () => balances) {
  let now = new Date('2026-12-29T10:00:00Z')
  const planner = new Planner({ store: new MemoryStore(), balances: fetchImpl, now: () => now })
  return { planner, tick: (iso: string) => (now = new Date(iso)) }
}
const event = (method: string, body?: unknown, token?: string, path = '/mcp') =>
  ({
    rawPath: path,
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    requestContext: { domainName: 'example.test', http: { method } },
  }) as unknown as APIGatewayProxyEventV2
const verify = async (t: string) => {
  if (t === 'bad') throw new Error('bad')
  if (t === 'stranger') return { sub: 'other', scopes: ['planner/read', 'planner/write'], groups: ['admin'] }
  return { sub: 'me', groups: ['owner'], scopes: t === 'write' ? ['planner/read', 'planner/write'] : ['planner/read'] }
}

async function call(planner: Planner, token: string, name: string, args: object = {}) {
  const res = await handle(
    event('POST', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, token),
    verify,
    (canWrite) => buildServer(planner, canWrite),
  )
  return JSON.parse(res.body!) as { result?: { isError?: boolean; content: { text: string }[] }; error?: unknown }
}

describe('MCP server', () => {
  it('M1 refuses calls without a valid token and says where to sign in', async () => {
    for (const token of [undefined, 'bad']) {
      const res = await handle(event('POST', {}, token), verify)
      expect(res.statusCode).toBe(401)
      expect(String(res.headers?.['www-authenticate'])).toContain('/.well-known/oauth-protected-resource/mcp')
    }
  })
  it('M4 to M8 what-if, update, refuse, restore', async () => {
    const { planner, tick } = setup()
    await planner.sync()
    const first = await planner.savePlan(defaultPlan(2026), 'you')
    const whatIf = await call(planner, 'read', 'run_whatif', { changes: { annualSpending: 1 } })
    expect(whatIf.result?.isError).toBeFalsy()
    expect((await planner.plan()).annualSpending).toBe(80_000)

    tick('2026-12-30T00:00:00Z')
    await call(planner, 'write', 'update_plan', { changes: { annualSpending: 70_000 } })
    expect((await planner.plan()).annualSpending).toBe(70_000)
    expect((await planner.versions())[0]!.by).toBe('claude')

    const bad = await call(planner, 'write', 'update_plan', { changes: { annualSpending: -5 } })
    expect(bad.result?.content[0]!.text).toContain('annualSpending')
    const readOnly = await call(planner, 'read', 'update_plan', { changes: { annualSpending: 1 } })
    expect(readOnly.error ?? readOnly.result?.isError).toBeTruthy()
    expect((await planner.plan()).annualSpending).toBe(70_000)

    tick('2026-12-31T00:00:00Z')
    await call(planner, 'write', 'restore_plan', { id: first.id })
    expect((await planner.plan()).annualSpending).toBe(80_000)
  })
})

describe('progress', () => {
  it('M9 to M11 one snapshot a week, none on failure, baseline compared', async () => {
    let shouldFail = false
    const { planner, tick } = setup(async () => {
      if (shouldFail) throw new PocketSmithError('down')
      return balances
    })
    await planner.sync()
    await planner.setBaseline()
    await planner.snapshot()
    await planner.snapshot()
    expect((await planner.progress()).points).toHaveLength(1)
    expect((await planner.progress()).points[0]!.difference).toBeCloseTo(0)
    shouldFail = true
    tick('2027-01-11T00:00:00Z')
    await expect(planner.snapshot()).rejects.toThrow('down')
    expect((await planner.progress()).points).toHaveLength(1)
  })
})

describe('PocketSmith', () => {
  it('counts each transaction account once', () => {
    const part = { id: 7, current_balance: 100 }
    expect(toAccounts([{ id: 1, title: 'A', type: 'bank', transaction_accounts: [part, part] }])[0]!.balance).toBe(100)
  })
  it('W9 names the parameter when the key is refused and never echoes the key', async () => {
    const http = (async () => new Response('secret-key', { status: 401 })) as typeof fetch
    const error = await fetchBalances('secret-key', new Date(), http).catch((e: Error) => e)
    expect((error as Error).message).toContain('/retirement-planner/pocketsmith-api-key')
    expect((error as Error).message).not.toContain('secret-key')
  })
})

describe('web API', () => {
  it('returns field errors and unknown routes cleanly', async () => {
    const { planner } = setup()
    expect(await route(planner, 'PUT', '/api/plan', { dob: 'x' })).toMatchObject({ statusCode: 400 })
    expect(await route(planner, 'GET', '/api/nope', undefined)).toMatchObject({ statusCode: 404 })
  })
})

describe('owner only', () => {
  it('O1 reads the owner group from either claim shape and nothing else', () => {
    for (const yes of [['owner'], ['admin', 'owner'], '[admin owner]', 'owner']) expect(isOwner(yes)).toBe(true)
    for (const no of [undefined, '', [], ['admin'], '[owners]', ['co-owner']]) expect(isOwner(no)).toBe(false)
  })
  it('O2 the web API refuses a signed-in user who is not the owner', async () => {
    for (const claims of [{}, { 'cognito:groups': '[admin]' }]) {
      const res = await handler({
        rawPath: '/api/state',
        requestContext: { http: { method: 'GET' }, authorizer: { jwt: { claims } } },
      } as unknown as APIGatewayProxyEventV2)
      expect(res).toMatchObject({ statusCode: 403 })
    }
  })
  it('O3 the MCP server refuses a valid token from someone who is not the owner', async () => {
    const res = await handle(event('POST', {}, 'stranger'), verify)
    expect(res.statusCode).toBe(403)
  })
})
