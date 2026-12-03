import { Router } from 'express';
import { validate } from '../../shared/validate.js';
import { registerBody, loginBody } from './auth.validation.js';
import { conflict } from '../../shared/errors.js';

export function createAuthRouter({ env, authService, authenticate, authLimiter }) {
  const router = Router();

  const cookieOpts = (expires) => ({
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    path: '/',
    expires,
  });
  const meta = (req) => ({ requestId: req.id, userAgent: req.get('user-agent') });

  router.post('/register', authLimiter, validate({ body: registerBody }), async (req, res, next) => {
    try {
      if (env.platformAdminEmails.includes(req.body.email)) {
        throw conflict('PLATFORM_ADMIN_SEED_REQUIRED', 'This account must be provisioned with the platform admin seed command');
      }
      const out = await authService.register(req.body, meta(req));
      res.cookie(env.SESSION_COOKIE_NAME, out.session.raw, cookieOpts(out.session.expiresAt));
      res.status(201).json({ userId: out.userId, tenantId: out.tenantId });
    } catch (e) { next(e); }
  });

  router.post('/login', authLimiter, validate({ body: loginBody }), async (req, res, next) => {
    try {
      const out = await authService.login(req.body, meta(req));
      res.cookie(env.SESSION_COOKIE_NAME, out.session.raw, cookieOpts(out.session.expiresAt));
      res.json({ userId: out.userId, memberships: await authService.listMemberships(out.userId) });
    } catch (e) { next(e); }
  });

  router.post('/logout', authenticate, async (req, res, next) => {
    try {
      await authService.logout(req.sessionId);
      res.clearCookie(env.SESSION_COOKIE_NAME, cookieOpts());
      res.status(204).end();
    } catch (e) { next(e); }
  });

  router.get('/me', authenticate, async (req, res, next) => {
    try {
      res.json({
        user: { ...req.user, platformAdmin: env.platformAdminEmails.includes(req.user.email.toLowerCase()) },
        memberships: await authService.listMemberships(req.user.id),
      });
    } catch (e) { next(e); }
  });

  return router;
}
