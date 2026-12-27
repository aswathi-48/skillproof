import { Router } from 'express';
import { z } from 'zod';
import * as M from '../models.js';
import { requireRole, requireAuth } from '../auth.js';
import { parse, fail, found, checkId, notify, escapeRegex, zId, zText, zUrl, zDate } from '../utils.js';
import { buildPassport } from '../services/passport.js';
import { currentFilter, levelFor } from '../services/scoring.js';

export const organization = Router();
organization.use(requireAuth, (req, res, next) => {
  if (!['recruiter', 'institute'].includes(req.user.role)) fail(403, 'Not available for this role');
  next();
});
organization.get('/', async (req, res) => {
  res.json({ organization: await M.Organization.findOne({ user: req.user._id }) });
});
organization.put('/', async (req, res) => {
  const body = parse(z.object({ name: zText(150).min(2), website: zUrl, location: zText(100), description: zText(3000) }).partial(), req.body);
  res.json({ organization: await M.Organization.findOneAndUpdate({ user: req.user._id }, body, { returnDocument: 'after' }) });
});

const router = Router();
router.use(requireRole('recruiter'));
const me = (req) => req.user._id;

const zJob = z.object({
  title: zText(150).min(3),
  description: zText(5000),
  location: zText(100),
  minExperience: z.coerce.number().min(0).max(60),
  requirements: z.array(z.object({ skill: zId, minScore: z.coerce.number().min(0).max(100) })).max(15),
  status: z.enum(['open', 'closed']),
}).partial();

router.post('/jobs', async (req, res) => {
  res.status(201).json({ job: await M.Job.create({ ...parse(zJob.required({ title: true }), req.body), recruiter: me(req) }) });
});
router.get('/jobs', async (req, res) => {
  const jobs = await M.Job.find({ recruiter: me(req) }).populate('requirements.skill', 'name').sort({ createdAt: -1 }).lean();
  const applications = await M.JobApplication.find({ job: { $in: jobs.map((j) => j._id) } }).populate('candidate', 'name');
  res.json({ jobs: jobs.map((j) => ({ ...j, applications: applications.filter((a) => String(a.job) === String(j._id)) })) });
});
router.put('/jobs/:id', async (req, res) => {
  res.json({ job: found(await M.Job.findOneAndUpdate({ _id: checkId(req.params.id), recruiter: me(req) }, parse(zJob, req.body), { returnDocument: 'after' })) });
});
router.put('/applications/:id', async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(['applied', 'reviewing', 'interview', 'offered', 'rejected']) }), req.body);
  const application = found(await M.JobApplication.findById(checkId(req.params.id)).populate('job'));
  if (String(application.job?.recruiter) !== String(me(req))) fail(404, 'Not found');
  application.status = status;
  await application.save();
  await notify(application.candidate, `Application for "${application.job.title}" is now: ${status}`, '/candidate/jobs');
  res.json({ message: 'Updated' });
});

/** A recruiter may see candidates who are public or who applied to one of their jobs. */
async function visibleIds(recruiter) {
  const jobs = await M.Job.find({ recruiter }).distinct('_id');
  const applied = await M.JobApplication.find({ job: { $in: jobs } }).distinct('candidate');
  const listed = await M.CandidateProfile.find({ 'visibility.public': true }).distinct('user');
  return [...listed, ...applied];
}

