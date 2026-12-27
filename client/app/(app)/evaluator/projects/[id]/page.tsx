'use client';
import { useRouter } from 'next/navigation';
import { use } from 'react';
import { api, day, useAction, useApi } from '@/lib/api';
import { Badge, Field, Loading, Notice, Page } from '@/components/ui';

const CRITERIA: [string, string][] = [
  ['knowledge', 'Technical knowledge (15%)'], ['implementation', 'Coding implementation (35%)'],
  ['problemSolving', 'Problem solving (20%)'], ['functionality', 'Project functionality (20%)'], ['codeQuality', 'Code quality (10%)'],
];

export default function Review({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useApi(`/projects/${id}`);
  const action = useAction();
  const router = useRouter();
  return (
    <Loading data={data} error={error}>{() => {
      const { project: p, profile, reviews } = data;
      return (
        <Page title={p.title} intro={`Candidate: ${p.candidate.name}${profile?.college ? ` · ${profile.college}` : ''} · ${profile?.experienceYears ?? 0} yr experience`}>
          <div className="stack">
            <div className="card">
              <p><Badge value={p.status} /> {p.skills.map((s: any) => s.name).join(', ')}</p>
              <p className="links">
                {p.repoUrl && <a href={p.repoUrl} target="_blank" rel="noreferrer">Repository</a>}
                {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noreferrer">Live deployment</a>}
              </p>
              <h4>Description</h4><p style={{ whiteSpace: 'pre-wrap' }}>{p.description}</p>
              <h4>Contribution</h4><p style={{ whiteSpace: 'pre-wrap' }}>{p.contribution}</p>
              {p.documentation && <><h4>Documentation</h4><p style={{ whiteSpace: 'pre-wrap' }}>{p.documentation}</p></>}
              <p className="muted">Stack: {p.techStack.join(', ') || '—'} · Completed {day(p.completedOn)}</p>
              <div className="row">{p.screenshots.map((s: string) => <a key={s} href={s} target="_blank"><img src={s} alt="Screenshot" width={200} /></a>)}</div>
            </div>
            {reviews.map((r: any) => <p key={r._id} className="notice good">Earlier review ({day(r.createdAt)}): {r.feedback}</p>)}
            {['pending_review', 'under_review'].includes(p.status) && (
              <form className="card" onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                action.run(async () => {
                  await api(`/projects/${id}/evaluate`, 'POST', {
                    decision: f.get('decision'),
                    feedback: f.get('feedback'),
                    criteria: Object.fromEntries(CRITERIA.map(([k]) => [k, Number(f.get(k))])),
                  });
                  router.push('/evaluator');
                });
              }}>
                <h2>Evaluation</h2>
                <Notice {...action} />
                <div className="form-grid">
                  {CRITERIA.map(([k, t]) => <Field key={k} name={k} title={t} type="number" min={0} max={100} required />)}
                </div>
                <Field name="decision" title="Decision" options={[['verified', 'Verify'], ['revision_required', 'Request revision'], ['rejected', 'Reject']]} />
                <Field name="feedback" title="Feedback" area required minLength={10} />
                <button disabled={action.busy}>Submit evaluation</button>
              </form>
            )}
          </div>
        </Page>
      );
    }}</Loading>
  );
}
