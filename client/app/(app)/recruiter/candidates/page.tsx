'use client';
import { useEffect, useState } from 'react';
import { api, formData, useAction, useApi } from '@/lib/api';
import { Loading, Notice, Page, Passport, Table } from '@/components/ui';

function Candidate({ id, job, back }: { id: string; job: string; back: () => void }) {
  const { data, error } = useApi(`/recruiter/candidates/${id}`);
  const jobs = useApi('/recruiter/jobs');
  const action = useAction();
  return (
    <Page title="Candidate profile" actions={<button className="ghost" onClick={back}>Back to results</button>}>
      <Loading data={data} error={error}>{() => (
        <div className="stack">
          <Notice {...action} />
          {data.contact
            ? <p className="notice good">Contact: {data.contact.email}{data.contact.phone ? ` · ${data.contact.phone}` : ''}</p>
            : <p className="muted">Contact details appear after the candidate accepts an interview invitation.</p>}
          <Passport p={data} />
          <button onClick={() => action.run(() => api('/recruiter/shortlists', 'POST', { candidate: id, ...(job ? { job } : {}) }))}>Add to shortlist</button>
          <form className="card" onSubmit={(e) => {
            e.preventDefault();
            const f = formData(e.currentTarget);
            action.run(() => api('/recruiter/invitations', 'POST', { candidate: id, message: f.message, proposedAt: f.proposedAt, ...(f.job ? { job: f.job } : {}) }));
          }}>
            <h3 style={{ marginTop: 0 }}>Invite to interview</h3>
            <div className="form-grid">
              <label className="field"><span>Job</span>
                <select name="job" key={jobs.data ? 'ready' : 'loading'} defaultValue={job}>
                  <option value="">Not linked to a job</option>
                  {jobs.data?.jobs.map((j: any) => <option key={j._id} value={j._id}>{j.title}</option>)}
                </select>
              </label>
              <label className="field"><span>Proposed date</span><input name="proposedAt" type="date" /></label>
            </div>
            <label className="field"><span>Message</span><textarea name="message" rows={3} required minLength={10} /></label>
            <button disabled={action.busy}>Send invitation</button>
          </form>
        </div>
      )}</Loading>
    </Page>
  );
}

export default function Search() {
  const catalogue = useApi('/catalogue');
  const [query, setQuery] = useState<Record<string, string> | null>(null);
  const [view, setView] = useState('');
  const [compare, setCompare] = useState<any[]>([]);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setView(q.get('view') ?? '');
    setQuery(q.get('job') ? { job: q.get('job')! } : {});
  }, []);
  const search = useApi(query ? `/recruiter/candidates?${new URLSearchParams(query)}` : null);

  if (view) return <Candidate id={view} job={query?.job ?? ''} back={() => setView('')} />;

  const names = [...new Set(compare.flatMap((c) => c.skills.map((s: any) => s.name)))] as string[];
  const toggle = (c: any) => setCompare((list) =>
    list.some((x) => x.id === c.id) ? list.filter((x) => x.id !== c.id) : list.length < 4 ? [...list, c] : list);

  return (
    <Page title="Candidate search" intro="Only candidates who made their passport public, or applied to your jobs, appear here.">
      <Loading data={catalogue.data} error={catalogue.error}>{() => (
        <form className="card" onSubmit={(e) => {
          e.preventDefault();
          const f = formData(e.currentTarget);
          setQuery(Object.fromEntries(Object.entries({ ...f, job: query?.job ?? '' }).filter(([, v]) => v)));
        }}>
          <div className="form-grid">
            <label className="field"><span>Category</span><select name="category"><option value="">Any</option>{catalogue.data.categories.map((c: any) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
            <label className="field"><span>Skill</span><select name="skill"><option value="">Any</option>{catalogue.data.skills.map((s: any) => <option key={s._id} value={s._id}>{s.name}</option>)}</select></label>
            <label className="field"><span>Minimum score</span><input name="minScore" type="number" min={0} max={100} /></label>
            <label className="field"><span>Level</span><select name="level"><option value="">Any</option>{['Beginner', 'Developing', 'Intermediate', 'Advanced', 'Expert'].map((l) => <option key={l}>{l}</option>)}</select></label>
            <label className="field"><span>Education</span><input name="education" /></label>
            <label className="field"><span>Minimum experience (years)</span><input name="minExperience" type="number" min={0} /></label>
            <label className="field"><span>Location</span><input name="location" /></label>
            <label className="field"><span>Availability</span><select name="availability"><option value="">Any</option><option value="immediate">Immediately</option><option value="notice">After notice</option><option value="not_looking">Not looking</option></select></label>
          </div>
          <label><input type="checkbox" name="verifiedProject" value="true" />Has a verified project</label>
          <p className="row">
            <button>Search</button>
            {query?.job && <button type="button" className="ghost" onClick={() => setQuery({})}>Stop matching the selected job</button>}
          </p>
        </form>
      )}</Loading>

      {compare.length > 1 && (
        <>
          <h3>Comparison</h3>
          <Table head={['Skill', ...compare.map((c) => c.name)]} rows={[
            ...names.map((n) => [n, ...compare.map((c) => c.skills.find((s: any) => s.name === n)?.score ?? '—')]),
            ['Experience (years)', ...compare.map((c) => c.experienceYears)],
            ['Verified projects', ...compare.map((c) => c.projects.length)],
          ]} />
        </>
      )}

      <h3>Results {search.data ? `(${search.data.total})` : ''}</h3>
      <Loading data={search.data} error={search.error}>{() => (
        <>
          <Table head={['Compare', 'Candidate', 'Verified skills', 'Experience', '']} empty="No candidates match these filters." rows={search.data.candidates.map((c: any) => [
            <input key="x" type="checkbox" aria-label={`Compare ${c.name}`} checked={compare.some((x) => x.id === c.id)} onChange={() => toggle(c)} />,
            <span key="n"><b>{c.name}</b><br /><span className="muted">{c.location}</span></span>,
            c.skills.map((s: any) => `${s.name}${s.score === undefined ? '' : ` ${s.score}`}`).join(', ') || '—',
            `${c.experienceYears} yr`,
            <button key="v" className="ghost" onClick={() => setView(c.id)}>View</button>,
          ])} />
          {search.data.pages > 1 && (
            <p className="row">
              <button className="ghost" disabled={search.data.page <= 1} onClick={() => setQuery({ ...query, page: String(search.data.page - 1) })}>Previous</button>
              Page {search.data.page} of {search.data.pages}
              <button className="ghost" disabled={search.data.page >= search.data.pages} onClick={() => setQuery({ ...query, page: String(search.data.page + 1) })}>Next</button>
            </p>
          )}
        </>
      )}</Loading>
    </Page>
  );
}
