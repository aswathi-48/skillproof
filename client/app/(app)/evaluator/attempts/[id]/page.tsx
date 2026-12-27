'use client';
import { useRouter } from 'next/navigation';
import { use } from 'react';
import { api, label, useAction, useApi } from '@/lib/api';
import { Loading, Notice, Page } from '@/components/ui';

export default function Grade({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useApi(`/evaluator/attempts/${id}`);
  const action = useAction();
  const router = useRouter();
  return (
    <Loading data={data} error={error}>{() => {
      const { attempt, questions } = data;
      const answer = (q: string) => attempt.answers.find((a: any) => a.question === q);
      const manual = questions.filter((q: any) => !['single', 'multiple'].includes(q.type) && answer(q._id)?.code?.trim());
      return (
        <Page title={`Grade: ${attempt.assessment.title}`} intro={`Candidate: ${attempt.candidate.name}. Multiple-choice answers are already scored.`}>
          {attempt.assessment.evaluationCriteria && <p className="card">{attempt.assessment.evaluationCriteria}</p>}
          <Notice {...action} />
          <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            action.run(async () => {
              await api(`/evaluator/attempts/${id}`, 'POST', {
                grades: manual.map((q: any) => ({ question: q._id, marks: Number(f.get(`m_${q._id}`)), comment: String(f.get(`c_${q._id}`)) })),
                feedback: f.get('feedback'),
              });
              router.push('/evaluator');
            });
          }}>
            {manual.map((q: any) => (
              <div className="card" key={q._id}>
                <h4>{label(q.type)} · {q.marks} marks</h4>
                <p style={{ whiteSpace: 'pre-wrap' }}>{q.prompt}</p>
                {q.testCases.map((t: any, i: number) => <p key={i} className="muted">Input <code>{t.input}</code> → expected <code>{t.expected}</code></p>)}
                <pre>{answer(q._id).code}</pre>
                <div className="form-grid">
                  <label className="field"><span>Marks (0–{q.marks})</span><input name={`m_${q._id}`} type="number" min={0} max={q.marks} step="0.5" required /></label>
                  <label className="field"><span>Comment</span><input name={`c_${q._id}`} /></label>
                </div>
              </div>
            ))}
            <div className="card">
              <label className="field"><span>Overall feedback</span><textarea name="feedback" rows={4} required minLength={10} /></label>
              <button disabled={action.busy || attempt.status !== 'submitted'}>Submit evaluation</button>
            </div>
          </form>
        </Page>
      );
    }}</Loading>
  );
}
