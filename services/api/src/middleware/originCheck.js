import { forbidden } from '../shared/errors.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for cookie-authenticated APIs (together with SameSite=Lax):
 * state-changing requests must come from an allow-listed browser origin.
 * Provider webhooks must be mounted BEFORE this middleware (they use signatures instead).
 */
export function originCheck(allowedOrigins) {
  const allowed = new Set(allowedOrigins);
  return (req, _res, next) => {
    if (SAFE.has(req.method)) return next();
    let origin = req.get('origin');
    if (!origin && req.get('referer')) {
      try { origin = new URL(req.get('referer')).origin; } catch { /* ignore */ }
    }
    if (!origin || !allowed.has(origin)) return next(forbidden('BAD_ORIGIN', 'Request origin not allowed'));
    next();
  };
}
