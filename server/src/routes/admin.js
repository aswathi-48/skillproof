import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import * as M from '../models.js';
import { requireRole } from '../auth.js';
import { parse, fail, found, checkId, notify, audit, sendLink, sha256, randomToken, escapeRegex, zId, zText, zDate } from '../utils.js';
import { createProfile } from './auth.js';
import { levelFor } from '../services/scoring.js';

// ---- Assessment authoring (admins, and evaluators for their own drafts) --

export const authoring = Router();
authoring.use(requireRole('admin', 'evaluator'));
const isAdmin = (req) => req.user.role === 'admin';

const zAssessment = z.object({
  title: zText(150).min(3),
  skill: zId,
  difficulty: z.enum(['easy', 'medium', 'hard']),
  durationMinutes: z.coerce.number().int().min(1).max(480),
  passingScore: z.coerce.number().min(0).max(100),
  attemptLimit: z.coerce.number().int().min(1).max(20),
  instructions: zText(5000),
  evaluationCriteria: zText(5000),
  availableFrom: zDate,
  availableTo: zDate,
  status: z.enum(['draft', 'published', 'active', 'closed', 'archived']),
}).partial();

const zQuestion = z.object({
  type: z.enum(M.QUESTION_TYPES),
  prompt: zText(5000).min(5),
  options: z.array(zText(500).min(1)).max(10).default([]),
  correct: z.array(z.number().int().min(0)).max(10).default([]),
  starterCode: zText(10000).optional(),
  language: zText(30).optional(),
  testCases: z.array(z.object({ input: zText(2000), expected: zText(2000) })).max(20).default([]),
  marks: z.coerce.number().int().min(1).max(100),
}).superRefine((q, ctx) => {
  if (q.type !== 'single' && q.type !== 'multiple') return;
  const bad = (message) => ctx.addIssue({ code: 'custom', message });
  if (q.options.length < 2) bad('Add at least two options');
  if (!q.correct.length || q.correct.some((i) => i >= q.options.length)) bad('Mark the correct option(s)');
  if (q.type === 'single' && q.correct.length > 1) bad('Single-answer questions have one correct option');
});

const scope = (req) => (isAdmin(req) ? {} : { createdBy: req.user._id });
const load = async (req) => found(await M.Assessment.findOne({ _id: checkId(req.params.id), ...scope(req) }));
const draftOnly = (a) => a.status === 'draft' || fail(409, 'Questions can only be changed while the assessment is a draft');

authoring.get('/', async (req, res) => {
  const list = await M.Assessment.find(scope(req)).populate('skill', 'name').sort({ createdAt: -1 }).lean();
  const counts = await M.Question.aggregate([{ $group: { _id: '$assessment', n: { $sum: 1 } } }]);
  res.json({ assessments: list.map((a) => ({ ...a, questions: counts.find((c) => String(c._id) === String(a._id))?.n ?? 0 })) });
});
authoring.post('/', async (req, res) => {
  const body = parse(zAssessment.required({ title: true, skill: true, durationMinutes: true }), req.body);
  found(await M.Skill.exists({ _id: body.skill }));
  const assessment = await M.Assessment.create({ ...body, status: 'draft', createdBy: req.user._id });
  await audit(req.user._id, 'assessment.create', assessment._id);
  res.status(201).json({ assessment });
});
authoring.get('/:id', async (req, res) => {
  const assessment = await load(req);
  res.json({ assessment, questions: await M.Question.find({ assessment: assessment._id }).sort({ createdAt: 1 }) });
});
authoring.put('/:id', async (req, res) => {
  const assessment = await load(req);
  const body = parse(zAssessment, req.body);
  if (!isAdmin(req)) {
    if (assessment.status !== 'draft' || (body.status && body.status !== 'draft')) fail(403, 'Only an administrator can publish or change published assessments');
  }
  // Drafts and archived assessments may be empty; anything candidates can see may not.
  if (body.status && !['draft', 'archived'].includes(body.status)) {
    if (!(await M.Question.exists({ assessment: assessment._id }))) fail(400, 'Add at least one question before publishing');
  }
  if (body.status === 'draft' && (await M.Attempt.exists({ assessment: assessment._id }))) fail(409, 'It has attempts and cannot return to draft');
  if (body.skill && body.skill !== String(assessment.skill) && assessment.status !== 'draft') fail(409, 'The skill of a published assessment cannot change');
  assessment.set(body);
  await assessment.save();
  await audit(req.user._id, 'assessment.update', assessment._id, { status: assessment.status });
  res.json({ assessment });
});
authoring.post('/:id/questions', async (req, res) => {
  const assessment = await load(req);
  draftOnly(assessment);
  res.status(201).json({ question: await M.Question.create({ ...parse(zQuestion, req.body), assessment: assessment._id }) });
});
authoring.delete('/:id/questions/:qid', async (req, res) => {
  const assessment = await load(req);
  draftOnly(assessment);
  await M.Question.deleteOne({ _id: checkId(req.params.qid), assessment: assessment._id });
  res.json({ message: 'Removed' });
});

