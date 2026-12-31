import { useState } from 'react'
import { birthYear } from '../../shared/engine.ts'
import type { Period, Plan } from '../../shared/types.ts'
import { Card, Field, Num } from '../ui.tsx'

export function PlanPage({ plan, onSave }: { plan: Plan; onSave: (p: Plan) => void }) {
  const [draft, setDraft] = useState(plan)
  // Retirement and the last year are entered as ages, so they stay put if the date of birth changes.
  const [retireAge, setRetireAge] = useState(plan.startYear - birthYear(plan))
  const [lastAge, setLastAge] = useState(plan.endYear - birthYear(plan))
  const born = birthYear(draft)
  const set = (next: Partial<Plan>) => setDraft({ ...draft, ...next })
  const period = (i: number, next: Partial<Period>) =>
    set({ periods: draft.periods.map((p, j) => (j === i ? { ...p, ...next } : p)) })
  const income = (i: number, next: object) =>
    set({ incomes: draft.incomes.map((p, j) => (j === i ? { ...p, ...next } : p)) })
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave({ ...draft, startYear: born + retireAge, endYear: born + lastAge })
      }}
      style={{ display: 'contents' }}
    >
      <h1>Your plan</h1>
      <div className="grid">
        <Card title="You">
          <Field label="Date of birth">
            <input type="date" value={draft.dob} onChange={(e) => set({ dob: e.target.value })} />
          </Field>
          <Field label="Retire at age">
            <Num value={retireAge} onChange={(v) => v && setRetireAge(v)} />
          </Field>
          <p className="sub">That is {born + retireAge}. Spending is drawn from then.</p>
          <Field label="Money must last to age">
            <Num value={lastAge} onChange={(v) => v && setLastAge(v)} />
          </Field>
          <p className="sub">That is {born + lastAge}.</p>
          <Field label="Rough annual spending, today's dollars">
            <Num value={draft.annualSpending} onChange={(v) => set({ annualSpending: v ?? 0 })} />
          </Field>
        </Card>
        <Card title="Returns">
          <Field label="Investments and super, % a year">
            <Num
              scale={100}
              value={draft.returns.investments}
              onChange={(v) => set({ returns: { ...draft.returns, investments: v ?? 0 } })}
            />
          </Field>
          <Field label="Cash, % a year">
            <Num
              scale={100}
              value={draft.returns.cash}
              onChange={(v) => set({ returns: { ...draft.returns, cash: v ?? 0 } })}
            />
          </Field>
          <Field label="Super available from age">
            <Num value={draft.superAccessAge} onChange={(v) => v && set({ superAccessAge: v })} />
          </Field>
        </Card>
      </div>
      <Card title="Inflation">
        <p className="sub">
          Spending grows at inflation plus the last column, so −2% with 3% inflation grows 1% a year.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>From year</th>
                <th>Low %</th>
                <th>Expected %</th>
                <th>High %</th>
                <th>Spending vs inflation %</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {draft.periods.map((p, i) => (
                <tr key={i}>
                  <td>
                    <Num label="From year" value={p.fromYear} onChange={(v) => v && period(i, { fromYear: v })} />
                  </td>
                  {(['low', 'expected', 'high', 'spendingOffset'] as const).map((k) => (
                    <td key={k}>
                      <Num
                        label={`${k} from ${p.fromYear}`}
                        scale={100}
                        value={p[k]}
                        onChange={(v) => period(i, { [k]: v ?? 0 })}
                      />
                    </td>
                  ))}
                  <td>
                    {draft.periods.length > 1 && (
                      <button type="button" onClick={() => set({ periods: draft.periods.filter((_, j) => j !== i) })}>
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() => {
            const last = draft.periods.at(-1)!
            set({ periods: [...draft.periods, { ...last, fromYear: last.fromYear + 5 }] })
          }}
        >
          Add a period
        </button>
      </Card>
      <Card title="Other income">
        <p className="sub">Part-time work or anything else, in today's dollars.</p>
        {draft.incomes.map((x, i) => (
          <div className="row" key={i}>
            <Field label="Name">
              <input value={x.name} onChange={(e) => income(i, { name: e.target.value })} />
            </Field>
            <Field label="Per year">
              <Num value={x.annual} onChange={(v) => income(i, { annual: v ?? 0 })} />
            </Field>
            <Field label="From age">
              <Num value={x.fromAge} onChange={(v) => income(i, { fromAge: v ?? 0 })} />
            </Field>
            <Field label="To age (optional)">
              <Num value={x.toAge} onChange={(v) => income(i, { toAge: v })} />
            </Field>
            <button type="button" onClick={() => set({ incomes: draft.incomes.filter((_, j) => j !== i) })}>
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => set({ incomes: [...draft.incomes, { name: '', annual: 0, fromAge: 60 }] })}
        >
          Add income
        </button>
      </Card>
      <div>
        <button className="primary">Save and project</button>
      </div>
    </form>
  )
}
