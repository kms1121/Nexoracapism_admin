import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { api, sampleMode } from '../api/client.ts';
import { messageOf } from '../api/errors.ts';
import { useTitle } from '../components/hooks.ts';
import { Button, Field, Note } from '../components/ui.tsx';

export function SignIn() {
  useTitle('Sign in');
  const client = useQueryClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const emailError = tried && !/^\S+@\S+\.\S+$/.test(email.trim()) ? 'Enter your email address.' : undefined;
  const passwordError = tried && !password ? 'Enter your password.' : undefined;

  const enter = async (body: { email: string; password: string }) => {
    setBusy(true);
    setFailure('');
    try {
      await api('POST', '/v1/admin/login', body);
      await client.resetQueries();
    } catch (error) {
      setFailure(messageOf(error));
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (/^\S+@\S+\.\S+$/.test(email.trim()) && password) void enter({ email: email.trim(), password });
  };

  return (
    <main className="door">
      <form onSubmit={submit} noValidate>
        <div className="logo"><img src="/logo-full.png" alt="Nexoracapism" width={1280} height={603} style={{ width: '100%', height: 'auto' }} /></div>
        <div><h1>Admin sign in</h1><p className="muted">For staff who review people, content and payments.</p></div>
        {failure && <Note tone="bad">{failure}</Note>}
        <Field label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} error={emailError} />
        <Field label="Password" error={passwordError}>
          {(props) => (
            <div className="with-icon">
              <input className="input" {...props} type={visible ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} style={{ paddingLeft: 12, paddingRight: 44 }} />
              <Button small kind="quiet" icon={visible ? EyeOff : Eye} aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)} />
            </div>
          )}
        </Field>
        <Button type="submit" kind="primary" busy={busy}>Sign in</Button>
        {sampleMode && <Note><p>This copy runs on made-up data, so there is no account to sign in to.</p><p style={{ marginTop: 8 }}><Button small onClick={() => void enter({ email: '', password: '' })}>Open with sample data</Button></p></Note>}
      </form>
    </main>
  );
}