router.get('/candidates', async (req, res) => {
  const q = parse(z.object({
    skill: zId, category: zId, level: z.enum(['Beginner', 'Developing', 'Intermediate', 'Advanced', 'Expert']),
    minScore: z.coerce.number().min(0).max(100), minExperience: z.coerce.number().min(0),
    education: zText(100), location: zText(100), availability: z.enum(['immediate', 'notice', 'not_looking']),
    verifiedProject: z.enum(['true', 'false']), job: zId, page: z.coerce.number().int().min(1),
  }).partial(), Object.fromEntries(Object.entries(req.query).filter(([, v]) => v !== '')));

  let ids = new Set((await visibleIds(me(req))).map(String));
  const keep = (list) => { const set = new Set(list.map(String)); ids = new Set([...ids].filter((i) => set.has(i))); };

  // Score filters only match candidates who share their scores.
  if (q.minScore !== undefined || q.level) keep(await M.CandidateProfile.find({ 'visibility.scores': true }).distinct('user'));

  const requirements = [];
  if (q.skill || q.category || q.minScore !== undefined || q.level) {
    requirements.push({
      skill: q.skill ? [q.skill] : q.category ? await M.Skill.find({ category: q.category }).distinct('_id') : null,
      minScore: q.minScore, level: q.level,
    });
  }
  if (q.job) {
    const job = found(await M.Job.findOne({ _id: q.job, recruiter: me(req) }));
    job.requirements.forEach((r) => requirements.push({ skill: [r.skill], minScore: r.minScore }));
    keep(await M.CandidateProfile.find({ experienceYears: { $gte: job.minExperience } }).distinct('user'));
  }
  for (const r of requirements) {
    const filter = currentFilter();
    if (r.skill) filter.skill = { $in: r.skill };
    if (r.minScore !== undefined) filter.score = { $gte: r.minScore };
    if (r.level) filter.level = r.level;
    keep(await M.SkillRecord.find(filter).distinct('candidate'));
  }
  if (q.verifiedProject === 'true') keep(await M.Project.find({ status: 'verified' }).distinct('candidate'));

  const filter = { user: { $in: [...ids] } };
  const like = (s) => new RegExp(escapeRegex(s), 'i');
  if (q.education) filter.$or = [{ qualification: like(q.education) }, { college: like(q.education) }];
  if (q.location) filter.location = like(q.location);
  if (q.availability) filter.availability = q.availability;
  if (q.minExperience !== undefined) filter.experienceYears = { $gte: q.minExperience };

  const page = q.page ?? 1;
  const size = 12;
  const [profiles, total] = await Promise.all([
    M.CandidateProfile.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * size).limit(size),
    M.CandidateProfile.countDocuments(filter),
  ]);
  const candidates = await Promise.all(profiles.map(async (p) => ({ id: p.user, ...(await buildPassport(p)) })));
  res.json({ candidates, total, page, pages: Math.ceil(total / size) });
});

async function visibleProfile(req, id) {
  const ids = (await visibleIds(me(req))).map(String);
  if (!ids.includes(String(id))) fail(404, 'Candidate not available');
  return found(await M.CandidateProfile.findOne({ user: id }));
}

router.get('/candidates/:id', async (req, res) => {
  const profile = await visibleProfile(req, checkId(req.params.id));
  const passport = await buildPassport(profile);
  // Contact details are shared only after the candidate accepts an invitation.
  const accepted = await M.Invitation.exists({ recruiter: me(req), candidate: profile.user, status: 'accepted' });
  const contact = accepted ? { email: (await M.User.findById(profile.user)).email, phone: profile.phone } : null;
  res.json({ id: profile.user, ...passport, contact });
});

router.get('/shortlists', async (req, res) => {
  const list = await M.Shortlist.find({ recruiter: me(req) }).populate('candidate', 'name').populate('job', 'title').sort({ createdAt: -1 });
  res.json({ shortlists: list });
});
router.post('/shortlists', async (req, res) => {
  const body = parse(z.object({ candidate: zId, job: zId.optional() }), req.body);
  await visibleProfile(req, body.candidate);
  if (body.job) found(await M.Job.exists({ _id: body.job, recruiter: me(req) }));
  await M.Shortlist.updateOne({ recruiter: me(req), candidate: body.candidate }, body, { upsert: true });
  res.status(201).json({ message: 'Added to shortlist' });
});
router.put('/shortlists/:id', async (req, res) => {
  const body = parse(z.object({ stage: z.enum(['shortlisted', 'interviewing', 'offered', 'hired', 'rejected']), notes: zText(2000) }).partial(), req.body);
  found(await M.Shortlist.findOneAndUpdate({ _id: checkId(req.params.id), recruiter: me(req) }, body));
  res.json({ message: 'Updated' });
});
router.delete('/shortlists/:id', async (req, res) => {
  await M.Shortlist.deleteOne({ _id: checkId(req.params.id), recruiter: me(req) });
  res.json({ message: 'Removed' });
});

router.get('/invitations', async (req, res) => {
  res.json({ invitations: await M.Invitation.find({ recruiter: me(req) }).populate('candidate', 'name').populate('job', 'title').sort({ createdAt: -1 }) });
});
router.post('/invitations', async (req, res) => {
  const body = parse(z.object({ candidate: zId, job: zId.optional(), message: zText(2000).min(10), proposedAt: zDate.optional() }), req.body);
  await visibleProfile(req, body.candidate);
  if (body.job) found(await M.Job.exists({ _id: body.job, recruiter: me(req) }));
  if (await M.Invitation.exists({ recruiter: me(req), candidate: body.candidate, status: 'sent' })) fail(409, 'An invitation is already awaiting a reply');
  await M.Invitation.create({ ...body, recruiter: me(req) });
  const org = await M.Organization.findOne({ user: me(req) });
  await notify(body.candidate, `Interview invitation from ${org.name}`, '/candidate/invitations');
  res.status(201).json({ message: 'Invitation sent' });
});

export { levelFor };
export default router;
