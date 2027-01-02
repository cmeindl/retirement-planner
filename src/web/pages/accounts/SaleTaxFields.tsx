import type { Property } from '../../../shared/types.ts'
import { Field, Num, Toggle } from '../../ui.tsx'
import { DEFAULT_TAX_RATE } from './newProperty.ts'

/** Either estimate the capital gains tax from a few facts, or type the amount. */
export function SaleTaxFields({
  property,
  estimatedTax,
  onChange,
}: {
  property: Property
  estimatedTax: number
  onChange: (next: Partial<Property>) => void
}) {
  const tax = property.tax
  return (
    <>
      <Toggle
        options={[
          ['estimate', 'Estimate the tax'],
          ['manual', 'I will enter it'],
        ]}
        value={tax.mode}
        onChange={(mode) =>
          onChange({
            tax:
              mode === 'manual'
                ? { mode, amount: Math.round(estimatedTax) }
                : { mode, costBase: property.value, rate: DEFAULT_TAX_RATE },
          })
        }
      />
      {tax.mode === 'manual' ? (
        <Field label="Tax on the sale">
          <Num value={tax.amount} onChange={(v) => onChange({ tax: { ...tax, amount: v ?? 0 } })} />
        </Field>
      ) : (
        <>
          <Field label="Purchase price plus buying costs and improvements">
            <Num value={tax.costBase} onChange={(v) => onChange({ tax: { ...tax, costBase: v ?? 0 } })} />
          </Field>
          <Field label="Value on 1 July 2027 (blank = estimate)">
            <Num value={tax.value2027} onChange={(v) => onChange({ tax: { ...tax, value2027: v } })} />
          </Field>
          <Field label="Your tax rate on the gain, %">
            <Num scale={100} value={tax.rate} onChange={(v) => onChange({ tax: { ...tax, rate: v ?? 0 } })} />
          </Field>
        </>
      )}
    </>
  )
}
