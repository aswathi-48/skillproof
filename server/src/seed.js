// Fills an empty database with skills, demo accounts and sample assessments.
// Safe to run again: existing documents are left alone.
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from './config.js';
import * as M from './models.js';
import { createProfile } from './routes/auth.js';

const catalogue = {
  'Frontend Development': ['HTML', 'CSS', 'JavaScript', 'React.js', 'TypeScript'],
  'Backend Development': ['Node.js', 'Express.js', 'Python', 'Java'],
  Database: ['MongoDB', 'MySQL', 'PostgreSQL'],
  'Other Skills': ['Git', 'GitHub', 'Docker', 'AWS'],
};

const mcq = (prompt, options, correct) => ({
  type: correct.length > 1 ? 'multiple' : 'single', prompt, options, correct, marks: 10,
});
const code = (type, prompt, starterCode, testCases) => ({ type, prompt, starterCode, testCases, language: 'JavaScript', marks: 20 });

const assessments = [
  ['HTML Fundamentals', 'HTML', [
    mcq('Which element gives a page its main heading?', ['<head>', '<h1>', '<header>', '<title>'], [1]),
    mcq('Which attributes help accessibility?', ['alt on images', 'for on labels', 'bgcolor on body', 'lang on html'], [0, 1, 3]),
    mcq('Which input type shows a numeric keypad and validates numbers?', ['text', 'number', 'search'], [1]),
  ]],
  ['JavaScript Essentials', 'JavaScript', [
    mcq('What does typeof null return?', ['"null"', '"object"', '"undefined"'], [1]),
    mcq('Which create a new array without changing the original?', ['map', 'filter', 'splice', 'slice'], [0, 1, 3]),
    mcq('What does await do inside an async function?', ['Blocks the whole program', 'Pauses that function until the promise settles', 'Creates a thread'], [1]),
    code('coding', 'Write sum(numbers) that returns the total of an array of numbers.', 'function sum(numbers) {\n  \n}', [{ input: '[1, 2, 3]', expected: '6' }, { input: '[]', expected: '0' }]),
  ]],
  ['React Basics', 'React.js', [
    mcq('Why do list items need a key?', ['For styling', 'So React can match items between renders', 'To sort them'], [1]),
    mcq('Which hooks can hold state?', ['useState', 'useReducer', 'useId'], [0, 1]),
    code('debugging', 'This counter never updates on screen. Fix it.', 'function Counter() {\n  let count = 0;\n  return <button onClick={() => count++}>{count}</button>;\n}', []),
  ]],
  ['Node.js Basics', 'Node.js', [
    mcq('Which is true about the Node.js event loop?', ['It runs JavaScript on one main thread', 'Every request gets its own thread', 'It cannot do async I/O'], [0]),
    mcq('Which module reads files?', ['fs', 'http', 'os'], [0]),
    mcq('Where should secrets such as API keys be kept?', ['In the repository', 'In environment variables or a secret store', 'In client-side code'], [1]),
  ]],
  ['MongoDB Basics', 'MongoDB', [
    mcq('Which method returns many documents?', ['findOne', 'find', 'insertOne'], [1]),
    mcq('What does an index improve?', ['Query speed for indexed fields', 'Document size limit', 'Password security'], [0]),
    mcq('Which are aggregation stages?', ['$match', '$group', '$select'], [0, 1]),
  ]],
];

const password = process.env.SEED_PASSWORD;
if (config.prod) throw new Error('Seeding demo accounts is not allowed in production');
if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (8+ characters) in server/.env');

await mongoose.connect(config.mongoUri);

const skills = {};
for (const [categoryName, names] of Object.entries(catalogue)) {
  const category = await M.SkillCategory.findOneAndUpdate({ name: categoryName }, { name: categoryName }, { upsert: true, returnDocument: 'after' });
  for (const name of names) {
    skills[name] = await M.Skill.findOneAndUpdate({ name }, { $setOnInsert: { name, category: category._id } }, { upsert: true, returnDocument: 'after' });
  }
}

const passwordHash = await bcrypt.hash(password, 12);
const users = {};
for (const [role, name, organization] of [
  ['admin', 'Platform Admin'], ['evaluator', 'Demo Evaluator'], ['candidate', 'Demo Candidate'],
  ['recruiter', 'Demo Recruiter', 'Demo Company'], ['institute', 'Demo Trainer', 'Demo Institute'],
]) {
  const email = `${role}@skillproof.test`;
  users[role] = await M.User.findOne({ email });
  if (users[role]) continue;
  users[role] = await M.User.create({ name, email, role, passwordHash, emailVerified: true });
  await createProfile(users[role], organization);
}

for (const [title, skill, questions] of assessments) {
  if (await M.Assessment.exists({ title })) continue;
  const assessment = await M.Assessment.create({
    title, skill: skills[skill]._id, durationMinutes: 20, passingScore: 60, status: 'active',
    instructions: 'Answer every question. Your answers are saved while you work.', createdBy: users.admin._id,
  });
  await M.Question.insertMany(questions.map((q) => ({ ...q, assessment: assessment._id })));
}

console.log('Seed complete. Demo accounts: admin@, evaluator@, candidate@, recruiter@, institute@skillproof.test');
console.log('Their password is SEED_PASSWORD from server/.env');
await mongoose.disconnect();
