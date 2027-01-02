export interface Snapshot {
  date: string
  total: number
  accounts: { id: string; balance: number }[]
  properties: { id: string; value: number }[]
}

export interface Baseline {
  setAt: string
  points: { date: string; total: number }[]
}

export interface ProgressPoint {
  date: string
  actual: number
  planned: number | null
  difference: number | null
}

/** What `GET /api/progress` returns. */
export interface ProgressReport {
  baselineSetAt: string | null
  points: ProgressPoint[]
}

/** The baseline has one point a year; dates between are interpolated. */
export function plannedAt(baseline: Baseline, date: string): number | null {
  const t = Date.parse(date)
  const points = baseline.points
  for (let i = 1; i < points.length; i++) {
    const a = Date.parse(points[i - 1]!.date)
    const b = Date.parse(points[i]!.date)
    if (t >= a && t <= b)
      return points[i - 1]!.total + ((points[i]!.total - points[i - 1]!.total) * (t - a)) / (b - a || 1)
  }
  return null
}

export const progressAgainst = (baseline: Baseline | null, snapshots: Snapshot[]): ProgressPoint[] =>
  snapshots.map((s) => {
    const planned = baseline ? plannedAt(baseline, s.date) : null
    return { date: s.date, actual: s.total, planned, difference: planned === null ? null : s.total - planned }
  })
