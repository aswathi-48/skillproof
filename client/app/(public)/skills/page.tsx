'use client';
import { useApi } from '@/lib/api';
import { Loading, Page } from '@/components/ui';

export default function Skills() {
  const { data, error } = useApi('/catalogue');
  return (
    <Page title="Skills catalogue">
      <Loading data={data} error={error}>{() => (
        <div className="grid">
          {data.categories.map((c: any) => (
            <div className="card" key={c._id}>
              <h2>{c.name}</h2>
              <ul>{data.skills.filter((s: any) => s.category === c._id).map((s: any) => <li key={s._id}>{s.name}</li>)}</ul>
            </div>
          ))}
        </div>
      )}</Loading>
    </Page>
  );
}
