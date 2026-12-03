import { describe, it, expect, vi } from 'vitest';
import { createTenantContext } from '../../src/middleware/tenantContext.js';

const A = '64b7f0f0f0f0f0f0f0f0f0a1';
const B = '64b7f0f0f0f0f0f0f0f0f0b2';

function run(mw, req) {
  return new Promise((resolve) => mw(req, {}, (err) => resolve(err ?? null)));
}
const makeReq = (headers = {}, body = {}) => ({
  user: { id: 'u1' }, body,
  get: (h) => headers[h.toLowerCase()],
});

describe('tenantContext', () => {
  it('requires the X-Tenant-Id header', async () => {
    const mw = createTenantContext({ findMembership: vi.fn() });
    const err = await run(mw, makeReq());
    expect(err.code).toBe('TENANT_REQUIRED');
  });

  it('rejects malformed tenant ids before touching the database', async () => {
    const findMembership = vi.fn();
    const err = await run(createTenantContext({ findMembership }), makeReq({ 'x-tenant-id': 'nope' }));
    expect(err.code).toBe('INVALID_TENANT_ID');
    expect(findMembership).not.toHaveBeenCalled();
  });

  it('denies a user with no membership in the requested tenant (403)', async () => {
    const mw = createTenantContext({ findMembership: async () => null });
    const err = await run(mw, makeReq({ 'x-tenant-id': B }));
    expect(err.status).toBe(403);
    expect(err.code).toBe('NOT_A_MEMBER');
  });

  it('grants access only for the tenant with a membership and sets the role', async () => {
    const findMembership = async ({ tenantId }) => (tenantId === A
      ? { role: 'staff', tenantId: { status: 'active' } } : null);
    const mw = createTenantContext({ findMembership });
    const req = makeReq({ 'x-tenant-id': A });
    expect(await run(mw, req)).toBeNull();
    expect(req.tenant).toEqual({ id: A, role: 'staff' });
  });

  it('ignores a tenantId supplied in the request body', async () => {
    const findMembership = vi.fn(async ({ tenantId }) => (tenantId === A
      ? { role: 'viewer', tenantId: { status: 'active' } } : null));
    const mw = createTenantContext({ findMembership });
    const req = makeReq({ 'x-tenant-id': A }, { tenantId: B });
    await run(mw, req);
    expect(findMembership).toHaveBeenCalledWith({ userId: 'u1', tenantId: A });
    expect(req.tenant.id).toBe(A);
  });

  it('denies access to a suspended workspace even with an active membership', async () => {
    const findMembership = async () => ({ role: 'owner', tenantId: { status: 'suspended' } });
    const err = await run(createTenantContext({ findMembership }), makeReq({ 'x-tenant-id': A }));
    expect(err.status).toBe(403);
    expect(err.code).toBe('NOT_A_MEMBER');
  });

  it('pauses tenant APIs when the subscription grace period has ended', async () => {
    const findMembership = async () => ({ role: 'owner', tenantId: { status: 'active' } });
    const findSubscription = async () => ({ status: 'suspended' });
    const err = await run(
      createTenantContext({ findMembership, findSubscription }),
      makeReq({ 'x-tenant-id': A }),
    );
    expect(err.status).toBe(403);
    expect(err.code).toBe('SUBSCRIPTION_ACCESS_PAUSED');
  });
});
