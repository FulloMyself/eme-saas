import PDFDocument from 'pdfkit';
import {
  drawPageFooter,
  drawTopAccent,
  drawWordmark,
  formatMoney,
  PDF_COLORS,
  PDF_LAYOUT,
} from './pdf-style.js';

function drawRule(doc, y, color = PDF_COLORS.border) {
  doc.strokeColor(color).lineWidth(0.7)
    .moveTo(PDF_LAYOUT.left, y).lineTo(PDF_LAYOUT.right, y).stroke();
}

function drawTableHeading(doc, y) {
  doc.roundedRect(PDF_LAYOUT.left, y, PDF_LAYOUT.width, 27, 5).fill(PDF_COLORS.light);
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PDF_COLORS.muted);
  doc.text('ITEM / DESCRIPTION', 58, y + 9, { width: 250 });
  doc.text('UNIT', 319, y + 9, { width: 48 });
  doc.text('UNIT PRICE', 374, y + 9, { width: 112, align: 'right' });
  doc.text('TAX', 493, y + 9, { width: 44, align: 'right' });
  return y + 36;
}

function drawCoverHeader(doc, tenant, generatedAt) {
  drawTopAccent(doc);
  drawWordmark(doc);
  doc.roundedRect(366, 26, 181, 62, 8).fill(PDF_COLORS.navy);
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#A7F3D0')
    .text('BUSINESS CATALOGUE', 380, 39, { width: 153, align: 'right' });
  doc.font('Helvetica-Bold').fontSize(14).fillColor(PDF_COLORS.white)
    .text('PRODUCTS & SERVICES', 380, 55, { width: 153, align: 'right' });

  doc.font('Helvetica-Bold').fontSize(15).fillColor(PDF_COLORS.ink)
    .text(tenant.name, 48, 77, { width: 300 });
  const nameHeight = doc.heightOfString(tenant.name, { width: 300, fontSize: 15 });
  const contactDetails = [
    tenant.contactEmail,
    tenant.contactPhone,
    tenant.vatNumber ? `VAT ${tenant.vatNumber}` : null,
  ].filter(Boolean);
  const contactY = 78 + nameHeight + 3;
  doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.muted)
    .text(contactDetails.join('  |  ') || 'Contact details available on request', 48, contactY, { width: 300 });
  const contactHeight = doc.heightOfString(
    contactDetails.join('  |  ') || 'Contact details available on request',
    { width: 300, fontSize: 8.5 },
  );
  const preparedY = Math.max(100, contactY);
  doc.font('Helvetica').fontSize(8).fillColor(PDF_COLORS.muted).text(
    `Prepared ${new Intl.DateTimeFormat('en-ZA', {
      dateStyle: 'medium',
      timeZone: 'Africa/Johannesburg',
    }).format(generatedAt)}`,
    366,
    preparedY,
    { width: 181, align: 'right' },
  );

  const dividerY = Math.max(132, contactY + contactHeight + 9);
  drawRule(doc, dividerY, '#B8C3D1');
  const introY = dividerY + 13;
  doc.roundedRect(48, introY, 499, 42, 7).fill(PDF_COLORS.light);
  doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.ink).text(
    'To order, contact this business with the item name, quantity and any requirements. Final pricing, tax and terms are confirmed on your quotation.',
    60,
    introY + 10,
    { width: 475, lineGap: 2 },
  );
  return drawTableHeading(doc, introY + 55);
}

function drawContinuationHeader(doc, tenant) {
  drawTopAccent(doc);
  drawWordmark(doc, 48, 24);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(PDF_COLORS.ink)
    .text(tenant.name, 300, 34, { width: 247, align: 'right' });
  doc.font('Helvetica').fontSize(7.5).fillColor(PDF_COLORS.muted)
    .text('PRODUCT & SERVICE CATALOGUE', 300, 48, { width: 247, align: 'right' });
  drawRule(doc, 69);
  return drawTableHeading(doc, 82);
}

export function createCataloguePdf({ tenant, items, generatedAt = new Date() }) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
  doc.info.Title = `${tenant.name} - Product and Service Catalogue`;
  doc.info.Author = tenant.name;

  let y = drawCoverHeader(doc, tenant, generatedAt);
  items.forEach((item, index) => {
    const details = [
      item.code ? `Code: ${item.code}` : null,
      item.itemType === 'product' ? 'Product' : 'Service',
      item.description,
    ].filter(Boolean).join('  |  ');
    const nameHeight = doc.font('Helvetica-Bold').fontSize(9.5)
      .heightOfString(item.name, { width: 250 });
    const detailsHeight = details
      ? doc.font('Helvetica').fontSize(8).heightOfString(details, { width: 250, lineGap: 1 })
      : 0;
    const rowHeight = Math.max(36, nameHeight + detailsHeight + 13);
    if (y + rowHeight > PDF_LAYOUT.contentBottom) {
      doc.addPage();
      y = drawContinuationHeader(doc, tenant);
    }

    if (index % 2 === 0) {
      doc.roundedRect(48, y - 5, 499, rowHeight, 4).fill(PDF_COLORS.stripe);
    }
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(PDF_COLORS.ink)
      .text(item.name, 58, y, { width: 250 });
    if (details) {
      doc.font('Helvetica').fontSize(8).fillColor(PDF_COLORS.muted)
        .text(details, 58, y + nameHeight + 2, { width: 250, lineGap: 1 });
    }
    doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.ink)
      .text(item.unit || '—', 319, y, { width: 48 })
      .text(formatMoney(item.unitPriceMinor, item.currency), 374, y, { width: 112, align: 'right' })
      .text(item.taxRateBps === undefined ? '—' : `${(item.taxRateBps / 100).toFixed(2)}%`, 493, y, { width: 44, align: 'right' });
    y += rowHeight;
    drawRule(doc, y, '#E9EEF4');
    y += 7;
  });

  drawPageFooter(doc, 'QuoteFlow  |  Product & service catalogue');
  return doc;
}
