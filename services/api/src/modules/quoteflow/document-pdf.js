import PDFDocument from 'pdfkit';
import {
  drawPageFooter,
  drawTopAccent,
  drawWordmark,
  formatDate,
  formatMoney,
  PDF_COLORS,
  PDF_LAYOUT,
} from './pdf-style.js';

function line(doc, x1, y1, x2, y2, color = PDF_COLORS.border) {
  doc.strokeColor(color).lineWidth(0.7).moveTo(x1, y1).lineTo(x2, y2).stroke();
}

function drawTableHeading(doc, y) {
  doc.roundedRect(PDF_LAYOUT.left, y, PDF_LAYOUT.width, 29, 5).fill(PDF_COLORS.navy);
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PDF_COLORS.white);
  doc.text('DESCRIPTION', 58, y + 10, { width: 215 });
  doc.text('QTY', 280, y + 10, { width: 54, align: 'right' });
  doc.text('UNIT PRICE', 343, y + 10, { width: 90, align: 'right' });
  doc.text('AMOUNT', 440, y + 10, { width: 97, align: 'right' });
  return y + 38;
}

function drawRunningHeader(doc, title, number, withTableHeading = false) {
  drawTopAccent(doc);
  drawWordmark(doc, 48, 24);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(PDF_COLORS.ink)
    .text(`${title}  |  ${number}`, 300, 34, { width: 247, align: 'right' });
  line(doc, 48, 69, 547, 69);
  return withTableHeading ? drawTableHeading(doc, 82) : 88;
}

function addressLines(address) {
  if (!address) return [];
  return [
    address.line1,
    address.line2,
    [address.city, address.province, address.postalCode].filter(Boolean).join(', '),
    address.country,
  ].filter(Boolean);
}

function drawDocumentHeader(doc, kind, document, title, number) {
  const business = document.businessSnapshot ?? {};
  const customer = document.customerSnapshot ?? {};
  drawTopAccent(doc);
  drawWordmark(doc);
  doc.roundedRect(366, 26, 181, 64, 8).fill(PDF_COLORS.navy);
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#A7F3D0')
    .text(kind === 'invoice' ? 'PAYMENT DOCUMENT' : 'PRICE PROPOSAL', 380, 39, { width: 153, align: 'right' });
  doc.font('Helvetica-Bold').fontSize(17).fillColor(PDF_COLORS.white)
    .text(title, 380, 55, { width: 153, align: 'right' });

  doc.font('Helvetica-Bold').fontSize(14).fillColor(PDF_COLORS.ink)
    .text(business.name ?? 'Business', 48, 72, { width: 300 });
  const businessHeight = doc.heightOfString(business.name ?? 'Business', { width: 300, fontSize: 14 });
  const issuerDetails = [
    business.contactEmail,
    business.contactPhone,
    business.vatNumber ? `VAT ${business.vatNumber}` : null,
  ].filter(Boolean).join('  |  ');
  const issuerY = 73 + businessHeight + 3;
  doc.font('Helvetica').fontSize(8).fillColor(PDF_COLORS.muted)
    .text(issuerDetails, 48, issuerY, { width: 300 });
  const issuerHeight = issuerDetails
    ? doc.heightOfString(issuerDetails, { width: 300, fontSize: 8 })
    : 0;
  const dividerY = Math.max(119, issuerY + issuerHeight + 10);
  line(doc, 48, dividerY, 547, dividerY, '#B8C3D1');

  const cardY = dividerY + 13;
  const buyerDetails = [
    customer.legalName,
    customer.email,
    customer.phone,
    ...addressLines(customer.billingAddress),
  ].filter(Boolean);
  const detailsText = buyerDetails.join('\n');
  doc.font('Helvetica').fontSize(8).fillColor(PDF_COLORS.muted);
  const customerName = customer.displayName ?? 'Customer';
  const customerNameHeight = doc.font('Helvetica-Bold').fontSize(11)
    .heightOfString(customerName, { width: 274 });
  doc.font('Helvetica').fontSize(8);
  const detailsHeight = detailsText
    ? doc.heightOfString(detailsText, { width: 270, fontSize: 8, lineGap: 1 })
    : 0;
  const detailsY = cardY + 29 + customerNameHeight;
  const cardHeight = Math.max(92, detailsY - cardY + detailsHeight + 10);
  doc.roundedRect(48, cardY, 300, cardHeight, 7).fill(PDF_COLORS.light);
  doc.roundedRect(360, cardY, 187, cardHeight, 7).fill(PDF_COLORS.light);

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PDF_COLORS.teal)
    .text('BILL TO', 60, cardY + 11);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(PDF_COLORS.ink)
    .text(customerName, 60, cardY + 25, { width: 274 });
  if (detailsText) {
    doc.font('Helvetica').fontSize(8).fillColor(PDF_COLORS.muted)
      .text(detailsText, 60, detailsY, { width: 274, lineGap: 1 });
  }

  const secondLabel = kind === 'invoice' ? 'DUE DATE' : 'VALID UNTIL';
  const dates = [
    [kind === 'invoice' ? 'ISSUE DATE' : 'ISSUED', formatDate(document.issueDate)],
    [secondLabel, formatDate(kind === 'invoice' ? document.dueDate : document.validUntil)],
  ];
  dates.forEach(([label, value], index) => {
    const rowY = cardY + 21 + index * 27;
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PDF_COLORS.muted)
      .text(label, 373, rowY, { width: 74 });
    doc.font('Helvetica-Bold').fontSize(9).fillColor(PDF_COLORS.ink)
      .text(value, 443, rowY - 1, { width: 91, align: 'right' });
  });

  const tableY = cardY + cardHeight + 18;
  return drawTableHeading(doc, tableY);
}

