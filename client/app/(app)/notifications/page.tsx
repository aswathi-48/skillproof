'use client';
import Link from 'next/link';
import { api, day, useApi } from '@/lib/api';
import { Loading, Page, Table } from '@/components/ui';

export default function Notifications() {
  const { data, error, reload } = useApi('/notifications');
  return (
    <Page title="Notifications" actions={<button onClick={() => api('/notifications/read', 'POST').then(reload)}>Mark all read</button>}>
      <Loading data={data} error={error}>{() => (
        <Table head={['Message', 'Date', '']} rows={data.notifications.map((n: any) => [
          <span key="m" style={{ fontWeight: n.read ? 400 : 700 }}>{n.link ? <Link href={n.link}>{n.message}</Link> : n.message}</span>,
          day(n.createdAt),
          <button key="d" className="ghost" onClick={() => api(`/notifications/${n._id}`, 'DELETE').then(reload)}>Dismiss</button>,
        ])} />
      )}</Loading>
    </Page>
  );
}
