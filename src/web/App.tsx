import { useEffect, useMemo, useState } from 'react'
import type { Balances, Plan } from '../shared/types.ts'
import { createApi, SignedOut } from './api.ts'
import type { Auth, Config } from './auth.ts'
import { Accounts } from './pages/Accounts.tsx'
import { Connect } from './pages/Connect.tsx'
import { PlanPage } from './pages/PlanPage.tsx'
import { Progress } from './pages/Progress.tsx'
import { Projection } from './pages/Projection.tsx'
import { WhatIf } from './pages/WhatIf.tsx'
import { SignIn } from './SignIn.tsx'

const pages = ['Projection', 'What-if', 'Progress', 'Your plan', 'Accounts & property', 'Connect Claude'] as const
type Page = (typeof pages)[number]

export function App({ auth, config }: { auth: Auth; config: Config }) {
  const api = useMemo(() => createApi(auth), [auth])
  const [isSignedIn, setSignedIn] = useState<boolean>()
  const [data, setData] = useState<{ plan: Plan; saved: boolean; balances: Balances | null }>()
  const [page, setPage] = useState<Page>('Projection')
  const [message, setMessage] = useState('')
  const [isBusy, setBusy] = useState(false)

  const fail = (e: unknown) => {
    if (e instanceof SignedOut) {
      setSignedIn(false)
      setData(undefined)
    } else setMessage(e instanceof Error ? e.message : 'Something went wrong')
  }
  const load = () =>
    api
      .state()
      .then((s) => {
        setData(s)
        if (!s.saved) setPage((p) => (p === 'Projection' ? 'Your plan' : p))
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
      <header>
        <strong>Retirement Planner</strong>
        <nav>
          {pages.map((p) => (
            <button
              key={p}
              aria-current={p === page ? 'page' : undefined}
              onClick={() => {
                setMessage('')
                setPage(p)
              }}
            >
              {p}
            </button>
          ))}
        </nav>
        <button
          onClick={() => {
            void auth.signOut()
            setSignedIn(false)
            setData(undefined)
          }}
        >
          Sign out
        </button>
      </header>
      <main>
        {message && (
          <p role="status" className="card">
            {message}
          </p>
        )}
        {!data ? (
          <p>Loading…</p>
        ) : page === 'Your plan' ? (
          <PlanPage key={JSON.stringify(data.plan)} plan={data.plan} onSave={save} />
        ) : page === 'Accounts & property' ? (
          <Accounts
            key={JSON.stringify(data.plan)}
            plan={data.plan}
            balances={data.balances}
            onSave={save}
            onSync={sync}
            isBusy={isBusy}
          />
        ) : page === 'Connect Claude' ? (
          <Connect config={config} />
        ) : page === 'Progress' ? (
          <Progress api={api} fail={fail} />
        ) : !data.balances ? (
          <p className="card">Sync your balances on Accounts &amp; property first.</p>
        ) : page === 'What-if' ? (
          <WhatIf key={JSON.stringify(data.plan)} plan={data.plan} balances={data.balances} onSave={save} />
        ) : (
          <Projection plan={data.plan} balances={data.balances} />
        )}
      </main>
    </>
  )
}
