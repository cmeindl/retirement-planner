import { accountSetting, type AccountSetting } from '../../../shared/engine.ts'
import type { Account, Bucket, Plan } from '../../../shared/types.ts'
import { Card, money } from '../../ui.tsx'

/** The synced money accounts, and how each one counts. Property and vehicles are handled elsewhere. */
export function AccountsTable({
  accounts,
  plan,
  onChange,
}: {
  accounts: Account[]
  plan: Plan
  onChange: (settings: Plan['accounts']) => void
}) {
  return (
    <Card title="From PocketSmith">
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Include</th>
              <th>Counts as</th>
              <th>Balance</th>
              <th>Balance date</th>
            </tr>
          </thead>
          <tbody>
            {accounts
              .filter((a) => a.type !== 'property' && a.type !== 'vehicle')
              .map((account) => {
                const setting = accountSetting(plan, account)!
                const set = (next: Partial<AccountSetting>) =>
                  onChange({ ...plan.accounts, [account.id]: { ...setting, ...next } })
                return (
                  <tr key={account.id}>
                    <td>{account.title}</td>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Include ${account.title}`}
                        checked={setting.include}
                        onChange={(e) => set({ include: e.target.checked })}
                      />
                    </td>
                    <td>
                      <select
                        aria-label={`Type of ${account.title}`}
                        value={setting.bucket}
                        onChange={(e) => set({ bucket: e.target.value as Bucket })}
                      >
                        <option value="cash">Cash</option>
                        <option value="investment">Investment</option>
                        <option value="super">Super</option>
                        <option value="debt">Debt</option>
                      </select>
                    </td>
                    <td>{money(account.balance)}</td>
                    <td>{account.balanceDate ?? ''}</td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
