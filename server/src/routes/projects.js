import { Router } from 'express';
import { z } from 'zod';
import { Project, Evaluation, Attempt, Question, Assessment, User, CandidateProfile, CRITERIA } from '../models.js';
import { requireRole } from '../auth.js';
import { parse, fail, found, checkId, notify, audit, zId, zText, zUrl, zDate } from '../utils.js';
import { leastBusyEvaluator, completeAttempt, isMcq } from '../services/attempts.js';
import { recalculate, weightedScore } from '../services/scoring.js';

export const projects = Router();
export const evaluator = Router();
const candidate = requireRole('candidate');
const reviewer = requireRole('evaluator', 'admin');

const zProject = z.object({
  title: zText(150).min(3),
  description: zText(5000),
  skills: z.array(zId).max(10),
  techStack: z.array(zText(50)).max(20),
  repoUrl: zUrl,
  liveUrl: zUrl,
  screenshots: z.array(z.string().regex(/^\/api\/v1\/files\/[a-f0-9]+\.(jpg|png|webp)$/)).max(6),
  documentation: zText(10000),
  contribution: zText(3000),
  completedOn: zDate,
  submit: z.boolean(),
}).partial();

function missing(p) {
  const need = [];
  if (!p.description || p.description.length < 30) need.push('a description of at least 30 characters');
  if (!p.skills.length) need.push('at least one skill');
  if (!/^https:\/\/(www\.)?github\.com\/[\w.-]+\/[\w.-]+/i.test(p.repoUrl || '')) need.push('a GitHub repository URL');
  if (!p.contribution) need.push('your contribution');
  return need;
}

async function sendForReview(project) {
  const need = missing(project);
  if (need.length) fail(400, `To submit, add ${need.join(', ')}`);
  project.status = 'pending_review';
  // A revised project goes back to the evaluator who asked for changes.
  const previous = project.evaluator && await User.exists({ _id: project.evaluator, status: 'active' });
  project.evaluator = previous ? project.evaluator : await leastBusyEvaluator(project.candidate);
  await project.save();
  if (project.evaluator) {
    await notify(project.evaluator, `Project "${project.title}" is waiting for review`, `/evaluator/projects/${project._id}`);
  }
}

projects.post('/', candidate, async (req, res) => {
  const { submit, ...body } = parse(zProject.required({ title: true }), req.body);
  const project = new Project({ ...body, candidate: req.user._id });
  if (submit && missing(project).length) fail(400, `To submit, add ${missing(project).join(', ')}`);
  await project.save();
  if (submit) await sendForReview(project);
  res.status(201).json({ project });
});

projects.get('/my-projects', candidate, async (req, res) => {
  const list = await Project.find({ candidate: req.user._id }).populate('skills', 'name').sort({ createdAt: -1 }).lean();
  const reviews = await Evaluation.find({ project: { $in: list.map((p) => p._id) } }).sort({ createdAt: -1 });
  res.json({ projects: list.map((p) => ({ ...p, reviews: reviews.filter((r) => String(r.project) === String(p._id)) })) });
});

projects.get('/pending-review', reviewer, async (req, res) => {
  const filter = { status: { $in: ['pending_review', 'under_review'] } };
  if (req.user.role === 'evaluator') filter.evaluator = req.user._id;
  res.json({ projects: await Project.find(filter).populate('candidate', 'name').populate('skills', 'name').sort({ updatedAt: 1 }) });
});

projects.get('/:id', requireRole('candidate', 'evaluator', 'admin'), async (req, res) => {
  const project = found(await Project.findById(checkId(req.params.id)));
  const { role, _id } = req.user;
  const allowed = role === 'admin'
    || (role === 'candidate' && String(project.candidate) === String(_id))
    || (role === 'evaluator' && String(project.evaluator) === String(_id));
  if (!allowed) fail(404, 'Not found');
  if (role === 'evaluator' && project.status === 'pending_review') {
    project.status = 'under_review';
    await project.save();
  }
  await project.populate([{ path: 'skills', select: 'name' }, { path: 'candidate', select: 'name' }]);
  const profile = await CandidateProfile.findOne({ user: project.candidate._id }, 'qualification college experienceYears github');
  res.json({ project, profile, reviews: await Evaluation.find({ project: project._id }).sort({ createdAt: -1 }) });
});

