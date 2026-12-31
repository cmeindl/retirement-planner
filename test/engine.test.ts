import { describe, expect, it } from 'vitest'
import { estimateSale, linkLoans, maxSpending, potsFrom, project, type Pots } from '../src/shared/engine.ts'
import { planSchema, type Plan, type Property } from '../src/shared/types.ts'

const period = (fromYear: number, expected: number, spendingOffset = 0) => ({
  fromYear,
  low: expected,
  expected,
  high: expected,
  spendingOffset,
})
const plan = (over: Partial<Plan> = {}): Plan => ({
  dob: '1972-03-14',
  startYear: 2027,
  endYear: 2067,
  annualSpending: 50_000,
  periods: [period(2027, 0)],
  returns: { investments: 0, cash: 0 },
  superAccessAge: 60,
  incomes: [],
  properties: [],
  accounts: {},
  ...over,
})
const pots = (investments = 500_000, locked = 0, cash = 0): Pots => ({ cash, investments, super: locked })
const run = (over: Partial<Plan> = {}, start = pots()) => project(plan(over), start, 2027)
const at = (r: ReturnType<typeof run>, year: number) => r.rows.find((x) => x.year === year)!
const five = { investments: 0.05, cash: 0.05 }

const kent: Property = {
  id: 'k',
  name: 'Kent Street',
  value: 550_000,
  loan: 180_000,
  growth: 0.04,
  mode: 'sell',
  sellYear: 2032,
  sellingCosts: 0.025,
  rent: 18_000,
  tax: { mode: 'estimate', costBase: 400_000, rate: 0.47 },
}
const twoStage = [period(2027, 0.03), period(2032, 0.025)]

