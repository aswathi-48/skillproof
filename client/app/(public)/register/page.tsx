'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, formData, useAction } from '@/lib/api';
import { Field, Notice } from '@/components/ui';

export default function Register() {
  const { busy, error, message, run } = useAction();
  const [role, setRole] = useState('candidate');
  const [devLink, setDevLink] = useState('');
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('role');
    if (wanted && ['candidate', 'recruiter', 'institute', 'evaluator'].includes(wanted)) setRole(wanted);
  }, []);
  const organisation = role === 'recruiter' || role === 'institute';
  return (
    <div className="card auth">
      <h1>Create account</h1>
      <Notice error={error} message={message} />
      {devLink && <p><a className="button" href={devLink}>Verify email (development link)</a></p>}
      {!message && (
        <form method="post" onSubmit={(e) => {
          e.preventDefault();
          const body = formData(e.currentTarget);
          run(async () => {
            const r = await api('/auth/register', 'POST', body);
            setDevLink(r.devLink ?? '');
            return r;
          });
        }}>
          <label className="field">
            <span>I am a</span>
            <select name="role" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="candidate">Candidate</option>
              <option value="recruiter">Recruiter / Employer</option>
              <option value="institute">Institute / Training centre</option>
              <option value="evaluator">Evaluator</option>
            </select>
          </label>
          <Field name="name" title="Your full name" required minLength={2} />
          {organisation && <Field name="organizationName" title={role === 'recruiter' ? 'Company name' : 'Institute name'} required />}
          <Field name="email" title="Email" type="email" required autoComplete="email" />
          <Field name="password" title="Password (8+ characters, letters and numbers)" type="password" required minLength={8} autoComplete="new-password" />
          {role !== 'candidate' && <p className="muted">This account type needs administrator approval.</p>}
          <button disabled={busy}>Register</button>
        </form>
      )}
      <p><Link href="/login">Already registered? Log in</Link></p>
    </div>
  );
}
