'use client';
import Link from 'next/link';
import { api, useAction } from '@/lib/api';
import { Notice } from '@/components/ui';

export default function VerifyEmail() {
  const { busy, error, message, run } = useAction();
  return (
    <div className="card auth">
      <h1>Verify email</h1>
      <Notice error={error} message={message} />
      {!message && (
        <button disabled={busy} onClick={() => run(() => api('/auth/verify-email', 'POST', { token: new URLSearchParams(window.location.search).get('token') ?? '' }))}>
          Confirm my email address
        </button>
      )}
      <p><Link href="/login">Go to log in</Link></p>
    </div>
  );
}
