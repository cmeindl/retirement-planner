import { CASES, type Period } from '../../../shared/types.ts'
import { removeAt, updateAt } from '../../lists.ts'
import { Card, Num } from '../../ui.tsx'

export function InflationCard({ periods, onChange }: { periods: Period[]; onChange: (periods: Period[]) => void }) {
  const change = (i: number, next: Partial<Period>) => onChange(updateAt(periods, i, next))
  return (
    <Card title="Inflation">
      <p className="sub">Spending grows at inflation plus the last column, so −2% with 3% inflation grows 1% a year.</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>From year</th>
              <th>Low %</th>
              <th>Expected %</th>
              <th>High %</th>
              <th>Spending vs inflation %</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {periods.map((p, i) => (
              <tr key={i}>
                <td>
                  <Num label="From year" value={p.fromYear} onChange={(v) => v && change(i, { fromYear: v })} />
                </td>
                {([...CASES, 'spendingOffset'] as const).map((k) => (
                  <td key={k}>
                    <Num
                      label={`${k} from ${p.fromYear}`}
                      scale={100}
                      value={p[k]}
                      onChange={(v) => change(i, { [k]: v ?? 0 })}
                    />
                  </td>
                ))}
                <td>
                  {periods.length > 1 && (
                    <button type="button" onClick={() => onChange(removeAt(periods, i))}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={() => {
          const last = periods.at(-1)!
          onChange([...periods, { ...last, fromYear: last.fromYear + 5 }])
        }}
      >
        Add a period
      </button>
    </Card>
  )
}
