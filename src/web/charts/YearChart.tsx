import type { Projection } from '../../shared/engine.ts'
import { money } from '../ui.tsx'
import { BASELINE, Grid, HEIGHT, LEFT, niceMax, PLOT_HEIGHT, PLOT_WIDTH, TOP, WIDTH } from './frame.tsx'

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
  const rows = projection.rows.map((row) => {
    const divisor = isReal ? row.inflationIndex : 1
    return {
      year: row.year,
      age: row.age,
      earnings: row.earnings / divisor,
      spending: row.spending / divisor,
      balance: row.balance / divisor,
      equity: row.propertyEquity / divisor,
      sale: row.sale / divisor,
    }
  })
  if (!rows.length) return <p className="sub">The money runs out in the first year.</p>
  const first = rows[0]!.year
  const step = PLOT_WIDTH / (endYear - first + 1)
  // Two scales: yearly flows on the left, the much larger balance on the right.
  const flow = niceMax(Math.max(...rows.flatMap((r) => [r.earnings, r.spending])))
  const total = niceMax(Math.max(...rows.map((r) => r.balance + r.equity)))
  const x = (year: number) => LEFT + (year - first + 0.5) * step
  const y = (value: number, max: number) => BASELINE - (Math.max(value, 0) / max) * PLOT_HEIGHT
  const line =
    rows.map((r) => `${x(r.year)},${y(r.balance, total)}`).join(' ') +
    (projection.runsOut ? ` ${x(projection.runsOut)},${BASELINE}` : '')
  const held = rows.filter((r) => r.equity > 0)
  const bar = Math.max(2, step * 0.36)
  const lastDrawn = projection.runsOut ?? rows.at(-1)!.year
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
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Yearly earnings and spending with total balance"
        >
          <text x="4" y="14" fontSize="12" fontWeight="600">
            Each year
          </text>
          <text x={WIDTH - 4} y="14" fontSize="12" fontWeight="600" textAnchor="end">
            Total balance
          </text>
          <Grid max={flow} side="left" />
          <Grid max={total} side="right" />
          <polygon points={`${x(first)},${BASELINE} ${line} ${x(lastDrawn)},${BASELINE}`} fill="#b7d3f2" />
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
              <rect x={x(r.year) - step / 2} y={TOP} width={step} height={PLOT_HEIGHT} fill="transparent" />
              <rect
                x={x(r.year) - bar - 0.5}
                y={y(r.earnings, flow)}
                width={bar}
                height={BASELINE - y(r.earnings, flow)}
                rx="2"
                fill="#1baf7a"
              />
              <rect
                x={x(r.year) + 0.5}
                y={y(r.spending, flow)}
                width={bar}
                height={BASELINE - y(r.spending, flow)}
                rx="2"
                fill="#eb6834"
              />
              {(r.year - first) % 5 === 0 && (
                <text x={x(r.year)} y={HEIGHT - 10} fontSize="12" fill="#525a68" textAnchor="middle">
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
            <text x={x(projection.runsOut) + 8} y={BASELINE - 8} fontSize="12" fontWeight="600" fill="#a3261b">
              Runs out {projection.runsOut}
            </text>
          )}
        </svg>
      </div>
    </>
  )
}
