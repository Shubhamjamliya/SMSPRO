import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import sharp from 'sharp';
import QRCode from 'qrcode';
import { formatTagCode } from '../utils/code.util.js';
import { tagUrl } from './asset.service.js';
import { getSettings } from './settings.service.js';

/**
 * Printable sticker sheets, generated on the server so every phone gets the
 * same crisp, correctly sized output.
 *
 * Design rules:
 *  - No personal data on the sticker. Ever. Not the name, phone or plate.
 *  - Error correction Q: up to ~25% of the code can be dirty or scratched.
 *  - The short code is printed in text so a damaged QR can still be typed in.
 */

const MM = 72 / 25.4;
const INK = '#1C1A17';
const GOLD = '#C9A04A';
const SOFT = '#6B635A';
const CUT = '#B9B0A4';

export const STICKER_LAYOUTS = ['vehicle', 'sheet', 'card'];

const TYPE_LINES = {
  vehicle: 'Blocking, lights on, towing or damage? Scan to alert the owner.',
  person: 'If you found me, scan to alert my family.',
  self: 'Scan to alert my family in an emergency.',
  item: 'Found this? Scan to alert the owner.',
};

const cutBox = (doc, x, y, w, h) => {
  doc.save().lineWidth(0.5).dash(3, { space: 3 }).strokeColor(CUT).rect(x, y, w, h).stroke().undash().restore();
};

/** Portrait tag: band · QR · code · footer. Used for the vehicle sticker. */
const drawPortrait = (doc, { x, y, w, h, qr, code, type, brand }) => {
  const r = Math.min(w, h) * 0.06;
  doc.save().roundedRect(x, y, w, h, r).fillAndStroke('#FFFFFF', INK).restore();
  doc.save().lineWidth(2).roundedRect(x, y, w, h, r).stroke(INK).restore();

  const bandH = h * 0.13;
  doc.save().roundedRect(x, y, w, bandH + r, r).clip().rect(x, y, w, bandH).fill(INK).restore();
  doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(bandH * 0.36)
    .text('SCAN TO ALERT OWNER', x, y + bandH * 0.32, { width: w, align: 'center', characterSpacing: 1 });

  const qrSize = Math.min(w * 0.78, h * 0.58);
  doc.image(qr, x + (w - qrSize) / 2, y + bandH + h * 0.04, { width: qrSize, height: qrSize });

  let cy = y + bandH + h * 0.04 + qrSize + h * 0.025;
  doc.fillColor(INK).font('Courier-Bold').fontSize(h * 0.05)
    .text(formatTagCode(code), x, cy, { width: w, align: 'center', characterSpacing: 1.5 });
  cy += h * 0.07;
  doc.fillColor(SOFT).font('Helvetica').fontSize(h * 0.03)
    .text(TYPE_LINES[type] || TYPE_LINES.item, x + w * 0.08, cy, { width: w * 0.84, align: 'center' });

  doc.fillColor(SOFT).font('Helvetica').fontSize(h * 0.024)
    .text(`Owner's number stays private  ·  ${brand}`, x, y + h - h * 0.06, { width: w, align: 'center' });
};

const SHORT_LINES = {
  vehicle: 'Blocking or damaged? Scan to alert the owner.',
  person: 'Found me? Scan to alert my family.',
  self: 'Emergency? Scan to alert my family.',
  item: 'Found this? Scan to alert the owner.',
};

/** Landscape tag: QR on the left, words on the right. Small tags and wallet cards. */
const drawLandscape = (doc, { x, y, w, h, qr, code, type, brand }) => {
  const r = Math.min(w, h) * 0.08;
  doc.save().lineWidth(1.2).roundedRect(x, y, w, h, r).fillAndStroke('#FFFFFF', INK).restore();

  const pad = h * 0.08;
  const qrSize = Math.min(h - pad * 2, w * 0.46);
  doc.image(qr, x + pad, y + (h - qrSize) / 2, { width: qrSize, height: qrSize });

  // Every font below is capped by the text column width as well as the height,
  // so nothing wraps or overlaps at any tag size.
  const tx = x + pad * 1.6 + qrSize;
  const tw = x + w - pad - tx;
  const bandH = h * 0.2;
  doc.save().roundedRect(tx, y + pad, tw, bandH, h * 0.04).fill(INK).restore();
  const bandFont = Math.min(h * 0.085, tw * 0.1);
  doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(bandFont)
    .text('SCAN TO ALERT', tx, y + pad + (bandH - bandFont) / 2 + bandFont * 0.1, { width: tw, align: 'center', lineBreak: false });

  doc.fillColor(INK).font('Helvetica').fontSize(Math.min(h * 0.072, tw * 0.088))
    .text(SHORT_LINES[type] || SHORT_LINES.item, tx, y + pad + bandH + h * 0.06, {
      width: tw, height: h * 0.3, ellipsis: true, lineGap: 1,
    });

  doc.fillColor(INK).font('Courier-Bold').fontSize(Math.min(h * 0.075, tw * 0.082))
    .text(formatTagCode(code), tx, y + h - pad - h * 0.19, { width: tw, lineBreak: false });
  doc.fillColor(SOFT).font('Helvetica').fontSize(Math.min(h * 0.05, tw * 0.06))
    .text(brand, tx, y + h - pad - h * 0.07, { width: tw, lineBreak: false, ellipsis: true });
};

