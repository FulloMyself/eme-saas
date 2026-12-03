import { describe, it, expect, vi } from 'vitest';
import { createRequirePlatformAdmin } from '../../src/middleware/requirePlatformAdmin.js';

function run(middleware, req) {
  return new Promise((resolve) => middleware(req, {}, (error) => resolve(error ?? null)));
}

describe('requirePlatformAdmin', () => {
  it('allows only an email in the normalized platform allowlist', async () => {
    const middleware = createRequirePlatformAdmin(['Owner@eme.example']);
    const next = vi.fn();
    middleware({ user: { email: 'owner@eme.example' } }, {}, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('denies tenant users who are not explicitly allowlisted', async () => {
    const error = await run(
      createRequirePlatformAdmin(['owner@eme.example']),
      { user: { email: 'workspace-owner@example.com' } },
    );
    expect(error.status).toBe(403);
    expect(error.code).toBe('PLATFORM_ADMIN_REQUIRED');
  });

  it('denies unauthenticated requests', async () => {
    const error = await run(createRequirePlatformAdmin(['owner@eme.example']), {});
    expect(error.status).toBe(403);
  });
});
