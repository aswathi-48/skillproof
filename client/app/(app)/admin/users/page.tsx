'use client';
import { useState } from 'react';
import { api, formData, label, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Table } from '@/components/ui';

const ROLES = ['candidate', 'evaluator', 'recruiter', 'institute', 'admin'];

export default function Users() {
  const [filter, setFilter] = useState({ role: '', status: '', search: '', page: '1' });
  const { data, error, reload } = useApi(`/admin/users?${new URLSearchParams(filter)}`);
  const action = useAction();
  const [devLink, setDevLink] = useState('');
  const setStatus = (id: string, status: string) =>
    action.run(async () => { const r = await api(`/admin/users/${id}/status`, 'PUT', { status }); await reload(); return r; });
  return (
    <Page title="Users and roles">
      <Notice {...action} />
      {devLink && <p className="notice good">Invitation link (development): <a href={devLink}>{devLink}</a></p>}
      <form className="card row" onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const body = formData(form);
        action.run(async () => { const r = await api('/admin/users', 'POST', body); setDevLink(r.devLink ?? ''); form.reset(); await reload(); return r; });
      }}>
        <input name="name" aria-label="Name" placeholder="Name" required />
        <input name="email" aria-label="Email" type="email" placeholder="Email" required />
        <select name="role" aria-label="Role" defaultValue="evaluator">{ROLES.map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
        <button disabled={action.busy}>Invite user</button>
      </form>
      <div className="row" style={{ margin: '1rem 0' }}>
        <input aria-label="Search users" placeholder="Search name or email" onChange={(e) => setFilter({ ...filter, search: e.target.value, page: '1' })} />
        <select aria-label="Filter by role" onChange={(e) => setFilter({ ...filter, role: e.target.value, page: '1' })}><option value="">All roles</option>{ROLES.map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
        <select aria-label="Filter by status" onChange={(e) => setFilter({ ...filter, status: e.target.value, page: '1' })}><option value="">All statuses</option><option value="pending">Pending</option><option value="active">Active</option><option value="deactivated">Deactivated</option></select>
      </div>
      <Loading data={data} error={error}>{() => (
        <>
          <Table head={['Name', 'Role', 'Organisation', 'Email verified', 'Status', 'Actions']} rows={data.users.map((u: any) => [
            <span key="n"><b>{u.name}</b><br /><span className="muted">{u.email}</span></span>,
            label(u.role), u.organization ?? '—', u.emailVerified ? 'Yes' : 'No', <Badge key="s" value={u.status} />,
            <span key="a" className="row">
              {u.status !== 'active' && <button onClick={() => setStatus(u._id, 'active')}>{u.status === 'pending' ? 'Approve' : 'Activate'}</button>}
              {u.status !== 'deactivated' && <button className="danger" onClick={() => window.confirm(`Deactivate ${u.name}?`) && setStatus(u._id, 'deactivated')}>Deactivate</button>}
            </span>,
          ])} />
          {data.pages > 1 && (
            <p className="row">
              <button className="ghost" disabled={filter.page === '1'} onClick={() => setFilter({ ...filter, page: String(Number(filter.page) - 1) })}>Previous</button>
              Page {filter.page} of {data.pages}
              <button className="ghost" disabled={Number(filter.page) >= data.pages} onClick={() => setFilter({ ...filter, page: String(Number(filter.page) + 1) })}>Next</button>
            </p>
          )}
        </>
      )}</Loading>
    </Page>
  );
}
