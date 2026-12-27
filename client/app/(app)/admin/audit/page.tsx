'use client';
import { useApi } from '@/lib/api';
import { Loading, Page, Table } from '@/components/ui';

export default function Audit() {
  const { data, error } = useApi('/admin/audit-logs');
  return (
    <Page title="Audit log">
      <Loading data={data} error={error}>{() => (
        <Table head={['Time', 'Actor', 'Action', 'Target', 'Detail']} rows={data.logs.map((l: any) => [
          new Date(l.createdAt).toLocaleString('en-IN'), l.actor?.name ?? 'Deleted account', l.action, l.target,
          l.detail ? <code key="d">{JSON.stringify(l.detail)}</code> : '—',
        ])} />
      )}</Loading>
    </Page>
  );
}
