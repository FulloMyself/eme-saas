import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { loadEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';

let app;
let frontendDist;

beforeAll(async () => {
  frontendDist = await mkdtemp(path.join(tmpdir(), 'quoteflow-dist-'));
  await writeFile(path.join(frontendDist, 'index.html'), '<!doctype html><title>QuoteFlow test</title>');
  await writeFile(path.join(frontendDist, 'app.js'), 'window.ready = true;');
  app = createApp({ env: loadEnv({ NODE_ENV: 'test' }), frontendDist });
});

afterAll(async () => {
  if (frontendDist) await rm(frontendDist, { recursive: true, force: true });
});

describe('full-stack static frontend serving', () => {
  it('serves frontend assets and SPA routes while leaving API paths as API responses', async () => {
    const page = await request(app).get('/profile');
    expect(page.status).toBe(200);
    expect(page.text).toContain('QuoteFlow test');

    const asset = await request(app).get('/app.js');
    expect(asset.status).toBe(200);
    expect(asset.text).toContain('window.ready');

    const missingApi = await request(app).get('/api/v1/not-a-route');
    expect(missingApi.status).toBe(404);
    expect(missingApi.headers['content-type']).toContain('application/json');
  });
});