projects.put('/:id', candidate, async (req, res) => {
  const project = found(await Project.findOne({ _id: checkId(req.params.id), candidate: req.user._id }));
  if (!['draft', 'revision_required'].includes(project.status)) fail(409, 'This project can no longer be edited');
  const { submit, ...body } = parse(zProject, req.body);
  project.set(body);
  if (submit) await sendForReview(project);
  else await project.save();
  res.json({ project });
});

const zScore = z.number().min(0).max(100);
const zEvaluation = z.object({
  decision: z.enum(['verified', 'revision_required', 'rejected']),
  criteria: z.object(Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, zScore]))),
  feedback: zText(5000).min(10),
});

projects.post('/:id/evaluate', requireRole('evaluator'), async (req, res) => {
  const body = parse(zEvaluation, req.body);
  const status = body.decision;
  const project = found(await Project.findOneAndUpdate(
    { _id: checkId(req.params.id), evaluator: req.user._id, status: { $in: ['pending_review', 'under_review'] } },
    { status, verifiedAt: status === 'verified' ? new Date() : null },
    { returnDocument: 'after' },
  ));
  if (String(project.candidate) === String(req.user._id)) fail(403, 'You cannot verify your own work');
  const { score } = weightedScore(body.criteria);
  await Evaluation.create({ ...body, score, project: project._id, evaluator: req.user._id });
  if (status === 'verified') {
    for (const skill of project.skills) {
      await recalculate(project.candidate, skill, { actor: req.user._id, source: `project:${project._id}` });
    }
  }
  await audit(req.user._id, `project.${status}`, project._id);
  await notify(project.candidate, `Project "${project.title}": ${status.replace('_', ' ')}`, '/candidate/projects');
  res.json({ project, score });
});

// ---- Evaluator workspace -------------------------------------------------

evaluator.use(reviewer);
const mine = (req) => (req.user.role === 'admin' ? {} : { evaluator: req.user._id });

evaluator.get('/queue', async (req, res) => {
  const [attempts, projectList] = await Promise.all([
    Attempt.find({ ...mine(req), status: 'submitted' }, '-answers').populate('candidate', 'name').populate('assessment', 'title'),
    Project.find({ ...mine(req), status: { $in: ['pending_review', 'under_review'] } }).populate('candidate', 'name'),
  ]);
  res.json({ attempts, projects: projectList });
});

evaluator.get('/history', async (req, res) => {
  res.json({
    evaluations: await Evaluation.find(mine(req)).populate('project', 'title')
      .populate({ path: 'attempt', select: 'assessment percentage', populate: { path: 'assessment', select: 'title' } })
      .sort({ createdAt: -1 }).limit(200),
  });
});

evaluator.get('/attempts/:id', async (req, res) => {
  const attempt = found(await Attempt.findOne({ _id: checkId(req.params.id), ...mine(req) })
    .populate('candidate', 'name').populate('assessment', 'title passingScore evaluationCriteria'));
  res.json({ attempt, questions: await Question.find({ assessment: attempt.assessment._id }) });
});

evaluator.post('/attempts/:id', async (req, res) => {
  if (req.user.role !== 'evaluator') fail(403, 'Only the assigned evaluator can grade');
  const body = parse(z.object({
    grades: z.array(z.object({ question: zId, marks: z.number().min(0), comment: zText(2000).optional() })),
    feedback: zText(5000).min(10),
  }), req.body);
  const attempt = found(await Attempt.findOne({ _id: checkId(req.params.id), evaluator: req.user._id, status: 'submitted' }));
  const questions = await Question.find({ assessment: attempt.assessment });
  const grades = new Map(body.grades.map((g) => [g.question, g]));
  for (const a of attempt.answers) {
    const q = questions.find((x) => String(x._id) === String(a.question));
    if (!q || isMcq(q) || !a.code?.trim()) continue;
    const g = grades.get(String(q._id));
    if (!g) fail(400, 'Grade every submitted answer');
    if (g.marks > q.marks) fail(400, `Marks cannot exceed ${q.marks}`);
    a.marks = g.marks;
    a.comment = g.comment;
  }
  attempt.feedback = body.feedback;
  await completeAttempt(attempt, req.user._id);
  await Evaluation.create({ attempt: attempt._id, evaluator: req.user._id, score: attempt.percentage, feedback: body.feedback });
  const { title } = await Assessment.findById(attempt.assessment);
  await audit(req.user._id, 'attempt.graded', attempt._id, { title, percentage: attempt.percentage });
  res.json({ percentage: attempt.percentage, passed: attempt.passed });
});