describe('projection', () => {
  it('P1 simple drawdown', () => {
    const r = run()
    expect([r.rows.length, at(r, 2036).balance, r.runsOut]).toEqual([10, 0, 2037])
  })
  it('P2 inflation', () => {
    const r = run({ periods: [period(2027, 0.03)] })
    expect([Math.round(at(r, 2028).spending), r.runsOut]).toEqual([51_500, 2035])
  })
  it('P3 returns', () => {
    const r = run({ returns: five })
    expect([at(r, 2027).balance, r.runsOut]).toEqual([472_500, 2040])
  })
  it('P4 returns and inflation', () => expect(run({ returns: five, periods: [period(2027, 0.03)] }).runsOut).toBe(2037))
  it('P5 inflation changes over time', () => {
    const r = run({ returns: five, periods: [period(2027, 0.05), period(2030, 0.02)] })
    expect([Math.round(at(r, 2028).spending), Math.round(at(r, 2036).spending), r.runsOut]).toEqual([
      52_500, 63_321, 2037,
    ])
  })
  it('P6 income from an age', () =>
    expect(run({ incomes: [{ name: 'x', annual: 20_000, fromAge: 60 }] }).runsOut).toBe(2040))
  it('P7 locked super, too little outside it', () => {
    const r = run({ dob: '1975-01-01' }, pots(150_000, 600_000))
    expect([r.runsOut, r.runsOutAge, r.lockedAtRunOut]).toEqual([2030, 55, 600_000])
  })
  it('P8 locked super, enough outside it', () =>
    expect(run({ dob: '1975-01-01' }, pots(400_000, 600_000)).runsOut).toBe(2047))
  it('P9 property sale', () => {
    const p: Property = {
      ...kent,
      value: 300_000,
      loan: 0,
      growth: 0,
      sellYear: 2029,
      sellingCosts: 0,
      rent: 0,
      tax: { mode: 'manual', amount: 0 },
    }
    expect(run({ properties: [p] }, pots(100_000)).runsOut).toBe(2035)
  })
  it('P10 target met', () => expect(run({ endYear: 2036 }).runsOut).toBeNull())
  it('P11 target missed', () => expect(run({ endYear: 2040 }).yearsShort).toBe(4))
  it('P12 most you can spend', () => expect(maxSpending(plan({ endYear: 2040 }), pots(), 2027)).toBe(35_714))
  it('P13 no money', () => expect(run({}, pots(0)).runsOut).toBe(2027))
  it('P14 higher inflation never lasts longer', () => {
    const p = plan({
      returns: five,
      periods: [{ fromYear: 2027, low: 0.02, expected: 0.03, high: 0.05, spendingOffset: 0 }],
    })
    const [low, mid, high] = (['low', 'expected', 'high'] as const).map(
      (c) => project(p, pots(), 2027, c).runsOut ?? Infinity,
    )
    expect(low! >= mid! && mid! >= high!).toBe(true)
  })
  it('P15 estimated sale tax', () => {
    const s = estimateSale(kent, 2027, twoStage, 'expected')
    expect([Math.round(s.price), Math.round(s.tax), Math.round(s.net)]).toEqual([669_159, 43_328, 429_102])
  })
  it('P16 tax entered by hand', () =>
    expect(
      Math.round(estimateSale({ ...kent, tax: { mode: 'manual', amount: 60_000 } }, 2027, twoStage, 'expected').net),
    ).toBe(412_430))
  it('P17 faster growth raises price, tax and proceeds', () => {
    const [a, b] = [kent, { ...kent, growth: 0.06 }].map((p) => estimateSale(p, 2027, twoStage, 'expected'))
    expect(b!.price > a!.price && b!.tax > a!.tax && b!.net > a!.net).toBe(true)
  })
  it('P18 a later sale keeps rent and equity until then', () => {
    const r = run({ properties: [{ ...kent, sellYear: 2035 }] })
    expect([at(r, 2034).propertyEquity > 0, at(r, 2034).sale, at(r, 2035).sale > 0]).toEqual([true, 0, true])
  })
  it('P19 no tax below cost base', () =>
    expect(estimateSale({ ...kent, growth: -0.1 }, 2027, twoStage, 'expected').tax).toBe(0))
  it('P20 each balance reconciles', () => {
    const r = run(
      { properties: [kent], annualSpending: 90_000, periods: twoStage, returns: { investments: 0.05, cash: 0.03 } },
      pots(420_000, 610_000, 100_200),
    )
    let previous = 1_130_200
    for (const x of r.rows) {
      expect(x.balance).toBeCloseTo(previous + x.earnings + x.sale - x.spending, 4)
      previous = x.balance
    }
  })
  it('P21 spending trails inflation', () => {
    const r = run({ periods: [period(2027, 0.03, -0.02)] })
    expect([Math.round(at(r, 2028).spending), Math.round(at(r, 2029).spending), r.runsOut]).toEqual([
      50_500, 51_005, 2036,
    ])
  })
  it('P22 spending setting changes over time', () => {
    const r = run({ periods: [period(2027, 0.03), period(2030, 0.03, -0.02)] })
    expect([Math.round(at(r, 2029).spending), Math.round(at(r, 2030).spending), r.runsOut]).toEqual([
      53_045, 53_575, 2036,
    ])
  })
  it('P23 spending setting leaves today’s-dollar conversion alone', () => {
    const a = run({ periods: [period(2027, 0.03)] })
    const b = run({ periods: [period(2027, 0.03, -0.02)] })
    expect(at(b, 2030).inflationIndex).toBe(at(a, 2030).inflationIndex)
  })
  it('sample plan from the mockups', () => {
    const p = plan({
      annualSpending: 90_000,
      returns: { investments: 0.05, cash: 0.03 },
      properties: [kent],
      periods: [
        { fromYear: 2027, low: 0.02, expected: 0.03, high: 0.05, spendingOffset: 0 },
        { fromYear: 2032, low: 0.02, expected: 0.025, high: 0.04, spendingOffset: -0.01 },
      ],
    })
    expect(
      (['low', 'expected', 'high'] as const).map((c) => project(p, pots(420_000, 610_000, 100_200), 2027, c).runsOut),
    ).toEqual([2052, 2050, 2046])
  })
})

describe('accounts and validation', () => {
  const balances = {
    asAt: '2026-12-29',
    accounts: [
      { id: '1', title: 'Savings', type: 'bank', balance: 10_000 },
      { id: '2', title: 'My Super', type: 'stocks', balance: 50_000 },
      { id: '3', title: 'Card', type: 'credits', balance: -1_000 },
      { id: '4', title: 'Kent loan', type: 'loans', balance: -180_000 },
      { id: '5', title: 'Kent Street', type: 'property', balance: 550_000 },
    ],
  }
  it('sorts accounts and never deducts a property loan twice (W22, W23)', () => {
    expect(potsFrom(plan({ properties: [{ ...kent, loanAccountId: '4' }] }), balances)).toEqual({
      cash: 9_000,
      investments: 0,
      super: 50_000,
    })
  })
  it('takes a linked property loan from the account balance', () => {
    const owing = (loanAccountId?: string) =>
      linkLoans(plan({ properties: [{ ...kent, loan: 1, loanAccountId }] }), balances).properties[0]!.loan
    expect([owing('4'), owing(), owing('gone')]).toEqual([180_000, 1, 1])
  })
  it('leaves out unticked accounts (W7)', () => {
    const p = plan({ accounts: { '2': { include: false, bucket: 'super' }, '4': { include: false, bucket: 'debt' } } })
    expect(potsFrom(p, balances).super).toBe(0)
  })
  it('W15 rejects bad input', () => {
    for (const bad of [{ dob: '2999-01-01' }, { annualSpending: -1 }, { endYear: 2020 }])
      expect(planSchema.safeParse(plan(bad)).success).toBe(false)
  })
})
