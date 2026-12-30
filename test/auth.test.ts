import { describe, expect, it } from 'vitest';
import { createAuth, type Browser } from '../src/web/auth.ts';

const config = { signInUrl: 'https://auth.example.test', clientId: 'web' };
const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

function setup() {
  const local = memory();
  const session = memory();
  const calls: { url: string; body: URLSearchParams }[] = [];
  const gone: string[] = [];
  const state = { now: 0, status: 200, search: '', cleared: false };
  const browser = (): Browser => ({
    origin: 'https://planner.example.test',
    search: state.search,
    local,
    session,
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, body: new URLSearchParams(init.body as string) });
      const refresh = calls.at(-1)!.body.get('grant_type') === 'authorization_code' ? { refresh_token: 'r1' } : {};
      return new Response(JSON.stringify({ id_token: `id${calls.length}`, expires_in: 3600, ...refresh }), { status: state.status });
    }) as unknown as typeof fetch,
    goTo: (url) => void gone.push(url),
    clearSearch: () => { state.cleared = true; },
    now: () => state.now,
  });
  /** Goes to the sign-in page and comes back, as the browser would. */
  const signInAndReturn = async (returnedState?: string) => {
    await createAuth(config, browser()).signIn();
    const sent = new URL(gone.at(-1)!);
    state.search = `?code=abc&state=${returnedState ?? sent.searchParams.get('state')}`;
    return { sent, auth: createAuth(config, browser()) };
  };
  return { local, session, calls, gone, state, browser, signInAndReturn };
}

describe('shared sign-in', () => {
  it('S1 is signed out with no tokens, and calls nobody', async () => {
    const t = setup();
    expect(await createAuth(config, t.browser()).token()).toBeNull();
    expect(t.calls).toHaveLength(0);
  });

  it('S2 sends the browser to the shared page with PKCE and finishes on return', async () => {
    const t = setup();
    const { sent, auth } = await t.signInAndReturn();
    expect(sent.origin + sent.pathname).toBe('https://auth.example.test/oauth2/authorize');
    expect(sent.searchParams.get('redirect_uri')).toBe('https://planner.example.test/');
    expect(sent.searchParams.get('code_challenge_method')).toBe('S256');
    expect(await Promise.all([auth.token(), auth.token()])).toEqual(['id1', 'id1']);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]!.body.get('code_verifier')).toBeTruthy();
    expect(t.state.cleared).toBe(true);
  });

  it('S3 ignores a code whose state it did not send', async () => {
    const t = setup();
    const { auth } = await t.signInAndReturn('someone-else');
    expect(await auth.token()).toBeNull();
    expect(t.calls).toHaveLength(0);
  });

  it('S4 stays signed in after the ID token runs out, using the refresh token', async () => {
    const t = setup();
    await (await t.signInAndReturn()).auth.token();
    t.state.now = 30 * 24 * 3_600_000;
    t.state.search = '';
    expect(await createAuth(config, t.browser()).token()).toBe('id2');
    expect(t.calls[1]!.body.get('refresh_token')).toBe('r1');
    expect(t.local.data.get('planner.tokens')).toContain('r1');
  });

  it('S5 forgets a refused refresh token but keeps it through a server fault', async () => {
    const t = setup();
    await (await t.signInAndReturn()).auth.token();
    t.state.now = 7_200_000;
    t.state.search = '';
    t.state.status = 500;
    expect(await createAuth(config, t.browser()).token()).toBeNull();
    expect(t.local.data.size).toBe(1);
    t.state.status = 400;
    expect(await createAuth(config, t.browser()).token()).toBeNull();
    expect(t.local.data.size).toBe(0);
  });

  it('S6 signing out revokes the refresh token and ends the shared page session', async () => {
    const t = setup();
    const { auth } = await t.signInAndReturn();
    await auth.token();
    await auth.signOut();
    expect(t.local.data.size).toBe(0);
    expect(t.calls.at(-1)!.url).toBe('https://auth.example.test/oauth2/revoke');
    expect(t.gone.at(-1)).toContain('https://auth.example.test/logout?client_id=web&logout_uri=');
  });
});
