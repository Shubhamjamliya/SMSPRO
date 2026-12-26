import PDFDocument from 'pdfkit';
import { ValidationError } from '../../../core/auth/errors.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
import { shoppingList } from '../utils/recipe.js';

const GROUP_ORDER = [
  ['material', 'Materials required'],
  ['composite', 'Work items (materials and labour included)'],
  ['labour', 'Labour'],
  ['other', 'Equipment, transport and other'],
];

// pdfkit's built-in fonts have no rupee sign, so the document says "Rs."
const money = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
const qty = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 3 });

/**
 * The quotation as a PDF the customer can keep, from what was SENT (the contract snapshot),
 * so it never changes if the rate card does. Returns a Buffer.
 */
export const renderQuotationPdf = (request, contractor) => new Promise((resolve, reject) => {
  const c = request.contract;
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Quotation ${c.number}` } });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);

  const L = 40;
  const W = 515;
  const ensure = (h = 60) => { if (doc.y > 800 - h) doc.addPage(); };
  const heading = (text) => {
    ensure(80);
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(11).fillColor('#111').text(text, L, doc.y);
    doc.moveTo(L, doc.y + 2).lineTo(L + W, doc.y + 2).strokeColor('#ddd').stroke();
    doc.moveDown(0.5);
  };
  const pair = (label, value, bold = false) => {
    ensure();
    const y = doc.y;
    doc.font('Helvetica').fontSize(9.5).fillColor('#555').text(label, L, y, { width: 300 });
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor('#111').text(value, L + 300, y, { width: W - 300, align: 'right' });
    doc.moveDown(0.3);
  };

  // ---- header
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#111').text('QUOTATION', L, 40);
  doc.font('Helvetica').fontSize(10).fillColor('#555')
    .text(`No. ${c.number}${c.revision > 1 ? ` (revision ${c.revision})` : ''}`, L, 66)
    .text(`Date: ${date(c.sentAt)}    Valid until: ${date(c.validUntil)}`, L, 80);
  doc.y = 104;

  heading('Prepared for');
  pair('Customer', request.contact?.name || '-');
  pair('Phone', request.contact?.phone || '-');
  pair('Site', [request.site?.address, request.site?.area, request.site?.city, request.site?.pincode].filter(Boolean).join(', ') || '-');
  pair('Package', `${request.package?.name || '-'} (${request.package?.segment || ''})`);
  pair('Built-up area', `${qty(request.site?.totalBuiltUpArea)} sq.ft, ${request.site?.floors} floor(s)`);
  if (contractor) pair('Contractor', contractor.businessName || '-');
  if (c.durationDays) pair('Estimated duration', `${c.durationDays} days`);

  if (c.scope) {
    heading('Scope of work');
    doc.font('Helvetica').fontSize(9.5).fillColor('#222').text(c.scope, L, doc.y, { width: W });
  }

  [['Included in the price', c.inclusions], ['Not included', c.exclusions]].forEach(([title, items]) => {
    if (!items?.length) return;
    heading(title);
    doc.font('Helvetica').fontSize(9.5).fillColor('#222')
      .text(items.map((item) => `• ${item}`).join('\n'), L, doc.y, { width: W });
  });

  // ---- itemised lines, grouped by what they pay for
  const lines = c.lineItems || [];
  const colX = { desc: L, qty: L + 270, unit: L + 325, rate: L + 370, amt: L + 445 };
  GROUP_ORDER.forEach(([type, title]) => {
    const rows = lines.filter((l) => (l.costType || 'composite') === type);
    if (!rows.length) return;
    heading(title);
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#555');
    const hy = doc.y;
    doc.text('Item', colX.desc, hy, { width: 265 }).text('Qty', colX.qty, hy, { width: 50, align: 'right' })
      .text('Unit', colX.unit, hy, { width: 40 }).text('Rate', colX.rate, hy, { width: 70, align: 'right' })
      .text('Amount', colX.amt, hy, { width: 70, align: 'right' });
    doc.moveDown(0.4);
    rows.forEach((l) => {
      ensure(50);
      const y = doc.y;
      doc.font('Helvetica').fontSize(9).fillColor('#111').text(l.description, colX.desc, y, { width: 265 });
      const afterDesc = doc.y;
      const small = [l.specification, l.suppliedBy === 'company' ? 'Supplied by the company' : ''].filter(Boolean).join(' | ');
      if (small) {
        doc.font('Helvetica').fontSize(8).fillColor('#777').text(small, colX.desc, afterDesc, { width: 265 });
      }
      const bottom = doc.y;
      doc.font('Helvetica').fontSize(9).fillColor('#111')
        .text(qty(l.quantity), colX.qty, y, { width: 50, align: 'right' })
        .text(l.unit || '', colX.unit, y, { width: 40 })
        .text(money(l.rate), colX.rate, y, { width: 70, align: 'right' })
        .text(money(l.amount), colX.amt, y, { width: 70, align: 'right' });
      doc.y = bottom + 3;
    });
  });

  if (c.customerMaterials?.length) {
    heading('You will buy (not part of this price)');
    doc.font('Helvetica').fontSize(9.5).fillColor('#222');
    shoppingList(c.customerMaterials).forEach((m) => {
      ensure(30);
      doc.text(`• ${m.description}${m.specification ? ` (${m.specification})` : ''} - ${qty(m.quantity)} ${m.unit || ''}`, L, doc.y, { width: W });
    });
  }

  // ---- totals
  heading('Summary');
  if (c.costSummary) {
    GROUP_ORDER.forEach(([type, title]) => {
      if (c.costSummary[type] > 0) pair(title, money(c.costSummary[type]));
    });
  }
  pair('Item total', money(c.subtotal ?? c.price), true);
  if (c.discountAmount > 0) pair(`Discount (${c.discountPercent}%)`, `- ${money(c.discountAmount)}`);
  if (c.contingencyAmount > 0) pair(`Contingency (${c.contingencyPercent}%)`, money(c.contingencyAmount));
  if (c.gstPercent > 0) pair(`GST (${c.gstPercent}%)`, money(c.gstAmount));
  pair('TOTAL PAYABLE', money(c.price), true);

  if (c.stages?.length) {
    heading('Payment schedule');
    c.stages.forEach((st, i) => pair(`${i + 1}. ${st.name}${st.isAdvance ? ' (advance)' : ''} - ${st.percentage}%`, money(st.amount)));
  }

  heading('Terms and conditions');
  doc.font('Helvetica').fontSize(9).fillColor('#222').text([c.terms, c.supplyTerms].filter(Boolean).join('\n'), L, doc.y, { width: W });
  doc.moveDown(1.2).font('Helvetica-Oblique').fontSize(8).fillColor('#888')
    .text('This quotation is valid until the date above. Accepting it in the app confirms the price, scope, payment schedule and terms.', L, doc.y, { width: W });
  doc.end();
});

/** Load the request (optionally for one customer only) and render its sent quotation. */
export const quotationPdfFor = async (requestId, { customerId = null } = {}) => {
  const filter = { _id: requestId };
  if (customerId) filter.customerId = customerId;
  const request = await PackageRequest.findOne(filter).lean();
  if (!request) throw new ValidationError('Request not found');
  // A customer cannot download a quotation the contractor has not yet agreed to.
  const hidden = customerId ? ['none', 'pending_contractor'] : ['none'];
  if (!request.contract?.status || hidden.includes(request.contract.status)) {
    throw new ValidationError('No quotation has been sent for this request yet');
  }
  const contractor = request.assignedContractorId
    ? await ContractorProfile.findById(request.assignedContractorId).select('businessName').lean()
    : null;
  return { buffer: await renderQuotationPdf(request, contractor), number: request.contract.number };
};
