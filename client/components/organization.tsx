'use client';
import { api, formData, useAction, useApi } from '@/lib/api';
import { Field, Loading, Notice, Page } from './ui';

export function OrganizationForm({ title }: { title: string }) {
  const { data, error } = useApi('/organization');
  const action = useAction();
  return (
    <Page title={title}>
      <Loading data={data} error={error}>{() => (
        <form className="card" onSubmit={(e) => {
          e.preventDefault();
          const body = formData(e.currentTarget);
          action.run(async () => { await api('/organization', 'PUT', body); return { message: 'Saved' }; });
        }}>
          <Notice {...action} />
          <Field name="name" title="Name" required minLength={2} defaultValue={data.organization.name} />
          <Field name="website" title="Website" type="url" defaultValue={data.organization.website} />
          <Field name="location" title="Location" defaultValue={data.organization.location} />
          <Field name="description" title="About" area defaultValue={data.organization.description} />
          <button disabled={action.busy}>Save</button>
        </form>
      )}</Loading>
    </Page>
  );
}
