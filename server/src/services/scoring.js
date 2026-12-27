import { Attempt, Project, Evaluation, SkillRecord, VerificationRecord, CandidateSkill, CRITERIA } from '../models.js';

export const levelFor = (score) =>
  score >= 90 ? 'Expert' : score >= 75 ? 'Advanced' : score >= 60 ? 'Intermediate' : score >= 40 ? 'Developing' : 'Beginner';

/**
 * Final score = sum(criterion score x weight) over the criteria that have evidence,
 * divided by the weight of those criteria. `coverage` says how much of the full
 * weighting is backed by evidence.
 */
export function weightedScore(criteria) {
  let sum = 0;
  let coverage = 0;
  for (const [key, weight] of Object.entries(CRITERIA)) {
    if (criteria[key] === undefined) continue;
    sum += criteria[key] * weight;
    coverage += weight;
  }
  return { score: coverage ? Math.round(sum / coverage) : 0, coverage };
}

export const isCurrent = (record) => !record.revokedAt && record.expiresAt > new Date();
export const currentFilter = () => ({ revokedAt: null, expiresAt: { $gt: new Date() } });

const VALID_MS = 2 * 365 * 864e5;

/** Rebuilds a skill record from passed attempts and verified projects. */
export async function recalculate(candidate, skill, { actor, source } = {}) {
  const existing = await SkillRecord.findOne({ candidate, skill });
  const after = existing?.revokedAt ?? new Date(0);

  const attempts = (await Attempt.find({ candidate, status: 'evaluated', passed: true, evaluatedAt: { $gt: after } })
    .populate('assessment', 'skill')).filter((a) => String(a.assessment?.skill) === String(skill));
  const projects = await Project.find({ candidate, skills: skill, status: 'verified', verifiedAt: { $gt: after } });
  if (!attempts.length && !projects.length) return existing;

  const criteria = {};
  const take = (map) => {
    for (const [key, value] of map ?? []) criteria[key] = Math.max(criteria[key] ?? 0, value);
  };
  attempts.forEach((a) => take(a.criteria));
  for (const project of projects) {
    const review = await Evaluation.findOne({ project: project._id, decision: 'verified' }).sort({ createdAt: -1 });
    take(review?.criteria);
  }

  const computed = weightedScore(criteria);
  const latest = new Date(Math.max(...attempts.map((a) => +a.evaluatedAt), ...projects.map((p) => +p.verifiedAt)));
  const keepAdjustment = existing?.adjustedAt && existing.adjustedAt > latest;
  const score = keepAdjustment ? existing.adjustedScore : computed.score;
  const methods = [...(attempts.length ? ['assessment'] : []), ...(projects.length ? ['project'] : [])];

  const record = await SkillRecord.findOneAndUpdate(
    { candidate, skill },
    {
      $set: {
        score,
        level: levelFor(score),
        coverage: computed.coverage,
        criteria,
        methods,
        attempts: attempts.map((a) => a._id),
        projects: projects.map((p) => p._id),
        verifiedAt: latest,
        expiresAt: new Date(+latest + VALID_MS),
      },
      $unset: { revokedAt: 1, ...(keepAdjustment ? {} : { adjustedScore: 1, adjustedAt: 1 }) },
    },
    { upsert: true, returnDocument: 'after' },
  );
  await CandidateSkill.updateOne({ candidate, skill }, { candidate, skill }, { upsert: true });
  await VerificationRecord.create({
    candidate, skill, score, actor, source,
    action: existing ? 'updated' : 'verified',
    method: methods.join('+'),
  });
  return record;
}
