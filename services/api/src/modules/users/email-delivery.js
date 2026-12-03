import { AppError } from '../../shared/errors.js';

export async function sendEmailChangeVerification({ apiKey, from, to, verificationUrl, requestId }) {
  if (!apiKey || !from) {
    throw new AppError(503, 'EMAIL_DELIVERY_NOT_CONFIGURED',
      'Email verification is not configured. Contact the platform administrator.');
  }

  let response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from,
        to: [to],
        subject: 'Confirm your QuoteFlow login email',
        html: `<p>Use this link to confirm your new QuoteFlow login email:</p><p><a href="${verificationUrl}">Confirm email address</a></p><p>This link expires in 30 minutes. If you did not request this change, you can ignore this message.</p>`,
        text: `Confirm your new QuoteFlow login email using this link: ${verificationUrl}\n\nThis link expires in 30 minutes. If you did not request this change, you can ignore this message.`,
      }),
    });
  } catch (error) {
    const causeCode = error && typeof error === 'object' ? error.cause?.code : undefined;
    console.error(JSON.stringify({
      level: 'error',
      code: 'EMAIL_PROVIDER_UNREACHABLE',
      provider: 'resend',
      requestId,
      errorName: error instanceof Error ? error.name : undefined,
      causeCode,
    }));
    throw new AppError(502, 'EMAIL_DELIVERY_FAILED',
      'Could not connect to the email provider. Please try again later.');
  }

  if (!response.ok) {
    const providerRequestId = response.headers?.get?.('x-resend-id') || undefined;
    console.error(JSON.stringify({
      level: 'error',
      code: 'EMAIL_PROVIDER_REJECTED',
      provider: 'resend',
      requestId,
      providerStatus: response.status,
      providerRequestId,
    }));
    throw new AppError(502, 'EMAIL_DELIVERY_FAILED',
      `The email provider rejected the request (HTTP ${response.status}). Check the sender configuration.`,
      { providerStatus: response.status, providerRequestId });
  }
}
