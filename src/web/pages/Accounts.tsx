import { useState } from 'react'
import { accountSetting, birthYear, estimateSale, firstYearFor, linkLoans } from '../../shared/engine.ts'
import type { Balances, Bucket, Plan, Property } from '../../shared/types.ts'
import { Card, Field, Num, Toggle, money, when } from '../ui.tsx'

const newProperty = (name: string, value: number, year: number): Property => ({
  id: crypto.randomUUID(),
  name,
  value,
  loan: 0,
  growth: 0.03,
  mode: 'exclude',
  sellingCosts: 0.025,
  rent: 0,
  sellYear: year + 5,
  tax: { mode: 'estimate', costBase: value, rate: 0.47 },
})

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
  const property = (i: number, next: Partial<Property>) =>
    setDraft({ ...draft, properties: draft.properties.map((p, j) => (j === i ? { ...p, ...next } : p)) })
  const found = (balances?.accounts ?? []).filter(
    (a) => a.type === 'property' && !draft.properties.some((p) => p.name === a.title),
  )
  const loans = (balances?.accounts ?? []).filter((a) => ['loans', 'mortgage'].includes(a.type))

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
        <Card title="From PocketSmith">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Include</th>
                  <th>Counts as</th>
                  <th>Balance</th>
                  <th>Balance date</th>
                </tr>
              </thead>
              <tbody>
                {balances.accounts
                  .filter((a) => a.type !== 'property' && a.type !== 'vehicle')
                  .map((a) => {
                    const s = accountSetting(draft, a)!
                    const set = (next: Partial<typeof s>) =>
                      setDraft({ ...draft, accounts: { ...draft.accounts, [a.id]: { ...s, ...next } } })
                    return (
                      <tr key={a.id}>
                        <td>{a.title}</td>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Include ${a.title}`}
                            checked={s.include}
                            onChange={(e) => set({ include: e.target.checked })}
                          />
                        </td>
                        <td>
                          <select
                            aria-label={`Type of ${a.title}`}
                            value={s.bucket}
                            onChange={(e) => set({ bucket: e.target.value as Bucket })}
                          >
                            <option value="cash">Cash</option>
                            <option value="investment">Investment</option>
                            <option value="super">Super</option>
                            <option value="debt">Debt</option>
                          </select>
                        </td>
                        <td>{money(a.balance)}</td>
                        <td>{a.balanceDate ?? ''}</td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Card title="Do you want to track any property?">
        <p className="sub">Each property is left out of your retirement funds until you choose otherwise.</p>
        <div className="row">
          {found.map((a) => (
            <button
              key={a.id}
              onClick={() =>
                setDraft({
                  ...draft,
                  properties: [...draft.properties, newProperty(a.title, Math.abs(a.balance), firstYear)],
                })
              }
            >
              Add {a.title}
            </button>
          ))}
          <button
            onClick={() =>
              setDraft({ ...draft, properties: [...draft.properties, newProperty('New property', 0, firstYear)] })
            }
          >
            Add another property
          </button>
        </div>
      </Card>
      {draft.properties.map((p, i) => {
        const linked = balances ? linkLoans(draft, balances).properties[i]! : p
        const isFromAccount = loans.some((a) => a.id === p.loanAccountId)
        const sale = p.mode === 'sell' && p.sellYear ? estimateSale(linked, firstYear, draft.periods, 'expected') : null
        const tax = p.tax
        return (
          <Card key={p.id} title={p.name}>
            <div className="grid">
              <div>
                <Field label="Name">
                  <input value={p.name} onChange={(e) => property(i, { name: e.target.value })} />
                </Field>
                <Field label="Value today">
                  <Num value={p.value} onChange={(v) => property(i, { value: v ?? 0 })} />
                </Field>
                <Field label="Loan account in PocketSmith">
                  <select
                    value={p.loanAccountId ?? ''}
                    onChange={(e) => property(i, { loanAccountId: e.target.value || undefined })}
                  >
                    <option value="">None</option>
                    {loans.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.title}
                      </option>
                    ))}
                  </select>
                </Field>
                {isFromAccount ? (
                  <Field label="Loan owing, from PocketSmith">
                    <input readOnly value={money(linked.loan)} />
                  </Field>
                ) : (
                  <Field label="Loan owing">
                    <Num value={p.loan} onChange={(v) => property(i, { loan: v ?? 0 })} />
                  </Field>
                )}
                <Field label="How it counts">
                  <select value={p.mode} onChange={(e) => property(i, { mode: e.target.value as Property['mode'] })}>
                    <option value="exclude">Leave out of retirement funds</option>
                    <option value="rent">Keep, count rent as income</option>
                    <option value="sell">Sell in a chosen year</option>
                  </select>
                </Field>
              </div>
              {p.mode !== 'exclude' && (
                <div>
                  <Field label="Value grows, % a year">
                    <Num scale={100} value={p.growth} onChange={(v) => property(i, { growth: v ?? 0 })} />
                  </Field>
                  <Field label="Rent per year after costs, today's dollars">
                    <Num value={p.rent} onChange={(v) => property(i, { rent: v ?? 0 })} />
                  </Field>
                  {p.mode === 'sell' && (
                    <>
                      <Field label={`Sell in year${p.sellYear ? ` (age ${p.sellYear - birthYear(draft)})` : ''}`}>
                        <Num value={p.sellYear} onChange={(v) => property(i, { sellYear: v })} />
                      </Field>
                      <Field label="Selling costs, %">
                        <Num
                          scale={100}
                          value={p.sellingCosts}
                          onChange={(v) => property(i, { sellingCosts: v ?? 0 })}
                        />
                      </Field>
                      <Toggle
                        options={[
                          ['estimate', 'Estimate the tax'],
                          ['manual', 'I will enter it'],
                        ]}
                        value={tax.mode}
                        onChange={(mode) =>
                          property(i, {
                            tax:
                              mode === 'manual'
                                ? { mode, amount: Math.round(sale?.tax ?? 0) }
                                : { mode, costBase: p.value, rate: 0.47 },
                          })
                        }
                      />
                      {tax.mode === 'manual' ? (
                        <Field label="Tax on the sale">
                          <Num value={tax.amount} onChange={(v) => property(i, { tax: { ...tax, amount: v ?? 0 } })} />
                        </Field>
                      ) : (
                        <>
                          <Field label="Purchase price plus buying costs and improvements">
                            <Num
                              value={tax.costBase}
                              onChange={(v) => property(i, { tax: { ...tax, costBase: v ?? 0 } })}
                            />
                          </Field>
                          <Field label="Value on 1 July 2027 (blank = estimate)">
                            <Num
                              value={tax.value2027}
                              onChange={(v) => property(i, { tax: { ...tax, value2027: v } })}
                            />
                          </Field>
                          <Field label="Your tax rate on the gain, %">
                            <Num
                              scale={100}
                              value={tax.rate}
                              onChange={(v) => property(i, { tax: { ...tax, rate: v ?? 0 } })}
                            />
                          </Field>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
              {sale && (
                <div>
                  <h2>In {p.sellYear}</h2>
                  <table>
                    <tbody>
                      <tr>
                        <td>Sale price</td>
                        <td>{money(sale.price)}</td>
                      </tr>
                      <tr>
                        <td>Selling costs</td>
                        <td>{money(-sale.costs)}</td>
                      </tr>
                      <tr>
                        <td>Repay loan</td>
                        <td>{money(-sale.loan)}</td>
                      </tr>
                      <tr>
                        <td>Tax</td>
                        <td>{money(-sale.tax)}</td>
                      </tr>
                      <tr>
                        <td>
                          <strong>Added to your cash</strong>
                        </td>
                        <td>
                          <strong>{money(sale.net)}</strong>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="sub">
                    An estimate, not tax advice. It leaves out depreciation, years you lived there, capital losses and
                    joint ownership.
                  </p>
                </div>
              )}
            </div>
            <button onClick={() => setDraft({ ...draft, properties: draft.properties.filter((_, j) => j !== i) })}>
              Remove property
            </button>
          </Card>
        )
      })}
      <div>
        <button className="primary" onClick={() => onSave(draft)}>
          Save
        </button>
      </div>
    </>
  )
}
