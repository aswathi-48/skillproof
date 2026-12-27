'use client';
import { useApi } from '@/lib/api';
import { Loading, Page, Stats, Table } from '@/components/ui';

export default function Overview() {
  const { data, error } = useApi('/institute/analytics');
  return (
    <Page title="Overview">
      <Loading data={data} error={error}>{() => (
        <>
          <Stats items={[
            ['Students', data.totals.students], ['Joined', data.totals.joined], ['Active', data.totals.active],
            ['Assessment completion', `${data.totals.completion}%`], ['Verified projects', data.totals.verifiedProjects],
            ['Placement ready', data.totals.placementReady],
          ]} />
          <h3>Skill-wise performance</h3>
          <Table head={['Skill', 'Students verified', 'Average score']} empty="No verified skills yet." rows={data.skills.map((s: any) => [
            s.name, s.students, <span key="a">{s.average} <meter min={0} max={100} value={s.average} /></span>,
          ])} />
        </>
      )}</Loading>
    </Page>
  );
}
