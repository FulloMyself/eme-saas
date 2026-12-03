import { forbidden } from '../shared/errors.js';

export function createRequirePlatformAdmin(platformAdminEmails) {
  const allowedEmails = new Set(platformAdminEmails.map((email) => email.toLowerCase()));
  return (req, _res, next) => {
    if (!req.user || !allowedEmails.has(req.user.email.toLowerCase())) {
      return next(forbidden('PLATFORM_ADMIN_REQUIRED', 'You do not have access to the EME platform console'));
    }
    next();
  };
}
