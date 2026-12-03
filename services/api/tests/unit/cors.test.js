import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { loadEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';

const app = createApp({
  env: loadEnv({ NODE_ENV: 'test', CLIENT_ORIGINS: 'https://quoteflow.example' }),
  enableRateLimit: false,
});

describe('credentialed CORS', () => {
  it('allows only configured origins and supports credentialed preflight requests', async () => {
    const allowed = await request(app).options('/api/v1/auth/login')
      .set('Origin', 'https://quoteflow.example')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-tenant-id');
    expect(allowed.status).toBe(204);
    expect(allowed.headers['access-control-allow-origin']).toBe('https://quoteflow.example');
    expect(allowed.headers['access-control-allow-credentials']).toBe('true');

    const denied = await request(app).options('/api/v1/auth/login')
      .set('Origin', 'https://untrusted.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(denied.status).toBe(403);
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
});
