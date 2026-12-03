import PDFDocument from 'pdfkit';

const formatMoney = (minor, currency) => new Intl.NumberFormat('en-ZA', {
  style: 'currency',
  currency,
}).format(minor / 100);

function drawRule(doc, y, color = '#d7dde7') {
  doc.strokeColor(color).lineWidth(0.7).moveTo(48, y).lineTo(547, y).stroke();
}

function drawTableHeading(doc, y) {
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#526075');
  doc.text('ITEM / DESCRIPTION', 48, y, { width: 265 });
  doc.text('UNIT', 317, y, { width: 58 });
  doc.text('UNIT PRICE', 378, y, { width: 122, align: 'right' });
  doc.text('TAX', 504, y, { width: 43, align: 'right' });
  drawRule(doc, y + 18);
  return y + 26;
}

export function createCataloguePdf({ tenant, items, generatedAt = new Date() }) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
  const contactDetails = [
    tenant.contactEmail,
    tenant.contactPhone,
    tenant.vatNumber ? `VAT: ${tenant.vatNumber}` : null,
  ].filter(Boolean);

  doc.info.Title = `${tenant.name} - Product and Service Catalogue`;
  doc.info.Author = tenant.name;
  doc.font('Helvetica-Bold').fontSize(19).fillColor('#172033')
    .text(tenant.name, 48, 46, { width: 310 });
  doc.font('Helvetica-Bold').fontSize(17).fillColor('#2563eb')
    .text('PRODUCT & SERVICE CATALOGUE', 340, 48, { width: 207, align: 'right' });
  doc.font('Helvetica').fontSize(8).fillColor('#526075')
    .text(contactDetails.join(' | ') || 'Contact details available on request', 48, 76, { width: 290 });
  doc.font('Helvetica').fontSize(8).fillColor('#526075').text(
    `Prepared ${new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeZone: 'Africa/Johannesburg' }).format(generatedAt)}`,
    340, 78, { width: 207, align: 'right' },
  );
  drawRule(doc, 105, '#aeb8c8');
  doc.font('Helvetica').fontSize(9).fillColor('#526075')
    .text('To order, contact this business with the item code, quantity and any requirements. Final pricing, tax and terms are confirmed on your quotation.', 48, 119, { width: 499 });

  let y = drawTableHeading(doc, 154);
  for (const item of items) {
    const details = [
      item.code ? `Code: ${item.code}` : null,
      item.itemType === 'product' ? 'Product' : 'Service',
      item.description,
    ].filter(Boolean).join('\n');
    const nameHeight = doc.font('Helvetica-Bold').fontSize(9).heightOfString(item.name, { width: 260 });
    const detailsHeight = details
      ? doc.font('Helvetica').fontSize(8).heightOfString(details, { width: 260 })
      : 0;
    const rowHeight = Math.max(30, nameHeight + detailsHeight + 9);
    if (y + rowHeight > 738) {
      doc.addPage();
      y = drawTableHeading(doc, 48);
    }

    doc.font('Helvetica-Bold').fontSize(9).fillColor('#172033')
      .text(item.name, 48, y, { width: 260 });
    if (details) {
      doc.font('Helvetica').fontSize(8).fillColor('#526075')
        .text(details, 48, y + nameHeight + 2, { width: 260 });
    }
    doc.font('Helvetica').fontSize(8).fillColor('#172033')
      .text(item.unit || '—', 317, y, { width: 58 })
      .text(formatMoney(item.unitPriceMinor, item.currency), 378, y, { width: 122, align: 'right' })
      .text(item.taxRateBps === undefined ? '—' : `${(item.taxRateBps / 100).toFixed(2)}%`, 504, y, { width: 43, align: 'right' });
    y += rowHeight;
    drawRule(doc, y, '#edf0f5');
    y += 8;
  }

  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    doc.font('Helvetica').fontSize(8).fillColor('#8490a3')
      .text(`QuoteFlow | ${tenant.name} | Page ${index + 1} of ${range.count}`, 48, 780, { width: 499, align: 'center' });
  }
  return doc;
}