const header = (doc, title, subtitle) => {
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(16).text(title, 40, 36);
  doc.fillColor(SOFT).font('Helvetica').fontSize(9.5).text(subtitle, 40, 58, { width: 515 });
};

/**
 * @returns {Promise<Buffer>}
 */
export const renderSticker = async ({ tag, asset, layout = 'vehicle' }) => {
  const settings = await getSettings();
  const brand = settings.publicPage?.brandName || 'QR Security';
  const qr = await QRCode.toBuffer(tagUrl(tag.code), {
    errorCorrectionLevel: 'Q',
    margin: 1,
    width: 900,
    color: { dark: INK, light: '#FFFFFF' },
  });
  const base = { qr, code: tag.code, type: asset.type, brand };

  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `QR tag ${formatTagCode(tag.code)}`, Author: brand } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageW = doc.page.width;

  if (layout === 'vehicle') {
    header(doc, 'Vehicle QR sticker', 'Print on waterproof sticker paper or laminate it. Stick it inside the windscreen, bottom corner on the passenger side, so it can be scanned from outside.');
    const w = 95 * MM;
    const h = 125 * MM;
    const x = (pageW - w) / 2;
    const y = 95;
    cutBox(doc, x - 6, y - 6, w + 12, h + 12);
    drawPortrait(doc, { ...base, x, y, w, h });

    // A smaller spare for the rear window or bike.
    const sw = 85.6 * MM;
    const sh = 54 * MM;
    const sx = (pageW - sw) / 2;
    const sy = y + h + 40;
    doc.fillColor(SOFT).font('Helvetica').fontSize(9).text('Spare for the rear window or a two-wheeler', 40, sy - 18, { width: pageW - 80, align: 'center' });
    cutBox(doc, sx - 5, sy - 5, sw + 10, sh + 10);
    drawLandscape(doc, { ...base, x: sx, y: sy, w: sw, h: sh });
  } else if (layout === 'card') {
    header(doc, 'Wallet / ID card tags', 'Card size (85.6 × 54 mm). Cut out, laminate, and keep in a wallet, school bag ID holder or lanyard.');
    const w = 85.6 * MM;
    const h = 54 * MM;
    const gap = 14 * MM;
    const x = (pageW - (w * 2 + gap)) / 2;
    [0, 1, 2].forEach((row) => {
      [0, 1].forEach((col) => {
        const cx = x + col * (w + gap);
        const cy = 100 + row * (h + 16 * MM);
        cutBox(doc, cx - 5, cy - 5, w + 10, h + 10);
        drawLandscape(doc, { ...base, x: cx, y: cy, w, h });
      });
    });
  } else {
    header(doc, 'Small tags', 'Eight copies of the same tag for bags, keys, a pet collar, luggage or gadgets. Every copy alerts the same owner.');
    const w = 80 * MM;
    const h = 46 * MM;
    const gapX = 12 * MM;
    const gapY = 10 * MM;
    const x = (pageW - (w * 2 + gapX)) / 2;
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const cx = x + col * (w + gapX);
        const cy = 95 + row * (h + gapY);
        cutBox(doc, cx - 4, cy - 4, w + 8, h + 8);
        drawLandscape(doc, { ...base, x: cx, y: cy, w, h });
      }
    }
  }

  doc.end();
  return done;
};

// ---------- Admin-printed blank QRs (Shuzox branded) ----------

