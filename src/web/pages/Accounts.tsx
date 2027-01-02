import { useState } from 'react'
import { birthYear, estimateSale, firstYearFor, linkLoans } from '../../shared/engine.ts'
import type { Balances, Plan, Property } from '../../shared/types.ts'
import { removeAt, updateAt } from '../lists.ts'
import { Card, when } from '../ui.tsx'
import { AccountsTable } from './accounts/AccountsTable.tsx'
import { newProperty } from './accounts/newProperty.ts'
import { PropertyCard } from './accounts/PropertyCard.tsx'

export function Accounts({
  plan,
  balances,
  onSave,
  onSync,
  isBusy,
}: {
  plan: Plan
  balances: Balances | null
  onSave: (p: Plan) => void
  onSync: () => void
  isBusy: boolean
}) {
  const [draft, setDraft] = useState(plan)
  const firstYear = balances ? firstYearFor(balances) : new Date().getFullYear() + 1
  const accounts = balances?.accounts ?? []
  /** Property accounts in PocketSmith that the plan does not track yet. */
  const untracked = accounts.filter((a) => a.type === 'property' && !draft.properties.some((p) => p.name === a.title))
  const loanAccounts = accounts.filter((a) => ['loans', 'mortgage'].includes(a.type))
  const linkedProperties = balances ? linkLoans(draft, balances).properties : draft.properties

  const setProperties = (properties: Property[]) => setDraft({ ...draft, properties })
  const add = (name: string, value: number) => setProperties([...draft.properties, newProperty(name, value, firstYear)])
  /** What selling would bring in, worked out with the linked loan balance. */
  const saleOf = (property: Property) =>
    property.mode === 'sell' && property.sellYear ? estimateSale(property, firstYear, draft.periods, 'expected') : null

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h1>Accounts and property</h1>
          <p className="sub">{balances ? `Last synced ${when(balances.asAt)}` : 'Not synced yet'}</p>
        </div>
        <div>
          <button className="primary" disabled={isBusy} onClick={onSync}>
            {isBusy ? 'Syncing…' : 'Sync balances'}
          </button>
          <p className="sub">
            To refresh bank feeds, use{' '}
            <a href="https://my.pocketsmith.com" target="_blank" rel="noreferrer">
              PocketSmith
            </a>
            , then sync.
          </p>
        </div>
      </div>
      {balances && (
        <AccountsTable accounts={accounts} plan={draft} onChange={(next) => setDraft({ ...draft, accounts: next })} />
      )}
      <Card title="Do you want to track any property?">
        <p className="sub">Each property is left out of your retirement funds until you choose otherwise.</p>
        <div className="row">
          {untracked.map((a) => (
            <button key={a.id} onClick={() => add(a.title, Math.abs(a.balance))}>
              Add {a.title}
            </button>
          ))}
          <button onClick={() => add('New property', 0)}>Add another property</button>
        </div>
      </Card>
      {draft.properties.map((property, i) => (
        <PropertyCard
          key={property.id}
          property={property}
          loanAccounts={loanAccounts}
          linkedLoan={linkedProperties[i]!.loan}
          sale={saleOf(linkedProperties[i]!)}
          born={birthYear(draft)}
          onChange={(next) => setProperties(updateAt(draft.properties, i, next))}
          onRemove={() => setProperties(removeAt(draft.properties, i))}
        />
      ))}
      <div>
        <button className="primary" onClick={() => onSave(draft)}>
          Save
        </button>
      </div>
    </>
  )
}
