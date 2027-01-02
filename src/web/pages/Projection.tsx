import { useMemo, useState } from 'react'
import {
  birthYear,
  maxSpending,
  project,
  projectionStart,
  totalOf,
  type Projection as ProjectionResult,
  type Row,
} from '../../shared/engine.ts'
import { CASES, type Balances, type Case, type Plan } from '../../shared/types.ts'
import { LineChart } from '../charts/LineChart.tsx'
import { YearChart } from '../charts/YearChart.tsx'
import { Card, Toggle, money, when } from '../ui.tsx'

const CASE_LINES: Record<Case, { name: string; color: string }> = {
  low: { name: 'Low inflation', color: '#1baf7a' },
  expected: { name: 'Expected', color: '#2a78d6' },
  high: { name: 'High', color: '#eb6834' },
}

export function Projection({ plan, balances }: { plan: Plan; balances: Balances }) {
  const [which, setWhich] = useState<Case>('expected')
  const [real, setReal] = useState<'today' | 'future'>('today')
  const { linked, pots, firstYear } = useMemo(() => projectionStart(plan, balances), [plan, balances])
  const cases = useMemo(() => CASES.map((c) => project(linked, pots, firstYear, c)), [linked, pots, firstYear])
  const projection = cases[CASES.indexOf(which)]!
  const most = useMemo(() => maxSpending(linked, pots, firstYear, which), [linked, pots, firstYear, which])
  const target = `age ${plan.endYear - birthYear(plan)} (${plan.endYear})`
  const isInToday = real === 'today'
  const shown = (value: number, inflationIndex: number) => (isInToday ? value / inflationIndex : value)

  return (
    <>
      <Outcome plan={plan} projection={projection} target={target} most={most} />
      <div className="grid">
        <Card>
          <p className="sub">Balance counted today</p>
          <p className="big">{money(totalOf(pots))}</p>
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
        <YearChart projection={projection} isReal={isInToday} endYear={plan.endYear} />
      </Card>
      <Card title="Balance by inflation case">
        <LineChart
          label="Balance for low, expected and high inflation"
          format={String}
          series={cases.map((c, i) => ({
            ...CASE_LINES[CASES[i]!],
            points: c.rows.map((r) => [r.year, shown(r.balance, r.inflationIndex)] as [number, number]),
          }))}
        />
      </Card>
      <Card title="Year by year">
        <button onClick={() => downloadCsv(projection.rows, shown)}>Export CSV</button>
        <YearTable rows={projection.rows} shown={shown} />
      </Card>
    </>
  )
}

/** Shows an amount in today's or future dollars, as chosen. */
type Shown = (value: number, inflationIndex: number) => number

function Outcome({
  plan,
  projection,
  target,
  most,
}: {
  plan: Plan
  projection: ProjectionResult
  target: string
  most: number
}) {
  if (!projection.runsOut)
    return (
      <div className="ok">
        <h1>Lasts to your target of {target}</h1>
      </div>
    )
  return (
    <div className="alert">
      <h1>
        Your money lasts until {projection.runsOut}, age {projection.runsOutAge}
      </h1>
      <p>
        That is {projection.yearsShort} years short of {target}. To reach it, spend about <strong>{money(most)}</strong>{' '}
        a year instead of {money(plan.annualSpending)}.
        {projection.lockedAtRunOut > 0 &&
          ` ${money(projection.lockedAtRunOut)} is still locked in super at that point.`}
      </p>
    </div>
  )
}

function downloadCsv(rows: Row[], shown: Shown) {
  const lines = [
    'Year,Age,Earnings,Spending,Property sale,Balance',
    ...rows.map((r) =>
      [
        r.year,
        r.age,
        ...[r.earnings, r.spending, r.sale, r.balance].map((v) => Math.round(shown(v, r.inflationIndex))),
      ].join(','),
    ),
  ]
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }))
  link.download = 'projection.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}

function YearTable({ rows, shown }: { rows: Row[]; shown: Shown }) {
  return (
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
          {rows.map((r) => (
            <tr key={r.year}>
              <td>{r.year}</td>
              <td>{r.age}</td>
              <td>{money(shown(r.earnings, r.inflationIndex))}</td>
              <td>{money(shown(r.spending, r.inflationIndex))}</td>
              <td>{r.sale ? money(shown(r.sale, r.inflationIndex)) : ''}</td>
              <td>{money(shown(r.balance, r.inflationIndex))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
