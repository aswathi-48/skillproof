import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const prod = process.env.NODE_ENV === 'production';
if (prod && (process.env.JWT_SECRET || '').length < 32) {
  throw new Error('JWT_SECRET (32+ characters) is required in production');
}

export const config = {
  prod,
  port: Number(process.env.PORT || 5100),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/skillproof',
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex'),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3100',
  smtpUrl: process.env.SMTP_URL || '',
  mailFrom: process.env.MAIL_FROM || 'SkillProof <no-reply@skillproof.local>',
  // Returns verification/reset links in API responses. Never honoured in production.
  showDevLinks: !prod && process.env.DEV_SHOW_LINKS === 'true',
  uploadDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'uploads'),
};
