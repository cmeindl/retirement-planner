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

/** The inflation period in force in `year`; years before the first period use the first one. */
const periodFor = (periods: Period[], year: number): Period => {
  const sorted = [...periods].sort((a, b) => a.fromYear - b.fromYear)
  return sorted.filter((period) => period.fromYear <= year).pop() ?? sorted[0]!
}

const valueAfter = (property: Property, years: number) => property.value * (1 + property.growth) ** years

export interface SaleResult {
  price: number
  costs: number
  loan: number
  tax: number
  net: number
  value2027: number
}

/** CPI growth from 1 July 2027 to the start of `sellYear`. */
function indexationSince2027(periods: Period[], sellYear: number, which: Case): number {
  let index = (1 + periodFor(periods, 2027)[which]) ** 0.5
  for (let year = 2028; year < sellYear; year++) index *= 1 + periodFor(periods, year)[which]
  return index
}

/**
 * Capital gains rules for sales from 1 July 2027: gain to that date is halved, later gain is CPI
 * indexed and taxed at 30% or more.
 */
function capitalGainsTax(
  tax: Property['tax'],
  sale: { price: number; costs: number; value2027: number; sellYear: number },
  periods: Period[],
  which: Case,
): number {
  if (tax.mode === 'manual') return tax.amount
  const proceeds = sale.price - sale.costs
  if (!(proceeds > tax.costBase)) return 0
  if (sale.sellYear <= 2027) return (proceeds - tax.costBase) * 0.5 * tax.rate
  const before = Math.max(0, sale.value2027 - tax.costBase)
  const after = Math.max(0, proceeds - sale.value2027 * indexationSince2027(periods, sale.sellYear, which))
  return before * 0.5 * tax.rate + after * Math.max(tax.rate, 0.3)
}

/** Sale at the start of the property's `sellYear`. */
export function estimateSale(property: Property, firstYear: number, periods: Period[], which: Case): SaleResult {
  const sellYear = property.sellYear ?? firstYear
  const price = valueAfter(property, sellYear - firstYear)
  const costs = price * property.sellingCosts
  const value2027 =
    (property.tax.mode === 'estimate' ? property.tax.value2027 : undefined) ?? valueAfter(property, 2027.5 - firstYear)
  const tax = capitalGainsTax(property.tax, { price, costs, value2027, sellYear }, periods, which)
  return { price, costs, loan: property.loan, tax, net: price - costs - property.loan - tax, value2027 }
}

export const defaultBucket = (type: string, title: string): Bucket | null => {
  if (type === 'property' || type === 'vehicle') return null
  if (['loans', 'mortgage', 'credits', 'other_liability'].includes(type)) return 'debt'
  if (/super/i.test(title)) return 'super'
  if (type === 'stocks' || type === 'other_asset' || type === 'insurance') return 'investment'
  return 'cash'
}

export interface AccountSetting {
  include: boolean
  bucket: Bucket
}

/** How an account counts, after the plan's overrides and property loan links. */
export function accountSetting(plan: Plan, account: Account): AccountSetting | null {
  const fallback = defaultBucket(account.type, account.title)
  const setting = plan.accounts[account.id] ?? (fallback && { include: true, bucket: fallback })
  if (!setting) return null
  const isLinked = plan.properties.some((property) => property.loanAccountId === account.id)
  return isLinked ? { ...setting, include: false } : setting
}

/** A property linked to a loan account owes that account's synced balance, not the typed amount. */
export function linkLoans(plan: Plan, balances: Balances): Plan {
  const properties = plan.properties.map((property) => {
    const account = balances.accounts.find((a) => a.id === property.loanAccountId)
    return account ? { ...property, loan: Math.abs(account.balance) } : property
  })
  return { ...plan, properties }
}

/** The money the plan counts today. Debts come out of cash first, then investments. */
export function potsFrom(plan: Plan, balances: Balances): Pots {
  const pots: Pots = { cash: 0, investments: 0, super: 0 }
  for (const account of balances.accounts) {
    const setting = accountSetting(plan, account)
    if (!setting?.include) continue
    if (setting.bucket === 'debt') pots.cash -= Math.abs(account.balance)
    else pots[setting.bucket === 'investment' ? 'investments' : setting.bucket] += account.balance
  }
  if (pots.cash < 0) {
    pots.investments += pots.cash
    pots.cash = 0
  }
  return pots
}

