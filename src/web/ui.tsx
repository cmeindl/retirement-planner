import { useState, type ReactNode } from 'react'

export const money = (v: number) => `${v < 0 ? '−' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-AU')}`
export const when = (iso: string) => new Date(iso).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })

export const Card = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="card">
    {title && <h2>{title}</h2>}
    {children}
  </section>
)

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label>
    {label}
    {children}
  </label>
)

/** Number input that keeps what is typed, and reports it multiplied by 1/scale (scale 100 for percentages). */
export function Num({
  value,
  onChange,
  scale = 1,
  label,
}: {
  value: number | undefined
  onChange: (v: number | undefined) => void
  scale?: number
  label?: string
}) {
  const shown = value === undefined ? '' : String(Number((value * scale).toFixed(4)))
  const [text, setText] = useState(shown)
  const [last, setLast] = useState(shown)
  if (shown !== last) {
    setLast(shown)
    if (Number(text) / scale !== value) setText(shown)
  }
  return (
    <input
      inputMode="decimal"
      aria-label={label}
      value={text}
      onChange={(e) => {
        const t = e.target.value.replace(/[$,\s]/g, '').replace('−', '-')
        setText(t)
        if (t === '') onChange(undefined)
        else if (Number.isFinite(Number(t))) onChange(Number(t) / scale)
      }}
    />
  )
}

export const Toggle = <T extends string>({
  options,
  value,
  onChange,
}: {
  options: [T, string][]
  value: T
  onChange: (v: T) => void
}) => (
  <div className="row">
    {options.map(([k, name]) => (
      <button key={k} type="button" aria-pressed={k === value} onClick={() => onChange(k)}>
        {name}
      </button>
    ))}
  </div>
)
