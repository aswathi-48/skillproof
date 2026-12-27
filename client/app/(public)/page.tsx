import Link from 'next/link';

const cards = [
  ['Candidates', 'Take practical assessments, submit real projects and share a verified Skill Passport.'],
  ['Recruiters', 'Search by verified skill scores, compare candidates and send interview invitations.'],
  ['Institutes', 'Create batches, assign assessments and see who is placement ready.'],
  ['Evaluators', 'Review code and projects against consistent, weighted criteria.'],
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Skills That Are Proven,<br />Not Just Claimed.</h1>
        <p className="muted">SkillProof verifies practical ability through assessments, coding tasks and reviewed projects.</p>
        <p className="row" style={{ justifyContent: 'center' }}>
          <Link href="/register" className="button">Create your account</Link>
          <Link href="/how-it-works" className="button ghost">See how it works</Link>
        </p>
      </section>
      <div className="grid">
        {cards.map(([title, text]) => <div className="card" key={title}><h2>{title}</h2><p>{text}</p></div>)}
      </div>
    </>
  );
}
