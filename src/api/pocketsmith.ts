import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm'
import type { Account, Balances } from '../shared/types.ts'

const BASE = 'https://api.pocketsmith.com/v2'
export const KEY_PARAMETER = '/retirement-planner/pocketsmith-api-key'

/** Safe to show the user: never carries the key or a response body. */
export class PocketSmithError extends Error {}

export async function readKey(): Promise<string> {
  try {
    const r = await new SSMClient({}).send(new GetParameterCommand({ Name: KEY_PARAMETER, WithDecryption: true }))
    if (r.Parameter?.Value) return r.Parameter.Value
  } catch {
    // fall through to the message below
  }
  throw new PocketSmithError(`No PocketSmith API key. Add it in Parameter Store as ${KEY_PARAMETER}.`)
}

interface RawAccount {
  id: number
  title: string
  type: string
  current_balance?: number
  current_balance_in_base_currency?: number
  current_balance_date?: string
  transaction_accounts?: {
    id: number
    current_balance?: number
    current_balance_in_base_currency?: number
    current_balance_date?: string
  }[]
}

/** One entry per account, so a bank connected twice is not counted twice. */
export function toAccounts(raw: RawAccount[]): Account[] {
  return raw.map((a) => {
    const parts = [...new Map((a.transaction_accounts ?? []).map((t) => [t.id, t])).values()]
    const sum = parts.reduce((s, t) => s + (t.current_balance_in_base_currency ?? t.current_balance ?? 0), 0)
    const balance = a.current_balance_in_base_currency ?? a.current_balance ?? sum
    const dates = [a.current_balance_date, ...parts.map((t) => t.current_balance_date)].filter(Boolean).sort()
    return { id: String(a.id), title: a.title, type: a.type, balance, balanceDate: dates.at(-1) }
  })
}

export async function fetchBalances(key: string, now = new Date(), http: typeof fetch = fetch): Promise<Balances> {
  const get = async <T>(path: string): Promise<T> => {
    let res: Response
    try {
      res = await http(BASE + path, {
        headers: { 'X-Developer-Key': key, Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      throw new PocketSmithError('PocketSmith did not respond. Showing the last saved balances.')
    }
    if (res.status === 401 || res.status === 403)
      throw new PocketSmithError(`PocketSmith refused the API key in ${KEY_PARAMETER}.`)
    if (!res.ok) throw new PocketSmithError(`PocketSmith returned an error (${res.status}).`)
    return (await res.json()) as T
  }
  const me = await get<{ id: number }>('/me')
  const accounts = await get<RawAccount[]>(`/users/${me.id}/accounts`)
  return { asAt: now.toISOString(), accounts: toAccounts(accounts) }
}
