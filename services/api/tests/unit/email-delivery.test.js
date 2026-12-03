import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmailChangeVerification } from '../../src/modules/users/email-delivery.js';

afterEach(() => vi.unstubAllGlobals());

describe('email change verification delivery', () => {
  it('sends verification messages through Resend without making a real request', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 200 });
    vi.stubGlobal('fetch', fetch);

    await sendEmailChangeVerification({
      apiKey: 'unit-test-key',
      from: 'QuoteFlow <no-reply@test.example>',
      to: 'new-user@example.co.za',
      verificationUrl: 'https://quoteflow.test/verify-email-change?token=test-token',
    });

    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe('https://api.resend.com/emails');
    const options = fetch.mock.calls[0][1];
    expect(options.headers.Authorization).toBe('Bearer unit-test-key');
    expect(JSON.parse(options.body)).toMatchObject({
      to: ['new-user@example.co.za'],
      subject: 'Confirm your QuoteFlow login email',
      text: expect.stringContaining('token=test-token'),
    });
  });

  it('reports missing credentials and provider failures', async () => {
    await expect(sendEmailChangeVerification({
      apiKey: '',
      from: 'QuoteFlow <no-reply@test.example>',
      to: 'new-user@example.co.za',
      verificationUrl: 'https://quoteflow.test/verify-email-change',
    })).rejects.toMatchObject({ status: 503, code: 'EMAIL_DELIVERY_NOT_CONFIGURED' });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    await expect(sendEmailChangeVerification({
      apiKey: 'unit-test-key',
      from: 'QuoteFlow <no-reply@test.example>',
      to: 'new-user@example.co.za',
      verificationUrl: 'https://quoteflow.test/verify-email-change',
    })).rejects.toMatchObject({ status: 502, code: 'EMAIL_DELIVERY_FAILED' });
  });
});
