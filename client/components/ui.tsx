'use client';
import { day, label } from '@/lib/api';

export function Page({ title, intro, actions, children }: { title: string; intro?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="page-head">
        <div>
          <h1>{title}</h1>
          {intro && <p className="muted">{intro}</p>}
        </div>
        {actions}
      </header>
      {children}
    </>
  );
}

export function Notice({ error, message }: { error?: string; message?: string }) {
  if (error) return <p className="notice bad" role="alert">{error}</p>;
  if (message) return <p className="notice good" role="status">{message}</p>;
  return null;
}

export function Loading({ error, data, children }: { error?: string; data: unknown; children: () => React.ReactNode }) {
  if (error) return <Notice error={error} />;
  if (!data) return <p className="muted">Loading…</p>;
  return <>{children()}</>;
}

const tone: Record<string, string> = {
  verified: 'good', active: 'good', published: 'good', accepted: 'good', evaluated: 'good', hired: 'good', open: 'good',
  rejected: 'bad', declined: 'bad', deactivated: 'bad', expired: 'bad', revoked: 'bad',
  pending: 'warn', pending_review: 'warn', under_review: 'warn', submitted: 'warn', revision_required: 'warn', in_progress: 'warn',
};
export const Badge = ({ value, text }: { value?: string; text?: string }) => (
  <span className={`badge ${tone[value ?? ''] ?? ''}`}>{text ?? label(value)}</span>
);

export function Table({ head, rows, empty = 'Nothing here yet.' }: { head: string[]; rows: React.ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export const Stats = ({ items }: { items: [string, React.ReactNode][] }) => (
  <div className="stats">
    {items.map(([name, value]) => (
      <div className="card stat" key={name}><strong>{value}</strong><span>{name}</span></div>
    ))}
  </div>
);

export function Field({ name, title, type = 'text', defaultValue, options, area, ...rest }: {
  name: string; title: string; type?: string; defaultValue?: string | number; options?: [string, string][]; area?: boolean;
  required?: boolean; min?: number; max?: number; minLength?: number; placeholder?: string; autoComplete?: string;
}) {
  return (
    <label className="field">
      <span>{title}</span>
      {options ? (
        <select name={name} defaultValue={defaultValue} required={rest.required}>
          {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      ) : area ? (
        <textarea name={name} defaultValue={defaultValue} rows={4} required={rest.required} minLength={rest.minLength} />
      ) : (
        <input name={name} type={type} defaultValue={defaultValue} {...rest} />
      )}
    </label>
  );
}

export function Passport({ p }: { p: any }) {
  return (
    <div>
      <div className="card who">
        {p.photo && <img src={p.photo} alt="" className="avatar" />}
        <div>
          <h2>{p.name}</h2>
          <p className="muted">
            {[p.location, `${p.experienceYears ?? 0} yr experience`, p.education?.qualification, p.education?.college, p.education?.graduationYear].filter(Boolean).join(' · ')}
          </p>
          <p className="links">
            {Object.entries(p.links ?? {}).filter(([, v]) => v).map(([k, v]) => (
              <a key={k} href={v as string} target="_blank" rel="noreferrer">{label(k)}</a>
            ))}
          </p>
        </div>
      </div>
      <h3>Verified skills</h3>
      <Table
        head={['Skill', 'Score', 'Level', 'Evidence', 'Verified on']}
        empty="No verified skills yet."
        rows={p.skills.map((s: any) => [
          s.name,
          s.score === undefined ? 'Private' : <span key="s"><b>{s.score}</b> <meter min={0} max={100} value={s.score} /></span>,
          s.level ?? '—',
          `${s.methods.map(label).join(' + ')}${s.coverage === undefined ? '' : ` (${s.coverage}% of criteria)`}`,
          day(s.verifiedAt),
        ])}
      />
      {p.projects.length > 0 && (
        <>
          <h3>Verified projects</h3>
          <div className="grid">
            {p.projects.map((x: any, i: number) => (
              <div className="card" key={i}>
                <h4>{x.title}</h4>
                <p>{x.description}</p>
                <p className="muted">{x.techStack.join(', ')}</p>
                <p className="links">
                  {x.repoUrl && <a href={x.repoUrl} target="_blank" rel="noreferrer">Repository</a>}
                  {x.liveUrl && <a href={x.liveUrl} target="_blank" rel="noreferrer">Live demo</a>}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
      {p.history.length > 0 && (
        <>
          <h3>Assessment history</h3>
          <Table head={['Assessment', 'Result', 'Date']} rows={p.history.map((h: any) => [
            h.title,
            `${h.percentage === undefined ? '' : `${h.percentage}% · `}${h.passed ? 'Passed' : 'Not passed'}`,
            day(h.date),
          ])} />
        </>
      )}
    </div>
  );
}
