import { expect, it } from 'vitest';

it('constructs and runs shared schemas without dynamic Function under strict CSP', async () => {
  const nativeFunction = globalThis.Function;
  let blockedCalls = 0;
  globalThis.Function = new Proxy(nativeFunction, {
    construct() {
      blockedCalls += 1;
      throw new EvalError('Dynamic code evaluation is blocked');
    },
  });

  try {
    const { loginSchema } = await import('@eme/shared-validation');
    const result = loginSchema.safeParse({
      email: 'user@example.test',
      password: 'valid-password-123',
    });

    expect(result.success).toBe(true);
    expect(blockedCalls).toBe(0);
  } finally {
    globalThis.Function = nativeFunction;
  }
});
