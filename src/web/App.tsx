import { useEffect, useMemo, useState } from 'react'
import type { Plan, PlannerState } from '../shared/types.ts'
import { createApi, SignedOut, type Api } from './api.ts'
import type { Auth, Config } from './auth.ts'
import { Accounts } from './pages/Accounts.tsx'
import { Connect } from './pages/Connect.tsx'
import { PlanPage } from './pages/PlanPage.tsx'
import { Progress } from './pages/Progress.tsx'
import { Projection } from './pages/Projection.tsx'
import { WhatIf } from './pages/WhatIf.tsx'
import { SignIn } from './SignIn.tsx'

const PAGES = ['Projection', 'What-if', 'Progress', 'Your plan', 'Accounts & property', 'Connect Claude'] as const
type Page = (typeof PAGES)[number]

export function App({ auth, config }: { auth: Auth; config: Config }) {
  const api = useMemo(() => createApi(auth), [auth])
  const [isSignedIn, setSignedIn] = useState<boolean>()
  const [data, setData] = useState<PlannerState>()
  const [page, setPage] = useState<Page>('Projection')
  const [message, setMessage] = useState('')
  const [isBusy, setBusy] = useState(false)

  const showSignIn = () => {
    setSignedIn(false)
    setData(undefined)
  }
  const fail = (e: unknown) => {
    if (e instanceof SignedOut) showSignIn()
    else setMessage(e instanceof Error ? e.message : 'Something went wrong')
  }
  const load = () =>
    api
      .state()
      .then((state) => {
        setData(state)
        // A first visit starts on the plan, unless another page has already been chosen.
        if (!state.saved) setPage((current) => (current === 'Projection' ? 'Your plan' : current))
      })
      .catch(fail)

  useEffect(() => {
    void auth.token().then((t) => setSignedIn(t !== null))
  }, [auth])
  useEffect(() => {
    if (isSignedIn) void load()
  }, [isSignedIn])

  if (isSignedIn === undefined) return null
  if (!isSignedIn) return <SignIn auth={auth} />

  const save = async (plan: Plan) => {
    setMessage('')
    try {
      await api.savePlan(plan)
      await load()
      setMessage('Saved')
      setPage(data?.balances ? 'Projection' : 'Accounts & property')
    } catch (e) {
      fail(e)
    }
  }
  const open = (next: Page) => {
    setMessage('')
    setPage(next)
  }
  const signOut = () => {
    void auth.signOut()
    showSignIn()
  }
  const sync = async () => {
    setMessage('')
    setBusy(true)
    try {
      await api.sync()
      await load()
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Header page={page} onOpen={open} onSignOut={signOut} />
      <main>
        {message && (
          <p role="status" className="card">
            {message}
          </p>
        )}
        {data ? (
          <PageContent
            page={page}
            data={data}
            api={api}
            config={config}
            fail={fail}
            onSave={save}
            onSync={sync}
            isBusy={isBusy}
          />
        ) : (
          <p>Loading…</p>
        )}
      </main>
    </>
  )
}

function Header({ page, onOpen, onSignOut }: { page: Page; onOpen: (p: Page) => void; onSignOut: () => void }) {
  return (
    <header>
      <strong>Retirement Planner</strong>
      <nav>
        {PAGES.map((name) => (
          <button key={name} aria-current={name === page ? 'page' : undefined} onClick={() => onOpen(name)}>
            {name}
          </button>
        ))}
      </nav>
      <button onClick={onSignOut}>Sign out</button>
    </header>
  )
}

interface PageProps {
  page: Page
  data: PlannerState
  api: Api
  config: Config
  fail: (e: unknown) => void
  onSave: (p: Plan) => void
  onSync: () => void
  isBusy: boolean
}

function PageContent({ page, data, api, config, fail, onSave, onSync, isBusy }: PageProps) {
  const { plan, balances } = data
  // Pages that edit a copy of the plan start again whenever the saved plan changes.
  const planKey = JSON.stringify(plan)
  switch (page) {
    case 'Your plan':
      return <PlanPage key={planKey} plan={plan} onSave={onSave} />
    case 'Accounts & property':
      return <Accounts key={planKey} plan={plan} balances={balances} onSave={onSave} onSync={onSync} isBusy={isBusy} />
    case 'Connect Claude':
      return <Connect config={config} />
    case 'Progress':
      return <Progress api={api} fail={fail} />
  }
  if (!balances) return <p className="card">Sync your balances on Accounts &amp; property first.</p>
  if (page === 'What-if') return <WhatIf key={planKey} plan={plan} balances={balances} onSave={onSave} />
  return <Projection plan={plan} balances={balances} />
}
