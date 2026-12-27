'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, day, formData, label, useAction, useApi } from '@/lib/api';
import { Badge, Field, Loading, Notice, Page, Table } from '@/components/ui';

export default function Jobs() {
  const { data, error, reload } = useApi('/recruiter/jobs');
  const catalogue = useApi('/catalogue');
  const action = useAction();
  const [creating, setCreating] = useState(false);
  const [requirements, setRequirements] = useState<{ skill: string; minScore: number; name: string }[]>([]);
  const change = (fn: () => Promise<any>) => action.run(async () => { const r = await fn(); await reload(); return r; });
  return (
    <Page title="Jobs" actions={<button onClick={() => setCreating(!creating)}>{creating ? 'Cancel' : 'Create job'}</button>}>
      <Notice {...action} />
      <Loading data={data && catalogue.data} error={error || catalogue.error}>{() => (
        <div className="stack">
          {creating && (
            <form className="card" onSubmit={(e) => {
              e.preventDefault();
              const f = formData(e.currentTarget);
              change(async () => {
                await api('/recruiter/jobs', 'POST', {
                  title: f.title, description: f.description, location: f.location, minExperience: f.minExperience,
                  requirements: requirements.map(({ skill, minScore }) => ({ skill, minScore })),
                });
                setCreating(false);
                setRequirements([]);
                return { message: 'Job posted' };
              });
            }}>
              <Field name="title" title="Job title" required minLength={3} />
              <Field name="description" title="Description" area />
              <div className="form-grid">
                <Field name="location" title="Location" />
                <Field name="minExperience" title="Minimum experience (years)" type="number" min={0} defaultValue={0} />
              </div>
              <span><b>Required skills</b></span>
              <div className="row">
                <select id="req-skill" aria-label="Required skill">{catalogue.data.skills.map((s: any) => <option key={s._id} value={s._id}>{s.name}</option>)}</select>
                <input id="req-score" aria-label="Minimum score" type="number" min={0} max={100} defaultValue={60} />
                <button type="button" className="ghost" onClick={() => {
                  const skill = (document.getElementById('req-skill') as HTMLSelectElement).value;
                  const minScore = Number((document.getElementById('req-score') as HTMLInputElement).value);
                  const name = catalogue.data.skills.find((s: any) => s._id === skill).name;
                  setRequirements([...requirements.filter((r) => r.skill !== skill), { skill, minScore, name }]);
                }}>Add requirement</button>
              </div>
              <p className="row">{requirements.map((r) => (
                <button type="button" className="ghost" key={r.skill} onClick={() => setRequirements(requirements.filter((x) => x.skill !== r.skill))}>{r.name} ≥ {r.minScore} ✕</button>
              ))}</p>
              <button disabled={action.busy}>Post job</button>
            </form>
          )}
          {data.jobs.length === 0 && !creating && <p className="empty">No jobs posted yet.</p>}
          {data.jobs.map((j: any) => (
            <div className="card" key={j._id}>
              <h2>{j.title} <Badge value={j.status} /></h2>
              <p className="muted">{[j.location, `${j.minExperience}+ yr`].filter(Boolean).join(' · ')}</p>
              <p className="row">{j.requirements.map((r: any, i: number) => <Badge key={i} text={`${r.skill?.name} ≥ ${r.minScore}`} />)}</p>
              <p className="row">
                <Link className="button" href={`/recruiter/candidates?job=${j._id}`}>Find matches</Link>
                <button className="ghost" onClick={() => change(() => api(`/recruiter/jobs/${j._id}`, 'PUT', { status: j.status === 'open' ? 'closed' : 'open' }))}>{j.status === 'open' ? 'Close job' : 'Reopen'}</button>
              </p>
              <Table head={['Applicant', 'Applied', 'Status']} empty="No applications yet." rows={j.applications.map((a: any) => [
                <Link key="c" href={`/recruiter/candidates?view=${a.candidate?._id}`}>{a.candidate?.name}</Link>,
                day(a.createdAt),
                <select key="s" aria-label="Application status" value={a.status} onChange={(e) => change(() => api(`/recruiter/applications/${a._id}`, 'PUT', { status: e.target.value }))}>
                  {['applied', 'reviewing', 'interview', 'offered', 'rejected'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                </select>,
              ])} />
            </div>
          ))}
        </div>
      )}</Loading>
    </Page>
  );
}
