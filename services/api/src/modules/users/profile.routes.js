import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { badRequest, conflict, forbidden, notFound, AppError } from '../../shared/errors.js';
import { validate } from '../../shared/validate.js';
import { Membership } from '../memberships/membership.model.js';
import { recordAudit } from '../audit/audit.service.js';
import { User } from './user.model.js';
import { encryptPersonalIdNumber, isValidSouthAfricanId } from './personal-data.js';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const personalBody = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: z.string().trim().max(40).optional(),
}).strict().refine((value) => Object.keys(value).length > 0);
const emailChangeBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  currentPassword: z.string().min(1).max(200),
}).strict();
const identityBody = z.object({
  idNumber: z.string().regex(/^\d{13}$/).refine(isValidSouthAfricanId, 'Enter a valid South African ID number'),
}).strict();
const verificationBody = z.object({ token: z.string().min(40).max(64) }).strict();

async function requireTenantUser(userId) {
  const membership = await Membership.exists({ userId, status: 'active' });
  if (!membership) throw forbidden('TENANT_USER_REQUIRED', 'Profile settings are available to tenant users only');
}

export function createProfileRouter({
  authenticate,
  emailSender,
  emailChangeLimiter = (_req, _res, next) => next(),
  verificationLimiter = (_req, _res, next) => next(),
  env,
}) {
  const router = Router();

  router.post('/verify-email-change', verificationLimiter, validate({ body: verificationBody }), async (req, res, next) => {
    try {
      const tokenHash = hashToken(req.body.token);
      const now = new Date();
      const user = await User.findOne(
        { emailChangeTokenHash: tokenHash, emailChangeExpiresAt: { $gt: now } },
      );
      if (!user) throw badRequest('INVALID_EMAIL_CHANGE_TOKEN', 'This email verification link is invalid or has expired');
      const updated = await User.findOneAndUpdate(
        { _id: user._id, emailChangeTokenHash: tokenHash, emailChangeExpiresAt: { $gt: now } },
        {
          $set: { email: user.pendingEmail, emailVerifiedAt: now },
          $unset: { pendingEmail: '', emailChangeTokenHash: '', emailChangeExpiresAt: '' },
        },
        { returnDocument: 'after', runValidators: true },
      );
      if (!updated) throw badRequest('INVALID_EMAIL_CHANGE_TOKEN', 'This email verification link is invalid or has expired');
      await recordAudit({
        actorUserId: updated._id,
        action: 'user.email_changed',
        entityType: 'user',
        entityId: String(updated._id),
        requestId: req.id,
        metadata: { fields: ['email'] },
      });
      res.json({ data: { email: updated.email }, meta: { requestId: req.id } });
    } catch (error) {
      if (error?.code === 11000) return next(conflict('EMAIL_IN_USE', 'That email address is already associated with an account'));
      next(error);
    }
  });

  router.use(authenticate);

  router.get('/', async (req, res, next) => {
    try {
      await requireTenantUser(req.user.id);
      const user = await User.findById(req.user.id)
        .select('name email phone emailVerifiedAt pendingEmail +personalIdNumberEncrypted')
        .lean();
      if (!user) throw notFound('User profile not found');
      res.json({
        data: {
          personal: {
            name: user.name,
            email: user.email,
            phone: user.phone,
            emailVerified: Boolean(user.emailVerifiedAt),
            pendingEmail: user.pendingEmail,
          },
          identity: {
            isSet: Boolean(user.personalIdNumberEncrypted),
            encryptionConfigured: Boolean(env.PERSONAL_DATA_ENCRYPTION_KEY),
          },
          emailChangeConfigured: Boolean(env.RESEND_API_KEY && env.EMAIL_FROM),
        },
        meta: { requestId: req.id },
      });
    } catch (error) { next(error); }
  });

  router.patch('/', validate({ body: personalBody }), async (req, res, next) => {
    try {
      await requireTenantUser(req.user.id);
      const user = await User.findByIdAndUpdate(
        req.user.id,
        { $set: req.body },
        { returnDocument: 'after', runValidators: true },
      ).select('name email phone');
      if (!user) throw notFound('User profile not found');
      await recordAudit({
        actorUserId: user._id,
        action: 'user.profile_updated',
        entityType: 'user',
        entityId: String(user._id),
        requestId: req.id,
        metadata: { fields: Object.keys(req.body) },
      });
      res.json({ data: { name: user.name, email: user.email, phone: user.phone }, meta: { requestId: req.id } });
    } catch (error) { next(error); }
  });

  router.post('/identity-number', validate({ body: identityBody }), async (req, res, next) => {
    try {
      await requireTenantUser(req.user.id);
      const encrypted = encryptPersonalIdNumber(req.body.idNumber, env.PERSONAL_DATA_ENCRYPTION_KEY);
      const result = await User.updateOne(
        {
          _id: req.user.id,
          $or: [
            { personalIdNumberEncrypted: { $exists: false } },
            { personalIdNumberEncrypted: null },
          ],
        },
        { $set: { personalIdNumberEncrypted: encrypted } },
      );
      if (!result.modifiedCount) {
        const user = await User.findById(req.user.id).select('+personalIdNumberEncrypted').lean();
        if (!user) throw notFound('User profile not found');
        if (user.personalIdNumberEncrypted) {
          throw conflict('PERSONAL_ID_NUMBER_LOCKED', 'The personal ID number cannot be changed once saved');
        }
        throw conflict('PERSONAL_ID_NUMBER_ALREADY_SET', 'The personal ID number was already set');
      }
      await recordAudit({
        actorUserId: req.user.id,
        action: 'user.personal_id_saved',
        entityType: 'user',
        entityId: req.user.id,
        requestId: req.id,
        metadata: { encrypted: true },
      });
      res.status(201).json({ data: { isSet: true }, meta: { requestId: req.id } });
    } catch (error) { next(error); }
  });

  router.post('/email-change', emailChangeLimiter, validate({ body: emailChangeBody }), async (req, res, next) => {
    try {
      await requireTenantUser(req.user.id);
      if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
        throw new AppError(503, 'EMAIL_DELIVERY_NOT_CONFIGURED',
          'Email verification is not configured. Contact the platform administrator.');
      }

      const user = await User.findById(req.user.id).select('+passwordHash');
      if (!user) throw notFound('User profile not found');
      if (req.body.email === user.email) {
        throw badRequest('EMAIL_UNCHANGED', 'Enter a different email address');
      }
      if (env.platformAdminEmails.includes(req.body.email)) {
        throw conflict('PLATFORM_ADMIN_EMAIL_RESERVED', 'That email address is reserved for a platform administrator');
      }
      if (!await bcrypt.compare(req.body.currentPassword, user.passwordHash)) {
        throw badRequest('CURRENT_PASSWORD_INVALID', 'The current password is incorrect');
      }
      if (await User.exists({ email: req.body.email, _id: { $ne: user._id } })) {
        throw conflict('EMAIL_IN_USE', 'That email address is already associated with an account');
      }

      const token = randomBytes(32).toString('base64url');
      const tokenHash = hashToken(token);
      const expiresAt = new Date(Date.now() + 30 * 60_000);
      user.pendingEmail = req.body.email;
      user.emailChangeTokenHash = tokenHash;
      user.emailChangeExpiresAt = expiresAt;
      await user.save();

      const verificationUrl = new URL('verify-email-change', `${env.APP_BASE_URL}/`);
      verificationUrl.searchParams.set('token', token);
      try {
        await emailSender({
          to: req.body.email,
          verificationUrl: verificationUrl.toString(),
          requestId: req.id,
        });
      } catch (error) {
        await User.updateOne(
          { _id: user._id, emailChangeTokenHash: tokenHash },
          { $unset: { pendingEmail: '', emailChangeTokenHash: '', emailChangeExpiresAt: '' } },
        );
        throw error;
      }

      await recordAudit({
        actorUserId: user._id,
        action: 'user.email_change_requested',
        entityType: 'user',
        entityId: String(user._id),
        requestId: req.id,
        metadata: { fields: ['email'] },
      });
      res.status(202).json({ data: { status: 'pending', email: req.body.email, expiresAt }, meta: { requestId: req.id } });
    } catch (error) { next(error); }
  });

  return router;
}
