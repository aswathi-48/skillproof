'use client';
import { useState } from 'react';
import { api, day, formData, useAction, useApi } from '@/lib/api';
import { Badge, Field, Loading, Notice, Page } from '@/components/ui';

export default function Projects() {
  const { data, error, reload } = useApi('/projects/my-projects');
  const catalogue = useApi('/catalogue');
  const action = useAction();
  const [editing, setEditing] = useState<any>(null);
  const [shots, setShots] = useState<string[]>([]);
  const open = (p: any) => { setEditing(p); setShots(p.screenshots ?? []); };

  const save = (form: HTMLFormElement, submit: boolean) => {
    const f = formData(form);
    const body = {
      title: f.title, description: f.description, repoUrl: f.repoUrl, liveUrl: f.liveUrl,
      documentation: f.documentation, contribution: f.contribution, completedOn: f.completedOn,
      techStack: f.techStack.split(',').map((s) => s.trim()).filter(Boolean),
      skills: new FormData(form).getAll('skills'),
      screenshots: shots, submit,
    };
    action.run(async () => {
      await api(editing._id ? `/projects/${editing._id}` : '/projects', editing._id ? 'PUT' : 'POST', body);
      setEditing(null);
      await reload();
      return { message: submit ? 'Submitted for review' : 'Draft saved' };
    });
  };

  return (
    <Page title="Project submissions" actions={!editing && <button onClick={() => open({ skills: [] })}>New project</button>}>
      <Notice {...action} />
      <Loading data={data && catalogue.data} error={error || catalogue.error}>{() => editing ? (
        <form className="card" onSubmit={(e) => { e.preventDefault(); save(e.currentTarget, true); }}>
          <Field name="title" title="Project title" required minLength={3} defaultValue={editing.title} />
          <Field name="description" title="Description (at least 30 characters)" area defaultValue={editing.description} />
          <fieldset className="field"><legend>Skills this project demonstrates</legend>
            <div className="row">
              {catalogue.data.skills.map((s: any) => (
                <label key={s._id}><input type="checkbox" name="skills" value={s._id} defaultChecked={editing.skills.some((x: any) => x._id === s._id)} />{s.name}</label>
              ))}
            </div>
          </fieldset>
          <div className="form-grid">
            <Field name="techStack" title="Technology stack (comma separated)" defaultValue={editing.techStack?.join(', ')} />
            <Field name="repoUrl" title="GitHub repository URL" type="url" defaultValue={editing.repoUrl} />
            <Field name="liveUrl" title="Live deployment URL" type="url" defaultValue={editing.liveUrl} />
            <Field name="completedOn" title="Completion date" type="date" defaultValue={editing.completedOn?.slice(0, 10)} />
          </div>
          <Field name="contribution" title="Your contribution" area defaultValue={editing.contribution} />
          <Field name="documentation" title="Documentation / notes" area defaultValue={editing.documentation} />
          <label className="field"><span>Screenshots (up to 6)</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={shots.length >= 6} onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const body = new FormData();
              body.append('file', file);
              action.run(async () => { const r = await api('/candidate/uploads/screenshot', 'POST', body); setShots((s) => [...s, r.url]); });
              e.target.value = '';
            }} />
          </label>
          <div className="row">
            {shots.map((s) => (
              <span key={s}><img src={s} alt="Screenshot" width={120} /><button type="button" className="ghost" onClick={() => setShots(shots.filter((x) => x !== s))}>Remove</button></span>
            ))}
          </div>
          <p className="row">
            <button className="cta" disabled={action.busy}>Submit for review</button>
            <button type="button" className="ghost" disabled={action.busy} onClick={(e) => e.currentTarget.form!.reportValidity() && save(e.currentTarget.form!, false)}>Save draft</button>
            <button type="button" className="ghost" onClick={() => setEditing(null)}>Cancel</button>
          </p>
        </form>
      ) : (
        <div className="stack">
          {data.projects.length === 0 && <p className="empty">No projects yet. Submit one to demonstrate your implementation skills.</p>}
          {data.projects.map((p: any) => (
            <div className="card" key={p._id}>
              <h2>{p.title} <Badge value={p.status} /></h2>
              <p className="muted">{p.skills.map((s: any) => s.name).join(', ')}{p.verifiedAt ? ` · verified ${day(p.verifiedAt)}` : ''}</p>
              <p>{p.description}</p>
              {p.reviews.map((r: any) => <p key={r._id} className="notice good"><b>{day(r.createdAt)} · {r.score}/100:</b> {r.feedback}</p>)}
              {['draft', 'revision_required'].includes(p.status) && <button onClick={() => open(p)}>Edit</button>}
              {['verified', 'rejected'].includes(p.status) && (
                <button className="ghost" onClick={() => {
                  const message = window.prompt('What should be reviewed again? (at least 10 characters)');
                  if (message) action.run(() => api('/candidate/review-requests', 'POST', { project: p._id, message }));
                }}>Request a review</button>
              )}
            </div>
          ))}
        </div>
      )}</Loading>
    </Page>
  );
}
