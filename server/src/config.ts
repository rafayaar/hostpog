function env(name: string, fallback?: string) {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

export const config = {
  port: Number(env('PORT', '8080')),
  host: env('HOST', '0.0.0.0')!,
  databaseUrl: env('DATABASE_URL', 'postgres://hostpog:hostpog@localhost:5432/hostpog')!,
  // Empty means: generate one on first start and store it in the database (see ensureSecretKey).
  secretKey: env('SECRET_KEY', '')!,
  cookieSecure: env('COOKIE_SECURE', 'auto'),
  recordingRetentionDays: Number(env('RECORDING_RETENTION_DAYS', '30')),
  isProd: env('NODE_ENV') === 'production',
};
