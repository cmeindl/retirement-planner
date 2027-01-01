import { useState } from 'react'
import type { Config } from '../auth.ts'
import { Card } from '../ui.tsx'

function Copyable({ label, value }: { label: string; value: string }) {
  const [hasCopied, setCopied] = useState(false)
  return (
    <p>
      <strong>{label}</strong>
      <br />
      <code style={{ wordBreak: 'break-all', userSelect: 'all' }}>{value}</code>{' '}
      <button type="button" onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true))}>
        {hasCopied ? 'Copied' : 'Copy'}
      </button>
    </p>
  )
}

export function Connect({ config }: { config: Config }) {
  return (
    <>
      <h1>Connect Claude</h1>
      <p className="sub">
        Lets Claude read your plan and balances, try what-ifs, save changes to the plan and report progress. It never
        sees your PocketSmith key.
      </p>
      <Card title="What you need">
        <Copyable label="Server URL" value={config.mcpUrl ?? ''} />
        <Copyable label="OAuth client ID" value={config.mcpClientId ?? ''} />
        <p className="sub">There is no client secret. Leave it blank.</p>
      </Card>
      <Card title="Steps">
        <ol>
          <li>
            In Claude on the web, open{' '}
            <a href="https://claude.ai/customize/connectors" target="_blank" rel="noreferrer">
              Customize, then Connectors
            </a>
            .
          </li>
          <li>
            Choose <strong>Add custom connector</strong>. Name it Retirement Planner and paste the server URL.
          </li>
          <li>
            Under <strong>Advanced settings</strong>, paste the client ID. If Claude instead asks how to identify
            itself, choose <strong>Use your own OAuth client</strong>.
          </li>
          <li>
            Choose <strong>Add</strong>, then <strong>Connect</strong>. Sign in with Google on the page it opens.
          </li>
          <li>
            In a chat, open the <strong>+</strong> button, then <strong>Connectors</strong>, and check Retirement
            Planner is on.
          </li>
        </ol>
        <p>Then ask something like “How is my retirement plan tracking?”</p>
        <p className="sub">
          On a Team or Enterprise plan, an owner has to add the connector for the organisation first.
        </p>
      </Card>
    </>
  )
}
