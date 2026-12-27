'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, formData, label, useAction, useApi } from '@/lib/api';
import { Badge, Field, Loading, Notice, Page, Table } from './ui';

const skillOptions = (skills: any[]): [string, string][] => skills.map((s) => [s._id, s.name]);
const STATUSES = ['draft', 'published', 'active', 'closed', 'archived'];

function Settings({ a, skills }: { a?: any; skills: any[] }) {
  return (
    <>
      <Field name="title" title="Title" required minLength={3} defaultValue={a?.title} />
      <div className="form-grid">
        <Field name="skill" title="Skill" options={skillOptions(skills)} defaultValue={a?.skill} />
        <Field name="difficulty" title="Difficulty" options={[['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']]} defaultValue={a?.difficulty ?? 'medium'} />
        <Field name="durationMinutes" title="Duration (minutes)" type="number" min={1} max={480} required defaultValue={a?.durationMinutes ?? 30} />
        <Field name="passingScore" title="Passing score (%)" type="number" min={0} max={100} required defaultValue={a?.passingScore ?? 60} />
        <Field name="attemptLimit" title="Attempt limit" type="number" min={1} max={20} required defaultValue={a?.attemptLimit ?? 3} />
        <Field name="availableFrom" title="Available from" type="date" defaultValue={a?.availableFrom?.slice(0, 10)} />
        <Field name="availableTo" title="Available to" type="date" defaultValue={a?.availableTo?.slice(0, 10)} />
      </div>
      <Field name="instructions" title="Instructions" area defaultValue={a?.instructions} />
      <Field name="evaluationCriteria" title="Evaluation criteria (for evaluators)" area defaultValue={a?.evaluationCriteria} />
    </>
  );
}

export function AssessmentList({ base }: { base: string }) {
  const { data, error } = useApi('/authoring');
  const catalogue = useApi('/catalogue');
  const action = useAction();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  return (
    <Page title="Assessments" actions={<button onClick={() => setCreating(!creating)}>{creating ? 'Cancel' : 'New assessment'}</button>}>
      <Notice {...action} />
      <Loading data={data && catalogue.data} error={error || catalogue.error}>{() => (
        <div className="stack">
          {creating && (
            <form className="card" onSubmit={(e) => {
              e.preventDefault();
              const body = formData(e.currentTarget);
              action.run(async () => {
                const { assessment } = await api('/authoring', 'POST', body);
                router.push(`${base}/${assessment._id}`);
              });
            }}>
              <Settings skills={catalogue.data.skills} />
              <button disabled={action.busy}>Create draft</button>
            </form>
          )}
          <Table head={['Title', 'Skill', 'Questions', 'Status', '']} rows={data.assessments.map((a: any) => [
            a.title, a.skill?.name, a.questions, <Badge key="s" value={a.status} />,
            <Link key="l" href={`${base}/${a._id}`}>Open</Link>,
          ])} />
        </div>
      )}</Loading>
    </Page>
  );
}

function QuestionForm({ add, busy }: { add: (body: any, form: HTMLFormElement) => void; busy: boolean }) {
  const [type, setType] = useState('single');
  const mcq = type === 'single' || type === 'multiple';
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const f = formData(e.currentTarget);
      const lines = (s = '') => s.split('\n').map((x) => x.trim()).filter(Boolean);
      const options = mcq ? lines(f.options) : [];
      add({
        type, prompt: f.prompt, marks: Number(f.marks),
        ...(mcq
          ? { options: options.map((o) => o.replace(/^\*\s*/, '')), correct: options.flatMap((o, i) => (o.startsWith('*') ? [i] : [])) }
          : {
            language: f.language, starterCode: f.starterCode,
            testCases: lines(f.tests).map((line) => { const [input, expected = ''] = line.split('=>'); return { input: input.trim(), expected: expected.trim() }; }),
          }),
      }, e.currentTarget);
    }}>
      <h3 style={{ marginTop: 0 }}>Add question</h3>
      <div className="form-grid">
        <label className="field"><span>Type</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="single">MCQ, one answer</option><option value="multiple">MCQ, several answers</option>
            <option value="coding">Coding problem</option><option value="debugging">Debugging task</option><option value="practical">Practical task</option>
          </select>
        </label>
        <Field name="marks" title="Marks" type="number" min={1} max={100} required defaultValue={mcq ? 5 : 20} />
      </div>
      <Field name="prompt" title="Question or task" area required minLength={5} />
      {mcq ? (
        <Field name="options" title="Options, one per line. Start correct ones with *" area required />
      ) : (
        <>
          <Field name="language" title="Language" />
          <Field name="starterCode" title="Starter or buggy code" area />
          <Field name="tests" title="Test cases, one per line: input => expected output" area />
        </>
      )}
      <button disabled={busy}>Add question</button>
    </form>
  );
}

export function AssessmentEditor({ id, admin }: { id: string; admin?: boolean }) {
  const { data, error, reload } = useApi(`/authoring/${id}`);
  const catalogue = useApi('/catalogue');
  const action = useAction();
  const change = (fn: () => Promise<any>) => action.run(async () => { await fn(); await reload(); return { message: 'Saved' }; });
  return (
    <Loading data={data && catalogue.data} error={error || catalogue.error}>{() => {
      const { assessment: a, questions } = data;
      const draft = a.status === 'draft';
      return (
        <Page title={a.title} intro={`Status: ${label(a.status)}`}>
          <Notice {...action} />
          <div className="stack">
            <form className="card" key={a.updatedAt} onSubmit={(e) => {
              e.preventDefault();
              const body = formData(e.currentTarget);
              change(() => api(`/authoring/${id}`, 'PUT', body));
            }}>
              <Settings a={a} skills={catalogue.data.skills} />
              {admin && <Field name="status" title="Status" defaultValue={a.status} options={STATUSES.map((s) => [s, label(s)])} />}
              <button disabled={action.busy || (!admin && !draft)}>Save settings</button>
              {!admin && <p className="muted">An administrator reviews and publishes drafts.</p>}
            </form>
            {questions.map((q: any, i: number) => (
              <div className="card" key={q._id}>
                <h4>{i + 1}. {label(q.type)} · {q.marks} marks</h4>
                <p style={{ whiteSpace: 'pre-wrap' }}>{q.prompt}</p>
                <ul>{q.options.map((o: string, j: number) => <li key={j}>{q.correct.includes(j) ? <b>✓ {o}</b> : o}</li>)}</ul>
                {q.starterCode && <pre>{q.starterCode}</pre>}
                {draft && <button className="danger" onClick={() => window.confirm('Delete this question?') && change(() => api(`/authoring/${id}/questions/${q._id}`, 'DELETE'))}>Delete</button>}
              </div>
            ))}
            {draft
              ? <QuestionForm busy={action.busy} add={(body, form) => change(() => api(`/authoring/${id}/questions`, 'POST', body).then(() => form.reset()))} />
              : <p className="muted">Questions are locked once an assessment is published.</p>}
          </div>
        </Page>
      );
    }}</Loading>
  );
}
