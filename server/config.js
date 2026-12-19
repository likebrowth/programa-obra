import path from 'node:path';
import crypto from 'node:crypto';
import { ADMIN_EMAILS_DEFAULT } from '../shared/catalogo.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve('data');

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.warn('[config] ⚠️  JWT_SECRET no está definido: se generó uno temporal (las sesiones se cerrarán al reiniciar).');
}

export const config = {
  port: Number(process.env.PORT || 3000),
  env: process.env.NODE_ENV || 'development',
  dataDir: DATA_DIR,
  dbPath: process.env.DB_PATH || path.join(DATA_DIR, 'casas10x.db'),
  uploadDir: process.env.UPLOAD_DIR || path.join(DATA_DIR, 'uploads'),
  jwtSecret: process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex'),
  sessionHours: Number(process.env.SESSION_HOURS || 24 * 14),
  adminEmails: (process.env.ADMIN_EMAILS || ADMIN_EMAILS_DEFAULT.join(','))
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
  appUrl: process.env.APP_URL || '',
  timezone: process.env.TZ_APP || 'America/Hermosillo',
  resendKey: process.env.RESEND_API_KEY,
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.EMAIL_FROM || process.env.SMTP_FROM || 'Casas 10X Obra <no-reply@casas10x.com>',
  },
  s3: {
    bucket: process.env.S3_BUCKET,
    region: process.env.S3_REGION || 'auto',
    endpoint: process.env.S3_ENDPOINT,
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  },
};