function wrapText(doc, text, width) {
  const lines = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      let remaining = word;
      while (remaining && doc.widthOfString(current ? `${current} ${remaining}` : remaining) > width) {
        if (current) {
          lines.push(current);
          current = '';
        } else {
          let splitAt = 1;
          while (splitAt < remaining.length
            && doc.widthOfString(remaining.slice(0, splitAt + 1)) <= width) splitAt += 1;
          lines.push(remaining.slice(0, splitAt));
          remaining = remaining.slice(splitAt);
        }
      }
      if (remaining) current = current ? `${current} ${remaining}` : remaining;
    }
    if (current) lines.push(current);
  }
  return lines;
}

function drawTextSection(doc, title, text, y, headerContext) {
  const sectionWidth = PDF_LAYOUT.width;
  const lineHeight = 12.5;
  const drawLabel = (label) => {
    doc.font('Helvetica-Bold').fontSize(8).fillColor(PDF_COLORS.teal).text(label, 48, y);
    y += 14;
  };
  if (y + 22 > PDF_LAYOUT.contentBottom) {
    doc.addPage();
    y = drawRunningHeader(doc, headerContext.title, headerContext.number);
  }
  drawLabel(title);
  doc.font('Helvetica').fontSize(9).fillColor(PDF_COLORS.ink);
  for (const contentLine of wrapText(doc, text, sectionWidth)) {
    if (y + lineHeight > PDF_LAYOUT.contentBottom) {
      doc.addPage();
      y = drawRunningHeader(doc, headerContext.title, headerContext.number);
      drawLabel(`${title} (CONTINUED)`);
      doc.font('Helvetica').fontSize(9).fillColor(PDF_COLORS.ink);
    }
    if (contentLine) doc.text(contentLine, 48, y, { width: sectionWidth, lineBreak: false });
    y += contentLine ? lineHeight : 6;
  }
  return y + 10;
}

