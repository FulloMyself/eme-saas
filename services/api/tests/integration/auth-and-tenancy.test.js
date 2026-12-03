import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import bcrypt from 'bcryptjs';
import { loadEnv } from '../../src/config/env.js';
import { createApp } from '../../src/app.js';
import { Membership } from '../../src/modules/memberships/membership.model.js';
import { User } from '../../src/modules/users/user.model.js';
import { Subscription } from '../../src/modules/billing/subscription.model.js';

const ORIGIN = 'http://localhost:5173';
let replSet; let app;
let verificationMessage;

const post = (path, body, cookie) => {
  const r = request(app).post(path).set('Origin', ORIGIN).send(body);
  return cookie ? r.set('Cookie', cookie) : r;
};

async function signUp(tag) {
  const res = await post('/api/v1/auth/register', {
    name: `User ${tag}`, email: `${tag}@example.co.za`, password: 'correct-horse-battery', businessName: `Business ${tag}`,
  });
  return { res, cookie: res.headers['set-cookie']?.[0]?.split(';')[0], tenantId: res.body.tenantId };
}

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const env = loadEnv({
    NODE_ENV: 'test',
    MONGODB_URI: replSet.getUri(),
    CLIENT_ORIGINS: ORIGIN,
    BCRYPT_ROUNDS: '4',
    PLATFORM_ADMIN_EMAILS: 'platform-admin@example.co.za',
    PERSONAL_DATA_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    RESEND_API_KEY: 'test-resend-key',
    EMAIL_FROM: 'QuoteFlow <no-reply@test.example>',
  });
  await mongoose.connect(env.MONGODB_URI);
  await mongoose.syncIndexes();
  app = createApp({
    env,
    enableRateLimit: false,
    emailSender: async (message) => { verificationMessage = message; },
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

describe('registration and sessions', () => {
  it('registers a business owner and sets an HttpOnly session cookie', async () => {
    const { res } = await signUp('owner1');
    expect(res.status).toBe(201);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('rejects duplicate emails and weak passwords', async () => {
    await signUp('dupe');
    expect((await signUp('dupe')).res.status).toBe(409);
    const weak = await post('/api/v1/auth/register', { name: 'x', email: 'weak@example.co.za', password: 'short', businessName: 'b' });
    expect(weak.status).toBe(400);
  });

  it('logs in, returns memberships, and logout revokes the session', async () => {
    await signUp('login1');
    const login = await post('/api/v1/auth/login', { email: 'login1@example.co.za', password: 'correct-horse-battery' });
    expect(login.status).toBe(200);
    expect(login.body.memberships[0].role).toBe('owner');
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(200);
    expect((await post('/api/v1/auth/logout', {}, cookie)).status).toBe(204);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', cookie)).status).toBe(401);
  });

  it('gives the same error for wrong password and unknown email', async () => {
    const a = await post('/api/v1/auth/login', { email: 'login1@example.co.za', password: 'wrong-password-1' });
    const b = await post('/api/v1/auth/login', { email: 'nobody@example.co.za', password: 'wrong-password-1' });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it('blocks state-changing requests from a foreign origin', async () => {
    const res = await request(app).post('/api/v1/auth/login').set('Origin', 'https://evil.example')
      .send({ email: 'login1@example.co.za', password: 'correct-horse-battery' });
    expect(res.status).toBe(403);
  });
});

describe('tenant isolation', () => {
  it('requires authentication', async () => {
    const res = await request(app).get('/api/v1/tenant').set('X-Tenant-Id', '64b7f0f0f0f0f0f0f0f0f0a1');
    expect(res.status).toBe(401);
  });

  it('lets a member read and update their own business', async () => {
    const a = await signUp('tenantA');
    const get = await request(app).get('/api/v1/tenant').set('Cookie', a.cookie).set('X-Tenant-Id', a.tenantId);
    expect(get.status).toBe(200);
    expect(get.body.tenant.name).toBe('Business tenantA');
    const patch = await request(app).patch('/api/v1/tenant').set('Origin', ORIGIN).set('Cookie', a.cookie)
      .set('X-Tenant-Id', a.tenantId).send({ vatNumber: '4123456789' });
    expect(patch.status).toBe(200);
  });

  it("denies user A access to business B's data (read and write)", async () => {
    const a = await signUp('isoA');
    const b = await signUp('isoB');
    const read = await request(app).get('/api/v1/tenant').set('Cookie', a.cookie).set('X-Tenant-Id', b.tenantId);
    expect(read.status).toBe(403);
    const write = await request(app).patch('/api/v1/tenant').set('Origin', ORIGIN).set('Cookie', a.cookie)
      .set('X-Tenant-Id', b.tenantId).send({ name: 'Hijacked' });
    expect(write.status).toBe(403);
    const still = await request(app).get('/api/v1/tenant').set('Cookie', b.cookie).set('X-Tenant-Id', b.tenantId);
    expect(still.body.tenant.name).toBe('Business isoB');
  });

  it('treats a non-existent tenant exactly like someone else\'s tenant', async () => {
    const a = await signUp('enumA');
    const res = await request(app).get('/api/v1/tenant').set('Cookie', a.cookie).set('X-Tenant-Id', '64b7f0f0f0f0f0f0f0f0f0ff');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NOT_A_MEMBER');
  });
});

describe('tenant profile settings', () => {
  it('updates personal details, encrypts and locks the ID, and validates immutable CIPC data', async () => {
    const owner = await signUp('profileOwner');
    const initial = await request(app).get('/api/v1/profile').set('Cookie', owner.cookie);
    expect(initial.status).toBe(200);
    expect(initial.body.data.identity).toMatchObject({ isSet: false, encryptionConfigured: true });

    const personal = await request(app).patch('/api/v1/profile')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie)
      .send({ name: 'Updated Owner', phone: '+27 82 555 0100' });
    expect(personal.status).toBe(200);
    expect(personal.body.data).toMatchObject({ name: 'Updated Owner', phone: '+27 82 555 0100' });

    const idNumber = '8001015009087';
    const savedId = await request(app).post('/api/v1/profile/identity-number')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).send({ idNumber });
    expect(savedId.status).toBe(201);
    expect(savedId.body).not.toHaveProperty('data.idNumber');
    const userId = (await request(app).get('/api/v1/auth/me').set('Cookie', owner.cookie)).body.user.id;
    const userRecord = await User.findById(userId).select('+personalIdNumberEncrypted').lean();
    expect(userRecord.personalIdNumberEncrypted).not.toContain(idNumber);
    expect((await request(app).get('/api/v1/profile').set('Cookie', owner.cookie))
      .body.data.identity.isSet).toBe(true);
    const lockedId = await request(app).post('/api/v1/profile/identity-number')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).send({ idNumber });
    expect(lockedId.status).toBe(409);
    const invalidId = await request(app).post('/api/v1/profile/identity-number')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).send({ idNumber: '8001325009087' });
    expect(invalidId.status).toBe(400);

    const validBusiness = await request(app).patch('/api/v1/tenant')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ registrationNumber: 'CK2024/123456/23', businessAddress: { city: 'Cape Town', country: 'South Africa' } });
    expect(validBusiness.status).toBe(200);
    expect(validBusiness.body.tenant.registrationNumber).toBe('CK2024/123456/23');
    expect(validBusiness.body.tenant.businessAddress.city).toBe('Cape Town');
    const changedBusinessNumber = await request(app).patch('/api/v1/tenant')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ registrationNumber: '2024/123456/07' });
    expect(changedBusinessNumber.status).toBe(409);
    const invalidBusinessNumber = await request(app).patch('/api/v1/tenant')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ registrationNumber: 'CIPC-123456' });
    expect(invalidBusinessNumber.status).toBe(400);

    await Membership.updateOne({ tenantId: owner.tenantId }, { $set: { role: 'staff' } });
    const deniedSharedEdit = await request(app).patch('/api/v1/tenant')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ name: 'Staff cannot edit shared business profile' });
    expect(deniedSharedEdit.status).toBe(403);
    const allowedPersonalEdit = await request(app).patch('/api/v1/profile')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).send({ phone: '+27 82 555 0101' });
    expect(allowedPersonalEdit.status).toBe(200);
  });

  it('requires a current password and verifies a new login email before changing it', async () => {
    const owner = await signUp('emailChange');
    verificationMessage = undefined;
    const reservedAddress = await request(app).post('/api/v1/profile/email-change')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie)
      .send({ email: 'platform-admin@example.co.za', currentPassword: 'correct-horse-battery' });
    expect(reservedAddress.status).toBe(409);
    const wrongPassword = await request(app).post('/api/v1/profile/email-change')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie)
      .send({ email: 'new-email@example.co.za', currentPassword: 'wrong-password' });
    expect(wrongPassword.status).toBe(400);
    const requestChange = await request(app).post('/api/v1/profile/email-change')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie)
      .send({ email: 'new-email@example.co.za', currentPassword: 'correct-horse-battery' });
    expect(requestChange.status).toBe(202);
    expect(verificationMessage.to).toBe('new-email@example.co.za');
    const token = new URL(verificationMessage.verificationUrl).searchParams.get('token');
    const beforeVerification = await request(app).get('/api/v1/auth/me').set('Cookie', owner.cookie);
    expect(beforeVerification.body.user.email).toBe('emailchange@example.co.za');
    const verified = await request(app).post('/api/v1/profile/verify-email-change')
      .set('Origin', ORIGIN).send({ token });
    expect(verified.status).toBe(200);
    expect(verified.body.data.email).toBe('new-email@example.co.za');
    const replay = await request(app).post('/api/v1/profile/verify-email-change')
      .set('Origin', ORIGIN).send({ token });
    expect(replay.status).toBe(400);
  });
});

