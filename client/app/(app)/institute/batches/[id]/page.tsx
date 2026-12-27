'use client';
import { use } from 'react';
import { api, day, formData, useAction, useApi } from '@/lib/api';
import { Badge, Field, Loading, Notice, Page, Table } from '@/components/ui';
import { StudentReport } from '@/components/students';

export default function Batch({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error, reload } = useApi(`/institute/analytics?batch=${id}`);
  const assessments = useApi('/assessments');
  const action = useAction();
  const submit = (e: React.FormEvent<HTMLFormElement>, path: string, body: (f: Record<string, string>) => unknown) => {
    e.preventDefault();
    const form = e.currentTarget;
    const payload = body(formData(form));
    action.run(async () => { const r = await api(path, 'POST', payload); form.reset(); await reload(); return r; });
  };
  const remove = (path: string) => action.run(async () => { await api(path, 'DELETE'); await reload(); });
  return (
    <Page title="Manage batch">
      <Notice {...action} />
      <Loading data={data && assessments.data} error={error || assessments.error}>{() => (
        <div className="stack">
          <div className="grid">
            <form className="card" onSubmit={(e) => submit(e, '/institute/students', (f) => ({
              batch: id,
              students: f.emails.split(/[\s,;]+/).filter(Boolean).map((email) => ({ email })),
            }))}>
              <h4>Invite students</h4>
              <Field name="emails" title="Email addresses (comma or line separated)" area required />
              <button disabled={action.busy}>Send invitations</button>
            </form>
            <form className="card" onSubmit={(e) => submit(e, '/institute/assignments', (f) => ({
              batch: id, assessment: f.assessment, targetScore: f.targetScore, dueDate: f.dueDate,
            }))}>
              <h4>Assign an assessment</h4>
              <Field name="assessment" title="Assessment" required options={assessments.data.assessments.map((a: any) => [a._id, a.title])} />
              <Field name="targetScore" title="Target score (%)" type="number" min={0} max={100} defaultValue={60} />
              <Field name="dueDate" title="Due date" type="date" />
              <button disabled={action.busy}>Assign</button>
            </form>
            <form className="card" onSubmit={(e) => submit(e, '/institute/assignments', (f) => ({
              batch: id, projectTitle: f.projectTitle, projectBrief: f.projectBrief, dueDate: f.dueDate,
            }))}>
              <h4>Assign a project</h4>
              <Field name="projectTitle" title="Project title" required />
              <Field name="projectBrief" title="Brief" area />
              <Field name="dueDate" title="Due date" type="date" />
              <button disabled={action.busy}>Assign</button>
            </form>
          </div>
          <h3>Assignments</h3>
          <Table head={['Task', 'Target', 'Due', '']} rows={data.assignments.map((a: any) => [
            a.assessment?.title ?? `Project: ${a.projectTitle}`, `${a.targetScore}%`, day(a.dueDate),
            <button key="r" className="ghost" onClick={() => remove(`/institute/assignments/${a._id}`)}>Remove</button>,
          ])} />
          <h3>Students</h3>
          <StudentReport students={data.students} />
          {data.students.length + data.invited.length > 0 && (
            <Table head={['Email', 'Status', '']} rows={[...data.students.map((s: any) => ({ ...s, status: 'accepted', _id: s.id })), ...data.invited].map((s: any) => [
              s.email, <Badge key="s" value={s.status} />,
              <button key="r" className="ghost" onClick={() => window.confirm(`Remove ${s.email} from this batch?`) && remove(`/institute/students/${s._id}`)}>Remove</button>,
            ])} />
          )}
        </div>
      )}</Loading>
    </Page>
  );
}
