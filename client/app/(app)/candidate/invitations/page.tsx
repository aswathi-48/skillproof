'use client';
import { api, day, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Table } from '@/components/ui';

export default function Invitations() {
  const { data, error, reload } = useApi('/candidate/invitations');
  const action = useAction();
  const reply = (kind: string, id: string, accept: boolean) =>
    action.run(async () => { const r = await api(`/candidate/invitations/${kind}/${id}`, 'POST', { accept }); await reload(); return r; });
  const buttons = (kind: string, id: string) => (
    <span className="row">
      <button onClick={() => reply(kind, id, true)}>Accept</button>
      <button className="ghost" onClick={() => reply(kind, id, false)}>Decline</button>
    </span>
  );
  return (
    <Page title="Invitations">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <>
          <h3>Interview invitations</h3>
          <p className="muted">Accepting shares your email and phone number with that recruiter.</p>
          <Table head={['Company', 'Job', 'Message', 'Proposed date', 'Reply']} rows={data.interviews.map((i: any) => [
            i.company, i.job?.title ?? '—', i.message, day(i.proposedAt),
            i.status === 'sent' ? buttons('interview', i._id) : <Badge key="s" value={i.status} />,
          ])} />
          <h3>Institute batches</h3>
          <p className="muted">Accepting lets the institute see your assessment results, skill scores and project count.</p>
          <Table head={['Institute', 'Batch', 'Reply']} rows={data.batches.map((b: any) => [
            b.institute, b.batch?.name,
            b.status === 'invited' ? buttons('batch', b._id) : (
              <span key="s" className="row"><Badge value={b.status} />{b.status === 'accepted' && <button className="ghost" onClick={() => reply('batch', b._id, false)}>Leave</button>}</span>
            ),
          ])} />
        </>
      )}</Loading>
    </Page>
  );
}
