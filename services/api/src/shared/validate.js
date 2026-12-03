import { badRequest } from './errors.js';

/** validate({ body, params, query }) with zod schemas; parsed values replace the originals. */
export const validate = (schemas) => (req, _res, next) => {
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part]);
    if (!result.success) {
      return next(badRequest('VALIDATION_ERROR', 'Invalid request',
        result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))));
    }
    if (part === 'query') Object.defineProperty(req, 'query', { value: result.data, configurable: true });
    else req[part] = result.data;
  }
  next();
};