describe('EME platform administration', () => {
  it('lets only the allowlisted admin manage workspaces and user access', async () => {
    const adminRegistration = await post('/api/v1/auth/register', {
      name: 'Platform Admin',
      email: 'platform-admin@example.co.za',
      password: 'correct-horse-battery',
      businessName: 'This tenant must not be created',
    });
    expect(adminRegistration.status).toBe(409);
    expect(adminRegistration.body.error.code).toBe('PLATFORM_ADMIN_SEED_REQUIRED');
    await User.create({
      name: 'Platform Admin',
      email: 'platform-admin@example.co.za',
      passwordHash: await bcrypt.hash('correct-horse-battery', 4),
    });
    const adminLogin = await post('/api/v1/auth/login', {
      email: 'platform-admin@example.co.za',
      password: 'correct-horse-battery',
    });
    expect(adminLogin.status).toBe(200);
    const platformAdmin = { cookie: adminLogin.headers['set-cookie'][0].split(';')[0] };
    const customer = await signUp('platformTarget');
    const adminMe = await request(app).get('/api/v1/auth/me').set('Cookie', platformAdmin.cookie);
    const customerMe = await request(app).get('/api/v1/auth/me').set('Cookie', customer.cookie);
    expect(adminMe.body.user.platformAdmin).toBe(true);
    expect(adminMe.body.memberships).toEqual([]);
    expect((await request(app).get('/api/v1/profile').set('Cookie', platformAdmin.cookie)).status).toBe(403);
    expect(customerMe.body.user.platformAdmin).toBe(false);

    const denied = await request(app).get('/api/v1/platform-admin/overview').set('Cookie', customer.cookie);
    expect(denied.status).toBe(403);
    const overview = await request(app).get('/api/v1/platform-admin/overview').set('Cookie', platformAdmin.cookie);
    expect(overview.status).toBe(200);
    expect(overview.body.data.tenantCount).toBeGreaterThanOrEqual(1);
    const blockedTenantAccess = await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', platformAdmin.cookie).set('X-Tenant-Id', customer.tenantId);
    expect(blockedTenantAccess.status).toBe(403);

    const disableSelf = await request(app).patch(`/api/v1/platform-admin/users/${adminMe.body.user.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie)
      .send({ status: 'disabled' });
    expect(disableSelf.status).toBe(403);

    const disable = await request(app).patch(`/api/v1/platform-admin/users/${customerMe.body.user.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie)
      .send({ status: 'disabled' });
    expect(disable.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', customer.cookie)).status).toBe(401);

    const reactivateUser = await request(app).patch(`/api/v1/platform-admin/users/${customerMe.body.user.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie)
      .send({ status: 'active' });
    expect(reactivateUser.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me').set('Cookie', customer.cookie)).status).toBe(401);
    const login = await post('/api/v1/auth/login', {
      email: customerMe.body.user.email, password: 'correct-horse-battery',
    });
    expect(login.status).toBe(200);
    const reactivatedCookie = login.headers['set-cookie'][0].split(';')[0];

    const suspendWorkspace = await request(app).patch(`/api/v1/platform-admin/tenants/${customer.tenantId}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie)
      .send({ status: 'suspended' });
    expect(suspendWorkspace.status).toBe(200);
    const suspendedMe = await request(app).get('/api/v1/auth/me').set('Cookie', reactivatedCookie);
    expect(suspendedMe.body.memberships[0].tenantStatus).toBe('suspended');
    const blockedWorkspace = await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId);
    expect(blockedWorkspace.status).toBe(403);

    const reactivateWorkspace = await request(app).patch(`/api/v1/platform-admin/tenants/${customer.tenantId}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie)
      .send({ status: 'active' });
    expect(reactivateWorkspace.status).toBe(200);
    const restoredWorkspace = await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId);
    expect(restoredWorkspace.status).toBe(200);

    const deniedBilling = await request(app).get('/api/v1/platform-admin/billing').set('Cookie', reactivatedCookie);
    expect(deniedBilling.status).toBe(403);
    const initializedPlans = await request(app).post('/api/v1/platform-admin/billing/plans/initialize')
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie);
    expect(initializedPlans.status).toBe(201);
    expect(initializedPlans.body.data).toHaveLength(5);
    expect(initializedPlans.body.data.filter((plan) => plan.priceMinor > 0).every((plan) => plan.status === 'draft')).toBe(true);

    const billingList = await request(app).get('/api/v1/platform-admin/billing')
      .set('Cookie', platformAdmin.cookie);
    expect(billingList.status).toBe(200);
    const customerSubscription = billingList.body.data.subscriptions.find((item) => item.tenantId === customer.tenantId);
    expect(customerSubscription.status).toBe('trialing');
    const paidPlan = billingList.body.data.plans.find((plan) => plan.code === 'starter');
    const paymentInput = {
      planId: paidPlan.id,
      amountMinor: 9900,
      reference: 'BANK-BILLING-001',
      idempotencyKey: 'platform-billing-key-001',
    };
    const payment = await request(app).post(`/api/v1/platform-admin/billing/subscriptions/${customerSubscription.id}/payments`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie).send(paymentInput);
    expect(payment.status).toBe(201);
    const retry = await request(app).post(`/api/v1/platform-admin/billing/subscriptions/${customerSubscription.id}/payments`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie).send(paymentInput);
    expect(retry.status).toBe(200);

    const tenantBilling = await request(app).get('/api/v1/billing')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId);
    expect(tenantBilling.status).toBe(200);
    expect(tenantBilling.body.data.subscription.status).toBe('active');
    expect(tenantBilling.body.data.payments).toHaveLength(1);
    const tenantPlans = await request(app).get('/api/v1/billing/plans')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId);
    expect(tenantPlans.status).toBe(200);
    expect(tenantPlans.body.data.every((plan) => plan.status === 'draft' && plan.isPublic === false)).toBe(true);
    const planRequest = await request(app).post('/api/v1/billing/plan-requests')
      .set('Origin', ORIGIN).set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId)
      .send({ planCode: 'professional' });
    expect(planRequest.status).toBe(202);
    expect(planRequest.body.data).toMatchObject({ status: 'pending', planCode: 'professional' });
    const unchangedBilling = await request(app).get('/api/v1/billing')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId);
    expect(unchangedBilling.body.data.subscription.plan.code).toBe('starter');
    expect(unchangedBilling.body.data.payments).toHaveLength(1);
    const billingAfterRequest = await request(app).get('/api/v1/platform-admin/billing')
      .set('Cookie', platformAdmin.cookie);
    expect(billingAfterRequest.body.data.recentPlanRequests[0]).toMatchObject({
      tenantName: 'Business platformTarget',
      planCode: 'professional',
    });

    const markPastDue = await request(app).patch(`/api/v1/platform-admin/billing/subscriptions/${customerSubscription.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie).send({ status: 'past_due' });
    expect(markPastDue.status).toBe(200);
    expect(new Date(markPastDue.body.data.graceEndsAt).getTime()).toBeGreaterThan(Date.now());
    const suspendSubscription = await request(app).patch(`/api/v1/platform-admin/billing/subscriptions/${customerSubscription.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie).send({ status: 'suspended' });
    expect(suspendSubscription.status).toBe(200);
    expect((await request(app).get('/api/v1/billing')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId)).status).toBe(200);
    expect((await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', reactivatedCookie).set('X-Tenant-Id', customer.tenantId)).status).toBe(403);

    const unassigned = await signUp('unassignedBilling');
    await Subscription.updateOne(
      { tenantId: unassigned.tenantId, productCode: 'quoteflow', isCurrent: true },
      { $set: { isCurrent: false } },
    );
    const startTrial = await request(app).post(`/api/v1/platform-admin/billing/tenants/${unassigned.tenantId}/trial`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie);
    expect(startTrial.status).toBe(201);
    expect(startTrial.body.data.status).toBe('trialing');
    const duplicateTrial = await request(app).post(`/api/v1/platform-admin/billing/tenants/${unassigned.tenantId}/trial`)
      .set('Origin', ORIGIN).set('Cookie', platformAdmin.cookie);
    expect(duplicateTrial.status).toBe(409);
  });
});

describe('QuoteFlow customer and catalogue APIs', () => {
  it('creates and lists tenant-scoped customers and catalogue items', async () => {
    const owner = await signUp('quoteFlow');
    const customerCreate = await request(app).post('/api/v1/quoteflow/customers')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({
        customerType: 'business',
        displayName: 'Example Client',
        email: 'client@example.co.za',
        phone: '+27 11 555 0100',
        billingAddress: { line1: '12 Main Road', city: 'Cape Town', country: 'South Africa' },
        deliveryAddress: { line1: '8 Market Street', city: 'Cape Town', country: 'South Africa' },
      });
    expect(customerCreate.status).toBe(201);
    expect(customerCreate.body.data.tenantId).toBe(owner.tenantId);
    expect(customerCreate.body.data.billingAddress.city).toBe('Cape Town');
    expect(customerCreate.body.data.deliveryAddress.line1).toBe('8 Market Street');

    const customerList = await request(app).get('/api/v1/quoteflow/customers')
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(customerList.status).toBe(200);
    expect(customerList.body.data).toHaveLength(1);

    const catalogueCreate = await request(app).post('/api/v1/quoteflow/catalogue/items')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ itemType: 'service', code: 'CONSULT', name: 'Consulting', unit: 'hour', unitPriceMinor: 125000 });
    expect(catalogueCreate.status).toBe(201);
    expect(catalogueCreate.body.data.currency).toBe('ZAR');
    const cataloguePdf = await request(app).get('/api/v1/quoteflow/catalogue/items/share-pdf')
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(cataloguePdf.status).toBe(200);
    expect(cataloguePdf.headers['content-type']).toMatch(/application\/pdf/);
    expect(cataloguePdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    const selectedPdf = await request(app).get(`/api/v1/quoteflow/catalogue/items/share-pdf?ids=${catalogueCreate.body.data.id}`)
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(selectedPdf.status).toBe(200);
    expect(selectedPdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    const duplicate = await request(app).post('/api/v1/quoteflow/catalogue/items')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ itemType: 'service', code: 'CONSULT', name: 'Duplicate code', unitPriceMinor: 1 });
    expect(duplicate.status).toBe(409);
  });

  it('denies cross-tenant reads and writes of QuoteFlow records', async () => {
    const a = await signUp('quoteA');
    const b = await signUp('quoteB');
    const created = await request(app).post('/api/v1/quoteflow/customers')
      .set('Origin', ORIGIN).set('Cookie', a.cookie).set('X-Tenant-Id', a.tenantId)
      .send({ customerType: 'individual', displayName: 'Private Customer' });
    const privateItem = await request(app).post('/api/v1/quoteflow/catalogue/items')
      .set('Origin', ORIGIN).set('Cookie', b.cookie).set('X-Tenant-Id', b.tenantId)
      .send({ itemType: 'product', name: 'Private catalogue item', unitPriceMinor: 5000 });
    const privatePdf = await request(app).get(`/api/v1/quoteflow/catalogue/items/share-pdf?ids=${privateItem.body.data.id}`)
      .set('Cookie', a.cookie).set('X-Tenant-Id', a.tenantId);
    expect(privatePdf.status).toBe(404);

    const read = await request(app).get(`/api/v1/quoteflow/customers/${created.body.data.id}`)
      .set('Cookie', b.cookie).set('X-Tenant-Id', b.tenantId);
    expect(read.status).toBe(404);

    const write = await request(app).patch(`/api/v1/quoteflow/customers/${created.body.data.id}`)
      .set('Origin', ORIGIN).set('Cookie', b.cookie).set('X-Tenant-Id', b.tenantId)
      .send({ displayName: 'Hijacked' });
    expect(write.status).toBe(404);

    const dashboard = await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', b.cookie).set('X-Tenant-Id', b.tenantId);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.customerCount).toBe(0);
    expect(dashboard.body.data.recentActivity).toEqual([]);
  });
});

describe('QuoteFlow quotations', () => {
  it('creates, lists, and transitions a tenant quotation', async () => {
    const owner = await signUp('quoteDoc');
    const customer = await request(app).post('/api/v1/quoteflow/customers')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ customerType: 'business', displayName: 'Quotation Customer' });
    expect(customer.status).toBe(201);

    const created = await request(app).post('/api/v1/quoteflow/quotations')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({
        customerId: customer.body.data.id,
        issueDate: '2026-12-03',
        validUntil: '2026-12-31',
        discountMinor: 500,
        lines: [{
          description: 'Installation service',
          quantity: 2.5,
          unitPriceMinor: 10000,
          discountMinor: 1000,
          taxRateBps: 1500,
        }],
      });
    expect(created.status).toBe(201);
    expect(created.body.data.quotationNumber).toMatch(/^Q-\d{4}-0001$/);
    expect(created.body.data.totalMinor).toBe(27100);

    const updated = await request(app).patch(`/api/v1/quoteflow/quotations/${created.body.data.id}`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ notes: 'Updated before sending', lines: [{ description: 'Revised installation', quantity: 3, unitPriceMinor: 20000 }] });
    expect(updated.status).toBe(200);
    expect(updated.body.data.totalMinor).toBe(59500);
    expect(updated.body.data.notes).toBe('Updated before sending');
    expect(updated.body.data.documentDiscountMinor).toBe(500);

    const detail = await request(app).get(`/api/v1/quoteflow/quotations/${created.body.data.id}`)
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(detail.body.data.lines).toHaveLength(1);
    expect(detail.body.data.lines[0].description).toBe('Revised installation');

    const pdf = await request(app).get(`/api/v1/quoteflow/quotations/${created.body.data.id}/pdf`)
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toMatch(/application\/pdf/);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    const sent = await request(app).patch(`/api/v1/quoteflow/quotations/${created.body.data.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ status: 'sent' });
    expect(sent.status).toBe(200);
    expect(sent.body.data.status).toBe('sent');
    expect(sent.body.data.sentAt).toBeTruthy();

    const noLongerEditable = await request(app).patch(`/api/v1/quoteflow/quotations/${created.body.data.id}`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ notes: 'Should not change' });
    expect(noLongerEditable.status).toBe(409);

    const invalidEdit = await request(app).patch(`/api/v1/quoteflow/quotations/${created.body.data.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ status: 'draft' });
    expect(invalidEdit.status).toBe(400);
  });

  it('does not expose another tenant quotation', async () => {
    const a = await signUp('quoteIsolationA');
    const b = await signUp('quoteIsolationB');
    const customer = await request(app).post('/api/v1/quoteflow/customers')
      .set('Origin', ORIGIN).set('Cookie', a.cookie).set('X-Tenant-Id', a.tenantId)
      .send({ customerType: 'individual', displayName: 'Private Quote Customer' });
    const quotation = await request(app).post('/api/v1/quoteflow/quotations')
      .set('Origin', ORIGIN).set('Cookie', a.cookie).set('X-Tenant-Id', a.tenantId)
      .send({
        customerId: customer.body.data.id,
        lines: [{ description: 'Private work', quantity: 1, unitPriceMinor: 5000 }],
      });

    const read = await request(app).get(`/api/v1/quoteflow/quotations/${quotation.body.data.id}`)
      .set('Cookie', b.cookie).set('X-Tenant-Id', b.tenantId);
    expect(read.status).toBe(404);
  });

  it('converts an accepted quotation once and records partial and final payments safely', async () => {
    const owner = await signUp('invoiceFlow');
    const customer = await request(app).post('/api/v1/quoteflow/customers')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ customerType: 'business', displayName: 'Invoice Customer' });
    const quote = await request(app).post('/api/v1/quoteflow/quotations')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({
        customerId: customer.body.data.id,
        lines: [{ description: 'Pilot work', quantity: 1, unitPriceMinor: 50000 }],
      });
    await request(app).patch(`/api/v1/quoteflow/quotations/${quote.body.data.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId).send({ status: 'sent' });
    const accepted = await request(app).patch(`/api/v1/quoteflow/quotations/${quote.body.data.id}/status`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId).send({ status: 'accepted' });
    expect(accepted.status).toBe(200);

    const invoice = await request(app).post('/api/v1/quoteflow/invoices')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ quotationId: quote.body.data.id, dueDate: '2026-12-31' });
    expect(invoice.status).toBe(201);
    expect(invoice.body.data.invoiceNumber).toMatch(/^I-\d{4}-0001$/);
    expect(invoice.body.data.balanceDueMinor).toBe(50000);

    const invoicePdf = await request(app).get(`/api/v1/quoteflow/invoices/${invoice.body.data.id}/pdf`)
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(invoicePdf.status).toBe(200);
    expect(invoicePdf.headers['content-type']).toMatch(/application\/pdf/);
    expect(invoicePdf.body.subarray(0, 5).toString()).toBe('%PDF-');

    const duplicate = await request(app).post('/api/v1/quoteflow/invoices')
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ quotationId: quote.body.data.id });
    expect(duplicate.status).toBe(409);

    const partial = await request(app).post(`/api/v1/quoteflow/invoices/${invoice.body.data.id}/payments`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ amountMinor: 10000, method: 'eft', reference: 'BANK-001' });
    expect(partial.status).toBe(201);

    const overpayment = await request(app).post(`/api/v1/quoteflow/invoices/${invoice.body.data.id}/payments`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ amountMinor: 40001, method: 'cash' });
    expect(overpayment.status).toBe(409);

    const finalPayment = await request(app).post(`/api/v1/quoteflow/invoices/${invoice.body.data.id}/payments`)
      .set('Origin', ORIGIN).set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId)
      .send({ amountMinor: 40000, method: 'eft' });
    expect(finalPayment.status).toBe(201);

    const detail = await request(app).get(`/api/v1/quoteflow/invoices/${invoice.body.data.id}`)
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(detail.body.data.status).toBe('paid');
    expect(detail.body.data.amountPaidMinor).toBe(50000);
    expect(detail.body.data.balanceDueMinor).toBe(0);
    expect(detail.body.data.payments).toHaveLength(2);

    const dashboard = await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.quotationFunnel).toMatchObject({
      draftCount: 0,
      sentCount: 1,
      acceptedCount: 1,
      invoicedCount: 1,
      conversionRateBps: 10000,
    });
    expect(dashboard.body.data.monthlyActivity).toHaveLength(6);
    expect(dashboard.body.data.monthlyActivity.reduce((sum, month) => sum + month.customers, 0)).toBe(1);
    expect(dashboard.body.data.recentActivity.some((event) => event.action === 'invoice.issued')).toBe(true);
    expect(dashboard.body.data.recentActivity.find((event) => event.action === 'payment.recorded')).toHaveProperty('amountMinor');

    await Membership.updateOne({ tenantId: owner.tenantId }, { role: 'staff' });
    const restrictedDashboard = await request(app).get('/api/v1/quoteflow/dashboard')
      .set('Cookie', owner.cookie).set('X-Tenant-Id', owner.tenantId);
    expect(restrictedDashboard.status).toBe(200);
    expect(restrictedDashboard.body.data.amountInvoicedMinor).toBeUndefined();
    expect(restrictedDashboard.body.data.recentActivity.find((event) => event.action === 'payment.recorded'))
      .not.toHaveProperty('amountMinor');
  });
});
