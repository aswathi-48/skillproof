'use client';
import Link from 'next/link';
import { day, useApi } from '@/lib/api';
import { Badge, Loading, Page, Table } from '@/components/ui';

export default function Queue() {
  const { data, error } = useApi('/evaluator/queue');
  return (
    <Page title="Review queue">
      <Loading data={data} error={error}>{() => (
        <>
          <h3>Assessment answers</h3>
          <Table head={['Candidate', 'Assessment', 'Submitted', '']} empty="No answers waiting." rows={data.attempts.map((a: any) => [
            a.candidate?.name, a.assessment?.title, day(a.submittedAt),
            <Link key="l" className="button" href={`/evaluator/attempts/${a._id}`}>Grade</Link>,
          ])} />
          <h3>Projects</h3>
          <Table head={['Candidate', 'Project', 'Status', '']} empty="No projects waiting." rows={data.projects.map((p: any) => [
            p.candidate?.name, p.title, <Badge key="s" value={p.status} />,
            <Link key="l" className="button" href={`/evaluator/projects/${p._id}`}>Review</Link>,
          ])} />
        </>
      )}</Loading>
    </Page>
  );
}
