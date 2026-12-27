'use client';
import Link from 'next/link';
import { api, label, useAction, useApi } from '@/lib/api';
import { Loading, Notice, Page, Table } from '@/components/ui';

const STAGES = ['shortlisted', 'interviewing', 'offered', 'hired', 'rejected'];

export default function Shortlist() {
  const { data, error, reload } = useApi('/recruiter/shortlists');
  const action = useAction();
  const change = (fn: () => Promise<any>) => action.run(async () => { const r = await fn(); await reload(); return r; });
  return (
    <Page title="Shortlist and hiring pipeline">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <Table head={['Candidate', 'Job', 'Stage', 'Notes', '']} empty="Shortlist candidates from the search page." rows={data.shortlists.map((s: any) => [
          <Link key="c" href={`/recruiter/candidates?view=${s.candidate?._id}`}>{s.candidate?.name}</Link>,
          s.job?.title ?? '—',
          <select key="s" aria-label="Stage" value={s.stage} onChange={(e) => change(() => api(`/recruiter/shortlists/${s._id}`, 'PUT', { stage: e.target.value }))}>
            {STAGES.map((x) => <option key={x} value={x}>{label(x)}</option>)}
          </select>,
          <input key="n" aria-label="Notes" defaultValue={s.notes} onBlur={(e) => e.target.value !== (s.notes ?? '') && change(() => api(`/recruiter/shortlists/${s._id}`, 'PUT', { notes: e.target.value }))} />,
          <button key="r" className="ghost" onClick={() => change(() => api(`/recruiter/shortlists/${s._id}`, 'DELETE'))}>Remove</button>,
        ])} />
      )}</Loading>
    </Page>
  );
}
