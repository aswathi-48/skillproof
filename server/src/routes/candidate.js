import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import * as M from '../models.js';
import { requireRole, clearSession } from '../auth.js';
import { config } from '../config.js';
import { parse, fail, found, checkId, notify, audit, randomToken, zText, zUrl, zId } from '../utils.js';
import { closeExpired } from '../services/attempts.js';
import { isCurrent } from '../services/scoring.js';
import { buildPassport } from '../services/passport.js';

const router = Router();
router.use(requireRole('candidate'));
const me = (req) => req.user._id;

router.get('/profile', async (req, res) => {
  res.json({ profile: await M.CandidateProfile.findOne({ user: me(req) }), name: req.user.name, email: req.user.email });
});

router.put('/profile', async (req, res) => {
  const body = parse(z.object({
    name: zText(100).min(2),
    phone: zText(30),
    qualification: zText(150),
    college: zText(150),
    graduationYear: z.coerce.number().int().min(1950).max(2100).nullable(),
    experienceYears: z.coerce.number().min(0).max(60),
    location: zText(100),
    availability: z.enum(['immediate', 'notice', 'not_looking']),
    github: zUrl,
    linkedin: zUrl,
    portfolio: zUrl,
    interests: z.array(zText(60)).max(20),
    visibility: z.object({
      public: z.boolean(), photo: z.boolean(), education: z.boolean(),
      scores: z.boolean(), projects: z.boolean(), history: z.boolean(),
    }).partial(),
  }).partial(), req.body);
  const { name, visibility, ...fields } = body;
  if (name) await M.User.updateOne({ _id: me(req) }, { name });
  for (const [k, v] of Object.entries(visibility ?? {})) fields[`visibility.${k}`] = v;
  res.json({ profile: await M.CandidateProfile.findOneAndUpdate({ user: me(req) }, fields, { returnDocument: 'after' }) });
});

