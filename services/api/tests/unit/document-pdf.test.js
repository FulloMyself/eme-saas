import { describe, expect, it } from 'vitest';
import { createDocumentPdf } from '../../src/modules/quoteflow/document-pdf.js';

async function renderPdf(pdf) {
  const chunks = [];
  const outputPromise = new Promise((resolve, reject) => {
    pdf.on('data', (chunk) => chunks.push(chunk));
    pdf.once('end', () => resolve(Buffer.concat(chunks)));
    pdf.once('error', reject);
  });
  pdf.end();
  return outputPromise;
}

describe('createDocumentPdf', () => {
  it.each(['quotation', 'invoice'])('creates a paginated %s PDF', async (kind) => {
    const document = {
      quotationNumber: 'Q-2026-0001',
      invoiceNumber: 'I-2026-0001',
      currency: 'ZAR',
      issueDate: '2026-12-03T00:00:00.000Z',
      validUntil: '2026-12-31T00:00:00.000Z',
      dueDate: '2026-12-31T00:00:00.000Z',
      subtotalMinor: 120000,
      discountMinor: 5000,
      taxTotalMinor: 17250,
      totalMinor: 132250,
      amountPaidMinor: 25000,
      balanceDueMinor: 107250,
      businessSnapshot: {
        name: 'Example Business',
        contactEmail: 'accounts@example.co.za',
        contactPhone: '+27 11 555 0100',
        vatNumber: '4123456789',
      },
      customerSnapshot: {
        displayName: 'Customer Example',
        legalName: 'Customer Example (Pty) Ltd',
        email: 'customer@example.co.za',
        phone: '+27 21 555 0100',
        billingAddress: {
          line1: '10 Main Street',
          city: 'Cape Town',
          province: 'Western Cape',
          postalCode: '8001',
          country: 'South Africa',
        },
      },
      notes: 'Additional delivery and service details. '.repeat(35),
      terms: 'Payment is due by the date shown above. '.repeat(35),
    };
    const lines = Array.from({ length: 40 }, (_, index) => ({
      description: `Professional service item ${index + 1} with a clear scope of work.`,
      quantity: 1.5,
      unit: 'hour',
      unitPriceMinor: 3000,
      taxRateBps: 1500,
      lineTotalMinor: 5175,
    }));

    const output = await renderPdf(createDocumentPdf({ kind, document, lines }));
    const pageCount = Number(output.toString('latin1').match(/\/Count\s+(\d+)/)?.[1]);
    expect(output.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pageCount).toBeGreaterThan(1);
  });
});
