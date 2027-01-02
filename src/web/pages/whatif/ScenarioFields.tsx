import { birthYear } from '../../../shared/engine.ts'
import type { Plan, Property } from '../../../shared/types.ts'
import { updateAt } from '../../lists.ts'
import { Field, Num } from '../../ui.tsx'

/** The settings of one what-if scenario that can differ from the saved plan. */
export function ScenarioFields({
  scenario,
  saved,
  onChange,
}: {
  scenario: Plan
  saved: Plan
  onChange: (next: Partial<Plan>) => void
}) {
  const born = birthYear(scenario)
  return (
    <>
      <Field label="Spending per year, today's dollars">
        <Num value={scenario.annualSpending} onChange={(v) => onChange({ annualSpending: v ?? 0 })} />
      </Field>
      <Field label="Change to spending vs inflation, % points">
        <Num
          scale={100}
          value={scenario.periods[0]!.spendingOffset - saved.periods[0]!.spendingOffset}
          onChange={(v) =>
            onChange({
              periods: saved.periods.map((p) => ({ ...p, spendingOffset: p.spendingOffset + (v ?? 0) })),
            })
          }
        />
      </Field>
      <Field label={`Retire at age (${scenario.startYear})`}>
        <Num value={scenario.startYear - born} onChange={(v) => v && onChange({ startYear: born + v })} />
      </Field>
      <Field label="Investment return, %">
        <Num
          scale={100}
          value={scenario.returns.investments}
          onChange={(v) => onChange({ returns: { ...scenario.returns, investments: v ?? 0 } })}
        />
      </Field>
      {scenario.properties.map((property, index) => {
        if (property.mode !== 'sell') return null
        const change = (next: Partial<Property>) => onChange({ properties: updateAt(scenario.properties, index, next) })
        const ageAtSale = property.sellYear ? ` (age ${property.sellYear - born})` : ''
        return (
          <div key={property.id}>
            <Field label={`${property.name} growth, %`}>
              <Num scale={100} value={property.growth} onChange={(v) => change({ growth: v ?? 0 })} />
            </Field>
            <Field label={`Sell ${property.name} in${ageAtSale}`}>
              <Num value={property.sellYear} onChange={(v) => v && change({ sellYear: v })} />
            </Field>
          </div>
        )
      })}
    </>
  )
}
