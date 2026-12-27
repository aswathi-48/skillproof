'use client';
import { useEffect, useState } from 'react';
import { api, formData, useAction } from '@/lib/api';
import { Field, Notice, Page } from '@/components/ui';

export default function Settings() {
  const password = useAction();
  const remove = useAction();
  const [user, setUser] = useState<any>();
  useEffect(() => { api('/auth/me').then((r) => setUser(r.user)); }, []);
  return (
    <Page title="Settings" intro={user ? `${user.name} · ${user.email}` : ''}>
      <form method="post" className="card" style={{ maxWidth: 460 }} onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        password.run(() => api('/auth/change-password', 'POST', formData(form))).then((ok) => ok && form.reset());
      }}>
        <h2>Change password</h2>
        <Notice {...password} />
        <Field name="currentPassword" title="Current password" type="password" required autoComplete="current-password" />
        <Field name="password" title="New password" type="password" required minLength={8} autoComplete="new-password" />
        <button disabled={password.busy}>Update password</button>
      </form>
      {user?.role === 'candidate' && (
        <form method="post" className="card" style={{ maxWidth: 460, marginTop: '1rem' }} onSubmit={(e) => {
          e.preventDefault();
          const body = formData(e.currentTarget);
          if (!window.confirm('Permanently delete your account, results and files? This cannot be undone.')) return;
          remove.run(async () => { await api('/candidate/account', 'DELETE', body); window.location.assign('/'); });
        }}>
          <h2>Delete account</h2>
          <Notice {...remove} />
          <Field name="password" title="Confirm with your password" type="password" required />
          <button className="danger" disabled={remove.busy}>Delete my account</button>
        </form>
      )}
    </Page>
  );
}
