// Sign-in on the shared page (auth.cmeindl.com): authorization code with PKCE. The tokens stay in
// localStorage, so the browser stays signed in until the refresh token ends (720 days).

export interface Config {
  signInUrl: string
  clientId: string
  mcpUrl?: string
  mcpClientId?: string
}

export interface Browser {
  origin: string
  search: string
  local: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  session: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  fetch: typeof fetch
  goTo: (url: string) => void
  /** Takes the sign-in code out of the address bar. */
  clearSearch: () => void
  now: () => number
}

const TOKENS = 'planner.tokens'
const PENDING = 'planner.signin'
const EARLY_MS = 60_000

interface Tokens {
  id: string
  refresh?: string
  expires: number
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)))

const thisBrowser = (): Browser => ({
  origin: location.origin,
  search: location.search,
  local: localStorage,
  session: sessionStorage,
  fetch: (...args) => fetch(...args),
  goTo: (url) => location.assign(url),
  clearSearch: () => history.replaceState(null, '', location.pathname),
  now: () => Date.now(),
})

export function createAuth(config: Config, browser: Browser = thisBrowser()) {
  const redirectUri = `${browser.origin}/`
  const read = (): Tokens | null => {
    try {
      return JSON.parse(browser.local.getItem(TOKENS) ?? 'null') as Tokens | null
    } catch {
      return null
    }
  }

  const form = (path: string, fields: Record<string, string>) =>
    browser.fetch(`${config.signInUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.clientId, ...fields }).toString(),
    })

  async function exchange(fields: Record<string, string>, refresh?: string): Promise<string | null> {
    const res = await form('/oauth2/token', fields)
    if (!res.ok) {
      // The refresh token has ended or was revoked. Anything else may work next time.
      if (res.status === 400) browser.local.removeItem(TOKENS)
      return null
    }
    const body = (await res.json()) as { id_token: string; refresh_token?: string; expires_in: number }
    const tokens: Tokens = {
      id: body.id_token,
      refresh: body.refresh_token ?? refresh,
      expires: browser.now() + body.expires_in * 1000,
    }
    browser.local.setItem(TOKENS, JSON.stringify(tokens))
    return tokens.id
  }

  /** Finishes a sign-in if the sign-in page has just sent the browser back. */
  async function finishSignIn(): Promise<void> {
    const params = new URLSearchParams(browser.search)
    const code = params.get('code')
    const pending = browser.session.getItem(PENDING)
    if (!code || !pending) return
    const { state, verifier } = JSON.parse(pending) as { state: string; verifier: string }
    if (params.get('state') !== state) return
    browser.session.removeItem(PENDING)
    browser.clearSearch()
    await exchange({ grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirectUri })
  }

  let finished: Promise<void> | undefined
  let refreshing: Promise<string | null> | undefined

  async function token(): Promise<string | null> {
    await (finished ??= finishSignIn().catch(() => undefined))
    const tokens = read()
    if (!tokens) return null
    if (tokens.expires - EARLY_MS > browser.now()) return tokens.id
    if (!tokens.refresh) return null
    refreshing ??= exchange({ grant_type: 'refresh_token', refresh_token: tokens.refresh }, tokens.refresh)
      .catch(() => null)
      .finally(() => {
        refreshing = undefined
      })
    return refreshing
  }

  async function signIn(): Promise<void> {
    const state = random()
    const verifier = random()
    browser.session.setItem(PENDING, JSON.stringify({ state, verifier }))
    const challenge = base64url(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))),
    )
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: config.clientId,
      redirect_uri: redirectUri,
      scope: 'openid email',
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    })
    browser.goTo(`${config.signInUrl}/oauth2/authorize?${query}`)
  }

  async function signOut(): Promise<void> {
    const refresh = read()?.refresh
    browser.local.removeItem(TOKENS)
    if (refresh) await form('/oauth2/revoke', { token: refresh }).catch(() => undefined)
    browser.goTo(
      `${config.signInUrl}/logout?${new URLSearchParams({ client_id: config.clientId, logout_uri: redirectUri })}`,
    )
  }

  return { token, signIn, signOut }
}

export type Auth = ReturnType<typeof createAuth>
