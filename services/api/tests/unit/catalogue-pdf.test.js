import { describe, expect, it } from 'vitest';
import { createCataloguePdf } from '../../src/modules/quoteflow/catalogue-pdf.js';

describe('createCataloguePdf', () => {
  it('creates a branded, paginated catalogue PDF', async () => {
    const pdf = createCataloguePdf({
      tenant: {
        name: 'Example Business',
        contactEmail: 'orders@example.co.za',
        contactPhone: '+27 11 555 0100',
        vatNumber: '4123456789',
      },
      items: Array.from({ length: 20 }, (_, index) => ({
        name: `Service ${index + 1}`,
        code: `SERVICE-${index + 1}`,
        itemType: 'service',
        description: 'A professional service with clear ordering details.',
        unit: 'hour',
        unitPriceMinor: 12500,
        currency: 'ZAR',
        taxRateBps: 1500,
      })),
      generatedAt: new Date('2026-12-03T10:00:00.000Z'),
    });
    const chunks = [];
    const outputPromise = new Promise((resolve, reject) => {
      pdf.on('data', (chunk) => chunks.push(chunk));
      pdf.once('end', () => resolve(Buffer.concat(chunks)));
      pdf.once('error', reject);
    });
    pdf.end();

    const output = await outputPromise;
    expect(output.subarray(0, 5).toString()).toBe('%PDF-');
    expect(output.toString('latin1')).toMatch(/\/Count 2\b/);
  });
});
