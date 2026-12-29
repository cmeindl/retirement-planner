import type { Plan } from './types.ts';

export const defaultPlan = (year: number): Plan => ({
  dob: '1970-01-01',
  startYear: year + 1,
  endYear: 2065,
  annualSpending: 80_000,
  periods: [{ fromYear: year + 1, low: 0.02, expected: 0.03, high: 0.05, spendingOffset: 0 }],
  returns: { investments: 0.05, cash: 0.03 },
  superAccessAge: 60,
  incomes: [],
  properties: [],
  accounts: {},
});
