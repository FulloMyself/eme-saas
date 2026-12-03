import { unauthorized } from '../shared/errors.js';

/**
 * Factory so the session lookup can be stubbed in unit tests.
 * findSessionUser(rawToken) -> { user, sessionId } | null
 */
export function createAuthenticate({ cookieName, findSessionUser }) {
  return async (req, _res, next) => {
    try {
      const raw = req.cookies?.[cookieName];
      if (!raw || typeof raw !== 'string') throw unauthorized();
      const found = await findSessionUser(raw);
      if (!found) throw unauthorized();
      req.user = found.user;
      req.sessionId = found.sessionId;
      next();
    } catch (e) { next(e); }
  };
}
