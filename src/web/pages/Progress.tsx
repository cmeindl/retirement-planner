import { useEffect, useState } from 'react'
import type { ProgressPoint, ProgressReport } from '../../shared/progress.ts'
import type { Api } from '../api.ts'
import { LineChart } from '../charts/LineChart.tsx'
import { Card, money, when } from '../ui.tsx'

const DAY_MS = 86_400_000
/** The chart's horizontal axis counts days since 1970. */
const dayNumber = (date: string) => Date.parse(date) / DAY_MS
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10)

export function Progress({ api, fail }: { api: Api; fail: (e: unknown) => void }) {
  const [data, setData] = useState<ProgressReport>()
  const load = () => api.progress().then(setData).catch(fail)
  useEffect(() => {
    void load()
  }, [])
  if (!data) return <p>Loading…</p>
  const last = data.points.at(-1)
  return (
    <>
      <h1>Progress against your plan</h1>
      <Card>
        <p className="big">
          {last?.difference == null
            ? 'No comparison yet'
            : `${money(Math.abs(last.difference))} ${last.difference >= 0 ? 'ahead' : 'behind'}`}
        </p>
        <p className="sub">
          {data.baselineSetAt
            ? `Baseline set ${when(data.baselineSetAt)}. Balances sync every day, and one point a week is kept here.`
            : 'Set a baseline to start measuring.'}
        </p>
        <button className="primary" onClick={() => api.setBaseline().then(load).catch(fail)}>
          Make the current plan the baseline
        </button>
      </Card>
      <Card title="Actual against baseline">
        <LineChart
          label="Actual balance against the baseline"
          format={dateOf}
          series={[
            { name: 'Actual', color: '#2a78d6', points: data.points.map((p) => [dayNumber(p.date), p.actual]) },
            {
              name: 'Plan',
              color: '#525a68',
              dashed: true,
              points: data.points.filter((p) => p.planned !== null).map((p) => [dayNumber(p.date), p.planned!]),
            },
          ]}
        />
        <PointsTable points={data.points} />
      </Card>
    </>
  )
}

function PointsTable({ points }: { points: ProgressPoint[] }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Plan</th>
            <th>Actual</th>
            <th>Difference</th>
          </tr>
        </thead>
        <tbody>
          {[...points].reverse().map((p) => (
            <tr key={p.date}>
              <td>{p.date}</td>
              <td>{p.planned === null ? '' : money(p.planned)}</td>
              <td>{money(p.actual)}</td>
              <td>{p.difference === null ? '' : money(p.difference)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
