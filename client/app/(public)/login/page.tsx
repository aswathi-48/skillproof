'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, formData, useAction } from '@/lib/api';
import { Field, Notice } from '@/components/ui';

export default function Login() {
  const { busy, error, message, run } = useAction();
  const [email, setEmail] = useState('');
  const [devLink, setDevLink] = useState('');
  return (
    <div className="card auth">
      <h1>Log in</h1>
      <Notice error={error} message={message} />
      <form method="post" onSubmit={(e) => {
        e.preventDefault();
        const body = formData(e.currentTarget);
        setEmail(body.email);
        run(async () => {
          const { user } = await api('/auth/login', 'POST', body);
          window.location.assign(`/${user.role}`);
        });
      }}>
        <Field name="email" title="Email" type="email" required autoComplete="email" />
        <Field name="password" title="Password" type="password" required autoComplete="current-password" />
        <button disabled={busy}>Log in</button>
      </form>
      {error.includes('verify') && (
        <p><button className="ghost" onClick={() => run(async () => {
          const r = await api('/auth/resend-verification', 'POST', { email });
          setDevLink(r.devLink ?? '');
          return r;
        })}>Resend verification link</button></p>
      )}
      {devLink && <p><a href={devLink}>Verify now (development link)</a></p>}
      <p><Link href="/forgot-password">Forgot password?</Link> · <Link href="/register">Create an account</Link></p>
    </div>
  );
}
