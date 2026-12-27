'use client';
import { useApi } from '@/lib/api';
import { Loading, Page } from '@/components/ui';
import { StudentReport } from '@/components/students';

export default function Reports() {
  const { data, error } = useApi('/institute/analytics');
  return (
    <Page title="Student performance and placement readiness" intro="A student is placement ready when every assigned assessment meets its target score." actions={<button className="no-print" onClick={() => window.print()}>Download report (PDF)</button>}>
      <Loading data={data} error={error}>{() => <StudentReport students={data.students} />}</Loading>
    </Page>
  );
}
