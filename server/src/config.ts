import { randomBytes } from 'node:crypto';

function env(name: string, fallback?: string) {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

const secret = env('SECRET_KEY');
if (!secret) {
  console.warn('[hostpog] SECRET_KEY is not set. Using a random key, so logins reset on every restart. Set SECRET_KEY in .env.');
}

export const config = {
  port: Number(env('PORT', '8080')),
  host: env('HOST', '0.0.0.0')!,
  databaseUrl: env('DATABASE_URL', 'postgres://hostpog:hostpog@localhost:5432/hostpog')!,
  secretKey: secret || randomBytes(32).toString('hex'),
  publicUrl: env('PUBLIC_URL'),
  cookieSecure: env('COOKIE_SECURE', 'auto'),
  recordingRetentionDays: Number(env('RECORDING_RETENTION_DAYS', '30')),
  isProd: env('NODE_ENV') === 'production',
};