const BRAND = 'SHUZOX';
const COPPER = '#C9814F';
const LOGO_PATH = fileURLToPath(new URL('../assets/shuzox-logo.png', import.meta.url));
const BLANK_LINE_1 = 'Found this, or need help?';
const BLANK_LINE_2 = 'Scan to contact the owner';

/** Portrait card, 63 × 88 mm: brand band · QR · code · call to action. */
const drawBrandedCard = (doc, { x, y, w, h, qr, code }) => {
  const r = 4 * MM;
  doc.save().lineWidth(1).roundedRect(x, y, w, h, r).fillAndStroke('#FFFFFF', INK).restore();

  const bandH = h * 0.2;
  doc.save().roundedRect(x, y, w, bandH + r, r).clip().rect(x, y, w, bandH).fill(INK).restore();
  const logo = bandH * 0.72;
  doc.image(LOGO_PATH, x + w * 0.07, y + (bandH - logo) / 2, { width: logo, height: logo });
  const tx = x + w * 0.07 + logo + w * 0.05;
  doc.fillColor(COPPER).font('Helvetica-Bold').fontSize(bandH * 0.3)
    .text(BRAND, tx, y + bandH * 0.22, { width: x + w - tx - 6, lineBreak: false, characterSpacing: 1.5 });
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(bandH * 0.15)
    .text('QR SAFETY TAG', tx, y + bandH * 0.58, { width: x + w - tx - 6, lineBreak: false, characterSpacing: 1 });

  const qrSize = w * 0.74;
  const qy = y + bandH + h * 0.04;
  doc.image(qr, x + (w - qrSize) / 2, qy, { width: qrSize, height: qrSize });

  let cy = qy + qrSize + h * 0.02;
  doc.fillColor(INK).font('Courier-Bold').fontSize(h * 0.05)
    .text(formatTagCode(code), x, cy, { width: w, align: 'center', characterSpacing: 1.2, lineBreak: false });
  cy += h * 0.075;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(h * 0.036)
    .text(BLANK_LINE_1, x, cy, { width: w, align: 'center', lineBreak: false });
  doc.fillColor(SOFT).font('Helvetica').fontSize(h * 0.034)
    .text(BLANK_LINE_2, x, cy + h * 0.045, { width: w, align: 'center', lineBreak: false });
};

const qrPng = (code, width = 700) =>
  QRCode.toBuffer(tagUrl(code), { errorCorrectionLevel: 'Q', margin: 1, width, color: { dark: INK, light: '#FFFFFF' } });

/**
 * Nine cards per A4 page, with cut marks, ready for sticker paper.
 * @returns {Promise<Buffer>}
 */
export const renderBatchPdf = async ({ batchNo, tags }) => {
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, info: { Title: `Shuzox QR batch ${batchNo}`, Author: 'Shuzox' } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const w = 63 * MM;
  const h = 88 * MM;
  const gap = 5 * MM;
  const perPage = 9;
  const pages = Math.ceil(tags.length / perPage);

  for (let p = 0; p < pages; p += 1) {
    doc.addPage();
    const pageW = doc.page.width;
    const x0 = (pageW - (w * 3 + gap * 2)) / 2;
    doc.fillColor(SOFT).font('Helvetica').fontSize(8)
      .text(`${batchNo}  ·  page ${p + 1} of ${pages}  ·  Each QR can be linked to one thing only`, 30, 16, { width: pageW - 60, align: 'center' });
    const slice = tags.slice(p * perPage, (p + 1) * perPage);
    // QR images for one page at a time keeps memory flat on big batches.
    const images = await Promise.all(slice.map((t) => qrPng(t.code)));
    slice.forEach((t, i) => {
      const cx = x0 + (i % 3) * (w + gap);
      const cy = 34 + Math.floor(i / 3) * (h + gap);
      cutBox(doc, cx - 3, cy - 3, w + 6, h + 6);
      drawBrandedCard(doc, { x: cx, y: cy, w, h, qr: images[i], code: t.code });
    });
  }

  doc.end();
  return done;
};

// ---------- School / office ID cards ----------

const ID_TITLE = { student: 'STUDENT ID', teacher: 'STAFF ID', employee: 'EMPLOYEE ID' };

/**
 * A remote photo or logo as a small JPEG pdfkit can draw. Missing or broken
 * images are skipped: a card without a photo still works, a failed print does not.
 */
const fetchImage = async (url, size) => {
  if (!/^https?:\/\//i.test(String(url || ''))) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return null;
    const raw = Buffer.from(await response.arrayBuffer());
    return await sharp(raw).rotate().resize(size, size, { fit: 'cover' }).flatten({ background: '#FFFFFF' }).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return null;
  }
};

