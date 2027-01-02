import type { SaleResult } from '../../../shared/engine.ts'
import type { Account, Property } from '../../../shared/types.ts'
import { Card, Field, Num, money } from '../../ui.tsx'
import { SaleEstimate } from './SaleEstimate.tsx'
import { SaleTaxFields } from './SaleTaxFields.tsx'

interface Props {
  property: Property
  loanAccounts: Account[]
  /** The balance of the linked loan account, which replaces the typed amount. */
  linkedLoan: number
  sale: SaleResult | null
  born: number
  onChange: (next: Partial<Property>) => void
  onRemove: () => void
}

export function PropertyCard({ property, loanAccounts, linkedLoan, sale, born, onChange, onRemove }: Props) {
  const isFromAccount = loanAccounts.some((a) => a.id === property.loanAccountId)
  return (
    <Card title={property.name}>
      <div className="grid">
        <div>
          <Field label="Name">
            <input value={property.name} onChange={(e) => onChange({ name: e.target.value })} />
          </Field>
          <Field label="Value today">
            <Num value={property.value} onChange={(v) => onChange({ value: v ?? 0 })} />
          </Field>
          <Field label="Loan account in PocketSmith">
            <select
              value={property.loanAccountId ?? ''}
              onChange={(e) => onChange({ loanAccountId: e.target.value || undefined })}
            >
              <option value="">None</option>
              {loanAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </Field>
          {isFromAccount ? (
            <Field label="Loan owing, from PocketSmith">
              <input readOnly value={money(linkedLoan)} />
            </Field>
          ) : (
            <Field label="Loan owing">
              <Num value={property.loan} onChange={(v) => onChange({ loan: v ?? 0 })} />
            </Field>
          )}
          <Field label="How it counts">
            <select value={property.mode} onChange={(e) => onChange({ mode: e.target.value as Property['mode'] })}>
              <option value="exclude">Leave out of retirement funds</option>
              <option value="rent">Keep, count rent as income</option>
              <option value="sell">Sell in a chosen year</option>
            </select>
          </Field>
        </div>
        {property.mode !== 'exclude' && (
          <div>
            <Field label="Value grows, % a year">
              <Num scale={100} value={property.growth} onChange={(v) => onChange({ growth: v ?? 0 })} />
            </Field>
            <Field label="Rent per year after costs, today's dollars">
              <Num value={property.rent} onChange={(v) => onChange({ rent: v ?? 0 })} />
            </Field>
            {property.mode === 'sell' && (
              <>
                <Field label={`Sell in year${property.sellYear ? ` (age ${property.sellYear - born})` : ''}`}>
                  <Num value={property.sellYear} onChange={(v) => onChange({ sellYear: v })} />
                </Field>
                <Field label="Selling costs, %">
                  <Num scale={100} value={property.sellingCosts} onChange={(v) => onChange({ sellingCosts: v ?? 0 })} />
                </Field>
                <SaleTaxFields property={property} estimatedTax={sale?.tax ?? 0} onChange={onChange} />
              </>
            )}
          </div>
        )}
        {sale && <SaleEstimate sale={sale} year={property.sellYear!} />}
      </div>
      <button onClick={onRemove}>Remove property</button>
    </Card>
  )
}