export const totalOf = (pots: Pots): number => pots.cash + pots.investments + pots.super

export const birthYear = (plan: Plan): number => Number(plan.dob.slice(0, 4))

/** Rented out, or to be sold in a later year. */
const isOwnedThrough = (property: Property, year: number) =>
  property.mode === 'rent' || (property.mode === 'sell' && year < property.sellYear!)

/** A sale dated before the projection starts happens in its first year. */
const isSoldIn = (property: Property, year: number, firstYear: number) =>
  property.mode === 'sell' && property.sellYear !== undefined && year === Math.max(property.sellYear, firstYear)

/** Other income and rent, in that year's dollars. */
function incomeIn(plan: Plan, year: number, age: number, inflationIndex: number): number {
  let total = 0
  for (const income of plan.incomes)
    if (age >= income.fromAge && age <= (income.toAge ?? 200)) total += income.annual * inflationIndex
  for (const property of plan.properties) if (isOwnedThrough(property, year)) total += property.rent * inflationIndex
  return total
}

function saleProceedsIn(plan: Plan, year: number, firstYear: number, which: Case): number {
  let total = 0
  for (const property of plan.properties)
    if (isSoldIn(property, year, firstYear)) total += estimateSale(property, firstYear, plan.periods, which).net
  return total
}

/** Value less loan, at the end of `year`, of the property still owned. */
function propertyEquityIn(plan: Plan, year: number, firstYear: number): number {
  let total = 0
  for (const property of plan.properties)
    if (isOwnedThrough(property, year)) total += valueAfter(property, year - firstYear + 1) - property.loan
  return total
}

/** Takes `need` from cash, then investments, then super. The caller has checked there is enough. */
function withdraw(pots: Pots, need: number): void {
  const fromCash = Math.min(Math.max(pots.cash, 0), need)
  pots.cash -= fromCash
  need -= fromCash
  const fromInvestments = Math.min(pots.investments, need)
  pots.investments -= fromInvestments
  need -= fromInvestments
  pots.super -= need
}

/** Adds a year's returns to the pots and gives back how much they earned. */
function grow(pots: Pots, returns: Plan['returns']): number {
  const earned = pots.cash * returns.cash + (pots.investments + pots.super) * returns.investments
  pots.cash *= 1 + returns.cash
  pots.investments *= 1 + returns.investments
  pots.super *= 1 + returns.investments
  return earned
}

/** `firstYear` is the first full year after the balances were taken. */
export function project(plan: Plan, start: Pots, firstYear: number, which: Case = 'expected'): Projection {
  const pots = { ...start }
  const born = birthYear(plan)
  const rows: Row[] = []
  let inflationIndex = 1
  let spendingIndex = 1

  for (let year = firstYear; year <= plan.endYear; year++) {
    const period = periodFor(plan.periods, year)
    if (year > firstYear) {
      inflationIndex *= 1 + period[which]
      spendingIndex *= 1 + period[which] + period.spendingOffset
    }
    const age = year - born
    const income = incomeIn(plan, year, age, inflationIndex)
    const sale = saleProceedsIn(plan, year, firstYear, which)
    pots.cash += sale

    const spending = year >= plan.startYear ? plan.annualSpending * spendingIndex : 0
    const need = Math.max(0, spending - income)
    const isSuperOpen = age >= plan.superAccessAge
    const available = pots.cash + pots.investments + (isSuperOpen ? pots.super : 0)
    if (available + 1e-6 < need) {
      return {
        rows,
        runsOut: year,
        runsOutAge: age,
        lockedAtRunOut: isSuperOpen ? 0 : pots.super,
        yearsShort: plan.endYear - year + 1,
      }
    }
    withdraw(pots, need)
    pots.cash += Math.max(0, income - spending)

    const earnings = grow(pots, plan.returns) + income
    rows.push({
      year,
      age,
      inflationIndex,
      spending,
      earnings,
      sale,
      balance: totalOf(pots),
      propertyEquity: propertyEquityIn(plan, year, firstYear),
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

/** What `project` and `maxSpending` need to run a plan against synced balances. */
export const projectionStart = (plan: Plan, balances: Balances) => ({
  linked: linkLoans(plan, balances),
  pots: potsFrom(plan, balances),
  firstYear: firstYearFor(balances),
})
