import { fetchBalances, readKey } from './pocketsmith.ts'
import { Planner } from './service.ts'
import { DynamoStore } from './store.ts'

export const planner = () =>
  new Planner({
    store: new DynamoStore(process.env.TABLE!),
    balances: async () => fetchBalances(await readKey()),
    now: () => new Date(),
  })
