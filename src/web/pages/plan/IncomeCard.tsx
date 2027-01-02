import type { Plan } from '../../../shared/types.ts'
import { removeAt, updateAt } from '../../lists.ts'
import { Card, Field, Num } from '../../ui.tsx'

type Income = Plan['incomes'][number]

export function IncomeCard({ incomes, onChange }: { incomes: Income[]; onChange: (incomes: Income[]) => void }) {
  const change = (i: number, next: Partial<Income>) => onChange(updateAt(incomes, i, next))
  return (
    <Card title="Other income">
      <p className="sub">Part-time work or anything else, in today's dollars.</p>
      {incomes.map((income, i) => (
        <div className="row" key={i}>
          <Field label="Name">
            <input value={income.name} onChange={(e) => change(i, { name: e.target.value })} />
          </Field>
          <Field label="Per year">
            <Num value={income.annual} onChange={(v) => change(i, { annual: v ?? 0 })} />
          </Field>
          <Field label="From age">
            <Num value={income.fromAge} onChange={(v) => change(i, { fromAge: v ?? 0 })} />
          </Field>
          <Field label="To age (optional)">
            <Num value={income.toAge} onChange={(v) => change(i, { toAge: v })} />
          </Field>
          <button type="button" onClick={() => onChange(removeAt(incomes, i))}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...incomes, { name: '', annual: 0, fromAge: 60 }])}>
        Add income
      </button>
    </Card>
  )
}
