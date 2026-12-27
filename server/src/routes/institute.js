import { Router } from 'express';
import { z } from 'zod';
import * as M from '../models.js';
import { requireRole } from '../auth.js';
import { parse, fail, found, checkId, notify, zId, zText, zDate } from '../utils.js';
import { currentFilter } from '../services/scoring.js';

const router = Router();
router.use(requireRole('institute'));
const me = (req) => req.user._id;
const ownBatch = async (req, id) => found(await M.Batch.findOne({ _id: checkId(id), institute: me(req) }));
const average = (list) => (list.length ? Math.round(list.reduce((a, b) => a + b, 0) / list.length) : null);

router.post('/batches', async (req, res) => {
  const body = parse(z.object({ name: zText(150).min(3), description: zText(1000).optional() }), req.body);
  res.status(201).json({ batch: await M.Batch.create({ ...body, institute: me(req) }) });
});

router.get('/batches', async (req, res) => {
  const batches = await M.Batch.find({ institute: me(req) }).sort({ createdAt: -1 }).lean();
  const students = await M.BatchStudent.find({ institute: me(req) });
  res.json({ batches: batches.map((b) => ({ ...b, students: students.filter((s) => String(s.batch) === String(b._id)).length })) });
});

router.post('/students', async (req, res) => {
  const body = parse(z.object({
    batch: zId,
    students: z.array(z.object({ email: z.string().trim().toLowerCase().email(), name: zText(100).optional() })).min(1).max(100),
  }), req.body);
  const batch = await ownBatch(req, body.batch);
  let added = 0;
  for (const s of body.students) {
    const result = await M.BatchStudent.updateOne(
      { batch: batch._id, email: s.email },
      { $setOnInsert: { batch: batch._id, institute: me(req), email: s.email, name: s.name } },
      { upsert: true },
    );
    if (!result.upsertedCount) continue;
    added += 1;
    const user = await M.User.findOne({ email: s.email, role: 'candidate' });
    if (user) await notify(user._id, `You were invited to the batch "${batch.name}"`, '/candidate/invitations');
  }
  res.status(201).json({ message: `${added} student(s) invited. They appear in reports after accepting.` });
});

router.get('/students', async (req, res) => {
  res.json({ students: await M.BatchStudent.find({ institute: me(req) }).populate('batch', 'name').sort({ email: 1 }) });
});

router.delete('/students/:id', async (req, res) => {
  await M.BatchStudent.deleteOne({ _id: checkId(req.params.id), institute: me(req) });
  res.json({ message: 'Removed' });
});

router.post('/assignments', async (req, res) => {
  const body = parse(z.object({
    batch: zId,
    assessment: zId.optional(),
    projectTitle: zText(150).optional(),
    projectBrief: zText(3000).optional(),
    targetScore: z.coerce.number().min(0).max(100).default(60),
    dueDate: zDate.optional(),
  }), req.body);
  if (!body.assessment === !body.projectTitle) fail(400, 'Assign either an assessment or a project');
  const batch = await ownBatch(req, body.batch);
  if (body.assessment) found(await M.Assessment.exists({ _id: body.assessment, status: { $in: ['published', 'active'] } }));
  await M.Assignment.create({ ...body, institute: me(req) });
  const students = await M.BatchStudent.find({ batch: batch._id, status: 'accepted' });
  await Promise.all(students.map((s) => notify(s.student, `New assignment in "${batch.name}"`, '/candidate/assessments')));
  res.status(201).json({ message: 'Assigned' });
});

router.delete('/assignments/:id', async (req, res) => {
  await M.Assignment.deleteOne({ _id: checkId(req.params.id), institute: me(req) });
  res.json({ message: 'Removed' });
});

/** Per-student progress for the given accepted memberships. */
async function report(members, assignments) {
  return Promise.all(members.map(async (m) => {
    const [user, attempts, records, verifiedProjects] = await Promise.all([
      M.User.findById(m.student),
      M.Attempt.find({ candidate: m.student, status: { $in: ['submitted', 'evaluated'] } }),
      M.SkillRecord.find({ candidate: m.student, ...currentFilter() }).populate('skill', 'name'),
      M.Project.countDocuments({ candidate: m.student, status: 'verified' }),
    ]);
    const tasks = assignments.filter((a) => String(a.batch) === String(m.batch) && a.assessment).map((a) => {
      const own = attempts.filter((t) => String(t.assessment) === String(a.assessment._id));
      const best = own.length ? Math.max(-1, ...own.map((t) => t.percentage ?? -1)) : -1;
      return {
        title: a.assessment.title,
        completed: own.length > 0,
        score: best >= 0 ? best : null,
        achieved: best >= a.targetScore,
      };
    });
    return {
      id: m._id,
      name: user?.name,
      email: m.email,
      tasks,
      completed: tasks.filter((t) => t.completed).length,
      average: average(tasks.filter((t) => t.score !== null).map((t) => t.score)),
      skills: records.map((r) => ({ name: r.skill.name, score: r.score, level: r.level })),
      verifiedProjects,
      active: attempts.length > 0,
      placementReady: tasks.length > 0 && tasks.every((t) => t.achieved),
    };
  }));
}

router.get('/analytics', async (req, res) => {
  const scope = { institute: me(req) };
  if (req.query.batch) scope.batch = (await ownBatch(req, String(req.query.batch)))._id;
  const [all, assignments] = await Promise.all([
    M.BatchStudent.find(scope),
    M.Assignment.find(scope).populate('assessment', 'title'),
  ]);
  const students = await report(all.filter((s) => s.status === 'accepted'), assignments);
  const bySkill = {};
  students.forEach((s) => s.skills.forEach((k) => (bySkill[k.name] ??= []).push(k.score)));
  const tasks = students.flatMap((s) => s.tasks);
  res.json({
    totals: {
      students: all.length,
      joined: students.length,
      active: students.filter((s) => s.active).length,
      completion: tasks.length ? Math.round((tasks.filter((t) => t.completed).length / tasks.length) * 100) : 0,
      verifiedProjects: students.reduce((n, s) => n + s.verifiedProjects, 0),
      placementReady: students.filter((s) => s.placementReady).length,
    },
    skills: Object.entries(bySkill).map(([name, scores]) => ({ name, average: average(scores), students: scores.length })),
    students,
    invited: all.filter((s) => s.status !== 'accepted'),
    assignments,
  });
});

export default router;
