import { defaultPlan } from '../shared/defaults.ts'
import { accountSetting, maxSpending, potsFrom, project, projectionStart, totalOf } from '../shared/engine.ts'
import { progressAgainst, type Baseline, type ProgressReport, type Snapshot } from '../shared/progress.ts'
import { planSchema, type Balances, type Case, type Plan, type PlannerState } from '../shared/types.ts'
import type { Store } from './store.ts'

export interface PlanVersion {
  id: string
  savedAt: string
  by: 'you' | 'claude'
  plan: Plan
}

export interface Deps {
  store: Store
  balances: () => Promise<Balances>
  now: () => Date
}

export class UserError extends Error {}

const CURRENT_PLAN = 'PLAN#CURRENT'
const PLAN_VERSION = 'PLAN#V#'
const BALANCES = 'BALANCES'
const CURRENT_BASELINE = 'BASELINE#CURRENT'
const BASELINE_VERSION = 'BASELINE#V#'
const SNAPSHOT = 'SNAP#'

/** Monday of the week, so a job run twice in a week writes one snapshot. */
export const weekKey = (d: Date) => {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)))
  return m.toISOString().slice(0, 10)
}

export class Planner {
  constructor(private deps: Deps) {}

  private savedVersion() {
    return this.deps.store.get<PlanVersion>(CURRENT_PLAN)
  }

  private planOrDefault(saved: PlanVersion | null): Plan {
    return saved?.plan ?? defaultPlan(this.deps.now().getUTCFullYear())
  }

  async plan(): Promise<Plan> {
    return this.planOrDefault(await this.savedVersion())
  }

  private balances() {
    return this.deps.store.get<Balances>(BALANCES)
  }

  private async syncedBalances(): Promise<Balances> {
    const balances = await this.balances()
    if (!balances) throw new UserError('No balances yet. Sync with PocketSmith first.')
    return balances
  }

  async state(): Promise<PlannerState> {
    const saved = await this.savedVersion()
    return { plan: this.planOrDefault(saved), saved: saved !== null, balances: await this.balances() }
  }

  /** Checks a plan without saving it. */
  validate(input: unknown): Plan {
    const parsed = planSchema.safeParse(input)
    if (!parsed.success)
      throw new UserError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '))
    return parsed.data
  }

  async savePlan(input: unknown, by: PlanVersion['by']): Promise<PlanVersion> {
    const plan = this.validate(input)
    const savedAt = this.deps.now().toISOString()
    const version: PlanVersion = { id: savedAt, savedAt, by, plan }
    await this.deps.store.put(PLAN_VERSION + version.id, version)
    await this.deps.store.put(CURRENT_PLAN, version)
    return version
  }

  /** Shallow merge: each top-level field given replaces that field. */
  async mergePlan(changes: Record<string, unknown>) {
    return { ...(await this.plan()), ...changes }
  }

  async versions() {
    const all = await this.deps.store.list<PlanVersion>(PLAN_VERSION)
    return all.reverse().slice(0, 50)
  }

  async restore(id: string, by: PlanVersion['by']) {
    const old = await this.deps.store.get<PlanVersion>(PLAN_VERSION + id)
    if (!old) throw new UserError('No plan version with that id')
    return this.savePlan(old.plan, by)
  }

  async sync(): Promise<Balances> {
    const balances = await this.deps.balances()
    await this.deps.store.put(BALANCES, balances)
    return balances
  }

  /** Projects the given plan, or the saved one, from the last synced balances. */
  async projection(plan?: Plan, which: Case = 'expected') {
    const chosen = plan ?? (await this.plan())
    const { linked, pots, firstYear } = projectionStart(chosen, await this.syncedBalances())
    return {
      ...project(linked, pots, firstYear, which),
      maxSpending: maxSpending(linked, pots, firstYear, which),
      firstYear,
    }
  }

  /** Saves this week's balances. A failed fetch records nothing, never a zero. */
  async snapshot(): Promise<Snapshot> {
    const balances = await this.sync()
    const plan = await this.plan()
    const snapshot: Snapshot = {
      date: balances.asAt.slice(0, 10),
      total: totalOf(potsFrom(plan, balances)),
      accounts: balances.accounts
        .filter((account) => accountSetting(plan, account)?.include)
        .map((account) => ({ id: account.id, balance: account.balance })),
      properties: plan.properties.map((property) => ({ id: property.id, value: property.value })),
    }
    await this.deps.store.put(SNAPSHOT + weekKey(this.deps.now()), snapshot)
    return snapshot
  }

  /** Keeps today's projection to measure later snapshots against. */
  async setBaseline(): Promise<Baseline> {
    const plan = await this.plan()
    const balances = await this.syncedBalances()
    const { linked, pots, firstYear } = projectionStart(plan, balances)
    const setAt = this.deps.now().toISOString()
    const baseline: Baseline = {
      setAt,
      points: [
        { date: balances.asAt.slice(0, 10), total: totalOf(pots) },
        ...project(linked, pots, firstYear).rows.map((row) => ({ date: `${row.year}-12-31`, total: row.balance })),
      ],
    }
    await this.deps.store.put(BASELINE_VERSION + setAt, baseline)
    await this.deps.store.put(CURRENT_BASELINE, baseline)
    return baseline
  }

  async progress(): Promise<ProgressReport> {
    const baseline = await this.deps.store.get<Baseline>(CURRENT_BASELINE)
    const snapshots = await this.deps.store.list<Snapshot>(SNAPSHOT)
    return { baselineSetAt: baseline?.setAt ?? null, points: progressAgainst(baseline, snapshots) }
  }
}
