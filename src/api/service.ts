import { defaultPlan } from '../shared/defaults.ts';
import { accountSetting, firstYearFor, linkLoans, maxSpending, potsFrom, project } from '../shared/engine.ts';
import { progressAgainst, type Baseline, type Snapshot } from '../shared/progress.ts';
import { planSchema, type Balances, type Case, type Plan } from '../shared/types.ts';
import type { Store } from './store.ts';

export interface PlanVersion { id: string; savedAt: string; by: 'you' | 'claude'; plan: Plan }

export interface Deps {
  store: Store;
  balances: () => Promise<Balances>;
  now: () => Date;
}

export class UserError extends Error {}

/** Monday of the week, so a job run twice in a week writes one snapshot. */
export const weekKey = (d: Date) => {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
  return m.toISOString().slice(0, 10);
};

export class Planner {
  constructor(private deps: Deps) {}

  async plan(): Promise<Plan> {
    const current = await this.deps.store.get<PlanVersion>('PLAN#CURRENT');
    return current?.plan ?? defaultPlan(this.deps.now().getUTCFullYear());
  }

  private balances() {
    return this.deps.store.get<Balances>('BALANCES');
  }

  async state() {
    const current = await this.deps.store.get<PlanVersion>('PLAN#CURRENT');
    return { plan: await this.plan(), saved: current !== null, balances: await this.balances() };
  }

  /** Checks a plan without saving it. */
  validate(input: unknown): Plan {
    const parsed = planSchema.safeParse(input);
    if (!parsed.success) throw new UserError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
    return parsed.data;
  }

  async savePlan(input: unknown, by: PlanVersion['by']): Promise<PlanVersion> {
    const plan = this.validate(input);
    const savedAt = this.deps.now().toISOString();
    const version: PlanVersion = { id: savedAt, savedAt, by, plan };
    await this.deps.store.put(`PLAN#V#${version.id}`, version);
    await this.deps.store.put('PLAN#CURRENT', version);
    return version;
  }

  /** Shallow merge: each top-level field given replaces that field. */
  async mergePlan(changes: Record<string, unknown>) {
    return { ...(await this.plan()), ...changes };
  }

  async versions() {
    const all = await this.deps.store.list<PlanVersion>('PLAN#V#');
    return all.reverse().slice(0, 50);
  }

  async restore(id: string, by: PlanVersion['by']) {
    const old = await this.deps.store.get<PlanVersion>(`PLAN#V#${id}`);
    if (!old) throw new UserError('No plan version with that id');
    return this.savePlan(old.plan, by);
  }

  async sync(): Promise<Balances> {
    const balances = await this.deps.balances();
    await this.deps.store.put('BALANCES', balances);
    return balances;
  }

  async projection(plan?: Plan, which: Case = 'expected') {
    const p = plan ?? (await this.plan());
    const balances = await this.balances();
    if (!balances) throw new UserError('No balances yet. Sync with PocketSmith first.');
    const start = potsFrom(p, balances);
    const firstYear = firstYearFor(balances);
    const linked = linkLoans(p, balances);
    return { ...project(linked, start, firstYear, which), maxSpending: maxSpending(linked, start, firstYear, which), firstYear };
  }

  private total(plan: Plan, balances: Balances) {
    const pots = potsFrom(plan, balances);
    return pots.cash + pots.investments + pots.super;
  }

  /** Saves this week's balances. A failed fetch records nothing, never a zero. */
  async snapshot(): Promise<Snapshot> {
    const balances = await this.sync();
    const plan = await this.plan();
    const snap: Snapshot = {
      date: balances.asAt.slice(0, 10),
      total: this.total(plan, balances),
      accounts: balances.accounts.filter((a) => accountSetting(plan, a)?.include).map((a) => ({ id: a.id, balance: a.balance })),
      properties: plan.properties.map((p) => ({ id: p.id, value: p.value })),
    };
    await this.deps.store.put(`SNAP#${weekKey(this.deps.now())}`, snap);
    return snap;
  }

  async setBaseline(): Promise<Baseline> {
    const plan = await this.plan();
    const balances = await this.balances();
    if (!balances) throw new UserError('No balances yet. Sync with PocketSmith first.');
    const projection = await this.projection(plan);
    const setAt = this.deps.now().toISOString();
    const baseline: Baseline = {
      setAt,
      points: [
        { date: balances.asAt.slice(0, 10), total: this.total(plan, balances) },
        ...projection.rows.map((r) => ({ date: `${r.year}-12-31`, total: r.balance })),
      ],
    };
    await this.deps.store.put(`BASELINE#V#${setAt}`, baseline);
    await this.deps.store.put('BASELINE#CURRENT', baseline);
    return baseline;
  }

  async progress() {
    const baseline = await this.deps.store.get<Baseline>('BASELINE#CURRENT');
    const snapshots = await this.deps.store.list<Snapshot>('SNAP#');
    return { baselineSetAt: baseline?.setAt ?? null, points: progressAgainst(baseline, snapshots) };
  }
}
