import { useState } from 'react'
import { birthYear } from '../../shared/engine.ts'
import type { Plan } from '../../shared/types.ts'
import { Card, Field, Num } from '../ui.tsx'
import { IncomeCard } from './plan/IncomeCard.tsx'
import { InflationCard } from './plan/InflationCard.tsx'

export function PlanPage({ plan, onSave }: { plan: Plan; onSave: (p: Plan) => void }) {
  const [draft, setDraft] = useState(plan)
  // Retirement and the last year are entered as ages, so they stay put if the date of birth changes.
  const [retireAge, setRetireAge] = useState(plan.startYear - birthYear(plan))
  const [lastAge, setLastAge] = useState(plan.endYear - birthYear(plan))
  const born = birthYear(draft)
  const set = (next: Partial<Plan>) => setDraft({ ...draft, ...next })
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
      <InflationCard periods={draft.periods} onChange={(periods) => set({ periods })} />
      <IncomeCard incomes={draft.incomes} onChange={(incomes) => set({ incomes })} />
      <div>
        <button className="primary">Save and project</button>
      </div>
    </form>
  )
}
