'use client';
import Link from 'next/link';
import { day, useApi } from '@/lib/api';
import { Badge, Loading, Page, Table } from '@/components/ui';

export default function Invitations() {
  const { data, error } = useApi('/recruiter/invitations');
  return (
    <Page title="Interview invitations">
      <Loading data={data} error={error}>{() => (
        <Table head={['Candidate', 'Job', 'Sent', 'Proposed date', 'Status']} empty="Send invitations from a candidate's profile." rows={data.invitations.map((i: any) => [
          <Link key="c" href={`/recruiter/candidates?view=${i.candidate?._id}`}>{i.candidate?.name}</Link>,
          i.job?.title ?? '—', day(i.createdAt), day(i.proposedAt), <Badge key="s" value={i.status} />,
        ])} />
      )}</Loading>
    </Page>
  );
}
