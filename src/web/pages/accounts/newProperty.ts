import type { Property } from '../../../shared/types.ts'

/** The top marginal rate including the Medicare levy. */
export const DEFAULT_TAX_RATE = 0.47

export const newProperty = (name: string, value: number, firstYear: number): Property => ({
  id: crypto.randomUUID(),
  name,
  value,
  loan: 0,
  growth: 0.03,
  mode: 'exclude',
  sellingCosts: 0.025,
  rent: 0,
  sellYear: firstYear + 5,
  tax: { mode: 'estimate', costBase: value, rate: DEFAULT_TAX_RATE },
})
