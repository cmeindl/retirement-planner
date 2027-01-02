import { money } from '../ui.tsx'
import { BASELINE, Grid, HEIGHT, LEFT, niceMax, PLOT_HEIGHT, PLOT_WIDTH, WIDTH } from './frame.tsx'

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
  const minX = Math.min(...all.map((p) => p[0]))
  const maxX = Math.max(...all.map((p) => p[0]))
  const max = niceMax(Math.max(...all.map((p) => p[1])))
  const x = (value: number) => LEFT + ((value - minX) / (maxX - minX || 1)) * PLOT_WIDTH
  const y = (value: number) => BASELINE - (value / max) * PLOT_HEIGHT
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
        <svg className="chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label}>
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
          {[minX, (minX + maxX) / 2, maxX].map((v, i) => (
            <text key={i} x={x(v)} y={HEIGHT - 10} fontSize="12" fill="#525a68" textAnchor="middle">
              {format(Math.round(v))}
            </text>
          ))}
        </svg>
      </div>
    </>
  )
}
