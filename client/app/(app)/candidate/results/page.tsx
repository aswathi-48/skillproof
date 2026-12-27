'use client';
import Link from 'next/link';
import { day, useApi } from '@/lib/api';
import { Badge, Loading, Page, Table } from '@/components/ui';

export default function Results() {
  const { data, error } = useApi('/candidate/results');
  return (
    <Page title="Assessment results">
      <Loading data={data} error={error}>{() => (
        <Table head={['Assessment', 'Status', 'Score', 'Date', '']} rows={data.attempts.map((a: any) => [
          a.assessment?.title, <Badge key="s" value={a.status} />,
          a.status === 'evaluated' ? `${a.percentage}% (${a.passed ? 'passed' : 'not passed'})` : '—',
          day(a.submittedAt ?? a.startedAt),
          <Link key="l" href={`/candidate/attempts/${a._id}`}>Open</Link>,
        ])} />
      )}</Loading>
    </Page>
  );
}
