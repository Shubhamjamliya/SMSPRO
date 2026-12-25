import PDFDocument from 'pdfkit';
import { ValidationError } from '../../../core/auth/errors.js';
import { SupplierOrder } from '../models/supplierOrder.model.js';
import { getSettings } from './settings.service.js';

// pdfkit's built-in fonts have no rupee sign, so the document says "Rs."
const money = (n) => `Rs. ${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '-');

/** The purchase order the office sends to the supplier. Only buying figures: nothing about the customer's price. */
export const renderOrderPdf = (order, terms) => new Promise((resolve, reject) => {
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Order ${order.number}` } });
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);

  const L = 40;
  const W = 515;
  const ensure = (h) => { if (doc.y > 800 - h) doc.addPage(); };
  const pair = (label, value, bold = false) => {
    ensure(40);
    const y = doc.y;
    doc.font('Helvetica').fontSize(9.5).fillColor('#555').text(label, L, y, { width: 140 });
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor('#111').text(value || '-', L + 145, y, { width: W - 145 });
    doc.moveDown(0.35);
  };

  doc.font('Helvetica-Bold').fontSize(20).fillColor('#111').text('PURCHASE ORDER', L, 40);
  doc.font('Helvetica').fontSize(10).fillColor('#555').text(`No. ${order.number}    Date: ${date(new Date())}${order.status === 'draft' ? '    DRAFT' : ''}`, L, 66);
  doc.y = 92;
  pair('Supplier', [order.supplier?.name, order.supplier?.phone].filter(Boolean).join(', '), true);
  if (order.supplier?.gstNumber) pair('Supplier GST', order.supplier.gstNumber);
  pair('Deliver to', order.deliveryAddress);
  pair('Contact at site', order.siteContact);
  pair('Deliver by', order.deliveryDate ? date(order.deliveryDate) : 'As soon as possible');
  doc.moveDown(0.8);

  const col = { item: L, qty: L + 270, rate: L + 355, amt: L + 435 };
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#555');
  const hy = doc.y;
  doc.text('Item', col.item, hy).text('Quantity', col.qty, hy, { width: 80, align: 'right' })
    .text('Rate', col.rate, hy, { width: 75, align: 'right' }).text('Amount', col.amt, hy, { width: 80, align: 'right' });
  doc.moveTo(L, doc.y + 3).lineTo(L + W, doc.y + 3).strokeColor('#ddd').stroke();
  doc.moveDown(0.6);
  order.items.forEach((i) => {
    ensure(50);
    const y = doc.y;
    doc.font('Helvetica').fontSize(9.5).fillColor('#111')
      .text([i.name, i.brand, i.specification].filter(Boolean).join(', '), col.item, y, { width: 260 });
    const bottom = doc.y;
    doc.text(`${i.quantity} ${i.unit}`, col.qty, y, { width: 80, align: 'right' })
      .text(money(i.buyRate), col.rate, y, { width: 75, align: 'right' })
      .text(money(i.amount), col.amt, y, { width: 80, align: 'right' });
    doc.y = Math.max(bottom, doc.y) + 4;
  });
  doc.moveDown(0.6);
  pair('Items', money(order.subtotal));
  if (order.transportCharge > 0) pair('Transport', money(order.transportCharge));
  if (order.gstAmount > 0) pair(`GST (${order.gstPercent}%)`, money(order.gstAmount));
  pair('TOTAL', money(order.total), true);
  if (order.notes) pair('Notes', order.notes);
  if (terms) {
    ensure(80);
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(10).fillColor('#111').text('Terms', L, doc.y);
    doc.font('Helvetica').fontSize(9).fillColor('#222').text(terms, L, doc.y + 2, { width: W });
  }
  doc.end();
});

export const orderPdfFor = async (orderId) => {
  const order = await SupplierOrder.findById(orderId).lean();
  if (!order) throw new ValidationError('Order not found');
  const terms = order.status === 'draft' ? (await getSettings()).materialSupply?.orderTerms : order.terms;
  return { buffer: await renderOrderPdf(order, terms), number: order.number };
};
