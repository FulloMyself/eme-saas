import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../users/user.model.js';
import { Tenant } from '../tenants/tenant.model.js';
import { Membership } from '../memberships/membership.model.js';
import { Session } from './session.model.js';
import { recordAudit } from '../audit/audit.service.js';
import { conflict, unauthorized } from '../../shared/errors.js';
import { createTrialSubscription, getSubscriptionAccess } from '../billing/billing.service.js';
import { quoteFlowProductCode } from '../billing/billing.constants.js';
import { Subscription } from '../billing/subscription.model.js';

const sha256 = (v) => createHash('sha256').update(v).digest('hex');

export function createAuthService({ bcryptRounds, sessionTtlDays }) {
  // Used to keep login timing similar when the email does not exist.
  const dummyHash = bcrypt.hashSync('not-a-real-password', bcryptRounds);

  async function createSession(userId, userAgent) {
    const raw = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + sessionTtlDays * 86_400_000);
    await Session.create({ userId, tokenHash: sha256(raw), expiresAt, userAgent: (userAgent ?? '').slice(0, 200) });
    return { raw, expiresAt };
  }

  async function register({ name, email, password, businessName }, { requestId, userAgent }) {
    if (await User.exists({ email })) throw conflict('EMAIL_IN_USE', 'An account with this email already exists');
    const passwordHash = await bcrypt.hash(password, bcryptRounds);
    let result;
    try {
      await mongoose.connection.transaction(async (session) => {
        const [user] = await User.create([{ name, email, passwordHash }], { session });
        const [tenant] = await Tenant.create([{ name: businessName, contactEmail: email, createdBy: user._id }], { session });
        await Membership.create([{ tenantId: tenant._id, userId: user._id, role: 'owner', status: 'active' }], { session });
        const subscription = await createTrialSubscription({
          tenantId: tenant._id,
          actorUserId: user._id,
          session,
        });
        await recordAudit({ tenantId: tenant._id, actorUserId: user._id, action: 'tenant.created',
          entityType: 'tenant', entityId: String(tenant._id), requestId }, { session });
        await recordAudit({ tenantId: tenant._id, actorUserId: user._id, action: 'billing.subscription.trial_started',
          entityType: 'subscription', entityId: String(subscription._id), requestId,
          metadata: { productCode: quoteFlowProductCode, trialEndsAt: subscription.trialEndsAt } }, { session });
        result = { user, tenant };
      });
    } catch (e) {
      if (e?.code === 11000) throw conflict('EMAIL_IN_USE', 'An account with this email already exists');
      throw e;
    }
    const sess = await createSession(result.user._id, userAgent);
    return { userId: String(result.user._id), tenantId: String(result.tenant._id), session: sess };
  }

  async function login({ email, password }, { requestId, userAgent }) {
    const user = await User.findOne({ email }).select('+passwordHash');
    const ok = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    if (!user || !ok || user.status !== 'active') throw unauthorized('Invalid email or password');
    user.lastLoginAt = new Date();
    await user.save();
    await recordAudit({ actorUserId: user._id, action: 'auth.login', entityType: 'user', entityId: String(user._id), requestId });
    return { userId: String(user._id), session: await createSession(user._id, userAgent) };
  }

  async function logout(sessionId) {
    await Session.updateOne({ _id: sessionId }, { $set: { revokedAt: new Date() } });
  }

  async function findSessionUser(raw) {
    const session = await Session.findOne({ tokenHash: sha256(raw), revokedAt: null, expiresAt: { $gt: new Date() } });
    if (!session) return null;
    const user = await User.findById(session.userId);
    if (!user || user.status !== 'active') return null;
    return { sessionId: String(session._id), user: { id: String(user._id), email: user.email, name: user.name } };
  }

  async function listMemberships(userId) {
    const rows = await Membership.find({ userId, status: 'active' })
      .populate({ path: 'tenantId', select: 'name status' }).lean();
    const tenantIds = rows.map((membership) => membership.tenantId?._id).filter(Boolean);
    const subscriptions = await Subscription.find({
      tenantId: { $in: tenantIds },
      productCode: quoteFlowProductCode,
      isCurrent: true,
    }).select('tenantId planSnapshot status trialEndsAt graceEndsAt currentPeriodEnd').lean();
    const subscriptionByTenant = new Map(subscriptions.map((subscription) => [
      String(subscription.tenantId),
      subscription,
    ]));
    return rows.filter((m) => m.tenantId).map((m) => ({
      tenantId: String(m.tenantId._id),
      tenantName: m.tenantId.name,
      tenantStatus: m.tenantId.status,
      role: m.role,
      subscription: (() => {
        const subscription = subscriptionByTenant.get(String(m.tenantId._id));
        const access = getSubscriptionAccess(subscription);
        return {
          status: access.status,
          accessAllowed: access.accessAllowed,
          planName: subscription?.planSnapshot.name,
          trialEndsAt: subscription?.trialEndsAt,
          graceEndsAt: access.graceEndsAt ?? subscription?.graceEndsAt,
          currentPeriodEnd: subscription?.currentPeriodEnd,
        };
      })(),
    }));
  }

  return { register, login, logout, findSessionUser, listMemberships };
}
