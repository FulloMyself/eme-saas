export const quoteFlowProductCode = 'quoteflow';
export const trialDurationDays = 14;
export const graceDurationDays = 7;

export const draftQuoteFlowPlans = [
  { code: 'free', name: 'Free', priceMinor: 0 },
  { code: 'starter', name: 'Starter', priceMinor: 9900 },
  { code: 'professional', name: 'Professional', priceMinor: 19900 },
  { code: 'business', name: 'Business', priceMinor: 39900 },
].map((plan) => ({
  ...plan,
  productCode: quoteFlowProductCode,
  billingInterval: 'month',
  currency: 'ZAR',
  entitlements: {},
  status: 'draft',
  isPublic: false,
  version: 1,
}));

export function addDays(date, days) {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}
