import { Attempt, Assessment, Question, User, Project } from '../models.js';
import { notify } from '../utils.js';
import { recalculate, weightedScore } from './scoring.js';

export const isMcq = (q) => q.type === 'single' || q.type === 'multiple';
const CRITERION = { single: 'knowledge', multiple: 'knowledge', coding: 'implementation', debugging: 'problemSolving', practical: 'functionality' };
export const GRACE_MS = 30_000;

export async function leastBusyEvaluator(exclude) {
  const evaluators = await User.find({ role: 'evaluator', status: 'active', _id: { $ne: exclude } });
  const loads = await Promise.all(evaluators.map(async (e) => ({
    id: e._id,
    load: (await Attempt.countDocuments({ evaluator: e._id, status: 'submitted' }))
      + (await Project.countDocuments({ evaluator: e._id, status: { $in: ['pending_review', 'under_review'] } })),
  })));
  return loads.sort((a, b) => a.load - b.load)[0]?.id;
}

const sameSet = (a, b) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

/** Totals an attempt whose answers all have marks, then updates the skill record. */
export async function completeAttempt(attempt, actor) {
  const assessment = await Assessment.findById(attempt.assessment);
  const questions = await Question.find({ assessment: assessment._id });
  const answers = new Map(attempt.answers.map((a) => [String(a.question), a]));
  const totals = {};
  let score = 0;
  let total = 0;
  for (const q of questions) {
    const got = answers.get(String(q._id))?.marks ?? 0;
    score += got;
    total += q.marks;
    const bucket = (totals[CRITERION[q.type]] ??= { got: 0, max: 0 });
    bucket.got += got;
    bucket.max += q.marks;
  }
  const criteria = Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Math.round((v.got / v.max) * 100)]));

  attempt.set({
    score,
    totalMarks: total,
    percentage: total ? Math.round((score / total) * 100) : 0,
    criteria,
    status: 'evaluated',
    evaluatedAt: new Date(),
  });
  attempt.passed = attempt.percentage >= assessment.passingScore;
  await attempt.save();
  if (attempt.passed) {
    await recalculate(attempt.candidate, assessment.skill, { actor, source: `attempt:${attempt._id}` });
  }
  await notify(attempt.candidate, `Result ready for "${assessment.title}": ${attempt.percentage}%`, `/candidate/attempts/${attempt._id}`);
  return attempt;
}

/**
 * Closes an in-progress attempt. The status change is atomic, so a second
 * submission of the same attempt returns null.
 */
export async function submitAttempt(id) {
  const attempt = await Attempt.findOneAndUpdate(
    { _id: id, status: 'in_progress' },
    { status: 'submitted', submittedAt: new Date() },
    { returnDocument: 'after' },
  );
  if (!attempt) return null;

  const questions = await Question.find({ assessment: attempt.assessment });
  const answers = new Map(attempt.answers.map((a) => [String(a.question), a]));
  if (!answers.size && attempt.expiresAt < new Date()) {
    attempt.status = 'expired';
    return attempt.save();
  }

  let needsReview = false;
  for (const q of questions) {
    let a = answers.get(String(q._id));
    if (!a) {
      attempt.answers.push({ question: q._id, selected: [], code: '' });
      a = attempt.answers[attempt.answers.length - 1];
    }
    if (isMcq(q)) a.marks = sameSet(a.selected, q.correct) ? q.marks : 0;
    else if (!a.code?.trim()) a.marks = 0;
    else needsReview = true;
  }

  if (!needsReview) return completeAttempt(attempt);
  attempt.evaluator = await leastBusyEvaluator(attempt.candidate);
  await attempt.save();
  if (attempt.evaluator) {
    await notify(attempt.evaluator, 'A submission is waiting for your review', `/evaluator/attempts/${attempt._id}`);
  }
  return attempt;
}

/** Submits any of a candidate's attempts whose time has run out. */
export async function closeExpired(filter) {
  const stale = await Attempt.find({ ...filter, status: 'in_progress', expiresAt: { $lt: new Date(Date.now() - GRACE_MS) } }, '_id');
  for (const a of stale) await submitAttempt(a._id);
}

export { weightedScore };
