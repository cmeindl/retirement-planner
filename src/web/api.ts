import type { Baseline, ProgressPoint } from '../shared/progress.ts';
import type { Balances, Plan } from '../shared/types.ts';
import type { Auth } from './auth.ts';

export class SignedOut extends Error {}

export function createApi(auth: Auth) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = await auth.token();
    if (!token) throw new SignedOut();
    const res = await fetch(`/api/${path}`, {
      method,
      headers: { authorization: token, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) throw new SignedOut();
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${res.status})`);
    return json as T;
  }
  return {
    state: () => call<{ plan: Plan; saved: boolean; balances: Balances | null }>('GET', 'state'),
    savePlan: (plan: Plan) => call<{ plan: Plan }>('PUT', 'plan', plan),
    sync: () => call<Balances>('POST', 'sync'),
    progress: () => call<{ baselineSetAt: string | null; points: ProgressPoint[] }>('GET', 'progress'),
    setBaseline: () => call<Baseline>('POST', 'baseline'),
  };
}

export type Api = ReturnType<typeof createApi>;
