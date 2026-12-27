'use client';
import { api, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Table } from '@/components/ui';

export default function Submissions() {
  const { data, error, reload } = useApi('/admin/projects');
  const action = useAction();
  const assign = (type: string, id: string, evaluator: string) =>
    action.run(async () => { const r = await api('/admin/assign', 'PUT', { type, id, evaluator }); await reload(); return r; });
  const picker = (type: string, item: any) => (
    <select key="e" aria-label="Evaluator" value={item.evaluator?._id ?? ''} onChange={(e) => assign(type, item._id, e.target.value)}
      disabled={type === 'project' && ['verified', 'rejected'].includes(item.status)}>
      <option value="" disabled>Unassigned</option>
      {data.evaluators.map((v: any) => <option key={v._id} value={v._id}>{v.name}</option>)}
    </select>
  );
  return (
    <Page title="Submissions and evaluator assignment">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <>
          <h3>Projects</h3>
          <Table head={['Project', 'Candidate', 'Status', 'Evaluator']} rows={data.projects.map((p: any) => [p.title, p.candidate?.name, <Badge key="s" value={p.status} />, picker('project', p)])} />
          <h3>Assessment answers awaiting review</h3>
          <Table head={['Assessment', 'Candidate', 'Evaluator']} rows={data.attempts.map((a: any) => [a.assessment?.title, a.candidate?.name, picker('attempt', a)])} />
        </>
      )}</Loading>
    </Page>
  );
}
