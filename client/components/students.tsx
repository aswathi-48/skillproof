'use client';
import { Badge, Table } from './ui';

export function StudentReport({ students }: { students: any[] }) {
  return (
    <Table head={['Student', 'Tasks done', 'Average', 'Assessment scores', 'Verified skills', 'Projects', 'Readiness']} empty="No students have joined yet." rows={students.map((s) => [
      <span key="n"><b>{s.name}</b><br /><span className="muted">{s.email}</span></span>,
      `${s.completed}/${s.tasks.length}`,
      s.average ?? '—',
      s.tasks.map((t: any) => `${t.title}: ${t.score ?? (t.completed ? 'in review' : 'pending')}`).join('; ') || '—',
      s.skills.map((k: any) => `${k.name} ${k.score}`).join(', ') || '—',
      s.verifiedProjects,
      <Badge key="r" value={s.placementReady ? 'verified' : 'pending'} text={s.placementReady ? 'Ready' : 'Needs practice'} />,
    ])} />
  );
}
