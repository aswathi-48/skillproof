'use client';
import Link from 'next/link';
import { api, formData, useAction } from '@/lib/api';
import { Field, Notice } from '@/components/ui';

export default function Reset() {
  const { busy, error, message, run } = useAction();
  return (
    <div className="card auth">
      <h1>Set a new password</h1>
      <Notice error={error} message={message} />
      {!message && (
        <form method="post" onSubmit={(e) => {
          e.preventDefault();
          const { password } = formData(e.currentTarget);
          run(() => api('/auth/reset-password', 'POST', { password, token: new URLSearchParams(window.location.search).get('token') ?? '' }));
        }}>
          <Field name="password" title="New password" type="password" required minLength={8} autoComplete="new-password" />
          <button disabled={busy}>Save password</button>
        </form>
      )}
      <p><Link href="/login">Log in</Link></p>
    </div>
  );
}
