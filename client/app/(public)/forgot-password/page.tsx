'use client';
import { useState } from 'react';
import { api, formData, useAction } from '@/lib/api';
import { Field, Notice } from '@/components/ui';

export default function Forgot() {
  const { busy, error, message, run } = useAction();
  const [devLink, setDevLink] = useState('');
  return (
    <div className="card auth">
      <h1>Forgot password</h1>
      <Notice error={error} message={message} />
      <form method="post" onSubmit={(e) => {
        e.preventDefault();
        const body = formData(e.currentTarget);
        run(async () => {
          const r = await api('/auth/forgot-password', 'POST', body);
          setDevLink(r.devLink ?? '');
          return r;
        });
      }}>
        <Field name="email" title="Email" type="email" required />
        <button disabled={busy}>Send reset link</button>
      </form>
      {devLink && <p><a href={devLink}>Reset now (development link)</a></p>}
    </div>
  );
}