// ---- Administration ------------------------------------------------------

const router = Router();
router.use(requireRole('admin'));
router.use('/assessments', authoring);

router.get('/dashboard', async (req, res) => {
  const count = (model, filter = {}) => model.countDocuments(filter);
  const attempts = await count(M.Attempt);
  const finished = await count(M.Attempt, { status: { $in: ['submitted', 'evaluated'] } });
  res.json({
    stats: {
      candidates: await count(M.User, { role: 'candidate' }),
      institutes: await count(M.User, { role: 'institute' }),
      companies: await count(M.User, { role: 'recruiter' }),
      pendingApprovals: await count(M.User, { status: 'pending' }),
      completedAssessments: finished,
      completionRate: attempts ? Math.round((finished / attempts) * 100) : 0,
      verifiedSkills: await count(M.SkillRecord, { revokedAt: null }),
      projects: await count(M.Project, { status: { $ne: 'draft' } }),
      shortlists: await count(M.Shortlist),
    },
  });
});

router.get('/users', async (req, res) => {
  const { role, status, search, page = '1' } = req.query;
  const filter = {};
  if (M.ROLES.includes(role)) filter.role = role;
  if (['active', 'pending', 'deactivated'].includes(status)) filter.status = status;
  if (search) {
    const like = new RegExp(escapeRegex(String(search)), 'i');
    filter.$or = [{ name: like }, { email: like }];
  }
  const n = Math.max(1, parseInt(page, 10) || 1);
  const [users, total] = await Promise.all([
    M.User.find(filter).sort({ createdAt: -1 }).skip((n - 1) * 25).limit(25).lean(),
    M.User.countDocuments(filter),
  ]);
  const orgs = await M.Organization.find({ user: { $in: users.map((u) => u._id) } });
  res.json({ users: users.map((u) => ({ ...u, organization: orgs.find((o) => String(o.user) === String(u._id))?.name })), total, pages: Math.ceil(total / 25) });
});

router.put('/users/:id/status', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['active', 'deactivated']) }), req.body);
  if (String(req.user._id) === req.params.id) fail(400, 'You cannot change your own status');
  const user = found(await M.User.findByIdAndUpdate(checkId(req.params.id), { status, $inc: { tokenVersion: 1 } }));
  await audit(req.user._id, 'user.status', user._id, { from: user.status, to: status });
  await notify(user._id, `Your account is now ${status}`);
  res.json({ message: 'Updated' });
});

router.post('/users', async (req, res) => {
  const body = parse(z.object({
    name: zText(100).min(2), email: z.string().trim().toLowerCase().email(), role: z.enum(M.ROLES),
  }), req.body);
  if (await M.User.exists({ email: body.email })) fail(409, 'That email is already registered');
  // The invitee chooses their own password through a one-time link.
  const token = randomToken();
  const user = await M.User.create({
    ...body,
    passwordHash: await bcrypt.hash(randomToken(), 12),
    resetHash: sha256(token),
    resetExpires: new Date(Date.now() + 3 * 864e5),
  });
  await createProfile(user);
  await audit(req.user._id, 'user.invite', user._id, { role: body.role });
  const devLink = await sendLink(user.email, 'You are invited to SkillProof', `/reset-password?token=${token}`);
  res.status(201).json({ message: 'Invitation created', devLink });
});

router.post('/categories', async (req, res) => {
  const { name } = parse(z.object({ name: zText(60).min(2) }), req.body);
  if (await M.SkillCategory.exists({ name })) fail(409, 'Category already exists');
  const category = await M.SkillCategory.create({ name });
  await audit(req.user._id, 'category.create', category._id, { name });
  res.status(201).json({ category });
});

router.post('/skills', async (req, res) => {
  const body = parse(z.object({ name: zText(60).min(1), category: zId }), req.body);
  found(await M.SkillCategory.exists({ _id: body.category }));
  if (await M.Skill.exists({ name: body.name })) fail(409, 'Skill already exists');
  const skill = await M.Skill.create(body);
  await audit(req.user._id, 'skill.create', skill._id, { name: skill.name });
  res.status(201).json({ skill });
});
router.put('/skills/:id', async (req, res) => {
  const { active } = parse(z.object({ active: z.boolean() }), req.body);
  found(await M.Skill.findByIdAndUpdate(checkId(req.params.id), { active }));
  await audit(req.user._id, 'skill.active', req.params.id, { active });
  res.json({ message: 'Updated' });
});
router.get('/skill-requests', async (req, res) => {
  res.json({ requests: await M.SkillRequest.find({ status: 'open' }).populate('candidate', 'name') });
});
router.put('/skill-requests/:id', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['added', 'declined']) }), req.body);
  const request = found(await M.SkillRequest.findByIdAndUpdate(checkId(req.params.id), { status }));
  await notify(request.candidate, `Your skill request "${request.name}" was ${status}`, '/candidate/skills');
  res.json({ message: 'Updated' });
});

