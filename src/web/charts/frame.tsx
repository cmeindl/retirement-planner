/** The size, scale and left and right axes that both charts share. */
export const WIDTH = 1140
export const HEIGHT = 380
export const LEFT = 70
export const TOP = 34
export const BOTTOM = 30
export const RIGHT = 80
export const BASELINE = HEIGHT - BOTTOM
export const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM
export const PLOT_WIDTH = WIDTH - LEFT - RIGHT

/** Rounds up to a tidy top of axis. */
export const niceMax = (value: number) => {
  const step = 10 ** Math.floor(Math.log10(Math.max(value, 1)))
  return Math.ceil(value / (step / 2)) * (step / 2) || 1
}
const shortMoney = (value: number) => (value >= 1e6 ? `$${(value / 1e6).toFixed(1)}M` : `$${Math.round(value / 1e3)}k`)

/** Five labelled steps from zero to `max`. The left axis also draws the grid lines. */
export function Grid({ max, side }: { max: number; side: 'left' | 'right' }) {
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => {
        const y = BASELINE - (i / 4) * PLOT_HEIGHT
        return (
          <g key={i}>
            {side === 'left' && <line x1={LEFT} x2={WIDTH - RIGHT} y1={y} y2={y} stroke="#e3e6eb" />}
            <text
              x={side === 'left' ? LEFT - 8 : WIDTH - RIGHT + 8}
              y={y + 4}
              fontSize="12"
              fill="#525a68"
              textAnchor={side === 'left' ? 'end' : 'start'}
            >
              {shortMoney((max * i) / 4)}
            </text>
          </g>
        )
      })}
    </>
  )
}
