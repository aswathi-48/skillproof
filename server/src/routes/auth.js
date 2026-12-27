import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { User, CandidateProfile, Organization } from '../models.js';
import { setSession, clearSession, currentUser, requireAuth } from '../auth.js';
import { parse, fail, sha256, randomToken, sendLink, audit, zText } from '../utils.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 50,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: { error: 'Too many attempts. Try again later.' },
});

export const zPassword = z.string().min(8, 'At least 8 characters').max(72)
  .regex(/[a-z]/i, 'Needs a letter').regex(/\d/, 'Needs a number');
const zEmail = z.string().trim().toLowerCase().email().max(200);

export const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role, status: u.status });

export async function createProfile(user, organizationName) {
  if (user.role === 'candidate') {
    const base = user.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidate';
    await CandidateProfile.create({ user: user._id, slug: `${base}-${randomToken().slice(0, 6)}` });
  } else if (user.role === 'recruiter' || user.role === 'institute') {
    await Organization.create({ user: user._id, name: organizationName || user.name });
  }
}

router.post('/register', limiter, async (req, res) => {
  const body = parse(z.object({
    name: zText(100).min(2),
    email: zEmail,
    password: zPassword,
    role: z.enum(['candidate', 'evaluator', 'recruiter', 'institute']),
    organizationName: zText(150).optional(),
  }), req.body);
  if (await User.exists({ email: body.email })) fail(409, 'An account with this email already exists');

  const token = randomToken();
  const user = await User.create({
    name: body.name,
    email: body.email,
    role: body.role,
    status: body.role === 'candidate' ? 'active' : 'pending',
    passwordHash: await bcrypt.hash(body.password, 12),
    verifyHash: sha256(token),
  });
  await createProfile(user, body.organizationName);
  const devLink = await sendLink(user.email, 'Verify your SkillProof email', `/verify-email?token=${token}`);
  res.status(201).json({ message: 'Account created. Check your email to verify it.', devLink });
});

router.post('/verify-email', limiter, async (req, res) => {
  const { token } = parse(z.object({ token: z.string().min(10).max(200) }), req.body);
  const user = await User.findOneAndUpdate(
    { verifyHash: sha256(token) },
    { emailVerified: true, $unset: { verifyHash: 1 } },
  );
  if (!user) fail(400, 'This verification link is invalid or already used');
  res.json({ message: 'Email verified. You can log in now.' });
});

router.post('/resend-verification', limiter, async (req, res) => {
  const { email } = parse(z.object({ email: zEmail }), req.body);
  const user = await User.findOne({ email, emailVerified: false });
  let devLink;
  if (user) {
    const token = randomToken();
    await User.updateOne({ _id: user._id }, { verifyHash: sha256(token) });
    devLink = await sendLink(email, 'Verify your SkillProof email', `/verify-email?token=${token}`);
  }
  res.json({ message: 'If that account needs verification, a link has been sent.', devLink });
});

router.post('/login', limiter, async (req, res) => {
  const body = parse(z.object({ email: zEmail, password: z.string().max(72) }), req.body);
  const user = await User.findOne({ email: body.email }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) fail(401, 'Incorrect email or password');
  if (!user.emailVerified) fail(403, 'Please verify your email before logging in');
  if (user.status === 'deactivated') fail(403, 'This account has been deactivated');
  setSession(res, user);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ message: 'Logged out' });
});

router.post('/forgot-password', limiter, async (req, res) => {
  const { email } = parse(z.object({ email: zEmail }), req.body);
  const user = await User.findOne({ email });
  let devLink;
  if (user) {
    const token = randomToken();
    await User.updateOne({ _id: user._id }, { resetHash: sha256(token), resetExpires: new Date(Date.now() + 3600_000) });
    devLink = await sendLink(email, 'Reset your SkillProof password', `/reset-password?token=${token}`);
  }
  res.json({ message: 'If that account exists, a reset link has been sent.', devLink });
});

router.post('/reset-password', limiter, async (req, res) => {
  const body = parse(z.object({ token: z.string().min(10).max(200), password: zPassword }), req.body);
  const user = await User.findOneAndUpdate(
    { resetHash: sha256(body.token), resetExpires: { $gt: new Date() } },
    {
      passwordHash: await bcrypt.hash(body.password, 12),
      emailVerified: true,
      $unset: { resetHash: 1, resetExpires: 1 },
      $inc: { tokenVersion: 1 },
    },
  );
  if (!user) fail(400, 'This reset link is invalid or has expired');
  await audit(user._id, 'password.reset', user._id);
  res.json({ message: 'Password updated. You can log in now.' });
});

router.post('/change-password', requireAuth, limiter, async (req, res) => {
  const body = parse(z.object({ currentPassword: z.string().max(72), password: zPassword }), req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(body.currentPassword, user.passwordHash))) fail(400, 'Current password is incorrect');
  user.passwordHash = await bcrypt.hash(body.password, 12);
  user.tokenVersion += 1;
  await user.save();
  setSession(res, user);
  await audit(user._id, 'password.change', user._id);
  res.json({ message: 'Password changed' });
});

router.get('/me', async (req, res) => {
  const user = await currentUser(req);
  res.json({ user: user ? publicUser(user) : null });
});

export default router;