/** Portrait CR80 card (54 × 86 mm): org band · photo + name · QR · code · how to use. */
const drawIdCard = (doc, { x, y, w, h, org, logo, member, photo, qr, code }) => {
  const r = 3 * MM;
  doc.save().lineWidth(0.8).roundedRect(x, y, w, h, r).fillAndStroke('#FFFFFF', INK).restore();

  // Band: logo + organisation name.
  const bandH = 15 * MM;
  doc.save().roundedRect(x, y, w, bandH + r, r).clip().rect(x, y, w, bandH).fill(INK).restore();
  const pad = 3 * MM;
  let tx = x + pad;
  if (logo) {
    const ls = bandH - 4 * MM;
    doc.save().roundedRect(tx, y + 2 * MM, ls, ls, 1.5 * MM).clip().image(logo, tx, y + 2 * MM, { width: ls, height: ls }).restore();
    tx += ls + 2 * MM;
  }
  const tw = x + w - tx - pad;
  // Long school names: shrink until they fit two lines, rather than cut them.
  doc.font('Helvetica-Bold');
  const nameSize = [8.5, 7.5, 6.5, 6].find((size) => doc.fontSize(size).heightOfString(org.name, { width: tw, lineGap: -1 }) <= size * 2.3);
  doc.fillColor('#FFFFFF').fontSize(nameSize || 6)
    .text(org.name, tx, y + 2.6 * MM, { width: tw, lineGap: -1, ...(nameSize ? {} : { height: 6 * 2.3, ellipsis: true }) });
  doc.fillColor(COPPER).font('Helvetica-Bold').fontSize(5.5)
    .text(ID_TITLE[member.kind] || 'ID CARD', tx, y + bandH - 4.2 * MM, { width: tw, lineBreak: false, characterSpacing: 1 });

  // Photo, then who this is.
  const py = y + bandH + 2.5 * MM;
  const pw = 17 * MM;
  const ph = 21 * MM;
  if (photo) {
    doc.save().roundedRect(x + pad, py, pw, ph, 1.5 * MM).clip().image(photo, x + pad, py, { cover: [pw, ph], align: 'center', valign: 'center' }).restore();
  } else {
    doc.save().roundedRect(x + pad, py, pw, ph, 1.5 * MM).fill('#F1ECE4').restore();
    const initials = member.name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
    doc.fillColor(SOFT).font('Helvetica-Bold').fontSize(16).text(initials, x + pad, py + ph / 2 - 7, { width: pw, align: 'center', lineBreak: false });
  }
  const nx = x + pad + pw + 2.5 * MM;
  const nw = x + w - nx - pad;
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(9).text(member.name, nx, py + 0.5 * MM, { width: nw, height: 9 * MM, ellipsis: true, lineGap: -1 });
  const lines = member.kind === 'student'
    ? [member.group && `Class ${member.group}${member.subGroup ? ` - ${member.subGroup}` : ''}`, member.idNo && `Roll no. ${member.idNo}`]
    : [member.subGroup, member.group, member.idNo && `ID ${member.idNo}`];
  let ly = py + 10 * MM;
  lines.filter(Boolean).slice(0, 3).forEach((line) => {
    doc.fillColor(SOFT).font('Helvetica').fontSize(6.5).text(line, nx, ly, { width: nw, lineBreak: false, ellipsis: true });
    ly += 3.4 * MM;
  });

  // QR and its code.
  const qs = 31 * MM;
  const qy = py + ph + 2 * MM;
  doc.image(qr, x + (w - qs) / 2, qy, { width: qs, height: qs });
  doc.fillColor(INK).font('Courier-Bold').fontSize(7)
    .text(formatTagCode(code), x, qy + qs + 0.6 * MM, { width: w, align: 'center', characterSpacing: 0.8, lineBreak: false });
  doc.fillColor(SOFT).font('Helvetica').fontSize(5.5)
    .text(member.kind === 'student' ? 'Found me alone? Scan to call my school' : 'If found, scan to contact the office', x + pad, y + h - 5 * MM, { width: w - 2 * pad, align: 'center', lineBreak: false });
};

/**
 * Nine ID cards per A4 page, with cut marks.
 * @param {{ org: object, cards: { member: object, code: string }[] }} input
 * @returns {Promise<Buffer>}
 */
