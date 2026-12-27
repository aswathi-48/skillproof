'use client';
import { api, formData, useAction, useApi } from '@/lib/api';
import { Badge, Loading, Notice, Page, Table } from '@/components/ui';

export default function Skills() {
  const mine = useApi('/candidate/skills');
  const all = useApi('/catalogue');
  const action = useAction();
  const change = (fn: () => Promise<any>) => action.run(async () => { const r = await fn(); await mine.reload(); return r; });
  return (
    <Page title="My skills" intro="Selected skills stay unverified until you pass an assessment or have a project verified.">
      <Notice {...action} />
      <Loading data={mine.data && all.data} error={mine.error || all.error}>{() => (
        <div className="stack">
          <form className="card row" onSubmit={(e) => { e.preventDefault(); const b = formData(e.currentTarget); change(() => api('/candidate/skills', 'POST', b)); }}>
            <select name="skill" aria-label="Skill" required>
              {all.data.categories.map((c: any) => (
                <optgroup key={c._id} label={c.name}>
                  {all.data.skills.filter((s: any) => s.category === c._id).map((s: any) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </optgroup>
              ))}
            </select>
            <button>Add skill</button>
          </form>
          <Table head={['Skill', 'Category', 'Status', 'Score', '']} empty="Add your first skill above." rows={mine.data.skills.map((s: any) => [
            s.skill.name, s.skill.category?.name,
            <Badge key="b" value={s.verified ? 'verified' : 'pending'} text={s.verified ? 'Verified' : 'Unverified'} />,
            s.verified ? `${s.score} · ${s.level}` : '—',
            <button key="r" className="ghost" onClick={() => change(() => api(`/candidate/skills/${s.skill._id}`, 'DELETE'))}>Remove</button>,
          ])} />
          <form className="card row" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; change(() => api('/candidate/skill-requests', 'POST', formData(f))).then((ok) => ok && f.reset()); }}>
            <input name="name" placeholder="Skill missing from the list?" aria-label="Skill to request" required minLength={2} />
            <button className="ghost">Request it</button>
          </form>
        </div>
      )}</Loading>
    </Page>
  );
}
