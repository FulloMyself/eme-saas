import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmailChangeVerification } from '../../src/modules/users/email-delivery.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

    const providerLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'resend-request-123' },
    }));
    await expect(sendEmailChangeVerification({
      apiKey: 'unit-test-key',
      from: 'QuoteFlow <no-reply@test.example>',
      to: 'new-user@example.co.za',
      verificationUrl: 'https://quoteflow.test/verify-email-change',
      requestId: 'app-request-123',
    })).rejects.toMatchObject({
      status: 502,
      code: 'EMAIL_DELIVERY_FAILED',
      details: { providerStatus: 401, providerRequestId: 'resend-request-123' },
    });
    expect(providerLog).toHaveBeenCalledWith(expect.stringContaining('"providerStatus":401'));
    expect(providerLog).toHaveBeenCalledWith(expect.stringContaining('"requestId":"app-request-123"'));
  });

  it('logs safe diagnostics when the provider request fails', async () => {
    const providerLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(Object.assign(new TypeError('fetch failed'), {
      cause: { code: 'ECONNRESET' },
    })));

    await expect(sendEmailChangeVerification({
      apiKey: 'unit-test-key',
      from: 'QuoteFlow <no-reply@test.example>',
      to: 'new-user@example.co.za',
      verificationUrl: 'https://quoteflow.test/verify-email-change?token=secret-token',
      requestId: 'app-request-456',
    })).rejects.toMatchObject({ status: 502, code: 'EMAIL_DELIVERY_FAILED' });

    const logEntry = JSON.parse(providerLog.mock.calls[0][0]);
    expect(logEntry).toMatchObject({
      code: 'EMAIL_PROVIDER_UNREACHABLE',
      requestId: 'app-request-456',
      errorName: 'TypeError',
      causeCode: 'ECONNRESET',
    });
    expect(logEntry).not.toHaveProperty('to');
    expect(logEntry).not.toHaveProperty('verificationUrl');
  });
});
