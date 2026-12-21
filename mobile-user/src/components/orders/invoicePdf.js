// Invoice PDFs. The web built them with jsPDF (UserOrderDetails) and html2canvas + jsPDF
// (OrderInvoice) and downloaded the file; here the same layouts are HTML for expo-print,
// and the PDF is handed to the share sheet.
import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Render HTML to a PDF named `filename` and open the share sheet.
export async function sharePdf(html, filename) {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  let shareUri = uri;
  try {
    const target = new File(Paths.cache, filename);
    if (target.exists) target.delete();
    new File(uri).move(target);
    shareUri = target.uri;
  } catch {
    // keep the generated name
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: filename });
  }
  return shareUri;
}

export function printHtml(html) {
  return Print.printAsync({ html });
}

/** UserOrderDetails "Invoice": title, order facts, item table and total. */
export function buildSummaryInvoiceHtml({ companyName, facts, items = [], total = 0 }) {
  const rows = items
    .map((item) => {
      const qty = Number(item.quantity || item.qty) || 1;
      const price = Number(item.price) || 0;
      const name = item.variantName ? `${item.name || "Item"} (${item.variantName})` : item.name || "Item";
      return `<tr><td>${esc(name)}</td><td class="c">${qty}</td><td class="r">₹${price.toFixed(2)}</td><td class="r"><b>₹${(price * qty).toFixed(2)}</b></td></tr>`;
    })
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
  @page { size: A4; margin: 0; }
  body { margin: 0; padding: 14mm 14mm 14mm; font-family: Helvetica, Arial, sans-serif; font-size: 10pt; color: #000; }
  h1 { font-size: 16pt; text-align: center; margin: 0 0 8mm; }
  .fact { display: flex; margin: 0 6mm 2mm; line-height: 1.5; } .fact b { width: 40mm; flex: none; }
  table { width: 100%; border-collapse: collapse; margin-top: 6mm; font-size: 9pt; }
  th { background: #000; color: #fff; text-align: left; font-size: 10pt; padding: 2mm; } td { padding: 2mm; }
  tbody tr:nth-child(odd) td { background: #f5f5f5; }
  th.c, .c { text-align: center; } th.r, .r { text-align: right; }
  .total { text-align: right; font-size: 12pt; font-weight: bold; margin-top: 6mm; }
</style></head><body>
  <h1>${esc(companyName)} Order: Summary and Receipt</h1>
  ${facts.map(([label, value]) => `<div class="fact"><b>${esc(label)}:</b><span>${esc(value || "N/A")}</span></div>`).join("")}
  <table><thead><tr><th>Item</th><th class="c">Quantity</th><th class="r">Unit Price</th><th class="r">Total Price</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="total">Total: &nbsp; ₹${Number(total || 0).toFixed(2)}</div>
</body></html>`;
}

/** OrderTracking "Download invoice": orange band, info cards, item table and totals. */
export function buildTrackingInvoiceHtml({ brandName, logo, orderId, issuedAt, cards, items = [], totals, grandTotal }) {
  const rs = (value) => `Rs. ${Number(value || 0).toFixed(2)}`;
  const card = ({ title, lines }, full) =>
    `<div class="card${full ? " full" : ""}"><h3>${esc(title)}</h3>${lines.filter(Boolean).map((line) => `<p>${esc(line)}</p>`).join("")}</div>`;
  const rows = items
    .map((item) => {
      const qty = Number(item.quantity) || 1;
      const name = item.variantName ? `${item.name || "Item"} (${item.variantName})` : item.name || "Item";
      return `<tr><td>${esc(name)}</td><td class="c">${qty}</td><td class="r">${rs(item.price)}</td><td class="r">${rs(Number(item.price || 0) * qty)}</td></tr>`;
    })
    .join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Helvetica, Arial, sans-serif; font-size: 9pt; color: #0f172a; }
  .band { display: flex; align-items: center; gap: 16pt; height: 112pt; padding: 0 36pt; background: #ff6a00; border-bottom: 4pt solid #e85d04; color: #fff; }
  .band img { width: 56pt; height: 56pt; padding: 6pt; border-radius: 10pt; background: #fff; object-fit: contain; }
  .band h1 { margin: 0 0 4pt; font-size: 22pt; } .band .sub { font-size: 11pt; } .band .right { margin-left: auto; text-align: right; font-size: 10pt; line-height: 1.6; }
  .page { padding: 24pt 36pt 60pt; }
  .cards { display: flex; flex-wrap: wrap; gap: 10pt; margin-bottom: 14pt; }
  .card { flex: 1 1 30%; min-height: 78pt; padding: 12pt; border: 0.6pt solid #ffd6ba; border-radius: 8pt; background: #fff8f2; } .card.full { flex-basis: 100%; }
  .card h3 { margin: 0 0 8pt; font-size: 9pt; text-transform: uppercase; color: #e85d04; } .card p { margin: 0 0 3pt; line-height: 1.35; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; color: #1f2937; }
  th { background: #ff6a00; color: #fff; text-align: left; } th, td { padding: 8pt; border: 0.4pt solid #ffd6ba; } tbody tr:nth-child(even) td { background: #fff7ed; }
  th.c, .c { text-align: center; } th.r, .r { text-align: right; }
  .totals { width: 220pt; margin: 18pt 0 0 auto; padding: 12pt 14pt; border: 0.6pt solid #ffd6ba; border-radius: 8pt; background: #fff8f2; page-break-inside: avoid; }
  .totals div { display: flex; justify-content: space-between; font-size: 10pt; padding: 2pt 0; } .totals span { color: #64748b; }
  .totals .grand { margin-top: 6pt; padding-top: 8pt; border-top: 1pt solid #ff6a00; font-size: 12pt; font-weight: bold; color: #e85d04; } .totals .grand span { color: inherit; }
  .foot { display: flex; justify-content: space-between; margin-top: 30pt; padding-top: 10pt; border-top: 0.6pt solid #ffd6ba; font-size: 8pt; color: #64748b; }
</style></head><body>
  <div class="band">${logo ? `<img src="${esc(logo)}" />` : ""}<div><h1>${esc(brandName)}</h1><div class="sub">Tax Invoice</div></div>
    <div class="right">Order Invoice<br/>INV-${esc(orderId)}<br/>Issued: ${esc(issuedAt)}</div></div>
  <div class="page">
    <div class="cards">${cards.map((entry) => card(entry, entry.full)).join("")}</div>
    <table><thead><tr><th>Item</th><th class="c">Qty</th><th class="r">Unit Price</th><th class="r">Line Total</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="totals">${totals.map(([label, value]) => `<div><span>${esc(label)}</span><b style="font-weight:normal">${value < 0 ? `- ${rs(-value)}` : rs(value)}</b></div>`).join("")}
      <div class="grand"><span>Grand Total</span><b>${rs(grandTotal)}</b></div></div>
    <div class="foot"><div>${esc(brandName)} · System generated tax invoice</div><div>Thank you for ordering with us.</div></div>
  </div>
</body></html>`;
}

/** OrderInvoice: the on-screen invoice card, styled as the web prints it. */
export function buildOrderInvoiceHtml(inv) {
  const rows = inv.items
    .map((i) => `<tr><td>${esc(i.name)}${i.variant ? `<br/><small>${esc(i.variant)}</small>` : ""}</td><td class="c">${i.quantity}</td><td class="r">${i.price}</td><td class="r">${i.total}</td></tr>`)
    .join("");
  const line = ([label, value, color]) => `<div class="line"${color ? ` style="color:${color}"` : ""}><span>${esc(label)}</span><span>${value}</span></div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>
  body { font-family: Arial, sans-serif; padding: 40px; color: #333; font-size: 14px; }
  .head { border-bottom: 2px solid #FF6A00; padding-bottom: 20px; margin-bottom: 30px; }
  h1 { font-size: 32px; color: #FF6A00; margin: 0 0 10px; } h3 { margin: 0 0 8px; } p { margin: 0 0 4px; }
  .details { display: flex; justify-content: space-between; gap: 20px; margin: 30px 0; }
  table { width: 100%; border-collapse: collapse; margin: 20px 0; } th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
  .c { text-align: center; } .r { text-align: right; }
  .line { display: flex; justify-content: space-between; padding: 8px 0; font-size: 16px; }
  .grand { font-size: 24px; font-weight: bold; color: #FF6A00; border-top: 2px solid #FF6A00; padding-top: 10px; }
  .foot { margin-top: 32px; text-align: center; color: #777; }
</style></head><body>
  <div class="head"><h1>INVOICE</h1><p>${esc(inv.company)}</p><p>${esc(inv.platform)}</p><p><b>${esc(inv.status)}</b></p></div>
  <div class="details"><div><h3>Bill To:</h3>${inv.billTo.map((l) => `<p>${esc(l)}</p>`).join("")}</div>
    <div class="r"><h3>Invoice Details:</h3>${inv.facts.map(([k, v]) => `<p><b>${esc(k)}:</b> ${esc(v)}</p>`).join("")}</div></div>
  <h3>Order Items:</h3>
  <table><thead><tr><th>Item</th><th class="c">Quantity</th><th class="r">Unit Price</th><th class="r">Total</th></tr></thead><tbody>${rows}</tbody></table>
  ${inv.totals.map(line).join("")}<div class="line grand"><span>Total:</span><span>${inv.total}</span></div>
  <div class="foot"><p>Thank you for your order!</p><p>For any queries, please contact our support team.</p></div>
</body></html>`;
}
