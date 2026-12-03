import { describe, it, expect } from 'vitest';
import { loadEnv } from '../../src/config/env.js';

describe('platform admin environment configuration', () => {
  it('normalizes and parses the comma-separated admin allowlist', () => {
    const env = loadEnv({ PLATFORM_ADMIN_EMAILS: ' Admin@eme.example,second@eme.example ' });
    expect(env.platformAdminEmails).toEqual(['admin@eme.example', 'second@eme.example']);
  });

  it('rejects invalid addresses in the admin allowlist', () => {
    expect(() => loadEnv({ PLATFORM_ADMIN_EMAILS: 'not-an-email' }))
      .toThrow('PLATFORM_ADMIN_EMAILS must be a comma-separated list of valid email addresses');
  });

  it('disables ID encryption for blank or malformed optional keys', () => {
    expect(loadEnv({ PERSONAL_DATA_ENCRYPTION_KEY: '' }).PERSONAL_DATA_ENCRYPTION_KEY).toBeUndefined();
    expect(loadEnv({ PERSONAL_DATA_ENCRYPTION_KEY: 'not-a-32-byte-hex-key' })).toMatchObject({
      PERSONAL_DATA_ENCRYPTION_KEY: undefined,
      personalDataEncryptionKeyInvalid: true,
    });
  });

  it('requires HTTPS for production email verification links', () => {
    expect(() => loadEnv({ NODE_ENV: 'production', APP_BASE_URL: 'http://quoteflow.example' }))
      .toThrow('APP_BASE_URL must use HTTPS in production');
    expect(loadEnv({ NODE_ENV: 'production', APP_BASE_URL: 'https://quoteflow.example' }).isProd).toBe(true);
  });

  it('uses Render’s external URL for production origins when explicit URLs are omitted', () => {
    expect(loadEnv({
      NODE_ENV: 'production',
      RENDER_EXTERNAL_URL: 'https://eme-quoteflow.onrender.com',
    })).toMatchObject({
      APP_BASE_URL: 'https://eme-quoteflow.onrender.com',
      clientOrigins: ['https://eme-quoteflow.onrender.com'],
    });
  });

  it('treats a blank optional email sender as unconfigured', () => {
    expect(loadEnv({ EMAIL_FROM: '' }).EMAIL_FROM).toBeUndefined();
  });
});
