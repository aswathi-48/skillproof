import crypto from 'node:crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import { z } from 'zod';
import { config } from './config.js';
import { AuditLog, Notification } from './models.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => {
  throw new HttpError(status, message);
};

export const parse = (schema, data) => {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    fail(400, result.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
  }
  return result.data;
};

export const zId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');
export const zText = (max = 2000) => z.string().trim().max(max);
export const zUrl = z.union([
  z.literal(''),
  z.string().trim().max(300).regex(/^https?:\/\/[^\s]+$/i, 'Must be an http(s) URL'),
]);
export const zDate = z.union([z.literal('').transform(() => null), z.coerce.date(), z.null()]);

export const checkId = (value) => (mongoose.isValidObjectId(value) ? value : fail(404, 'Not found'));
export const found = (doc) => doc ?? fail(404, 'Not found');

export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = () => crypto.randomBytes(32).toString('hex');

export const notify = (user, message, link = '') => Notification.create({ user, message, link });
export const audit = (actor, action, target = '', detail) =>
  AuditLog.create({ actor, action, target: String(target), detail });

const transport = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;
export async function sendLink(to, subject, path) {
  const link = `${config.clientUrl}${path}`;
  if (transport) {
    await transport.sendMail({ from: config.mailFrom, to, subject, text: `${subject}:\n${link}` });
  } else if (process.env.NODE_ENV !== 'test') {
    console.log(`[mail] ${subject} for ${to}: ${link}`);
  }
  return config.showDevLinks ? link : undefined;
}
