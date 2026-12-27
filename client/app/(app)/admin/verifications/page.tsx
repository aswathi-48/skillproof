'use client';
import { api, day, label, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Table } from '@/components/ui';

export default function Verifications() {
  const { data, error, reload } = useApi('/admin/verifications');
  const action = useAction();
  const change = (id: string, kind: 'adjust' | 'revoke') => {
    const score = kind === 'adjust' ? window.prompt('New score (0-100)') : undefined;
    if (score === null) return;
    const reason = window.prompt('Reason (recorded in the audit log, at least 10 characters)');
    if (!reason) return;
    action.run(async () => { const r = await api(`/admin/verifications/${id}`, 'PUT', { action: kind, score: score || undefined, reason }); await reload(); return r; });
  };
  return (
    <Page title="Verification records">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <>
          <Table head={['Candidate', 'Skill', 'Score', 'Status', 'Verified', '']} rows={data.records.map((r: any) => [
            r.candidate?.name, r.skill?.name, `${r.score} · ${r.level}`,
            <Badge key="s" value={r.revokedAt ? 'revoked' : new Date(r.expiresAt) < new Date() ? 'expired' : 'verified'} />,
            day(r.verifiedAt),
            <span key="a" className="row">
              <button className="ghost" onClick={() => change(r._id, 'adjust')}>Adjust</button>
              {!r.revokedAt && <button className="danger" onClick={() => change(r._id, 'revoke')}>Revoke</button>}
            </span>,
          ])} />
          <h3>History</h3>
          <Table head={['Date', 'Candidate', 'Skill', 'Action', 'Score', 'Method / source', 'By', 'Reason']} rows={data.history.map((h: any) => [
            day(h.createdAt), h.candidate?.name, h.skill?.name, label(h.action), h.score,
            [h.method, h.source].filter(Boolean).join(' · '), h.actor?.name ?? 'System', h.reason ?? '—',
          ])} />
        </>
      )}</Loading>
    </Page>
  );
}
