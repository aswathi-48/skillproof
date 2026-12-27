'use client';
import Link from 'next/link';
import { useApi } from '@/lib/api';
import { Loading, Page, Stats } from '@/components/ui';

export default function Overview() {
  const jobs = useApi('/recruiter/jobs');
  const list = useApi('/recruiter/shortlists');
  const invites = useApi('/recruiter/invitations');
  return (
    <Page title="Overview">
      <Loading data={jobs.data && list.data && invites.data} error={jobs.error || list.error || invites.error}>{() => (
        <>
          <Stats items={[
            ['Open jobs', jobs.data.jobs.filter((j: any) => j.status === 'open').length],
            ['Applications', jobs.data.jobs.reduce((n: number, j: any) => n + j.applications.length, 0)],
            ['Shortlisted', list.data.shortlists.length],
            ['Invitations accepted', invites.data.invitations.filter((i: any) => i.status === 'accepted').length],
          ]} />
          <p className="row">
            <Link className="button cta" href="/recruiter/candidates">Search candidates</Link>
            <Link className="button ghost" href="/recruiter/jobs">Post a job</Link>
          </p>
        </>
      )}</Loading>
    </Page>
  );
}
