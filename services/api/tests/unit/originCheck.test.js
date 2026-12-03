import { describe, it, expect } from 'vitest';
import { originCheck } from '../../src/middleware/originCheck.js';

const run = (method, headers) => new Promise((resolve) => {
  const req = { method, get: (h) => headers[h.toLowerCase()] };
  originCheck(['https://app.example.co.za'])(req, {}, (err) => resolve(err ?? null));
});

describe('originCheck (CSRF defence)', () => {
  it('allows safe methods without an origin', async () => expect(await run('GET', {})).toBeNull());
  it('blocks POST without an origin', async () => expect((await run('POST', {})).code).toBe('BAD_ORIGIN'));
  it('blocks POST from a foreign origin', async () =>
    expect((await run('POST', { origin: 'https://evil.example' })).code).toBe('BAD_ORIGIN'));
  it('allows POST from an allow-listed origin', async () =>
    expect(await run('POST', { origin: 'https://app.example.co.za' })).toBeNull());
  it('falls back to the Referer origin', async () =>
    expect(await run('DELETE', { referer: 'https://app.example.co.za/x/y' })).toBeNull());
});
