'use client';
import { api, formData, useAction, useApi } from '@/lib/api';
import { Field, Loading, Notice, Page } from '@/components/ui';

const PRIVACY: [string, string][] = [
  ['public', 'Make my Skill Passport public and let recruiters find me'],
  ['photo', 'Show my photo'], ['education', 'Show education'], ['scores', 'Show scores and levels'],
  ['projects', 'Show verified projects'], ['history', 'Show assessment history'],
];

export default function Profile() {
  const { data, error, reload } = useApi('/candidate/profile');
  const action = useAction();
  const upload = (kind: string, file?: File) => {
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    action.run(async () => { await api(`/candidate/uploads/${kind}`, 'POST', body); await reload(); return { message: 'Uploaded' }; });
  };
  return (
    <Page title="My profile">
      <Loading data={data} error={error}>{() => {
        const p = data.profile;
        return (
          <div className="stack">
            <Notice {...action} />
            <div className="card form-grid">
              <label className="field"><span>Photo (JPG, PNG, WebP, max 2 MB)</span>
                {p.photo && <img src={p.photo} alt="Your profile" className="avatar" />}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => upload('photo', e.target.files?.[0])} />
              </label>
              <label className="field"><span>Resume (PDF, max 2 MB, private)</span>
                <input type="file" accept="application/pdf" onChange={(e) => upload('resume', e.target.files?.[0])} />
                {p.resume && <a href="/api/v1/candidate/resume">Download current resume</a>}
              </label>
            </div>
            <form method="post" className="card" onSubmit={(e) => {
              e.preventDefault();
              const f = formData(e.currentTarget);
              const box = e.currentTarget.elements;
              const body = {
                name: f.name, phone: f.phone, qualification: f.qualification, college: f.college,
                graduationYear: f.graduationYear ? Number(f.graduationYear) : null,
                experienceYears: Number(f.experienceYears || 0), location: f.location, availability: f.availability,
                github: f.github, linkedin: f.linkedin, portfolio: f.portfolio,
                interests: f.interests.split(',').map((s) => s.trim()).filter(Boolean),
                visibility: Object.fromEntries(PRIVACY.map(([k]) => [k, (box.namedItem(`v_${k}`) as HTMLInputElement).checked])),
              };
              action.run(async () => { await api('/candidate/profile', 'PUT', body); await reload(); return { message: 'Profile saved' }; });
            }}>
              <div className="form-grid">
                <Field name="name" title="Full name" defaultValue={data.name} required />
                <Field name="phone" title="Phone" defaultValue={p.phone} />
                <Field name="qualification" title="Educational qualification" defaultValue={p.qualification} />
                <Field name="college" title="College or institution" defaultValue={p.college} />
                <Field name="graduationYear" title="Graduation year" type="number" defaultValue={p.graduationYear ?? ''} />
                <Field name="experienceYears" title="Experience (years)" type="number" min={0} defaultValue={p.experienceYears} />
                <Field name="location" title="Location" defaultValue={p.location} />
                <Field name="availability" title="Availability" defaultValue={p.availability} options={[['immediate', 'Immediately'], ['notice', 'After notice period'], ['not_looking', 'Not looking']]} />
                <Field name="github" title="GitHub URL" type="url" defaultValue={p.github} />
                <Field name="linkedin" title="LinkedIn URL" type="url" defaultValue={p.linkedin} />
                <Field name="portfolio" title="Portfolio URL" type="url" defaultValue={p.portfolio} />
                <Field name="interests" title="Career interests (comma separated)" defaultValue={p.interests?.join(', ')} />
              </div>
              <h3>Privacy</h3>
              {PRIVACY.map(([k, text]) => (
                <label className="check" key={k}><input type="checkbox" name={`v_${k}`} defaultChecked={p.visibility[k]} />{text}</label>
              ))}
              <p><button disabled={action.busy}>Save profile</button></p>
            </form>
          </div>
        );
      }}</Loading>
    </Page>
  );
}
