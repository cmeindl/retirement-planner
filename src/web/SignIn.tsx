import type { Auth } from './auth.ts'
import { Card } from './ui.tsx'

export function SignIn({ auth }: { auth: Auth }) {
  return (
    <main className="signin">
      <Card title="Retirement Planner">
        <button className="primary" onClick={() => void auth.signIn()}>
          Sign in
        </button>
      </Card>
    </main>
  )
}
