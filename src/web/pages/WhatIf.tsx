import { useState } from 'react'
import { project, projectionStart } from '../../shared/engine.ts'
import type { Balances, Plan } from '../../shared/types.ts'
import { LineChart } from '../charts/LineChart.tsx'
import { YearChart } from '../charts/YearChart.tsx'
import { updateAt } from '../lists.ts'
import { Card, Toggle } from '../ui.tsx'
import { ScenarioFields } from './whatif/ScenarioFields.tsx'

const COLORS = ['#2a78d6', '#1baf7a', '#eb6834', '#7a52b3']
/** The saved plan plus up to three others: one for each colour. */
const MAX_SCENARIOS = COLORS.length

export function WhatIf({ plan, balances, onSave }: { plan: Plan; balances: Balances; onSave: (p: Plan) => void }) {
  const [others, setOthers] = useState<Plan[]>([plan, plan])
  const [shown, setShown] = useState('1')
  const scenarios = [plan, ...others]
  const names = scenarios.map((_, i) => (i === 0 ? 'Current plan' : `Scenario ${i}`))
  const results = scenarios.map((scenario) => {
    const { linked, pots, firstYear } = projectionStart(scenario, balances)
    return project(linked, pots, firstYear)
  })
  // Scenario 0 is the saved plan, so `others` is one behind.
  const change = (i: number, next: Partial<Plan>) => setOthers(updateAt(others, i - 1, next))
  const index = Number(shown) < scenarios.length ? Number(shown) : 0

  return (
    <>
      <h1>What if?</h1>
      <p className="sub">Nothing here changes your saved plan until you save it.</p>
      <div className="grid">
        {scenarios.map((scenario, i) => (
          <Card key={i} title={names[i]}>
            {i === 0 ? (
              <p className="sub">Your saved plan</p>
            ) : (
              <>
                <ScenarioFields scenario={scenario} saved={plan} onChange={(next) => change(i, next)} />
                <button className="primary" onClick={() => onSave(scenario)}>
                  Save as my plan
                </button>
              </>
            )}
            <p>
              <strong>
                {results[i]!.runsOut
                  ? `Runs out ${results[i]!.runsOut}, age ${results[i]!.runsOutAge}`
                  : `Lasts past ${scenario.endYear}`}
              </strong>
            </p>
          </Card>
        ))}
      </div>
      {scenarios.length < MAX_SCENARIOS && (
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
            color: COLORS[i]!,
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
