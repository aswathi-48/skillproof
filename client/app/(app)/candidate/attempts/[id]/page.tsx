'use client';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import { api, formData, label, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Stats, Table } from '@/components/ui';

type Answer = { selected: number[]; code: string };

function Runner({ id, data, done }: { id: string; data: any; done: () => void }) {
  const { questions, attempt } = data;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => Object.fromEntries(questions.map((q: any) => {
    const saved = attempt.answers?.find((a: any) => a.question === q._id);
    return [q._id, { selected: saved?.selected ?? [], code: saved?.code || q.starterCode || '' }];
  })));
  const [left, setLeft] = useState<number>(data.remainingMs);
  const [saved, setSaved] = useState('');
  const action = useAction();
  const latest = useRef(answers);
  const dirty = useRef(false);
  const submitted = useRef(false);
  latest.current = answers;

  // Untouched starter code is not an answer.
  const payload = useCallback(() => ({
    answers: questions.map((q: any) => {
      const a = latest.current[q._id];
      return { question: q._id, selected: a.selected, code: a.code === (q.starterCode || '') ? '' : a.code };
    }),
  }), [questions]);

  const submit = () => {
    if (submitted.current) return;
    submitted.current = true;
    action.run(async () => {
      try {
        await api(`/attempts/${id}/submit`, 'POST', payload());
      } catch (e) {
        submitted.current = false;
        throw e;
      }
      done();
    });
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    const deadline = Date.now() + data.remainingMs;
    let expired = false;
    const tick = setInterval(() => {
      const ms = Math.max(0, deadline - Date.now());
      setLeft(ms);
      if (ms === 0 && !expired) {
        expired = true;
        submitRef.current();
      }
    }, 1000);
    const autosave = setInterval(() => {
      if (!dirty.current || submitted.current) return;
      dirty.current = false;
      api(`/attempts/${id}/answers`, 'PUT', payload())
        .then(() => setSaved(`Saved ${new Date().toLocaleTimeString()}`))
        .catch(() => { dirty.current = true; setSaved('Not saved — check your connection'); });
    }, 5000);
    return () => { clearInterval(tick); clearInterval(autosave); };
  }, [id, data.remainingMs, payload]);

  const set = (q: string, change: Partial<Answer>) => {
    dirty.current = true;
    setAnswers((all) => ({ ...all, [q]: { ...all[q], ...change } }));
  };

  return (
    <div className="stack">
      <div className="timer">Time left {Math.floor(left / 60000)}:{String(Math.floor(left / 1000) % 60).padStart(2, '0')} <span style={{ fontWeight: 400, marginLeft: '1rem' }}>{saved}</span></div>
      <Notice {...action} />
      {questions.map((q: any, n: number) => (
        <fieldset className="card" key={q._id}>
          <legend><b>Question {n + 1}</b> · {label(q.type)} · {q.marks} marks</legend>
          <p style={{ whiteSpace: 'pre-wrap' }}>{q.prompt}</p>
          {q.type === 'single' || q.type === 'multiple' ? q.options.map((option: string, i: number) => (
            <label className="check" key={i}>
              <input
                type={q.type === 'single' ? 'radio' : 'checkbox'}
                name={q._id}
                checked={answers[q._id].selected.includes(i)}
                onChange={(e) => {
                  const now = answers[q._id].selected;
                  set(q._id, { selected: q.type === 'single' ? [i] : e.target.checked ? [...now, i] : now.filter((x) => x !== i) });
                }}
              />
              {option}
            </label>
          )) : (
            <>
              {q.testCases.length > 0 && <Table head={['Input', 'Expected output']} rows={q.testCases.map((t: any) => [<code key="i">{t.input}</code>, <code key="e">{t.expected}</code>])} />}
              <p className="muted">{q.language ? `Language: ${q.language}. ` : ''}An evaluator reviews this answer.</p>
              <textarea className="code" aria-label={`Answer ${n + 1}`} spellCheck={false} value={answers[q._id].code} onChange={(e) => set(q._id, { code: e.target.value })} />
            </>
          )}
        </fieldset>
      ))}
      <button className="cta" disabled={action.busy} onClick={() => window.confirm('Submit your answers? You cannot change them afterwards.') && submit()}>Submit assessment</button>
    </div>
  );
}

export default function AttemptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, reload } = useApi(`/attempts/${id}/result`);
  const review = useAction();
  return (
    <Loading data={data} error={error}>{() => {
      const a = data.attempt;
      return (
        <Page title={a.assessment.title}>
          {a.status === 'in_progress' && <Runner id={id} data={data} done={reload} />}
          {a.status === 'submitted' && <p className="notice good">Submitted. An evaluator will review your coding answers and you will be notified.</p>}
          {a.status === 'expired' && <p className="notice bad">Time ran out before any answer was saved.</p>}
          {a.status === 'evaluated' && (
            <div className="stack">
              <Stats items={[['Score', `${a.score}/${a.totalMarks}`], ['Percentage', `${a.percentage}%`], ['Result', <Badge key="r" value={a.passed ? 'verified' : 'rejected'} text={a.passed ? 'Passed' : 'Not passed'} />], ['Pass mark', `${a.assessment.passingScore}%`]]} />
              {a.feedback && <div className="card"><h4>Evaluator feedback</h4><p>{a.feedback}</p></div>}
              {!a.passed && <p className="card">Practise the questions where you lost marks, then try again from the assessment catalogue.</p>}
              <Table head={['Question', 'Marks', 'Comment']} rows={data.review.map((r: any) => [
                r.prompt, `${r.got}/${r.marks}`, r.comment || (r.correct === undefined ? '—' : r.correct ? 'Correct' : 'Incorrect'),
              ])} />
              <form className="card" onSubmit={(e) => { e.preventDefault(); const f = formData(e.currentTarget); review.run(() => api('/candidate/review-requests', 'POST', { attempt: id, message: f.message })); }}>
                <h4>Think this was marked wrongly?</h4>
                <Notice {...review} />
                <textarea name="message" aria-label="Review request" required minLength={10} placeholder="Explain what should be checked again" />
                <p><button className="ghost" disabled={review.busy}>Request a review</button></p>
              </form>
            </div>
          )}
        </Page>
      );
    }}</Loading>
  );
}
