import { z } from 'zod'

const year = z.number().int().min(2000).max(2150)
const money = z.number().min(0).max(1e10)
const rate = z.number().min(-0.2).max(0.3)

export const periodSchema = z.object({
  fromYear: year,
  low: rate,
  expected: rate,
  high: rate,
  /** Added to inflation to get spending growth: -0.02 means spending trails inflation by 2%. */
  spendingOffset: rate,
})

export const taxSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('estimate'),
    costBase: money,
    rate: z.number().min(0).max(0.6),
    value2027: money.optional(),
  }),
  z.object({ mode: z.literal('manual'), amount: money }),
])

export const propertySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  value: money,
  loan: money,
  growth: rate,
  mode: z.enum(['exclude', 'rent', 'sell']),
  sellYear: year.optional(),
  sellingCosts: z.number().min(0).max(0.2),
  /** Yearly rent after costs, today's dollars. */
  rent: money,
  tax: taxSchema,
  /** PocketSmith loan account already covered by `loan`, so it is not deducted twice. */
  loanAccountId: z.string().optional(),
})

export const bucketSchema = z.enum(['cash', 'investment', 'super', 'debt'])

export const planSchema = z
  .object({
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startYear: year,
    endYear: year,
    annualSpending: money,
    periods: z.array(periodSchema).min(1),
    returns: z.object({ investments: rate, cash: rate }),
    superAccessAge: z.number().int().min(40).max(80),
    incomes: z.array(
      z.object({
        name: z.string().max(80),
        annual: money,
        fromAge: z.number().int().min(0).max(120),
        toAge: z.number().int().min(0).max(120).optional(),
      }),
    ),
    properties: z.array(propertySchema),
    accounts: z.record(z.string(), z.object({ include: z.boolean(), bucket: bucketSchema })),
  })
  .superRefine((p, ctx) => {
    const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message })
    const born = new Date(p.dob)
    if (Number.isNaN(born.getTime()) || born > new Date())
      fail(['dob'], 'Date of birth must be a real date in the past')
    if (p.endYear < p.startYear) fail(['endYear'], 'Last year must not be before the start year')
    p.properties.forEach((x, i) => {
      if (x.mode === 'sell' && x.sellYear === undefined) fail(['properties', i, 'sellYear'], 'Choose the year of sale')
    })
  })

export type Plan = z.infer<typeof planSchema>
export type Property = z.infer<typeof propertySchema>
export type Period = z.infer<typeof periodSchema>
export type Bucket = z.infer<typeof bucketSchema>
/** The inflation cases a plan can be projected under. */
export const CASES = ['low', 'expected', 'high'] as const
export type Case = (typeof CASES)[number]

export interface Account {
  id: string
  title: string
  type: string
  balance: number
  balanceDate?: string
}

export interface Balances {
  asAt: string
  accounts: Account[]
}

/** What `GET /api/state` returns. */
export interface PlannerState {
  plan: Plan
  /** False until a plan has been saved; `plan` is then the default one. */
  saved: boolean
  balances: Balances | null
}
