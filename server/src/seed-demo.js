// Sample activity for demos: students with results, a job and a training batch.
// Run "npm run seed" first. Safe to run again.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from './config.js';
import * as M from './models.js';
import { createProfile } from './routes/auth.js';
import { submitAttempt, completeAttempt, isMcq } from './services/attempts.js';

const password = process.env.SEED_PASSWORD;
if (config.prod) throw new Error('Demo data is not allowed in production');
if (!password) throw new Error('Set SEED_PASSWORD in server/.env');

await mongoose.connect(config.mongoUri);

const demo = async (role) => {
  const user = await M.User.findOne({ email: `${role}@skillproof.test` });
  if (!user) throw new Error('Run "npm run seed" first');
  return user;
};
const [admin, evaluator, candidate, recruiter, institute] = await Promise.all(
  ['admin', 'evaluator', 'candidate', 'recruiter', 'institute'].map(demo),
);
const assessment = async (title) => M.Assessment.findOne({ title });
const skillId = async (name) => (await M.Skill.findOne({ name }))._id;

await M.Organization.updateOne({ user: recruiter._id }, { name: 'Nimbus Labs', location: 'Kochi', description: 'Product studio hiring MERN developers.' });
await M.Organization.updateOne({ user: institute._id }, { name: 'CodeCraft Academy', location: 'Kochi' });

/** Takes an assessment, answering the first `right` multiple-choice questions correctly. */
async function take(user, title, right) {
  const a = await assessment(title);
  if (await M.Attempt.exists({ candidate: user._id, assessment: a._id })) return;
  const questions = await M.Question.find({ assessment: a._id }).sort({ createdAt: 1 });
  let n = 0;
  const answers = questions.map((q) => (isMcq(q)
    ? { question: q._id, selected: n++ < right ? q.correct : [], code: '' }
    : { question: q._id, selected: [], code: '// solution\nreturn numbers.reduce((t, x) => t + x, 0);' }));
  const created = await M.Attempt.create({
    candidate: user._id, assessment: a._id, startedAt: new Date(), expiresAt: new Date(Date.now() + 600_000), answers,
  });
  const attempt = await submitAttempt(created._id);
  if (attempt.status === 'submitted') {
    for (const x of attempt.answers) {
      const q = questions.find((y) => String(y._id) === String(x.question));
      if (!isMcq(q)) x.marks = Math.round(q.marks * 0.8);
    }
    attempt.evaluator = evaluator._id;
    await completeAttempt(attempt, evaluator._id);
  }
}

const passwordHash = await bcrypt.hash(password, 12);
const students = [
  ['Rahul Kumar', 'rahul', 'B.Tech CSE', 'Kochi', 1, [['HTML Fundamentals', 3], ['JavaScript Essentials', 3], ['React Basics', 2], ['MongoDB Basics', 3]]],
  ['Asha Nair', 'asha', 'BCA', 'Thrissur', 0, [['HTML Fundamentals', 3], ['JavaScript Essentials', 2], ['Node.js Basics', 2]]],
  ['Meera Joseph', 'meera', 'MCA', 'Bengaluru', 2, [['HTML Fundamentals', 2], ['React Basics', 1], ['Node.js Basics', 3]]],
];
const users = [];
for (const [name, handle, qualification, location, experienceYears, results] of students) {
  const email = `${handle}@skillproof.test`;
  let user = await M.User.findOne({ email });
  if (!user) {
    user = await M.User.create({ name, email, role: 'candidate', passwordHash, emailVerified: true });
    await createProfile(user);
  }
  await M.CandidateProfile.updateOne({ user: user._id }, {
    qualification, location, experienceYears, college: 'CodeCraft Academy', graduationYear: 2025, 'visibility.public': true,
  });
  for (const [title, right] of results) await take(user, title, right);
  users.push(user);
}

await M.CandidateProfile.updateOne({ user: candidate._id }, {
  qualification: 'B.Sc Computer Science', college: 'CodeCraft Academy', location: 'Kochi', experienceYears: 1,
  github: 'https://github.com/example', graduationYear: 2025,
});
for (const name of ['JavaScript', 'React.js', 'Node.js', 'MongoDB']) {
  const skill = await skillId(name);
  await M.CandidateSkill.updateOne({ candidate: candidate._id, skill }, { candidate: candidate._id, skill }, { upsert: true });
}

if (!(await M.Job.exists({ recruiter: recruiter._id }))) {
  await M.Job.create({
    recruiter: recruiter._id, title: 'Junior MERN Developer', location: 'Kochi',
    description: 'Build React interfaces and Node APIs with a small product team.',
    requirements: [{ skill: await skillId('JavaScript'), minScore: 60 }],
  });
}

const batchName = 'MERN Stack – December 2026';
if (!(await M.Batch.exists({ institute: institute._id, name: batchName }))) {
  const batch = await M.Batch.create({ institute: institute._id, name: batchName });
  const base = { batch: batch._id, institute: institute._id };
  await M.BatchStudent.insertMany([
    ...users.map((u) => ({ ...base, email: u.email, status: 'accepted', student: u._id })),
    { ...base, email: candidate.email },
  ]);
  for (const title of ['HTML Fundamentals', 'JavaScript Essentials', 'React Basics']) {
    await M.Assignment.create({ ...base, assessment: (await assessment(title))._id, targetScore: 60 });
  }
  await M.Notification.create({ user: candidate._id, message: `You were invited to the batch "${batchName}"`, link: '/candidate/invitations' });
}

console.log(`Demo data ready: ${await M.User.countDocuments()} users, ${await M.SkillRecord.countDocuments()} skill records, admin ${admin.email}`);
await mongoose.disconnect();
