'use client';
import { api, formData, useAction, useApi } from '@/lib/api';
import { Loading, Notice, Page, Table } from '@/components/ui';

export default function Skills() {
  const catalogue = useApi('/catalogue');
  const requests = useApi('/admin/skill-requests');
  const action = useAction();
  const change = (fn: () => Promise<any>) => action.run(async () => { await fn(); await catalogue.reload(); await requests.reload(); return { message: 'Saved' }; });
  const add = (e: React.FormEvent<HTMLFormElement>, path: string) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = formData(form);
    change(() => api(path, 'POST', body).then(() => form.reset()));
  };
  return (
    <Page title="Skill categories and skills">
      <Notice {...action} />
      <Loading data={catalogue.data && requests.data} error={catalogue.error || requests.error}>{() => (
        <div className="stack">
          <form className="card row" onSubmit={(e) => add(e, '/admin/categories')}>
            <input name="name" aria-label="Category name" placeholder="New category" required minLength={2} />
            <button>Add category</button>
          </form>
          <form className="card row" onSubmit={(e) => add(e, '/admin/skills')}>
            <input name="name" aria-label="Skill name" placeholder="New skill" required />
            <select name="category" aria-label="Category">{catalogue.data.categories.map((c: any) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
            <button>Add skill</button>
          </form>
          <Table head={['Skill', 'Category', '']} rows={catalogue.data.skills.map((s: any) => [
            s.name, catalogue.data.categories.find((c: any) => c._id === s.category)?.name,
            <button key="x" className="ghost" onClick={() => window.confirm(`Retire ${s.name}?`) && change(() => api(`/admin/skills/${s._id}`, 'PUT', { active: false }))}>Retire</button>,
          ])} />
          <h3>Requested by candidates</h3>
          <Table head={['Skill', 'Requested by', '']} empty="No open requests." rows={requests.data.requests.map((r: any) => [
            r.name, r.candidate?.name,
            <span key="a" className="row">
              <button onClick={() => change(() => api(`/admin/skill-requests/${r._id}`, 'PUT', { status: 'added' }))}>Mark added</button>
              <button className="ghost" onClick={() => change(() => api(`/admin/skill-requests/${r._id}`, 'PUT', { status: 'declined' }))}>Decline</button>
            </span>,
          ])} />
        </div>
      )}</Loading>
    </Page>
  );
}
