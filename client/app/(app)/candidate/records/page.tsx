'use client';
import { day, label, useApi } from '@/lib/api';
import { Badge, Loading, Page, Table } from '@/components/ui';

export default function Records() {
  const { data, error } = useApi('/candidate/records');
  return (
    <Page title="My skill records">
      <Loading data={data} error={error}>{() => (
        <>
          <Table head={['Skill', 'Score', 'Level', 'Status', 'Verified', 'Expires']} rows={data.records.map((r: any) => [
            r.skill?.name, r.score, r.level,
            <Badge key="b" value={r.current ? 'verified' : r.revokedAt ? 'revoked' : 'expired'} />,
            day(r.verifiedAt), day(r.expiresAt),
          ])} />
          <h3>Verification history</h3>
          <Table head={['Date', 'Skill', 'Action', 'Score', 'Method', 'Reason']} rows={data.history.map((h: any) => [
            day(h.createdAt), h.skill?.name, label(h.action), h.score, h.method, h.reason ?? '—',
          ])} />
        </>
      )}</Loading>
    </Page>
  );
}
