'use client';
import { day, label, useApi } from '@/lib/api';
import { Loading, Page, Table } from '@/components/ui';

export default function History() {
  const { data, error } = useApi('/evaluator/history');
  return (
    <Page title="Evaluation history">
      <Loading data={data} error={error}>{() => (
        <Table head={['Date', 'Submission', 'Decision', 'Score', 'Feedback']} rows={data.evaluations.map((e: any) => [
          day(e.createdAt),
          e.project?.title ?? e.attempt?.assessment?.title ?? 'Removed',
          e.decision ? label(e.decision) : 'Graded',
          e.score, e.feedback,
        ])} />
      )}</Loading>
    </Page>
  );
}
