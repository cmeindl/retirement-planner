import { useState, type FormEvent } from 'react';
import type { Auth, Step } from './auth.ts';
import { TotpSetup } from './TotpSetup.tsx';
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
      const message = err instanceof Error ? err.message : 'Sign in failed';
      // Cognito ends a half-finished sign-in after a few minutes, so go back to the start.
      if (step && /session/i.test(message)) {
        setStep(undefined);
        setSecret('');
        setError('That took too long. Sign in again with your new password.');
      } else setError(message);
    }
  };
  const label = !step ? 'Password' : step.kind === 'newPassword' ? 'Choose a new password' : 'Code from your authenticator app';
  return (
    <main className="signin">
      <Card title="Retirement Planner">
        <form onSubmit={submit}>
          {!step && <Field label="Email"><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>}
          {step?.kind === 'setupTotp' && <TotpSetup secret={step.secret} uri={step.uri} />}
          <Field label={label}>
            <input type={step?.kind === 'totp' || step?.kind === 'setupTotp' ? 'text' : 'password'} required inputMode={step?.kind === 'totp' || step?.kind === 'setupTotp' ? 'numeric' : undefined} autoComplete={step?.kind === 'totp' || step?.kind === 'setupTotp' ? 'one-time-code' : undefined} value={secret} onChange={(e) => setSecret(e.target.value)} />
          </Field>
          {error && <p role="alert" className="alert">{error}</p>}
          <button className="primary">Sign in</button>
        </form>
      </Card>
    </main>
  );
}
