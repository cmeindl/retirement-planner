import type { SaleResult } from '../../../shared/engine.ts'
import { money } from '../../ui.tsx'

export function SaleEstimate({ sale, year }: { sale: SaleResult; year: number }) {
  return (
    <div>
      <h2>In {year}</h2>
      <table>
        <tbody>
          <tr>
            <td>Sale price</td>
            <td>{money(sale.price)}</td>
          </tr>
          <tr>
            <td>Selling costs</td>
            <td>{money(-sale.costs)}</td>
          </tr>
          <tr>
            <td>Repay loan</td>
            <td>{money(-sale.loan)}</td>
          </tr>
          <tr>
            <td>Tax</td>
            <td>{money(-sale.tax)}</td>
          </tr>
          <tr>
            <td>
              <strong>Added to your cash</strong>
            </td>
            <td>
              <strong>{money(sale.net)}</strong>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="sub">
        An estimate, not tax advice. It leaves out depreciation, years you lived there, capital losses and joint
        ownership.
      </p>
    </div>
  )
}
