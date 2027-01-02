// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import nock from 'nock'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { defaultPlan } from '../src/shared/defaults.ts'
import { App } from '../src/web/App.tsx'
import type { Auth } from '../src/web/auth.ts'
import type { Plan } from '../src/shared/types.ts'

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

  /** Opens a page by its menu name and gives back the plan that the page's save button sends. */
  async function savedFrom(page: string, saveButton: string, change: () => void): Promise<Plan> {
    let sent: Plan | undefined
    server.use(
      http.get(api('state'), () => HttpResponse.json(state)),
      http.put(api('plan'), async ({ request }) => {
        sent = (await request.json()) as Plan
        return HttpResponse.json({})
      }),
    )
    render(<App auth={auth('id-token')} config={config} />)
    await screen.findByText('Year by year')
    click(page)
    change()
    fireEvent.click(screen.getAllByRole('button', { name: saveButton })[0]!)
    await vi.waitFor(() => expect(sent).toBeDefined())
    return sent!
  }
  const type = (label: string | RegExp, value: string) =>
    fireEvent.change(screen.getAllByLabelText(label)[0]!, { target: { value } })
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  it('A4 saves the ages on Your plan as years, with an added period and income', async () => {
    const plan = await savedFrom('Your plan', 'Save and project', () => {
      type('Retire at age', '60')
      type('Money must last to age', '90')
      click('Add a period')
      click('Add income')
      type('Per year', '1,000')
    })
    expect([plan.startYear, plan.endYear]).toEqual([2030, 2060])
    expect(plan.periods.map((p) => p.fromYear)).toEqual([2027, 2032])
    expect(plan.incomes).toEqual([{ name: '', annual: 1000, fromAge: 60 }])
  })
  it('A5 saves account choices and a new property', async () => {
    const plan = await savedFrom('Accounts & property', 'Save', () => {
      fireEvent.click(screen.getByLabelText('Include Savings'))
      click('Add another property')
      type('How it counts', 'sell')
      click('I will enter it')
      type('Tax on the sale', '5000')
    })
    expect(plan.accounts).toEqual({ '1': { include: false, bucket: 'cash' } })
    expect(plan.properties).toMatchObject([
      { name: 'New property', mode: 'sell', sellYear: 2032, tax: { mode: 'manual', amount: 5000 } },
    ])
  })
  it('A6 saves a what-if scenario as the plan', async () => {
    const plan = await savedFrom('What-if', 'Save as my plan', () => type(/^Spending per year/, '70000'))
    expect(plan).toEqual({ ...defaultPlan(2026), annualSpending: 70_000 })
  })
})
