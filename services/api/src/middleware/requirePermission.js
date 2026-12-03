import { forbidden } from '../shared/errors.js';
import { hasPermission } from '../modules/permissions/roles.js';

export const requirePermission = (permission) => (req, _res, next) => {
  if (!req.tenant || !hasPermission(req.tenant.role, permission)) {
    return next(forbidden('MISSING_PERMISSION', 'You do not have permission to do this'));
  }
  next();
};
