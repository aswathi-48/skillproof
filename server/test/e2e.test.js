// End-to-end API test against a throwaway MongoDB database (needs a local MongoDB).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DEV_SHOW_LINKS = 'true';
process.env.SMTP_URL = '';
const dbName = `skillproof_test_${crypto.randomBytes(4).toString('hex')}`;
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/${dbName}`;

const { default: mongoose } = await import('mongoose');
const { default: bcrypt } = await import('bcryptjs');
const { config } = await import('../src/config.js');
const M = await import('../src/models.js');
const { app } = await import('../src/app.js');

const password = `Test-${crypto.randomBytes(6).toString('hex')}-1`;
let server;
let base;

/** A client that keeps its own session cookie. */
function client() {
  let cookie = '';
  return async (method, path, body, expected) => {
    const isForm = body instanceof FormData;
    const res = await fetch(base + path, {
      method,
      headers: { ...(cookie && { cookie }), ...(body && !isForm && { 'content-type': 'application/json' }) },
      body: isForm ? body : body && JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json().catch(() => ({}));
    if (expected) assert.equal(res.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
    else assert.ok(res.ok, `${method} ${path} -> ${res.status} ${JSON.stringify(data)}`);
    return data;
  };
}

const anon = client();
const [admin, candidate, other, evaluator, recruiter, institute] = Array.from({ length: 6 }, client);
const ids = {};

async function register(api, role, email) {
  const { devLink } = await anon('POST', '/auth/register', { name: `Test ${role}`, email, password, role, organizationName: `${role} org` }, 201);
  await api('POST', '/auth/login', { email, password }, 403);
  await anon('POST', '/auth/verify-email', { token: new URL(devLink).searchParams.get('token') });
  return (await api('POST', '/auth/login', { email, password })).user;
}

before(async () => {
  await mongoose.connect(config.mongoUri);
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
  await M.User.create({ name: 'Root', email: 'root@skillproof.test', role: 'admin', emailVerified: true, passwordHash: await bcrypt.hash(password, 4) });
});

after(async () => {
  server.close();
  // Only ever drops the database this run created.
  if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('registration, approval and access control', async () => {
  await admin('POST', '/auth/login', { email: 'root@skillproof.test', password });
  ids.candidate = (await register(candidate, 'candidate', 'cand@skillproof.test')).id;
  await register(other, 'candidate', 'other@skillproof.test');
  ids.evaluator = (await register(evaluator, 'evaluator', 'eval@skillproof.test')).id;
  ids.recruiter = (await register(recruiter, 'recruiter', 'rec@skillproof.test')).id;
  ids.institute = (await register(institute, 'institute', 'inst@skillproof.test')).id;

  await anon('POST', '/auth/register', { name: 'X Y', email: 'x@skillproof.test', password, role: 'admin' }, 400);
  await recruiter('GET', '/recruiter/candidates', undefined, 403);
  await candidate('GET', '/admin/users', undefined, 403);
  await anon('GET', '/candidate/profile', undefined, 401);
  for (const id of [ids.evaluator, ids.recruiter, ids.institute]) await admin('PUT', `/admin/users/${id}/status`, { status: 'active' });
  // Changing status ends existing sessions.
  for (const [api, email] of [[evaluator, 'eval'], [recruiter, 'rec'], [institute, 'inst']]) {
    await api('POST', '/auth/login', { email: `${email}@skillproof.test`, password });
  }
});

test('admin builds and publishes assessments', async () => {
  const { category } = await admin('POST', '/admin/categories', { name: 'Frontend' }, 201);
  ids.skill = (await admin('POST', '/admin/skills', { name: 'JavaScript', category: category._id }, 201)).skill._id;
  const settings = { skill: ids.skill, durationMinutes: 10, passingScore: 60, attemptLimit: 2 };

  ids.mcq = (await admin('POST', '/admin/assessments', { ...settings, title: 'MCQ test' }, 201)).assessment._id;
  await admin('PUT', `/admin/assessments/${ids.mcq}`, { status: 'active' }, 400);
  const empty = (await admin('POST', '/admin/assessments', { ...settings, title: 'Empty draft' }, 201)).assessment._id;
  await admin('PUT', `/admin/assessments/${empty}`, { status: 'archived' });
  await admin('PUT', `/admin/assessments/${empty}`, { status: 'published' }, 400);
  ids.q1 = (await admin('POST', `/admin/assessments/${ids.mcq}/questions`, { type: 'single', prompt: 'Pick the second', options: ['a', 'b'], correct: [1], marks: 10 }, 201)).question._id;
  await admin('PUT', `/admin/assessments/${ids.mcq}`, { status: 'active' });
  await admin('POST', `/admin/assessments/${ids.mcq}/questions`, { type: 'coding', prompt: 'Too late now', marks: 5 }, 409);

  ids.code = (await admin('POST', '/admin/assessments', { ...settings, title: 'Coding test' }, 201)).assessment._id;
  ids.q2 = (await admin('POST', `/admin/assessments/${ids.code}/questions`, { type: 'coding', prompt: 'Write a sum function', marks: 20 }, 201)).question._id;
  await admin('PUT', `/admin/assessments/${ids.code}`, { status: 'active' });
});

test('MCQ attempt is scored automatically and verifies the skill', async () => {
  await candidate('POST', '/candidate/skills', { skill: ids.skill }, 201);
  assert.equal((await candidate('GET', '/candidate/skills')).skills[0].verified, false);

  const { attempt } = await candidate('POST', `/assessments/${ids.mcq}/start`, {}, 201);
  const running = await candidate('GET', `/attempts/${attempt}/result`);
  assert.ok(!('correct' in running.questions[0]), 'correct answers must not be sent');
  await other('GET', `/attempts/${attempt}/result`, undefined, 404);

  await candidate('POST', `/assessments/${ids.mcq}/submit`, { answers: [{ question: ids.q1, selected: [1] }] });
  await candidate('POST', `/assessments/${ids.mcq}/submit`, { answers: [] }, 409);
  const result = await candidate('GET', `/attempts/${attempt}/result`);
  assert.equal(result.attempt.percentage, 100);
  assert.equal(result.attempt.passed, true);
  const [skill] = (await candidate('GET', '/candidate/skills')).skills;
  assert.equal(skill.verified, true);
  assert.equal(skill.level, 'Expert');
});

test('expired attempts use only the saved answers', async () => {
  const { attempt } = await other('POST', `/assessments/${ids.mcq}/start`, {}, 201);
  await M.Attempt.updateOne({ _id: attempt }, { expiresAt: new Date(Date.now() - 60_000) });
  await other('PUT', `/attempts/${attempt}/answers`, { answers: [{ question: ids.q1, selected: [1] }] }, 409);
  assert.equal((await other('GET', `/attempts/${attempt}/status`)).status, 'expired');
});

test('coding attempt is graded by the assigned evaluator', async () => {
  const { attempt } = await candidate('POST', `/assessments/${ids.code}/start`, {}, 201);
  await candidate('POST', `/attempts/${attempt}/submit`, { answers: [{ question: ids.q2, code: 'const sum = (a) => a.reduce((x, y) => x + y, 0);' }] });
  assert.equal((await evaluator('GET', '/evaluator/queue')).attempts.length, 1);
  await evaluator('POST', `/evaluator/attempts/${attempt}`, { grades: [{ question: ids.q2, marks: 25 }], feedback: 'Good solution overall' }, 400);
  const graded = await evaluator('POST', `/evaluator/attempts/${attempt}`, { grades: [{ question: ids.q2, marks: 16 }], feedback: 'Good solution overall' });
  assert.equal(graded.percentage, 80);
  const { records } = await candidate('GET', '/candidate/records');
  // knowledge 100 (15%) + implementation 80 (35%) = 86 over 50% coverage
  assert.equal(records[0].score, 86);
  assert.equal(records[0].coverage, 50);
});

test('project verification with a revision round', async () => {
  const draft = { title: 'Todo app', description: 'A full stack todo application with auth.', skills: [ids.skill], contribution: 'Built everything' };
  await candidate('POST', '/projects', { ...draft, submit: true }, 400);
  const { project } = await candidate('POST', '/projects', { ...draft, repoUrl: 'https://github.com/example/todo', submit: true }, 201);
  const criteria = { knowledge: 80, implementation: 90, problemSolving: 70, functionality: 90, codeQuality: 60 };
  await other('GET', `/projects/${project._id}`, undefined, 404);
  await evaluator('POST', `/projects/${project._id}/evaluate`, { decision: 'revision_required', criteria, feedback: 'Please add error handling' });
  await candidate('PUT', `/projects/${project._id}`, { documentation: 'Errors are handled now', submit: true });
  await evaluator('POST', `/projects/${project._id}/evaluate`, { decision: 'verified', criteria, feedback: 'Works well, nicely done' });
  await evaluator('POST', `/projects/${project._id}/evaluate`, { decision: 'rejected', criteria, feedback: 'Second decision attempt' }, 404);
  const { records } = await candidate('GET', '/candidate/records');
  assert.equal(records[0].coverage, 100);
  assert.deepEqual(records[0].methods, ['assessment', 'project']);
});

test('passport privacy', async () => {
  await candidate('PUT', '/candidate/profile', { phone: '9999999999' });
  const { passport } = await candidate('GET', '/candidate/skill-passport');
  await anon('GET', `/passport/${passport.slug}`, undefined, 404);
  await candidate('PUT', '/candidate/profile', { visibility: { public: true } });
  const shown = JSON.stringify(await anon('GET', `/passport/${passport.slug}`));
  assert.ok(!shown.includes('9999999999') && !shown.includes('cand@skillproof.test'));
  assert.ok(shown.includes('JavaScript'));
});

test('recruiter search, shortlist and invitation', async () => {
  const { job } = await recruiter('POST', '/recruiter/jobs', { title: 'JS developer', requirements: [{ skill: ids.skill, minScore: 70 }] }, 201);
  assert.equal((await recruiter('GET', `/recruiter/candidates?job=${job._id}`)).total, 1);
  assert.equal((await recruiter('GET', '/recruiter/candidates?minScore=99')).total, 0);
  await recruiter('POST', '/recruiter/shortlists', { candidate: ids.candidate, job: job._id }, 201);
  await recruiter('POST', '/recruiter/invitations', { candidate: ids.candidate, message: 'Would you join an interview?' }, 201);
  assert.equal((await recruiter('GET', `/recruiter/candidates/${ids.candidate}`)).contact, null);
  const { interviews } = await candidate('GET', '/candidate/invitations');
  await candidate('POST', `/candidate/invitations/interview/${interviews[0]._id}`, { accept: true });
  assert.equal((await recruiter('GET', `/recruiter/candidates/${ids.candidate}`)).contact.email, 'cand@skillproof.test');
});

test('institute sees students only after they accept', async () => {
  const { batch } = await institute('POST', '/institute/batches', { name: 'MERN batch' }, 201);
  await institute('POST', '/institute/students', { batch: batch._id, students: [{ email: 'cand@skillproof.test' }] }, 201);
  await institute('POST', '/institute/assignments', { batch: batch._id, assessment: ids.mcq }, 201);
  assert.equal((await institute('GET', '/institute/analytics')).students.length, 0);
  const { batches } = await candidate('GET', '/candidate/invitations');
  await candidate('POST', `/candidate/invitations/batch/${batches[0]._id}`, { accept: true });
  const report = await institute('GET', `/institute/analytics?batch=${batch._id}`);
  assert.equal(report.students[0].placementReady, true);
  assert.equal(report.totals.completion, 100);
});

test('score changes need a reason and are audited', async () => {
  const { records } = await admin('GET', '/admin/verifications');
  await admin('PUT', `/admin/verifications/${records[0]._id}`, { action: 'revoke' }, 400);
  await admin('PUT', `/admin/verifications/${records[0]._id}`, { action: 'revoke', reason: 'Plagiarism confirmed by review' });
  assert.equal((await candidate('GET', '/candidate/skills')).skills[0].verified, false);
  const { logs } = await admin('GET', '/admin/audit-logs');
  assert.ok(logs.some((l) => l.action === 'skillRecord.revoke'));
});

test('uploads are checked by content', async () => {
  const fake = new FormData();
  fake.append('file', new Blob(['not a pdf'], { type: 'application/pdf' }), 'cv.pdf');
  await candidate('POST', '/candidate/uploads/resume', fake, 400);
});

test('deactivated users lose access and candidates can delete their account', async () => {
  await admin('PUT', `/admin/users/${ids.recruiter}/status`, { status: 'deactivated' });
  await recruiter('GET', '/recruiter/jobs', undefined, 401);
  await candidate('DELETE', '/candidate/account', { password });
  assert.equal(await M.SkillRecord.countDocuments({ candidate: ids.candidate }), 0);
});
