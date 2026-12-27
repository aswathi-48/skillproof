'use client';
import Link from 'next/link';
import { day, useApi } from '@/lib/api';
import { Loading, Page, Stats, Table } from '@/components/ui';

export default function Overview() {
  const skills = useApi('/candidate/skills');
  const results = useApi('/candidate/results');
  const work = useApi('/candidate/assignments');
  return (
    <Page title="Overview" intro="Complete your profile, take assessments and submit projects to verify your skills.">
      <Loading data={skills.data && results.data && work.data} error={skills.error || results.error || work.error}>{() => (
        <>
          <Stats items={[
            ['Selected skills', skills.data.skills.length],
            ['Verified skills', skills.data.skills.filter((s: any) => s.verified).length],
            ['Attempts', results.data.attempts.length],
            ['Passed', results.data.attempts.filter((a: any) => a.passed).length],
          ]} />
          <p className="row">
            <Link className="button cta" href="/candidate/assessments">Take an assessment</Link>
            <Link className="button ghost" href="/candidate/projects">Submit a project</Link>
            <Link className="button ghost" href="/candidate/passport">View Skill Passport</Link>
          </p>
          <h3>Assigned by your institute</h3>
          <Table head={['Batch', 'Task', 'Target', 'Due']} empty="No assignments." rows={work.data.assignments.map((a: any) => [
            a.batch?.name,
            a.assessment ? <Link key="a" href="/candidate/assessments">{a.assessment.title}</Link> : <span key="p"><b>{a.projectTitle}</b><br />{a.projectBrief}</span>,
            `${a.targetScore}%`,
            day(a.dueDate),
          ])} />
        </>
      )}</Loading>
    </Page>
  );
}
