'use client';
import { api, day, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Table } from '@/components/ui';

export default function Requests() {
  const { data, error, reload } = useApi('/admin/review-requests');
  const action = useAction();
  const resolve = (id: string, reopen: boolean) => {
    const resolution = window.prompt('Reply to the candidate');
    if (resolution) action.run(async () => { const r = await api(`/admin/review-requests/${id}`, 'PUT', { resolution, reopen }); await reload(); return r; });
  };
  return (
    <Page title="Evaluation review requests">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <Table head={['Date', 'Candidate', 'About', 'Message', 'Status', '']} rows={data.requests.map((r: any) => [
          day(r.createdAt), r.candidate?.name, r.project?.title ?? r.attempt?.assessment?.title, r.message,
          <Badge key="s" value={r.status === 'open' ? 'pending' : 'verified'} text={r.status === 'open' ? 'Open' : `Resolved: ${r.resolution}`} />,
          r.status === 'open' && (
            <span key="a" className="row">
              <button onClick={() => resolve(r._id, true)}>Send back for re-evaluation</button>
              <button className="ghost" onClick={() => resolve(r._id, false)}>Close</button>
            </span>
          ),
        ])} />
      )}</Loading>
    </Page>
  );
}