router.get('/verifications', async (req, res) => {
  const [records, history] = await Promise.all([
    M.SkillRecord.find().populate('candidate', 'name email').populate('skill', 'name').sort({ updatedAt: -1 }).limit(200),
    M.VerificationRecord.find().populate('candidate', 'name').populate('skill', 'name').populate('actor', 'name').sort({ createdAt: -1 }).limit(100),
  ]);
  res.json({ records, history });
});

// Every manual change to a score needs a reason and is recorded.
router.put('/verifications/:id', async (req, res) => {
  const body = parse(z.object({
    action: z.enum(['adjust', 'revoke']),
    score: z.coerce.number().min(0).max(100).optional(),
    reason: zText(1000).min(10),
  }), req.body);
  const record = found(await M.SkillRecord.findById(checkId(req.params.id)));
  if (body.action === 'revoke') record.revokedAt = new Date();
  else {
    if (body.score === undefined) fail(400, 'Enter the new score');
    record.set({ score: body.score, level: levelFor(body.score), adjustedScore: body.score, adjustedAt: new Date() });
  }
  await record.save();
  await M.VerificationRecord.create({
    candidate: record.candidate, skill: record.skill, score: record.score, actor: req.user._id,
    action: body.action === 'revoke' ? 'revoked' : 'adjusted', method: 'administrator', reason: body.reason,
  });
  await audit(req.user._id, `skillRecord.${body.action}`, record._id, { reason: body.reason, score: record.score });
  await notify(record.candidate, `A skill record was ${body.action === 'revoke' ? 'revoked' : 'adjusted'}: ${body.reason}`, '/candidate/records');
  res.json({ message: 'Saved' });
});

router.get('/projects', async (req, res) => {
  const [projects, evaluators] = await Promise.all([
    M.Project.find({ status: { $ne: 'draft' } }).populate('candidate', 'name').populate('evaluator', 'name').sort({ updatedAt: -1 }).limit(200),
    M.User.find({ role: 'evaluator', status: 'active' }, 'name'),
  ]);
  const attempts = await M.Attempt.find({ status: 'submitted' }, '-answers').populate('candidate', 'name').populate('assessment', 'title').populate('evaluator', 'name');
  res.json({ projects, attempts, evaluators });
});

router.put('/assign', async (req, res) => {
  const body = parse(z.object({ type: z.enum(['project', 'attempt']), id: zId, evaluator: zId }), req.body);
  found(await M.User.exists({ _id: body.evaluator, role: 'evaluator', status: 'active' }));
  const Model = body.type === 'project' ? M.Project : M.Attempt;
  const open = body.type === 'project' ? ['pending_review', 'under_review', 'revision_required'] : ['submitted'];
  found(await Model.findOneAndUpdate({ _id: body.id, status: { $in: open } }, { evaluator: body.evaluator }));
  await audit(req.user._id, `${body.type}.assign`, body.id, { evaluator: body.evaluator });
  await notify(body.evaluator, 'A submission was assigned to you', '/evaluator');
  res.json({ message: 'Assigned' });
});

router.get('/review-requests', async (req, res) => {
  res.json({
    requests: await M.ReviewRequest.find().populate('candidate', 'name').populate('project', 'title')
      .populate({ path: 'attempt', select: 'assessment percentage', populate: { path: 'assessment', select: 'title' } })
      .sort({ status: 1, createdAt: -1 }).limit(100),
  });
});

// "reopen" sends the work back to an evaluator queue; "resolve" closes it unchanged.
router.put('/review-requests/:id', async (req, res) => {
  const body = parse(z.object({ resolution: zText(1000).min(5), reopen: z.boolean().default(false) }), req.body);
  const request = found(await M.ReviewRequest.findOne({ _id: checkId(req.params.id), status: 'open' }));
  if (body.reopen) {
    if (request.project) {
      await M.Project.updateOne({ _id: request.project }, { status: 'pending_review', verifiedAt: null });
    } else {
      await M.Attempt.updateOne({ _id: request.attempt, status: 'evaluated' }, { status: 'submitted' });
    }
  }
  request.set({ status: 'resolved', resolution: body.resolution });
  await request.save();
  await audit(req.user._id, 'reviewRequest.resolve', request._id, body);
  await notify(request.candidate, `Review request answered: ${body.resolution}`);
  res.json({ message: 'Resolved' });
});

router.get('/audit-logs', async (req, res) => {
  res.json({ logs: await M.AuditLog.find().populate('actor', 'name').sort({ createdAt: -1 }).limit(200) });
});

export default router;