export const renderIdCardsPdf = async ({ org, cards }) => {
  const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false, info: { Title: `${org.name} ID cards`, Author: 'Shuzox' } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const logo = await fetchImage(org.logoUrl, 200);
  const w = 54 * MM;
  const h = 86 * MM;
  const gap = 5 * MM;
  const perPage = 9;
  const pages = Math.ceil(cards.length / perPage);

  for (let p = 0; p < pages; p += 1) {
    doc.addPage();
    const pageW = doc.page.width;
    const x0 = (pageW - (w * 3 + gap * 2)) / 2;
    doc.fillColor(SOFT).font('Helvetica').fontSize(8)
      .text(`${org.name}  ·  ID cards  ·  page ${p + 1} of ${pages}`, 30, 16, { width: pageW - 60, align: 'center' });
    const slice = cards.slice(p * perPage, (p + 1) * perPage);
    // One page of images at a time keeps memory flat for a whole school.
    const [qrs, photos] = await Promise.all([
      Promise.all(slice.map((c) => qrPng(c.code, 500))),
      Promise.all(slice.map((c) => fetchImage(c.member.photoUrl, 360))),
    ]);
    slice.forEach((c, i) => {
      const cx = x0 + (i % 3) * (w + gap);
      const cy = 34 + Math.floor(i / 3) * (h + gap);
      cutBox(doc, cx - 3, cy - 3, w + 6, h + 6);
      drawIdCard(doc, { x: cx, y: cy, w, h, org, logo, member: c.member, photo: photos[i], qr: qrs[i], code: c.code });
    });
  }

  doc.end();
  return done;
};

let logoDataUri = null;
const getLogoDataUri = async () => {
  if (!logoDataUri) logoDataUri = `data:image/png;base64,${(await readFile(LOGO_PATH)).toString('base64')}`;
  return logoDataUri;
};
const xmlEscape = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]);

/**
 * The same card as one PNG (630 × 880 px), for sharing a QR on a phone.
 * @returns {Promise<Buffer>}
 */
export const renderBatchPng = async (code) => {
  const W = 630;
  const H = 880;
  const bandH = H * 0.2;
  const logo = bandH * 0.72;
  const qrSize = W * 0.74;
  const qy = bandH + H * 0.04;
  const qrSvg = await QRCode.toString(tagUrl(code), { type: 'svg', errorCorrectionLevel: 'Q', margin: 1, color: { dark: INK, light: '#FFFFFF' } });
  const inner = qrSvg.replace(/^[\s\S]*?<svg[^>]*viewBox="([^"]+)"[^>]*>/, (_m, vb) => `<svg x="${(W - qrSize) / 2}" y="${qy}" width="${qrSize}" height="${qrSize}" viewBox="${vb}" shape-rendering="crispEdges">`);
  const font = "font-family=\"Arial, Helvetica, 'DejaVu Sans', sans-serif\"";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="36" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
  <path d="M1 37 a36 36 0 0 1 36 -36 H${W - 37} a36 36 0 0 1 36 36 V${bandH} H1 Z" fill="${INK}"/>
  <image x="${W * 0.07}" y="${(bandH - logo) / 2}" width="${logo}" height="${logo}" href="${await getLogoDataUri()}" xlink:href="${await getLogoDataUri()}"/>
  <text x="${W * 0.12 + logo}" y="${bandH * 0.5}" ${font} font-weight="700" font-size="${bandH * 0.3}" letter-spacing="4" fill="${COPPER}">${BRAND}</text>
  <text x="${W * 0.12 + logo}" y="${bandH * 0.76}" ${font} font-size="${bandH * 0.15}" letter-spacing="3" fill="#FFFFFF">QR SAFETY TAG</text>
  ${inner}
  <text x="${W / 2}" y="${qy + qrSize + H * 0.065}" text-anchor="middle" font-family="'Courier New', Courier, monospace" font-weight="700" font-size="${H * 0.05}" letter-spacing="3" fill="${INK}">${xmlEscape(formatTagCode(code))}</text>
  <text x="${W / 2}" y="${qy + qrSize + H * 0.13}" text-anchor="middle" ${font} font-weight="700" font-size="${H * 0.036}" fill="${INK}">${xmlEscape(BLANK_LINE_1)}</text>
  <text x="${W / 2}" y="${qy + qrSize + H * 0.175}" text-anchor="middle" ${font} font-size="${H * 0.034}" fill="${SOFT}">${xmlEscape(BLANK_LINE_2)}</text>
</svg>`;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
};