const TYPES = {
  photo: { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' },
  screenshot: { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' },
  resume: { 'application/pdf': '.pdf' },
};
const MAGIC = { '.jpg': 'ffd8ff', '.png': '89504e47', '.webp': '52494646', '.pdf': '25504446' };
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

router.post('/uploads/:kind', upload.single('file'), async (req, res) => {
  const { kind } = req.params;
  const ext = TYPES[kind]?.[req.file?.mimetype];
  if (!ext || !req.file.buffer.toString('hex', 0, 4).startsWith(MAGIC[ext])) {
    fail(400, kind === 'resume' ? 'Upload a PDF up to 2 MB' : 'Upload a JPG, PNG or WebP up to 2 MB');
  }
  const folder = kind === 'resume' ? 'private' : 'public';
  const file = `${randomToken()}${ext}`;
  fs.mkdirSync(path.join(config.uploadDir, folder), { recursive: true });
  fs.writeFileSync(path.join(config.uploadDir, folder, file), req.file.buffer);
  if (kind === 'screenshot') return res.json({ url: `/api/v1/files/${file}` });
  const value = kind === 'photo' ? `/api/v1/files/${file}` : file;
  await M.CandidateProfile.updateOne({ user: me(req) }, { [kind]: value });
  res.json({ url: value });
});

router.get('/resume', async (req, res) => {
  const profile = await M.CandidateProfile.findOne({ user: me(req) });
  if (!profile.resume) fail(404, 'No resume uploaded');
  res.download(path.join(config.uploadDir, 'private', path.basename(profile.resume)), 'resume.pdf');
});

router.get('/skills', async (req, res) => {
  const [selected, records] = await Promise.all([
    M.CandidateSkill.find({ candidate: me(req) }).populate({ path: 'skill', populate: 'category' }),
    M.SkillRecord.find({ candidate: me(req) }),
  ]);
  const byskill = new Map(records.map((r) => [String(r.skill), r]));
  res.json({
    skills: selected.map((s) => {
      const record = byskill.get(String(s.skill._id));
      return { skill: s.skill, verified: !!record && isCurrent(record), score: record?.score, level: record?.level };
    }),
  });
});

router.post('/skills', async (req, res) => {
  const { skill } = parse(z.object({ skill: zId }), req.body);
  found(await M.Skill.exists({ _id: skill, active: true }));
  await M.CandidateSkill.updateOne({ candidate: me(req), skill }, { candidate: me(req), skill }, { upsert: true });
  res.status(201).json({ message: 'Skill added as unverified' });
});

router.delete('/skills/:id', async (req, res) => {
  await M.CandidateSkill.deleteOne({ candidate: me(req), skill: checkId(req.params.id) });
  res.json({ message: 'Removed' });
});

router.post('/skill-requests', async (req, res) => {
  const { name } = parse(z.object({ name: zText(60).min(2) }), req.body);
  await M.SkillRequest.create({ candidate: me(req), name });
  res.status(201).json({ message: 'Request sent to the administrator' });
});

router.get('/assessments', async (req, res) => {
  await closeExpired({ candidate: me(req) });
  const [assessments, attempts, selected, members] = await Promise.all([
    M.Assessment.find({ status: { $in: ['published', 'active'] } }).populate('skill', 'name'),
    M.Attempt.find({ candidate: me(req) }),
    M.CandidateSkill.find({ candidate: me(req) }),
    M.BatchStudent.find({ student: me(req), status: 'accepted' }),
  ]);
  const assigned = await M.Assignment.find({ batch: { $in: members.map((m) => m.batch) }, assessment: { $ne: null } });
  const mine = new Set(selected.map((s) => String(s.skill)));
  res.json({
    assessments: assessments.map((a) => {
      const own = attempts.filter((t) => String(t.assessment) === String(a._id));
      return {
        ...a.toObject(),
        used: own.length,
        inProgress: own.find((t) => t.status === 'in_progress')?._id,
        best: Math.max(-1, ...own.filter((t) => t.status === 'evaluated').map((t) => t.percentage)),
        selected: mine.has(String(a.skill?._id)),
        dueDate: assigned.find((x) => String(x.assessment) === String(a._id))?.dueDate,
        assigned: assigned.some((x) => String(x.assessment) === String(a._id)),
      };
    }),
  });
});

router.get('/results', async (req, res) => {
  await closeExpired({ candidate: me(req) });
  res.json({
    attempts: await M.Attempt.find({ candidate: me(req) }, '-answers')
      .populate('assessment', 'title passingScore').sort({ createdAt: -1 }),
  });
});

router.get('/records', async (req, res) => {
  const [records, history] = await Promise.all([
    M.SkillRecord.find({ candidate: me(req) }).populate('skill', 'name'),
    M.VerificationRecord.find({ candidate: me(req) }).populate('skill', 'name').sort({ createdAt: -1 }),
  ]);
  res.json({ records: records.map((r) => ({ ...r.toObject(), current: isCurrent(r) })), history });
});

// The owner's preview ignores the "public" switch but applies the other privacy settings.
router.get('/skill-passport', async (req, res) => {
  const profile = await M.CandidateProfile.findOne({ user: me(req) });
  res.json({ passport: await buildPassport(profile), public: profile.visibility.public });
});

/** Skill gap: current scores against a job's requirements (rule based, no AI). */
router.get('/jobs', async (req, res) => {
  const [jobs, records, applications] = await Promise.all([
    M.Job.find({ status: 'open' }).populate('requirements.skill', 'name').sort({ createdAt: -1 }).limit(100),
    M.SkillRecord.find({ candidate: me(req) }),
    M.JobApplication.find({ candidate: me(req) }),
  ]);
  const orgs = await M.Organization.find({ user: { $in: jobs.map((j) => j.recruiter) } });
  const scores = new Map(records.filter(isCurrent).map((r) => [String(r.skill), r.score]));
  res.json({
    jobs: jobs.map((j) => ({
      ...j.toObject(),
      company: orgs.find((o) => String(o.user) === String(j.recruiter))?.name,
      application: applications.find((a) => String(a.job) === String(j._id))?.status,
      gaps: j.requirements
        .map((r) => ({ skill: r.skill?.name, required: r.minScore, score: scores.get(String(r.skill?._id)) ?? 0 }))
        .filter((g) => g.score < g.required),
    })),
  });
});

router.post('/jobs/:id/apply', async (req, res) => {
  const job = found(await M.Job.findOne({ _id: checkId(req.params.id), status: 'open' }));
  if (await M.JobApplication.exists({ job: job._id, candidate: me(req) })) fail(409, 'You already applied');
  await M.JobApplication.create({ job: job._id, candidate: me(req) });
  await notify(job.recruiter, `New application for "${job.title}"`, '/recruiter/jobs');
  res.status(201).json({ message: 'Application sent. The recruiter can now view your skill profile.' });
});

router.get('/invitations', async (req, res) => {
  const [interviews, batches] = await Promise.all([
    M.Invitation.find({ candidate: me(req) }).populate('job', 'title').sort({ createdAt: -1 }).lean(),
    M.BatchStudent.find({ email: req.user.email }).populate('batch', 'name').lean(),
  ]);
  const orgs = await M.Organization.find({ user: { $in: [...interviews.map((i) => i.recruiter), ...batches.map((b) => b.institute)] } });
  const nameOf = (id) => orgs.find((o) => String(o.user) === String(id))?.name;
  res.json({
    interviews: interviews.map((i) => ({ ...i, company: nameOf(i.recruiter) })),
    batches: batches.map((b) => ({ ...b, institute: nameOf(b.institute) })),
  });
});

const zReply = z.object({ accept: z.boolean() });

router.post('/invitations/interview/:id', async (req, res) => {
  const { accept } = parse(zReply, req.body);
  const invitation = found(await M.Invitation.findOneAndUpdate(
    { _id: checkId(req.params.id), candidate: me(req), status: 'sent' },
    { status: accept ? 'accepted' : 'declined' },
  ));
  await notify(invitation.recruiter, `${req.user.name} ${accept ? 'accepted' : 'declined'} your interview invitation`, '/recruiter/shortlist');
  res.json({ message: 'Reply sent' });
});

router.post('/invitations/batch/:id', async (req, res) => {
  const { accept } = parse(zReply, req.body);
  found(await M.BatchStudent.findOneAndUpdate(
    { _id: checkId(req.params.id), email: req.user.email },
    { status: accept ? 'accepted' : 'declined', student: accept ? me(req) : null },
  ));
  res.json({ message: accept ? 'You joined the batch' : 'Invitation declined' });
});

router.get('/assignments', async (req, res) => {
  const members = await M.BatchStudent.find({ student: me(req), status: 'accepted' });
  res.json({
    assignments: await M.Assignment.find({ batch: { $in: members.map((m) => m.batch) } })
      .populate('batch', 'name').populate('assessment', 'title'),
  });
});

router.post('/review-requests', async (req, res) => {
  const body = parse(z.object({ attempt: zId.optional(), project: zId.optional(), message: zText(1000).min(10) }), req.body);
  if (!body.attempt === !body.project) fail(400, 'Choose one result to review');
  const Model = body.attempt ? M.Attempt : M.Project;
  found(await Model.exists({ _id: body.attempt || body.project, candidate: me(req) }));
  await M.ReviewRequest.create({ ...body, candidate: me(req) });
  res.status(201).json({ message: 'Review request submitted' });
});

router.delete('/account', async (req, res) => {
  const { password } = parse(z.object({ password: z.string().max(72) }), req.body);
  const user = await M.User.findById(me(req)).select('+passwordHash');
  if (!(await bcrypt.compare(password, user.passwordHash))) fail(400, 'Incorrect password');
  const profile = await M.CandidateProfile.findOne({ user: me(req) });
  const files = [profile.resume && ['private', profile.resume], profile.photo && ['public', profile.photo]];
  const projects = await M.Project.find({ candidate: me(req) });
  projects.forEach((p) => p.screenshots.forEach((s) => files.push(['public', s])));
  for (const [folder, name] of files.filter(Boolean)) {
    fs.rmSync(path.join(config.uploadDir, folder, path.basename(name)), { force: true });
  }
  await M.Evaluation.deleteMany({ $or: [{ project: { $in: projects.map((p) => p._id) } }, { attempt: { $in: await M.Attempt.find({ candidate: me(req) }).distinct('_id') } }] });
  for (const Model of [M.CandidateSkill, M.Attempt, M.Project, M.SkillRecord, M.VerificationRecord, M.ReviewRequest, M.SkillRequest, M.JobApplication, M.Shortlist, M.Invitation]) {
    await Model.deleteMany({ candidate: me(req) });
  }
  await M.BatchStudent.deleteMany({ email: user.email });
  await M.Notification.deleteMany({ user: me(req) });
  await M.CandidateProfile.deleteOne({ user: me(req) });
  await M.User.deleteOne({ _id: me(req) });
  await audit(me(req), 'account.delete', me(req));
  clearSession(res);
  res.json({ message: 'Account deleted' });
});

export default router;
