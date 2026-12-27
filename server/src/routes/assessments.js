import { Router } from 'express';
import { z } from 'zod';
import { Assessment, Question, Attempt } from '../models.js';
import { requireRole, requireAuth } from '../auth.js';
import { parse, fail, found, checkId, zId, zText } from '../utils.js';
import { submitAttempt, closeExpired, isMcq, GRACE_MS } from '../services/attempts.js';

export const assessments = Router();
export const attempts = Router();

const open = (a) => ['published', 'active'].includes(a.status)
  && (!a.availableFrom || a.availableFrom <= new Date())
  && (!a.availableTo || a.availableTo >= new Date());

// Never includes the correct options.
const forCandidate = (q) => ({
  _id: q._id, type: q.type, prompt: q.prompt, options: q.options, marks: q.marks,
  starterCode: q.starterCode, language: q.language, testCases: q.testCases,
});

assessments.get('/', requireAuth, async (req, res) => {
  res.json({ assessments: await Assessment.find({ status: { $in: ['published', 'active'] } }).populate('skill', 'name') });
});

assessments.get('/:id', requireAuth, async (req, res) => {
  const assessment = found(await Assessment.findOne({ _id: checkId(req.params.id), status: { $in: ['published', 'active'] } }).populate('skill', 'name'));
  res.json({ assessment, questionCount: await Question.countDocuments({ assessment: assessment._id }) });
});

assessments.post('/:id/start', requireRole('candidate'), async (req, res) => {
  const assessment = found(await Assessment.findById(checkId(req.params.id)));
  const key = { candidate: req.user._id, assessment: assessment._id };
  await closeExpired(key);
  const running = await Attempt.findOne({ ...key, status: 'in_progress' });
  if (running) return res.json({ attempt: running._id });
  if (!open(assessment)) fail(403, 'This assessment is not open');
  if ((await Attempt.countDocuments(key)) >= assessment.attemptLimit) fail(403, 'You have used all attempts for this assessment');
  const now = new Date();
  try {
    const attempt = await Attempt.create({
      ...key, startedAt: now, expiresAt: new Date(+now + assessment.durationMinutes * 60_000),
    });
    res.status(201).json({ attempt: attempt._id });
  } catch (error) {
    if (error.code !== 11000) throw error;
    res.json({ attempt: (await Attempt.findOne({ ...key, status: 'in_progress' }))._id });
  }
});

const zAnswers = z.object({
  answers: z.array(z.object({
    question: zId,
    selected: z.array(z.number().int().min(0).max(20)).max(20).default([]),
    code: zText(20000).default(''),
  })).max(200),
});

async function save(req, attempt) {
  const { answers } = parse(zAnswers, req.body);
  const valid = new Set((await Question.find({ assessment: attempt.assessment }, '_id')).map((q) => String(q._id)));
  const unique = new Map(answers.filter((a) => valid.has(a.question)).map((a) => [a.question, a]));
  await Attempt.updateOne({ _id: attempt._id, status: 'in_progress' }, { answers: [...unique.values()] });
}

const ownRunning = async (req, filter) =>
  Attempt.findOne({ ...filter, candidate: req.user._id, status: 'in_progress' });

async function submit(req, res, filter) {
  const attempt = await ownRunning(req, filter);
  if (!attempt) fail(409, 'This attempt has already been submitted');
  // Answers that arrive after the deadline are ignored; the last autosave counts.
  if (Date.now() <= +attempt.expiresAt + GRACE_MS && req.body?.answers) await save(req, attempt);
  if (!(await submitAttempt(attempt._id))) fail(409, 'This attempt has already been submitted');
  res.json({ attempt: attempt._id });
}

assessments.post('/:id/submit', requireRole('candidate'), (req, res) =>
  submit(req, res, { assessment: checkId(req.params.id) }));
attempts.post('/:id/submit', requireRole('candidate'), (req, res) =>
  submit(req, res, { _id: checkId(req.params.id) }));

attempts.put('/:id/answers', requireRole('candidate'), async (req, res) => {
  const attempt = await ownRunning(req, { _id: checkId(req.params.id) });
  if (!attempt || Date.now() > +attempt.expiresAt + GRACE_MS) fail(409, 'This attempt is closed');
  await save(req, attempt);
  res.json({ saved: true });
});

async function ownAttempt(req) {
  const filter = { _id: checkId(req.params.id), candidate: req.user._id };
  await closeExpired(filter);
  return found(await Attempt.findOne(filter).populate('assessment'));
}

attempts.get('/:id/status', requireRole('candidate'), async (req, res) => {
  const { status, expiresAt } = await ownAttempt(req);
  res.json({ status, expiresAt });
});

attempts.get('/:id/result', requireRole('candidate'), async (req, res) => {
  const attempt = await ownAttempt(req);
  const questions = await Question.find({ assessment: attempt.assessment._id });
  const running = attempt.status === 'in_progress';
  const answers = new Map(attempt.answers.map((a) => [String(a.question), a]));
  res.json({
    attempt: {
      ...attempt.toObject(),
      evaluator: undefined,
      answers: running ? attempt.toObject().answers : undefined,
    },
    remainingMs: running ? Math.max(0, attempt.expiresAt - Date.now()) : 0,
    questions: running ? questions.map(forCandidate) : undefined,
    review: attempt.status === 'evaluated'
      ? questions.map((q) => {
        const a = answers.get(String(q._id));
        return {
          prompt: q.prompt, type: q.type, marks: q.marks, got: a?.marks ?? 0,
          comment: a?.comment, correct: isMcq(q) ? (a?.marks ?? 0) > 0 : undefined,
        };
      })
      : undefined,
  });
});
