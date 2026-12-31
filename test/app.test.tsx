// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import nock from 'nock'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defaultPlan } from '../src/shared/defaults.ts'
import { App } from '../src/web/App.tsx'
import type { Auth } from '../src/web/auth.ts'

const balances = { asAt: '2026-12-29T10:00:00Z', accounts: [{ id: '1', title: 'Savings', type: 'bank', balance: 1e6 }] }
const state = { plan: defaultPlan(2026), saved: true, balances }
const server = setupServer()
// Here MSW does the blocking in place of nock (the two cannot both wrap fetch): an unhandled request is an error.
beforeAll(() => {
  nock.restore()
  server.listen({ onUnhandledFrame: 'error' })
})
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())

const auth = (token: string | null): Auth => ({
  token: async () => token,
  signIn: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
})
const config = { signInUrl: 'https://auth.example.test', clientId: 'web' }
const api = (path: string) => `${location.origin}/api/${path}`

describe('website', () => {
  it('A1 shows a Sign in button when signed out, and does not sign in by itself', async () => {
    const signedOut = auth(null)
    render(<App auth={signedOut} config={config} />)
    const button = await screen.findByRole('button', { name: 'Sign in' })
    expect(signedOut.signIn).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect(signedOut.signIn).toHaveBeenCalled()
  })
  it('A2 sends the token and shows the projection', async () => {
    let sent: string | null = null
    server.use(
      http.get(api('state'), ({ request }) => {
        sent = request.headers.get('authorization')
        return HttpResponse.json(state)
      }),
    )
    render(<App auth={auth('id-token')} config={config} />)
    expect(await screen.findByText('Year by year')).toBeTruthy()
    expect(sent).toBe('id-token')
  })
  it('A3 goes back to Sign in when the API refuses the token', async () => {
    server.use(http.get(api('state'), () => new HttpResponse(null, { status: 401 })))
    render(<App auth={auth('old')} config={config} />)
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy()
  })
})
