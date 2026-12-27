'use client';
import { useRouter } from 'next/navigation';
import { api, day, label, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page } from '@/components/ui';

export default function Catalogue() {
  const { data, error } = useApi('/candidate/assessments');
  const action = useAction();
  const router = useRouter();
  const start = (a: any) => {
    if (!a.inProgress && !window.confirm(`Start "${a.title}"? The ${a.durationMinutes}-minute timer begins immediately.`)) return;
    action.run(async () => {
      const { attempt } = await api(`/assessments/${a._id}/start`, 'POST');
      router.push(`/candidate/attempts/${attempt}`);
    });
  };
  return (
    <Page title="Assessment catalogue">
      <Notice {...action} />
      <Loading data={data} error={error}>{() => (
        <div className="grid">
          {data.assessments.length === 0 && <p className="empty">No assessments are published yet.</p>}
          {[...data.assessments].sort((a, b) => Number(b.assigned) - Number(a.assigned) || Number(b.selected) - Number(a.selected)).map((a: any) => (
            <div className="card" key={a._id}>
              <h4>{a.title}</h4>
              <p className="row">
                <Badge text={a.skill?.name} /><Badge text={label(a.difficulty)} />
                {a.assigned && <Badge value="pending" text={a.dueDate ? `Due ${day(a.dueDate)}` : 'Assigned'} />}
              </p>
              <p className="muted">{a.durationMinutes} min · pass {a.passingScore}% · {a.used}/{a.attemptLimit} attempts used{a.best >= 0 ? ` · best ${a.best}%` : ''}</p>
              <p>{a.instructions}</p>
              <button className="cta" disabled={action.busy || (!a.inProgress && a.used >= a.attemptLimit)} onClick={() => start(a)}>
                {a.inProgress ? 'Resume' : a.used >= a.attemptLimit ? 'No attempts left' : 'Start'}
              </button>
            </div>
          ))}
        </div>
      )}</Loading>
    </Page>
  );
}
