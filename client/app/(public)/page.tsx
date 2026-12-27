import Link from 'next/link';

const cards = [
  ['Candidates', 'Take practical assessments, submit real projects and share a verified Skill Passport.'],
  ['Recruiters', 'Search by verified skill scores, compare candidates and send interview invitations.'],
  ['Institutes', 'Create batches, assign assessments and see who is placement ready.'],
  ['Evaluators', 'Review code and projects against consistent, weighted criteria.'],
];

const steps = [
  ['Build your profile', 'Register and choose the technical skills you want to prove.'],
  ['Show your work', 'Take timed assessments and submit real projects.'],
  ['Get evaluated', 'Automatic scoring and expert review against clear criteria.'],
  ['Share your passport', 'One link with verified scores for recruiters and institutes.'],
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Skills That Are <em>Proven</em>,<br />Not Just Claimed.</h1>
        <p>SkillProof verifies practical ability through assessments, coding tasks and reviewed projects.</p>
        <div className="row">
          <Link href="/register" className="button cta">Create your account</Link>
          <Link href="/how-it-works" className="button ghost">See how it works</Link>
        </div>
      </section>

      <h2 className="section-title">Built for everyone in hiring</h2>
      <div className="grid">
        {cards.map(([title, text]) => <div className="card feature" key={title}><h2>{title}</h2><p className="muted">{text}</p></div>)}
      </div>

      <h2 className="section-title">How it works</h2>
      <div className="grid">
        {steps.map(([title, text], i) => (
          <div className="card step" key={title}><b>{i + 1}</b><h4>{title}</h4><p className="muted">{text}</p></div>
        ))}
      </div>
    </>
  );
}
