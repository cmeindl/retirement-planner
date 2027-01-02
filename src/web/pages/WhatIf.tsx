import { useState } from 'react'
import { birthYear, firstYearFor, linkLoans, potsFrom, project } from '../../shared/engine.ts'
import type { Balances, Plan } from '../../shared/types.ts'
import { LineChart, YearChart } from '../charts.tsx'
import { Card, Field, Num, Toggle } from '../ui.tsx'

const colors = ['#2a78d6', '#1baf7a', '#eb6834', '#7a52b3']

export function WhatIf({ plan, balances, onSave }: { plan: Plan; balances: Balances; onSave: (p: Plan) => void }) {
  const [others, setOthers] = useState<Plan[]>([plan, plan])
  const [shown, setShown] = useState('1')
  const scenarios = [plan, ...others]
  const names = scenarios.map((_, i) => (i === 0 ? 'Current plan' : `Scenario ${i}`))
  const results = scenarios.map((s) => project(linkLoans(s, balances), potsFrom(s, balances), firstYearFor(balances)))
  const change = (i: number, next: Partial<Plan>) => setOthers(others.map((o, j) => (j === i ? { ...o, ...next } : o)))
  const index = Number(shown) < scenarios.length ? Number(shown) : 0

  return (
    <>
      <h1>What if?</h1>
      <p className="sub">Nothing here changes your saved plan until you save it.</p>
      <div className="grid">
        {scenarios.map((s, i) => (
          <Card key={i} title={names[i]}>
            {i === 0 ? (
              <p className="sub">Your saved plan</p>
            ) : (
              <>
                <Field label="Spending per year, today's dollars">
                  <Num value={s.annualSpending} onChange={(v) => change(i - 1, { annualSpending: v ?? 0 })} />
                </Field>
                <Field label="Change to spending vs inflation, % points">
                  <Num
                    scale={100}
                    value={s.periods[0]!.spendingOffset - plan.periods[0]!.spendingOffset}
                    onChange={(v) =>
                      change(i - 1, {
                        periods: plan.periods.map((p) => ({ ...p, spendingOffset: p.spendingOffset + (v ?? 0) })),
                      })
                    }
                  />
                </Field>
                <Field label={`Retire at age (${s.startYear})`}>
                  <Num
                    value={s.startYear - birthYear(s)}
                    onChange={(v) => v && change(i - 1, { startYear: birthYear(s) + v })}
                  />
                </Field>
                <Field label="Investment return, %">
                  <Num
                    scale={100}
                    value={s.returns.investments}
                    onChange={(v) => change(i - 1, { returns: { ...s.returns, investments: v ?? 0 } })}
                  />
                </Field>
                {s.properties.map((prop, k) => {
                  if (prop.mode !== 'sell') return null
                  const set = (next: object) =>
                    change(i - 1, { properties: s.properties.map((x, n) => (n === k ? { ...x, ...next } : x)) })
                  return (
                    <div key={prop.id}>
                      <Field label={`${prop.name} growth, %`}>
                        <Num scale={100} value={prop.growth} onChange={(v) => set({ growth: v ?? 0 })} />
                      </Field>
                      <Field
                        label={`Sell ${prop.name} in${prop.sellYear ? ` (age ${prop.sellYear - birthYear(s)})` : ''}`}
                      >
                        <Num value={prop.sellYear} onChange={(v) => v && set({ sellYear: v })} />
                      </Field>
                    </div>
                  )
                })}
                <button className="primary" onClick={() => onSave(s)}>
                  Save as my plan
                </button>
              </>
            )}
            <p>
              <strong>
                {results[i]!.runsOut
                  ? `Runs out ${results[i]!.runsOut}, age ${results[i]!.runsOutAge}`
                  : `Lasts past ${s.endYear}`}
              </strong>
            </p>
          </Card>
        ))}
      </div>
      {scenarios.length < 4 && (
        <div>
          <button onClick={() => setOthers([...others, plan])}>Add a scenario</button>
        </div>
      )}
      <Card title="Side by side, today's dollars">
        <LineChart
          label="Balances of each scenario"
          format={String}
          series={results.map((r, i) => ({
            name: names[i]!,
            color: colors[i]!,
            points: r.rows.map((x) => [x.year, x.balance / x.inflationIndex] as [number, number]),
          }))}
        />
      </Card>
      <Card title="Year by year for one scenario">
        <Toggle
          options={names.map((n, i) => [String(i), n] as [string, string])}
          value={String(index)}
          onChange={setShown}
        />
        <YearChart projection={results[index]!} isReal endYear={scenarios[index]!.endYear} />
      </Card>
    </>
  )
}