function drawTotals(doc, kind, document, y, headerContext) {
  const rows = [
    ['Subtotal', document.subtotalMinor],
    ...(document.discountMinor > 0 ? [['Discount', -document.discountMinor]] : []),
    ['Tax', document.taxTotalMinor],
  ];
  const height = 110 + (kind === 'invoice' ? 42 : 0) + Math.max(0, rows.length - 3) * 18;
  if (y + height > PDF_LAYOUT.contentBottom) {
    doc.addPage();
    y = drawRunningHeader(doc, headerContext.title, headerContext.number);
  }

  const x = 310;
  const width = 237;
  doc.roundedRect(x, y, width, height, 8).fill(PDF_COLORS.light);
  doc.font('Helvetica-Bold').fontSize(7.5).fillColor(PDF_COLORS.teal)
    .text('SUMMARY', x + 14, y + 11);
  let rowY = y + 28;
  for (const [label, amount] of rows) {
    doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.muted)
      .text(label, x + 14, rowY, { width: 103 });
    doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.ink)
      .text(formatMoney(amount, document.currency), x + 119, rowY, { width: 104, align: 'right' });
    rowY += 18;
  }
  line(doc, x + 14, rowY + 2, x + width - 14, rowY + 2);
  rowY += 12;
  doc.font('Helvetica-Bold').fontSize(10).fillColor(PDF_COLORS.ink)
    .text('TOTAL', x + 14, rowY, { width: 103 });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(PDF_COLORS.navy)
    .text(formatMoney(document.totalMinor, document.currency), x + 119, rowY, { width: 104, align: 'right' });
  rowY += 22;
  if (kind === 'invoice') {
    doc.font('Helvetica').fontSize(8).fillColor(PDF_COLORS.muted)
      .text('Paid', x + 14, rowY, { width: 103 });
    doc.text(formatMoney(document.amountPaidMinor, document.currency), x + 119, rowY, { width: 104, align: 'right' });
    rowY += 17;
    doc.font('Helvetica-Bold').fontSize(9).fillColor(PDF_COLORS.teal)
      .text('BALANCE DUE', x + 14, rowY, { width: 103 });
    doc.text(formatMoney(document.balanceDueMinor, document.currency), x + 119, rowY, { width: 104, align: 'right' });
  }
  return y + height + 16;
}

export function createDocumentPdf({ kind, document, lines: items }) {
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
  const title = kind === 'invoice' ? 'INVOICE' : 'QUOTATION';
  const number = kind === 'invoice' ? document.invoiceNumber : document.quotationNumber;
  const headerContext = { title, number };
  doc.info.Title = `${title} ${number}`;
  doc.info.Author = document.businessSnapshot?.name ?? 'QuoteFlow';

  let y = drawDocumentHeader(doc, kind, document, title, number);
  items.forEach((item, index) => {
    doc.font('Helvetica').fontSize(8.5);
    const descriptionHeight = doc.heightOfString(item.description, { width: 210, fontSize: 8.5, lineGap: 1 });
    const metadata = [item.unit, item.taxRateBps !== undefined ? `Tax ${(item.taxRateBps / 100).toFixed(2)}%` : null]
      .filter(Boolean).join('  |  ');
    const metadataHeight = metadata
      ? doc.heightOfString(metadata, { width: 210, fontSize: 7.5 })
      : 0;
    const rowHeight = Math.max(34, descriptionHeight + metadataHeight + 13);
    if (y + rowHeight > PDF_LAYOUT.contentBottom) {
      doc.addPage();
      y = drawRunningHeader(doc, title, number, true);
    }

    if (index % 2 === 0) {
      doc.roundedRect(48, y - 5, 499, rowHeight, 4).fill(PDF_COLORS.stripe);
    }
    doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.ink)
      .text(item.description, 58, y, { width: 210, lineGap: 1 });
    if (metadata) {
      doc.font('Helvetica').fontSize(7.5).fillColor(PDF_COLORS.muted)
        .text(metadata, 58, y + descriptionHeight + 2, { width: 210 });
    }
    doc.font('Helvetica').fontSize(8.5).fillColor(PDF_COLORS.ink)
      .text(Number(item.quantity).toLocaleString('en-ZA', { maximumFractionDigits: 4 }), 280, y, { width: 54, align: 'right' })
      .text(formatMoney(item.unitPriceMinor, document.currency), 343, y, { width: 90, align: 'right' })
      .text(formatMoney(item.lineTotalMinor, document.currency), 440, y, { width: 97, align: 'right' });
    y += rowHeight;
    line(doc, 48, y, 547, y, '#E9EEF4');
    y += 7;
  });

  y = drawTotals(doc, kind, document, y, headerContext);
  if (document.notes) y = drawTextSection(doc, 'NOTES', document.notes, y, headerContext);
  if (document.terms) drawTextSection(doc, 'TERMS', document.terms, y, headerContext);

  drawPageFooter(doc, `QuoteFlow  |  ${title.toLowerCase()} ${number}`);
  return doc;
}

export function setPdfDownloadHeaders(res, filename) {
  const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
}
