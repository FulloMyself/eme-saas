import express from 'express';
import path from 'node:path';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { requestId } from './middleware/requestId.js';
import { cors } from './middleware/cors.js';
import { originCheck } from './middleware/originCheck.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthenticate } from './middleware/authenticate.js';
import { createTenantContext } from './middleware/tenantContext.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createTenantsRouter } from './modules/tenants/tenants.routes.js';
import { createCustomersRouter } from './modules/quoteflow/customers.routes.js';
import { createCatalogueRouter } from './modules/quoteflow/catalogue.routes.js';
import { createQuotationsRouter } from './modules/quoteflow/quotations.routes.js';
import { createInvoicesRouter } from './modules/quoteflow/invoices.routes.js';
import { createQuoteFlowDashboardRouter } from './modules/quoteflow/dashboard.routes.js';
import { createPlatformAdminRouter } from './modules/platform-admin/platform-admin.routes.js';
import { Membership } from './modules/memberships/membership.model.js';
import { createRequirePlatformAdmin } from './middleware/requirePlatformAdmin.js';
import { createBillingRouter } from './modules/billing/billing.routes.js';
import { Subscription } from './modules/billing/subscription.model.js';
import { createProfileRouter } from './modules/users/profile.routes.js';
import { sendEmailChangeVerification } from './modules/users/email-delivery.js';

export function createApp({ env, enableRateLimit = true, emailSender, frontendDist }) {
  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', 1);

  app.use(requestId);
  app.use(helmet());
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use(cors(env.clientOrigins));

  // Provider webhooks (PayFast/Paystack) will be mounted HERE, before originCheck and
  // the JSON parser, because they need the raw body and use signatures instead of cookies.

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(originCheck(env.clientOrigins));

  const authService = createAuthService({ bcryptRounds: env.BCRYPT_ROUNDS, sessionTtlDays: env.SESSION_TTL_DAYS });
  const authenticate = createAuthenticate({ cookieName: env.SESSION_COOKIE_NAME, findSessionUser: authService.findSessionUser });
  const tenantContext = createTenantContext({
    findMembership: ({ userId, tenantId }) => Membership.findOne({ userId, tenantId, status: 'active' })
      .populate('tenantId', 'status').lean(),
    findSubscription: ({ tenantId, productCode }) => Subscription.findOne({
      tenantId, productCode, isCurrent: true,
    }).select('status trialEndsAt graceEndsAt currentPeriodEnd').lean(),
  });
  const authLimiter = enableRateLimit
    ? rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false })
    : (_req, _res, next) => next();
  const emailChangeLimiter = enableRateLimit
    ? rateLimit({ windowMs: 60 * 60_000, limit: 3, standardHeaders: 'draft-7', legacyHeaders: false })
    : (_req, _res, next) => next();
  const emailVerificationLimiter = enableRateLimit
    ? rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false })
    : (_req, _res, next) => next();

  app.use('/api/v1/auth', createAuthRouter({ env, authService, authenticate, authLimiter }));
  app.use('/api/v1/profile', createProfileRouter({
    env,
    authenticate,
    emailChangeLimiter,
    verificationLimiter: emailVerificationLimiter,
    emailSender: emailSender ?? ((message) => sendEmailChangeVerification({
      apiKey: env.RESEND_API_KEY,
      from: env.EMAIL_FROM,
      ...message,
    })),
  }));
  app.use('/api/v1/platform-admin', authenticate, createRequirePlatformAdmin(env.platformAdminEmails),
    createPlatformAdminRouter({ platformAdminEmails: env.platformAdminEmails }));
  app.use('/api/v1/billing', authenticate, createBillingRouter());
  app.use('/api/v1/tenant', authenticate, tenantContext, createTenantsRouter());
  app.use('/api/v1/quoteflow/customers', authenticate, tenantContext, createCustomersRouter());
  app.use('/api/v1/quoteflow/catalogue', authenticate, tenantContext, createCatalogueRouter());
  app.use('/api/v1/quoteflow/quotations', authenticate, tenantContext, createQuotationsRouter());
  app.use('/api/v1/quoteflow/invoices', authenticate, tenantContext, createInvoicesRouter());
  app.use('/api/v1/quoteflow/dashboard', authenticate, tenantContext, createQuoteFlowDashboardRouter());

  if (frontendDist) {
    app.use(express.static(frontendDist, { index: false }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
