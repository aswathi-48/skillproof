# SkillProof

Skills that are proven, not just claimed. Next.js + TypeScript frontend, Express API, MongoDB.

## Run it (Windows PowerShell)

Needs Node.js 20.9+ and a MongoDB server on `127.0.0.1:27017`.

```powershell
npm run setup
```

```powershell
Copy-Item server/.env.example server/.env
```

Edit `server/.env`: set `JWT_SECRET` and `SEED_PASSWORD`. Then:

```powershell
npm run seed
```

Optional sample students, a job and a training batch for demos:

```powershell
npm run seed:demo
```

In one terminal:

```powershell
npm run dev:api
```

In another:

```powershell
npm run dev:web
```

Open http://localhost:3100.

Demo accounts (password = your `SEED_PASSWORD`): `admin@skillproof.test`, `evaluator@skillproof.test`,
`candidate@skillproof.test`, `recruiter@skillproof.test`, `institute@skillproof.test`.

## Checks

```powershell
npm test
```

Runs the API end-to-end test in a temporary database that it removes afterwards.

```powershell
npm run build
```

## Layout

| Path | Contents |
|---|---|
| `server/src/models.js` | MongoDB schemas |
| `server/src/routes/` | REST API under `/api/v1` |
| `server/src/services/` | Scoring engine, attempt evaluation, Skill Passport |
| `client/app/(public)/` | Public website, auth pages, public passport `/p/<slug>` |
| `client/app/(app)/` | Candidate, evaluator, recruiter, institute and admin dashboards |

The web app proxies `/api/v1` to the API (`API_URL`, default `http://localhost:5100`).

## Decisions worth knowing

- **Candidate code is never executed.** Coding, debugging and practical answers are graded by an
  evaluator. Automatic test-case execution needs an isolated sandbox service, which is not included.
- **Scores** use the weights 15/35/20/20/10, taken over the criteria that have evidence; the passport
  shows that coverage. Records expire after two years.
- **Consent:** institutes see a student's results only after the student accepts. Recruiters see contact
  details only after an interview invitation is accepted.
- **"Download report"** uses the browser's Print to PDF.

## Not included

AI features (code review, challenge generator, interview simulator), automated code execution,
payments and mobile apps.

## Before going live

Set `NODE_ENV=production`, a real `JWT_SECRET`, `CLIENT_URL` and `SMTP_URL`; serve over HTTPS; move
`server/uploads` to persistent or cloud storage; replace the starter terms text.
