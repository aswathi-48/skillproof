'use client';
import Link from 'next/link';
import { label, useApi } from '@/lib/api';
import { Loading, Page, Stats } from '@/components/ui';

export default function Overview() {
  const { data, error } = useApi('/admin/dashboard');
  return (
    <Page title="Platform overview">
      <Loading data={data} error={error}>{() => (
        <>
          <Stats items={Object.entries(data.stats).map(([k, v]): [string, React.ReactNode] => [
            label(k.replace(/([A-Z])/g, ' $1').toLowerCase()), k === 'completionRate' ? `${v}%` : String(v),
          ])} />
          {data.stats.pendingApprovals > 0 && <Link className="button" href="/admin/users">Review pending accounts</Link>}
        </>
      )}</Loading>
    </Page>
  );
}
