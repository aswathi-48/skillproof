import Link from 'next/link';
import { notFound } from 'next/navigation';

const pages: Record<string, { title: string; body: React.ReactNode }> = {
  about: {
    title: 'About SkillProof',
    body: <p>Resumes and certificates show what people claim. SkillProof records what they can actually do: each verified skill is traceable to an assessment or a reviewed project.</p>,
  },
  'how-it-works': {
    title: 'How it works',
    body: (
      <>
        <ol>
          <li>Register and build your profile.</li><li>Select technical skills (they start unverified).</li>
          <li>Complete timed assessments.</li><li>Submit projects for evaluator review.</li>
          <li>Receive verified, scored skill records.</li><li>Share your Skill Passport with recruiters.</li>
        </ol>
        <h3>Scoring</h3>
        <p>Technical knowledge 15%, coding implementation 35%, problem solving 20%, project functionality 20%, code quality 10%. A score is calculated over the criteria that have evidence, and the passport shows how much of the weighting is covered.</p>
        <p>Levels: 0–39 Beginner · 40–59 Developing · 60–74 Intermediate · 75–89 Advanced · 90–100 Expert.</p>
      </>
    ),
  },
  candidates: {
    title: 'For candidates',
    body: (
      <>
        <p>Prove your abilities with practical work, see where to improve, and share one link that shows your verified skills.</p>
        <p><Link href="/register?role=candidate" className="button">Register as a candidate</Link></p>
      </>
    ),
  },
  companies: {
    title: 'For companies',
    body: (
      <>
        <p>Post jobs with minimum skill scores, search candidates who chose to be discoverable, shortlist and invite them. Company accounts are approved by an administrator.</p>
        <p><Link href="/register?role=recruiter" className="button">Register your company</Link></p>
      </>
    ),
  },
  institutes: {
    title: 'For institutes',
    body: (
      <>
        <p>Group students into batches, assign assessments and projects, and track progress. Students share results with you once they accept your invitation.</p>
        <p><Link href="/register?role=institute" className="button">Register your institute</Link></p>
      </>
    ),
  },
  contact: {
    title: 'Contact',
    body: <p>For account approval or support, contact your SkillProof platform administrator.</p>,
  },
  terms: {
    title: 'Terms and privacy',
    body: (
      <>
        <p>This is starter text. Replace it with your reviewed legal terms before launch.</p>
        <h3>Privacy</h3>
        <ul>
          <li>Skill Passports are private until the candidate makes them public.</li>
          <li>Email, phone and resume are never shown on a public passport.</li>
          <li>Recruiters see contact details only after an interview invitation is accepted.</li>
          <li>Candidates can delete their account and data from Settings.</li>
        </ul>
      </>
    ),
  },
};

export default async function InfoPage({ params }: { params: Promise<{ info: string }> }) {
  const { info } = await params;
  const page = Object.hasOwn(pages, info) ? pages[info] : null;
  if (!page) notFound();
  return (
    <div className="card">
      <h1>{page.title}</h1>
      {page.body}
    </div>
  );
}
