import { useState, type FormEvent } from 'react';
import type { Auth, Step } from './auth.ts';
import { Card, Field } from './ui.tsx';

export function SignIn({ auth, done }: { auth: Auth; done: () => void }) {
  const [step, setStep] = useState<Step>();
  const [email, setEmail] = useState('');
  const [secret, setSecret] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const next = step && step.kind !== 'done' ? await step.submit(secret) : await auth.signIn(email, secret);
      setSecret('');
      if (next.kind === 'done') done();
      else setStep(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };
  const label = !step ? 'Password' : step.kind === 'newPassword' ? 'Choose a new password' : 'Code from your authenticator app';
  return (
    <main className="signin">
      <Card title="Retirement Planner">
        <form onSubmit={submit}>
          {!step && <Field label="Email"><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
          {step?.kind === 'setupTotp' && <p className="sub">Add this key to your authenticator app, then enter the code it shows: <code style={{ wordBreak: 'break-all' }}>{step.secret}</code></p>}
          <Field label={label}>
            <input type={step?.kind === 'totp' || step?.kind === 'setupTotp' ? 'text' : 'password'} required value={secret} onChange={(e) => setSecret(e.target.value)} />
          </Field>
          {error && <p role="alert" className="alert">{error}</p>}
          <button className="primary">Sign in</button>
        </form>
      </Card>
    </main>
  );
}
