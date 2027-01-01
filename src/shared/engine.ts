import type { Account, Balances, Bucket, Case, Period, Plan, Property } from './types.ts'

export interface Pots {
  cash: number
  investments: number
  super: number
}

export interface Row {
  year: number
  age: number
  /** Divide any amount in this row by this to get today's dollars. */
  inflationIndex: number
  spending: number
  earnings: number
  sale: number
  balance: number
  propertyEquity: number
}

export interface Projection {
  rows: Row[]
  runsOut: number | null
  runsOutAge: number | null
  lockedAtRunOut: number
  yearsShort: number
}

const periodFor = (periods: Period[], year: number): Period => {
  const sorted = [...periods].sort((a, b) => a.fromYear - b.fromYear)
  return sorted.filter((p) => p.fromYear <= year).pop() ?? sorted[0]!
}

export interface SaleResult {
  price: number
  costs: number
  loan: number
  tax: number
  net: number
  value2027: number
}

/**
 * Sale at the start of `sellYear`. Capital gains rules for sales from 1 July 2027:
 * gain to that date is halved, later gain is CPI indexed and taxed at 30% or more.
 */
export function estimateSale(p: Property, firstYear: number, periods: Period[], which: Case): SaleResult {
  const sellYear = p.sellYear ?? firstYear
  const price = p.value * (1 + p.growth) ** (sellYear - firstYear)
  const costs = price * p.sellingCosts
  const value2027 =
    (p.tax.mode === 'estimate' ? p.tax.value2027 : undefined) ?? p.value * (1 + p.growth) ** (2027.5 - firstYear)
  let tax = 0
  if (p.tax.mode === 'manual') tax = p.tax.amount
  else if (price - costs > p.tax.costBase) {
    if (sellYear <= 2027) tax = (price - costs - p.tax.costBase) * 0.5 * p.tax.rate
    else {
      let index = (1 + periodFor(periods, 2027)[which]) ** 0.5
      for (let y = 2028; y < sellYear; y++) index *= 1 + periodFor(periods, y)[which]
      const before = Math.max(0, value2027 - p.tax.costBase)
      const after = Math.max(0, price - costs - value2027 * index)
      tax = before * 0.5 * p.tax.rate + after * Math.max(p.tax.rate, 0.3)
    }
  }
  return { price, costs, loan: p.loan, tax, net: price - costs - p.loan - tax, value2027 }
}

export const defaultBucket = (type: string, title: string): Bucket | null => {
  if (type === 'property' || type === 'vehicle') return null
  if (['loans', 'mortgage', 'credits', 'other_liability'].includes(type)) return 'debt'
  if (/super/i.test(title)) return 'super'
  if (type === 'stocks' || type === 'other_asset' || type === 'insurance') return 'investment'
  return 'cash'
}

/** How an account counts, after the plan's overrides and property loan links. */
export function accountSetting(plan: Plan, a: Account): { include: boolean; bucket: Bucket } | null {
  const fallback = defaultBucket(a.type, a.title)
  const set = plan.accounts[a.id] ?? (fallback && { include: true, bucket: fallback })
  if (!set) return null
  const isLinked = plan.properties.some((p) => p.loanAccountId === a.id)
  return isLinked ? { ...set, include: false } : set
}

/** A property linked to a loan account owes that account's synced balance, not the typed amount. */
export function linkLoans(plan: Plan, balances: Balances): Plan {
  const properties = plan.properties.map((p) => {
    const account = balances.accounts.find((a) => a.id === p.loanAccountId)
    return account ? { ...p, loan: Math.abs(account.balance) } : p
  })
  return { ...plan, properties }
}

export function potsFrom(plan: Plan, balances: Balances): Pots {
  const pots: Pots = { cash: 0, investments: 0, super: 0 }
  for (const a of balances.accounts) {
    const s = accountSetting(plan, a)
    if (!s?.include) continue
    if (s.bucket === 'debt') pots.cash -= Math.abs(a.balance)
    else pots[s.bucket === 'investment' ? 'investments' : s.bucket] += a.balance
  }
  if (pots.cash < 0) {
    pots.investments += pots.cash
    pots.cash = 0
  }
  return pots
}

export const birthYear = (plan: Plan): number => Number(plan.dob.slice(0, 4))

/** `firstYear` is the first full year after the balances were taken. */
export function project(plan: Plan, start: Pots, firstYear: number, which: Case = 'expected'): Projection {
  let { cash, investments, super: locked } = start
  const born = birthYear(plan)
  const rows: Row[] = []
  let index = 1
  let spendIndex = 1

  for (let year = firstYear; year <= plan.endYear; year++) {
    const period = periodFor(plan.periods, year)
    if (year > firstYear) {
      index *= 1 + period[which]
      spendIndex *= 1 + period[which] + period.spendingOffset
    }
    const age = year - born
    let sale = 0
    let income = 0
    for (const i of plan.incomes) if (age >= i.fromAge && age <= (i.toAge ?? 200)) income += i.annual * index
    for (const p of plan.properties) {
      const isSelling = p.mode === 'sell' && p.sellYear !== undefined
      if (isSelling && year === Math.max(p.sellYear!, firstYear))
        sale += estimateSale(p, firstYear, plan.periods, which).net
      if (p.mode === 'rent' || (isSelling && year < p.sellYear!)) income += p.rent * index
    }
    cash += sale

    const spending = year >= plan.startYear ? plan.annualSpending * spendIndex : 0
    let need = Math.max(0, spending - income)
    const isOpen = age >= plan.superAccessAge
    if (cash + investments + (isOpen ? locked : 0) + 1e-6 < need) {
      return {
        rows,
        runsOut: year,
        runsOutAge: age,
        lockedAtRunOut: isOpen ? 0 : locked,
        yearsShort: plan.endYear - year + 1,
      }
    }
    let take = Math.min(Math.max(cash, 0), need)
    cash -= take
    need -= take
    take = Math.min(investments, need)
    investments -= take
    need -= take
    locked -= need
    cash += Math.max(0, income - spending)

    const earnings = cash * plan.returns.cash + (investments + locked) * plan.returns.investments + income
    cash *= 1 + plan.returns.cash
    investments *= 1 + plan.returns.investments
    locked *= 1 + plan.returns.investments

    let propertyEquity = 0
    for (const p of plan.properties) {
      if (p.mode === 'rent' || (p.mode === 'sell' && year < p.sellYear!))
        propertyEquity += p.value * (1 + p.growth) ** (year - firstYear + 1) - p.loan
    }
    rows.push({
      year,
      age,
      inflationIndex: index,
      spending,
      earnings,
      sale,
      balance: cash + investments + locked,
      propertyEquity,
    })
  }
  return { rows, runsOut: null, runsOutAge: null, lockedAtRunOut: 0, yearsShort: 0 }
}

/** Largest yearly spending (today's dollars) that still lasts to the plan's last year. */
export function maxSpending(plan: Plan, start: Pots, firstYear: number, which: Case = 'expected'): number {
  let lo = 0
  let hi = 1e8
  while (hi - lo > 0.5) {
    const mid = (lo + hi) / 2
    if (project({ ...plan, annualSpending: mid }, start, firstYear, which).runsOut === null) lo = mid
    else hi = mid
  }
  return Math.floor(hi)
}

export const firstYearFor = (balances: Balances): number => new Date(balances.asAt).getUTCFullYear() + 1
