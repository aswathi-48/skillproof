import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import { rateLimit } from 'express-rate-limit';
import { config } from './config.js';
import { CandidateProfile, Skill, SkillCategory, Notification } from './models.js';
import { requireAuth } from './auth.js';
import { buildPassport } from './services/passport.js';
import { found, checkId } from './utils.js';
import auth from './routes/auth.js';
import candidate from './routes/candidate.js';
import { assessments, attempts } from './routes/assessments.js';
import { projects, evaluator } from './routes/projects.js';
import recruiter, { organization } from './routes/recruiter.js';
import institute from './routes/institute.js';
import admin, { authoring } from './routes/admin.js';

export const app = express();
app.set('trust proxy', 'loopback');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(rateLimit({
  windowMs: 60_000, limit: 600, standardHeaders: true, legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
}));

// Cross-site protection on top of the SameSite cookie.
app.use((req, res, next) => {
  const origin = req.get('origin');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && origin && origin !== config.clientUrl) {
    return res.status(403).json({ error: 'Request origin not allowed' });
  }
  next();
});

const api = express.Router();
api.get('/health', (req, res) => res.json({ ok: true }));
api.use('/files', express.static(path.join(config.uploadDir, 'public'), { index: false }));

api.get('/catalogue', async (req, res) => {
  const [categories, skills] = await Promise.all([
    SkillCategory.find().sort({ name: 1 }),
    Skill.find({ active: true }).sort({ name: 1 }),
  ]);
  res.json({ categories, skills });
});

api.get('/passport/:slug', async (req, res) => {
  const profile = found(await CandidateProfile.findOne({ slug: String(req.params.slug), 'visibility.public': true }));
  res.json({ passport: await buildPassport(profile) });
});

api.get('/notifications', requireAuth, async (req, res) => {
  const notifications = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50);
  res.json({ notifications, unread: await Notification.countDocuments({ user: req.user._id, read: false }) });
});
api.post('/notifications/read', requireAuth, async (req, res) => {
  await Notification.updateMany({ user: req.user._id }, { read: true });
  res.json({ message: 'Marked as read' });
});
api.delete('/notifications/:id', requireAuth, async (req, res) => {
  await Notification.deleteOne({ _id: checkId(req.params.id), user: req.user._id });
  res.json({ message: 'Removed' });
});

api.use('/auth', auth);
api.use('/candidate', candidate);
api.use('/assessments', assessments);
api.use('/attempts', attempts);
api.use('/projects', projects);
api.use('/evaluator', evaluator);
api.use('/authoring', authoring);
api.use('/organization', organization);
api.use('/recruiter', recruiter);
api.use('/institute', institute);
api.use('/admin', admin);
app.use('/api/v1', api);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((error, req, res, next) => {
  const status = error.status || error.statusCode || (error.code === 11000 ? 409 : error.name === 'MulterError' ? 400 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong' : error.code === 11000 ? 'Already exists' : error.message });
});
