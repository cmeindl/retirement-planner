import { useMemo, useState } from 'react'
import { birthYear, firstYearFor, linkLoans, maxSpending, potsFrom, project } from '../../shared/engine.ts'
import type { Balances, Case, Plan } from '../../shared/types.ts'
import { LineChart, YearChart } from '../charts.tsx'
import { Card, Toggle, money, when } from '../ui.tsx'

export function Projection({ plan, balances }: { plan: Plan; balances: Balances }) {
  const [which, setWhich] = useState<Case>('expected')
  const [real, setReal] = useState<'today' | 'future'>('today')
  const start = potsFrom(plan, balances)
  const linked = useMemo(() => linkLoans(plan, balances), [plan, balances])
  const firstYear = firstYearFor(balances)
  const cases = useMemo(
    () => (['low', 'expected', 'high'] as const).map((c) => project(linked, potsFrom(plan, balances), firstYear, c)),
    [linked, balances],
  )
  const p = cases[which === 'low' ? 0 : which === 'expected' ? 1 : 2]!
  const most = useMemo(() => maxSpending(linked, potsFrom(plan, balances), firstYear, which), [linked, balances, which])
  const target = `age ${plan.endYear - birthYear(plan)} (${plan.endYear})`
  const isInToday = real === 'today'
  const value = (v: number, index: number) => (isInToday ? v / index : v)

  const csv = () => {
    const lines = [
      'Year,Age,Earnings,Spending,Property sale,Balance',
      ...p.rows.map((r) =>
        [
          r.year,
          r.age,
          ...[r.earnings, r.spending, r.sale, r.balance].map((v) => Math.round(value(v, r.inflationIndex))),
        ].join(','),
      ),
    ]
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
    a.download = 'projection.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <>
      {p.runsOut ? (
        <div className="alert">
          <h1>
            Your money lasts until {p.runsOut}, age {p.runsOutAge}
          </h1>
          <p>
            That is {p.yearsShort} years short of {target}. To reach it, spend about <strong>{money(most)}</strong> a
            year instead of {money(plan.annualSpending)}.
            {p.lockedAtRunOut > 0 && ` ${money(p.lockedAtRunOut)} is still locked in super at that point.`}
          </p>
        </div>
      ) : (
        <div className="ok">
          <h1>Lasts to your target of {target}</h1>
        </div>
      )}
      <div className="grid">
        <Card>
          <p className="sub">Balance counted today</p>
          <p className="big">{money(start.cash + start.investments + start.super)}</p>
          <p className="sub">Synced {when(balances.asAt)}</p>
        </Card>
        <Card>
          <p className="sub">Annual spending, today's dollars</p>
          <p className="big">{money(plan.annualSpending)}</p>
        </Card>
        <Card>
          <p className="sub">Most you can spend</p>
          <p className="big">{money(most)}</p>
          <p className="sub">a year and still reach {target}</p>
        </Card>
      </div>
      <Card title="Each year: earnings, spending and balance">
        <div className="row">
          <Toggle
            options={[
              ['low', 'Low'],
              ['expected', 'Expected'],
              ['high', 'High'],
            ]}
            value={which}
            onChange={setWhich}
          />
          <Toggle
            options={[
              ['today', "Today's dollars"],
              ['future', 'Future dollars'],
            ]}
            value={real}
            onChange={setReal}
          />
        </div>
        <YearChart projection={p} isReal={isInToday} endYear={plan.endYear} />
      </Card>
      <Card title="Balance by inflation case">
        <LineChart
          label="Balance for low, expected and high inflation"
          format={String}
          series={cases.map((c, i) => ({
            name: ['Low inflation', 'Expected', 'High'][i]!,
            color: ['#1baf7a', '#2a78d6', '#eb6834'][i]!,
            points: c.rows.map((r) => [r.year, value(r.balance, r.inflationIndex)] as [number, number]),
          }))}
        />
      </Card>
      <Card title="Year by year">
        <button onClick={csv}>Export CSV</button>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Year</th>
                <th>Age</th>
                <th>Earnings</th>
                <th>Spending</th>
                <th>Property sale</th>
                <th>Balance at year end</th>
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r) => (
                <tr key={r.year}>
                  <td>{r.year}</td>
                  <td>{r.age}</td>
                  <td>{money(value(r.earnings, r.inflationIndex))}</td>
                  <td>{money(value(r.spending, r.inflationIndex))}</td>
                  <td>{r.sale ? money(value(r.sale, r.inflationIndex)) : ''}</td>
                  <td>{money(value(r.balance, r.inflationIndex))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  )
}
