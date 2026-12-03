import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/eme_saas_dev'),
  CLIENT_ORIGINS: z.string().optional(),
  APP_BASE_URL: z.url().optional(),
  RENDER_EXTERNAL_URL: z.url().optional(),
  PLATFORM_ADMIN_EMAILS: z.string().default(''),
  RESEND_API_KEY: z.string().trim().optional(),
  EMAIL_FROM: z.preprocess(
    (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.string().trim().min(1).optional(),
  ),
  PERSONAL_DATA_ENCRYPTION_KEY: z.string().trim().optional(),
  SESSION_COOKIE_NAME: z.string().default('eme_sid'),
  SESSION_TTL_DAYS: z.coerce.number().int().positive().default(14),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
});

export function loadEnv(source = process.env) {
  const parsed = schema.parse(source);
  const appBaseUrl = parsed.APP_BASE_URL ?? parsed.RENDER_EXTERNAL_URL ?? 'http://localhost:5173';
  if (parsed.NODE_ENV === 'production' && new URL(appBaseUrl).protocol !== 'https:') {
    throw new Error('APP_BASE_URL must use HTTPS in production');
  }
  const encryptionKey = parsed.PERSONAL_DATA_ENCRYPTION_KEY || undefined;
  const personalDataEncryptionKeyValid = Boolean(encryptionKey && /^[a-fA-F0-9]{64}$/.test(encryptionKey));
  const clientOrigins = (parsed.CLIENT_ORIGINS ?? '')
    .split(',').map((origin) => origin.trim()).filter(Boolean);
  if (parsed.RENDER_EXTERNAL_URL) {
    const renderOrigin = new URL(parsed.RENDER_EXTERNAL_URL).origin;
    if (!clientOrigins.includes(renderOrigin)) clientOrigins.push(renderOrigin);
  }
  if (!clientOrigins.length && parsed.NODE_ENV !== 'production') clientOrigins.push('http://localhost:5173');
  const platformAdminEmails = parsed.PLATFORM_ADMIN_EMAILS.split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (platformAdminEmails.some((email) => !z.email().safeParse(email).success)) {
    throw new Error('PLATFORM_ADMIN_EMAILS must be a comma-separated list of valid email addresses');
  }
  return {
    ...parsed,
    PERSONAL_DATA_ENCRYPTION_KEY: personalDataEncryptionKeyValid ? encryptionKey : undefined,
    personalDataEncryptionKeyInvalid: Boolean(encryptionKey && !personalDataEncryptionKeyValid),
    APP_BASE_URL: appBaseUrl.replace(/\/+$/, ''),
    isProd: parsed.NODE_ENV === 'production',
    clientOrigins,
    platformAdminEmails,
    trustProxy: parsed.TRUST_PROXY === 'true',
  };
}
