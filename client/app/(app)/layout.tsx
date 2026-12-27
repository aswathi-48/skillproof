'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

const NAV: Record<string, [string, string][]> = {
  candidate: [['', 'Overview'], ['profile', 'My profile'], ['skills', 'My skills'], ['assessments', 'Assessments'], ['results', 'Results'], ['projects', 'Projects'], ['records', 'Skill records'], ['passport', 'Skill Passport'], ['jobs', 'Jobs & skill gap'], ['invitations', 'Invitations']],
  evaluator: [['', 'Review queue'], ['history', 'Evaluation history'], ['assessments', 'Assessment drafts']],
  recruiter: [['', 'Overview'], ['company', 'Company profile'], ['jobs', 'Jobs'], ['candidates', 'Candidate search'], ['shortlist', 'Shortlist & pipeline'], ['invitations', 'Interview invitations']],
  institute: [['', 'Overview'], ['profile', 'Institute profile'], ['batches', 'Batches'], ['reports', 'Student reports']],
  admin: [['', 'Overview'], ['users', 'Users & roles'], ['skills', 'Skills'], ['assessments', 'Assessments'], ['projects', 'Submissions'], ['verifications', 'Verification records'], ['requests', 'Review requests'], ['audit', 'Audit log']],
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<any>();
  const [unread, setUnread] = useState(0);
  const section = path.split('/')[1];

  useEffect(() => {
    api('/auth/me').then(({ user }) => {
      if (!user) router.replace('/login');
      else if (NAV[section] && user.role !== section) router.replace(`/${user.role}`);
      else setUser(user);
    }).catch(() => router.replace('/login'));
  }, [section, router]);

  useEffect(() => {
    if (user) api('/notifications').then((r) => setUnread(r.unread)).catch(() => {});
  }, [user, path]);

  if (!user || (NAV[section] && user.role !== section)) return <p className="wrap muted">Loading…</p>;

  const items: [string, string][] = [
    ...NAV[user.role].map(([p, t]): [string, string] => [`/${user.role}${p ? `/${p}` : ''}`, t]),
    ['/notifications', `Notifications${unread ? ` (${unread})` : ''}`],
    ['/settings', 'Settings'],
  ];
  return (
    <div className="shell">
      <aside className="side">
        <Link href={`/${user.role}`} className="logo">Skill<b>Proof</b></Link>
        {items.map(([href, text]) => {
          const on = href === `/${user.role}` ? path === href : path.startsWith(href);
          return <Link key={href} href={href} className={`item${on ? ' on' : ''}`}>{text}</Link>;
        })}
        <div className="account">
          <div>
            <strong>{user.name}</strong>
            <span>{user.role}</span>
          </div>
          <button onClick={async () => { await api('/auth/logout', 'POST'); window.location.assign('/login'); }}>Log out</button>
        </div>
      </aside>
      <main className="main">
        {user.status === 'pending' && <p className="notice bad">Your account is awaiting administrator approval. Most features are locked until then.</p>}
        {children}
      </main>
    </div>
  );
}
