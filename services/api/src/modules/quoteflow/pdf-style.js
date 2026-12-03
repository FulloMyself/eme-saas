export const PDF_COLORS = Object.freeze({
  navy: '#101B2D',
  teal: '#0F766E',
  ink: '#172033',
  muted: '#64748B',
  border: '#DCE3EC',
  light: '#F3F6FA',
  stripe: '#F8FAFC',
  white: '#FFFFFF',
});

export const PDF_LAYOUT = Object.freeze({
  left: 48,
  right: 547,
  width: 499,
  contentBottom: 750,
});

export function formatMoney(minor, currency) {
  return new Intl.NumberFormat('en-ZA', { style: 'currency', currency }).format(minor / 100);
}

export function formatDate(value) {
  return value
    ? new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value))
    : '—';
}

export function drawTopAccent(doc) {
  doc.save().rect(0, 0, 595.28, 7).fill(PDF_COLORS.teal).restore();
}

export function drawWordmark(doc, x = PDF_LAYOUT.left, y = 28) {
  doc.save();
  doc.roundedRect(x, y, 28, 28, 6).fill(PDF_COLORS.navy);
  doc.font('Helvetica-Bold').fontSize(14).fillColor(PDF_COLORS.white)
    .text('Q', x, y + 6, { width: 28, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(14).fillColor(PDF_COLORS.navy)
    .text('QuoteFlow', x + 38, y + 1, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(6.5).fillColor(PDF_COLORS.muted)
    .text('BY ESTABLISHED MEDIA AND ENTERPRISES', x + 39, y + 17, { lineBreak: false });
  doc.restore();
}

export function drawPageFooter(doc, label) {
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    doc.save();
    doc.strokeColor(PDF_COLORS.border).lineWidth(0.7)
      .moveTo(PDF_LAYOUT.left, 773).lineTo(PDF_LAYOUT.right, 773).stroke();
    doc.font('Helvetica').fontSize(7.5).fillColor(PDF_COLORS.muted)
      .text(label, PDF_LAYOUT.left, 782, { width: 350, lineBreak: false })
      .text(`Page ${index + 1} of ${range.count}`, 410, 782, { width: 137, align: 'right', lineBreak: false });
    doc.restore();
  }
}
