import PDFDocument from 'pdfkit';

const formatMoney = (minor, currency) => new Intl.NumberFormat('en-ZA', {
  style: 'currency',
  currency,
}).format(minor / 100);

const formatDate = (value) => value
  ? new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
  : '—';

function line(doc, x1, y1, x2, y2, color = '#d7dde7') {
  doc.strokeColor(color).lineWidth(0.7).moveTo(x1, y1).lineTo(x2, y2).stroke();
}

function drawTableHeading(doc, y) {
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#526075');
  doc.text('DESCRIPTION', 48, y, { width: 235 });
  doc.text('QTY', 291, y, { width: 48, align: 'right' });
  doc.text('UNIT PRICE', 350, y, { width: 85, align: 'right' });
  doc.text('TOTAL', 441, y, { width: 105, align: 'right' });
  line(doc, 48, y + 19, 547, y + 19);
  return y + 27;
}

export function createDocumentPdf({ kind, document, lines: items }) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
  const currency = document.currency;
  const title = kind === 'invoice' ? 'INVOICE' : 'QUOTATION';
  const number = kind === 'invoice' ? document.invoiceNumber : document.quotationNumber;

  doc.font('Helvetica-Bold').fontSize(20).fillColor('#172033').text(document.businessSnapshot.name ?? 'Business', 48, 48, { width: 280 });
  doc.font('Helvetica-Bold').fontSize(22).fillColor('#2563eb').text(title, 360, 48, { width: 187, align: 'right' });
  doc.font('Helvetica').fontSize(10).fillColor('#526075').text(number, 360, 77, { width: 187, align: 'right' });
  const issuer = [document.businessSnapshot.contactEmail, document.businessSnapshot.contactPhone, document.businessSnapshot.vatNumber ? `VAT: ${document.businessSnapshot.vatNumber}` : null].filter(Boolean);
  doc.fontSize(9).fillColor('#526075').text(issuer.join('\n'), 48, 80, { width: 260 });
  line(doc, 48, 127, 547, 127, '#aeb8c8');

  doc.font('Helvetica-Bold').fontSize(9).fillColor('#526075').text('BILL TO', 48, 148);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#172033').text(document.customerSnapshot.displayName ?? 'Customer', 48, 164, { width: 245 });
  const customerDetails = [
    document.customerSnapshot.legalName,
    document.customerSnapshot.email,
    document.customerSnapshot.phone,
  ].filter(Boolean);
  doc.font('Helvetica').fontSize(9).fillColor('#526075').text(customerDetails.join('\n'), 48, 183, { width: 245 });

  doc.font('Helvetica-Bold').fontSize(9).fillColor('#526075').text(kind === 'invoice' ? 'ISSUE DATE' : 'ISSUED', 340, 148);
  doc.font('Helvetica').fontSize(10).fillColor('#172033').text(formatDate(document.issueDate), 430, 148, { width: 117, align: 'right' });
  const secondLabel = kind === 'invoice' ? 'DUE DATE' : 'VALID UNTIL';
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#526075').text(secondLabel, 340, 169);
  doc.font('Helvetica').fontSize(10).fillColor('#172033').text(formatDate(kind === 'invoice' ? document.dueDate : document.validUntil), 430, 169, { width: 117, align: 'right' });

  let y = drawTableHeading(doc, 240);
  for (const item of items) {
    const descriptionHeight = doc.font('Helvetica').fontSize(9).heightOfString(item.description, { width: 230 });
    const rowHeight = Math.max(25, descriptionHeight + 10);
    if (y + rowHeight > 720) {
      doc.addPage();
      y = drawTableHeading(doc, 48);
    }
    doc.font('Helvetica').fontSize(9).fillColor('#172033').text(item.description, 48, y, { width: 230 });
    doc.text(String(item.quantity), 291, y, { width: 48, align: 'right' });
    doc.text(formatMoney(item.unitPriceMinor, currency), 350, y, { width: 85, align: 'right' });
    doc.text(formatMoney(item.lineTotalMinor, currency), 441, y, { width: 105, align: 'right' });
    y += rowHeight;
    line(doc, 48, y, 547, y, '#edf0f5');
    y += 8;
  }

  if (y + 130 > 735) {
    doc.addPage();
    y = 55;
  }
  const totalsX = 330;
  const totalsValueX = 441;
  const totals = [
    ['Subtotal', document.subtotalMinor],
    ['Discount', -document.discountMinor],
    ['Tax', document.taxTotalMinor],
  ];
  doc.font('Helvetica').fontSize(9).fillColor('#526075');
  for (const [label, amount] of totals) {
    doc.text(label, totalsX, y, { width: 100 });
    doc.text(formatMoney(amount, currency), totalsValueX, y, { width: 105, align: 'right' });
    y += 19;
  }
  line(doc, totalsX, y, 547, y, '#aeb8c8');
  y += 10;
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#172033')
    .text('TOTAL', totalsX, y, { width: 100 })
    .text(formatMoney(document.totalMinor, currency), totalsValueX, y, { width: 105, align: 'right' });
  y += 24;
  if (kind === 'invoice') {
    doc.font('Helvetica').fontSize(9).fillColor('#526075')
      .text(`Paid: ${formatMoney(document.amountPaidMinor, currency)}`, totalsX, y)
      .text(`Balance due: ${formatMoney(document.balanceDueMinor, currency)}`, totalsX, y + 17);
    y += 40;
  }
  if (document.notes) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#526075').text('NOTES', 48, y);
    doc.font('Helvetica').fontSize(9).fillColor('#172033').text(document.notes, 48, y + 14, { width: 499 });
    y += doc.heightOfString(document.notes, { width: 499, fontSize: 9 }) + 26;
  }
  if (document.terms) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#526075').text('TERMS', 48, y);
    doc.font('Helvetica').fontSize(9).fillColor('#172033').text(document.terms, 48, y + 14, { width: 499 });
  }

  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    doc.font('Helvetica').fontSize(8).fillColor('#8490a3')
      .text(`${number} · Page ${index + 1} of ${range.count}`, 48, 780, { width: 499, align: 'center' });
  }
  return doc;
}

export function setPdfDownloadHeaders(res, filename) {
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
}
