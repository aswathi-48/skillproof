import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { User } from './models.js';
import { fail } from './utils.js';

export const COOKIE = 'sp_token';
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.prod, path: '/' };

export function setSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.tokenVersion }, config.jwtSecret, { expiresIn: '7d' });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: 7 * 864e5 });
}
export const clearSession = (res) => res.clearCookie(COOKIE, cookieOptions);

export async function currentUser(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub);
  if (!user || user.status === 'deactivated' || user.tokenVersion !== payload.v) return null;
  return user;
}

export async function requireAuth(req, res, next) {
  req.user = await currentUser(req);
  if (!req.user) fail(401, 'Please log in');
  next();
}

/** Signed in, one of the roles, and approved (pending accounts are blocked). */
export const requireRole = (...roles) => [
  requireAuth,
  (req, res, next) => {
    if (!roles.includes(req.user.role)) fail(403, 'You do not have access to this resource');
    if (req.user.status !== 'active') fail(403, 'Your account is awaiting administrator approval');
    next();
  },
];
