'use client';
import Link from 'next/link';
import { api, day, formData, useAction, useApi } from '@/lib/api';
import { Loading, Notice, Page, Table } from '@/components/ui';

export default function Batches() {
  const { data, error, reload } = useApi('/institute/batches');
  const action = useAction();
  return (
    <Page title="Batches">
      <Notice {...action} />
      <form className="card row" onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const body = formData(form);
        action.run(async () => { await api('/institute/batches', 'POST', body); form.reset(); await reload(); });
      }}>
        <input name="name" aria-label="Batch name" placeholder="Batch name, e.g. MERN Stack – December 2026" required minLength={3} />
        <button disabled={action.busy}>Create batch</button>
      </form>
      <h3>Your batches</h3>
      <Loading data={data} error={error}>{() => (
        <Table head={['Batch', 'Students', 'Created', '']} rows={data.batches.map((b: any) => [
          b.name, b.students, day(b.createdAt), <Link key="l" href={`/institute/batches/${b._id}`}>Manage</Link>,
        ])} />
      )}</Loading>
    </Page>
  );
}
