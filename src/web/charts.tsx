import type { Projection } from '../shared/engine.ts'
import { money } from './ui.tsx'

const W = 1140,
  H = 380,
  L = 70,
  T = 34,
  B = 30,
  R = 80

const niceMax = (v: number) => {
  const step = 10 ** Math.floor(Math.log10(Math.max(v, 1)))
  return Math.ceil(v / (step / 2)) * (step / 2) || 1
}
const short = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}k`)

function Grid({ max, side }: { max: number; side: 'left' | 'right' }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => {
        const y = H - B - (i / 4) * (H - T - B)
        return (
          <g key={i}>
            {side === 'left' && <line x1={L} x2={W - R} y1={y} y2={y} stroke="#e3e6eb" />}
            <text
              x={side === 'left' ? L - 8 : W - R + 8}
              y={y + 4}
              fontSize="12"
              fill="#525a68"
              textAnchor={side === 'left' ? 'end' : 'start'}
            >
              {short((max * i) / 4)}
            </text>
          </g>
        )
      })}
    </>
  )
}

/** Earnings and spending bars (left axis) over the total balance area (right axis). */
export function YearChart({
  projection,
  isReal,
  endYear,
}: {
  projection: Projection
  isReal: boolean
  endYear: number
}) {
  const rows = projection.rows.map((r) => {
    const d = isReal ? r.inflationIndex : 1
    return {
      year: r.year,
      age: r.age,
      earnings: r.earnings / d,
      spending: r.spending / d,
      balance: r.balance / d,
      equity: r.propertyEquity / d,
      sale: r.sale / d,
    }
  })
  if (!rows.length) return <p className="sub">The money runs out in the first year.</p>
  const first = rows[0]!.year
  const n = endYear - first + 1
  const step = (W - L - R) / n
  const flow = niceMax(Math.max(...rows.flatMap((r) => [r.earnings, r.spending])))
  const total = niceMax(Math.max(...rows.map((r) => r.balance + r.equity)))
  const x = (year: number) => L + (year - first + 0.5) * step
  const y = (v: number, max: number) => H - B - (Math.max(v, 0) / max) * (H - T - B)
  const line =
    rows.map((r) => `${x(r.year)},${y(r.balance, total)}`).join(' ') +
    (projection.runsOut ? ` ${x(projection.runsOut)},${H - B}` : '')
  const held = rows.filter((r) => r.equity > 0)
  const bar = Math.max(2, step * 0.36)
  return (
    <>
      <p className="sub">
        <b style={{ color: '#1baf7a' }}>■</b> Earnings that year&nbsp; <b style={{ color: '#eb6834' }}>■</b> Spending
        that year&nbsp;
        <b style={{ color: '#2a78d6' }}>▬</b> Total balance&nbsp; - - - Balance with unsold property
      </p>
      <div className="scroll">
        <svg
          className="chart"
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Yearly earnings and spending with total balance"
        >
          <text x="4" y="14" fontSize="12" fontWeight="600">
            Each year
          </text>
          <text x={W - 4} y="14" fontSize="12" fontWeight="600" textAnchor="end">
            Total balance
          </text>
          <Grid max={flow} side="left" />
          <Grid max={total} side="right" />
          <polygon
            points={`${x(first)},${H - B} ${line} ${x(projection.runsOut ?? rows.at(-1)!.year)},${H - B}`}
            fill="#b7d3f2"
          />
          <polyline points={line} fill="none" stroke="#2a78d6" strokeWidth="2" />
          {held.length > 0 && (
            <polyline
              points={held.map((r) => `${x(r.year)},${y(r.balance + r.equity, total)}`).join(' ')}
              fill="none"
              stroke="#525a68"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          )}
          {rows.map((r) => (
            <g key={r.year}>
              <title>{`${r.year}, age ${r.age}\nEarnings ${money(r.earnings)}\nSpending ${money(r.spending)}\nBalance ${money(r.balance)}`}</title>
              <rect x={x(r.year) - step / 2} y={T} width={step} height={H - T - B} fill="transparent" />
              <rect
                x={x(r.year) - bar - 0.5}
                y={y(r.earnings, flow)}
                width={bar}
                height={H - B - y(r.earnings, flow)}
                rx="2"
                fill="#1baf7a"
              />
              <rect
                x={x(r.year) + 0.5}
                y={y(r.spending, flow)}
                width={bar}
                height={H - B - y(r.spending, flow)}
                rx="2"
                fill="#eb6834"
              />
              {(r.year - first) % 5 === 0 && (
                <text x={x(r.year)} y={H - 10} fontSize="12" fill="#525a68" textAnchor="middle">
                  {r.year} · {r.age}
                </text>
              )}
            </g>
          ))}
          {/* Drawn after the bars, with a white edge, so they do not cut through the label. */}
          {rows
            .filter((r) => r.sale !== 0)
            .map((r) => (
              <text
                key={r.year}
                x={x(r.year)}
                y={y(r.balance, total) - 8}
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                stroke="#fff"
                strokeWidth="4"
                paintOrder="stroke"
              >
                Sale {money(r.sale)}
              </text>
            ))}
          {projection.runsOut && (
            <text x={x(projection.runsOut) + 8} y={H - B - 8} fontSize="12" fontWeight="600" fill="#a3261b">
              Runs out {projection.runsOut}
            </text>
          )}
        </svg>
      </div>
    </>
  )
}

export interface Series {
  name: string
  color: string
  points: [number, number][]
  dashed?: boolean
}

export function LineChart({
  series,
  format,
  label,
}: {
  series: Series[]
  format: (x: number) => string
  label: string
}) {
  const all = series.flatMap((s) => s.points)
  if (!all.length) return <p className="sub">Nothing to show yet.</p>
  const x0 = Math.min(...all.map((p) => p[0])),
    x1 = Math.max(...all.map((p) => p[0]))
  const max = niceMax(Math.max(...all.map((p) => p[1])))
  const x = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R)
  const y = (v: number) => H - B - (v / max) * (H - T - B)
  return (
    <>
      <p className="sub">
        {series.map((s) => (
          <span key={s.name} style={{ marginRight: 16 }}>
            <b style={{ color: s.color }}>{s.dashed ? '┅' : '▬'}</b> {s.name}
          </span>
        ))}
      </p>
      <div className="scroll">
        <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
          <Grid max={max} side="left" />
          {series.map((s) => (
            <g key={s.name}>
              <polyline
                points={s.points.map((p) => `${x(p[0])},${y(p[1])}`).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeDasharray={s.dashed ? '6 4' : undefined}
              />
              {s.points.map((p) => (
                <circle key={p[0]} cx={x(p[0])} cy={y(p[1])} r="3" fill={s.color}>
                  <title>{`${s.name} ${format(p[0])}: ${money(p[1])}`}</title>
                </circle>
              ))}
            </g>
          ))}
          {[x0, (x0 + x1) / 2, x1].map((v, i) => (
            <text key={i} x={x(v)} y={H - 10} fontSize="12" fill="#525a68" textAnchor="middle">
              {format(Math.round(v))}
            </text>
          ))}
        </svg>
      </div>
    </>
  )
}
