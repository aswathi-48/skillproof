'use client';
import { api, label, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page } from '@/components/ui';

export default function Jobs() {
  const { data, error, reload } = useApi('/candidate/jobs');
  const action = useAction();
  return (
    <Page title="Job opportunities" intro="The skill gap compares your verified scores with each job's minimums.">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <div className="grid">
          {data.jobs.length === 0 && <p className="empty">No open jobs right now.</p>}
          {data.jobs.map((j: any) => (
            <div className="card" key={j._id}>
              <h4>{j.title}</h4>
              <p className="muted">{[j.company, j.location, `${j.minExperience}+ yr`].filter(Boolean).join(' · ')}</p>
              <p>{j.description}</p>
              <p className="row">{j.requirements.map((r: any, i: number) => <Badge key={i} text={`${r.skill?.name} ≥ ${r.minScore}`} />)}</p>
              {j.gaps.length ? (
                <ul>{j.gaps.map((g: any) => <li key={g.skill}>Improve <b>{g.skill}</b>: {g.score} now, {g.required} needed</li>)}</ul>
              ) : <p className="notice good">You meet the skill requirements.</p>}
              {j.application ? <Badge text={`Application: ${label(j.application)}`} /> : (
                <button className="cta" onClick={() => window.confirm('Apply? The recruiter will be able to view your skill profile.') && action.run(async () => { const r = await api(`/candidate/jobs/${j._id}/apply`, 'POST'); await reload(); return r; })}>Apply</button>
              )}
            </div>
          ))}
        </div>
      )}</Loading>
    </Page>
  );
}
