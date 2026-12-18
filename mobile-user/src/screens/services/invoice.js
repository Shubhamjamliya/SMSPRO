// Tax invoice of a completed booking (web utils/invoiceGenerator.js: same figures, same two pages —
// the platform's fee, then the service partner's work). Shared as a PDF through expo-print.
const STATE_CODES = {
  'jammu and kashmir': '01', 'himachal pradesh': '02', 'punjab': '03', 'chandigarh': '04',
  'uttarakhand': '05', 'haryana': '06', 'delhi': '07', 'rajasthan': '08', 'uttar pradesh': '09',
  'bihar': '10', 'sikkim': '11', 'arunachal pradesh': '12', 'nagaland': '13', 'manipur': '14',
  'mizoram': '15', 'tripura': '16', 'meghalaya': '17', 'assam': '18', 'west bengal': '19',
  'jharkhand': '20', 'odisha': '21', 'orissa': '21', 'chhattisgarh': '22', 'madhya pradesh': '23',
  'gujarat': '24', 'daman and diu': '25', 'dadra and nagar haveli': '26',
  'dadra and nagar haveli and daman and diu': '26', 'maharashtra': '27', 'karnataka': '29',
  'goa': '30', 'lakshadweep': '31', 'kerala': '32', 'tamil nadu': '33', 'puducherry': '34',
  'pondicherry': '34', 'andaman and nicobar islands': '35', 'telangana': '36',
  'andhra pradesh': '37', 'ladakh': '38', 'other territory': '97'
};

const getStateCode = (stateName) => {
  if (!stateName) return '';
  return STATE_CODES[String(stateName).toLowerCase().trim()] || '';
};

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

const belowThousand = (n) => {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) {
    const rest = n % 10;
    return TENS[Math.floor(n / 10)] + (rest ? ` ${ONES[rest]}` : '');
  }
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} hundred${rest ? ` and ${belowThousand(rest)}` : ''}`;
};

const integerToWords = (n) => {
  if (n === 0) return 'zero';
  let words = '';
  const crore = Math.floor(n / 10000000);
  if (crore) { words += `${belowThousand(crore)} crore `; n %= 10000000; }
  const lakh = Math.floor(n / 100000);
  if (lakh) { words += `${belowThousand(lakh)} lakh `; n %= 100000; }
  const thousand = Math.floor(n / 1000);
  if (thousand) { words += `${belowThousand(thousand)} thousand `; n %= 1000; }
  words += belowThousand(n);
  return words.trim();
};

const numberToWords = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const [intPart, decPart] = Math.abs(num).toFixed(2).split('.');

  let words = integerToWords(parseInt(intPart, 10));
  if (decPart !== '00') {
    words += ` point ${decPart.split('').map((d) => ONES[Number(d)]).join(' ')}`;
  }
  return `${words} only`;
};

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const money = (value) => {
  const n = round2(value || 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

const formatWebsite = (site) => {
  if (!site) return '';
  let s = String(site).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!s) return '';
  return s.startsWith('www.') ? s : `www.${s}`;
};

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const makeSplit = ({ taxable, tax, cgst, sgst, isInterState }) => {
  const t = round2(taxable);
  const totalTax = round2(tax ?? (cgst || 0) + (sgst || 0));
  const base = { taxable: t, tax: totalTax, total: round2(t + totalTax), isInterState };

  if (isInterState) return { ...base, igst: totalTax, cgst: 0, sgst: 0 };
  if (cgst != null && sgst != null) return { ...base, igst: 0, cgst: round2(cgst), sgst: round2(sgst) };
  const half = round2(totalTax / 2);
  return { ...base, igst: 0, cgst: half, sgst: round2(totalTax - half) };
};

const splitInclusive = (inclusiveTotal, ratePercent, isInterState) => {
  const total = round2(inclusiveTotal);
  const taxable = round2(total / (1 + ratePercent / 100));
  return makeSplit({ taxable, tax: round2(total - taxable), isInterState });
};

const foldInExtra = (taxable, tax, extraGross, ratePercent, gstIncluded) => {
  if (!extraGross) return { taxable: round2(taxable), tax: round2(tax) };
  let extraTaxable, extraTax;
  if (gstIncluded) {
    extraTaxable = round2(extraGross / (1 + ratePercent / 100));
    extraTax = round2(extraGross - extraTaxable);
  } else {
    extraTaxable = round2(extraGross);
    extraTax = round2(extraGross * (ratePercent / 100));
  }
  return { taxable: round2(taxable + extraTaxable), tax: round2(tax + extraTax) };
};

const deriveBreakdownFromBill = (booking) => {
  const bill = booking?.bill || booking?.vendorBill;
  if (!bill) return null;

  const vendorNet = bill.vendorTotalEarning || 0;
  const sgst = bill.vendorServiceSgst || 0;
  const cgst = bill.vendorServiceCgst || 0;
  const platformCommission = bill.platformCommissionAmount || 0;
  const levelCommission = bill.levelCommissionAmount || 0;
  const vendorGrossBase = round2(vendorNet + sgst + cgst + platformCommission + levelCommission);

  const adminGrossShare = bill.companyRevenue !== undefined && bill.companyRevenue !== null
    ? bill.companyRevenue
    : round2((bill.grandTotal || 0) - vendorNet);
  const taxWithheld = round2(sgst + cgst);
  const commissionCollected = round2(platformCommission + levelCommission);
  const includesCommission = bill.adminMarginIncludesCommission === true;
  const serviceOnlyMarginGross = round2((bill.adminMarginGross || 0) - (includesCommission ? commissionCollected : 0));
  const instantAdminShare = round2(Math.max(0, adminGrossShare - taxWithheld - commissionCollected - serviceOnlyMarginGross));
  const marginGross = round2((bill.adminMarginGross || 0) + instantAdminShare);
  const marginGst = bill.adminMarginGst || 0;

  return {
    rates: { gstIncluded: true },
    vendor: {
      totals: { base: vendorGrossBase, cgst, sgst, platformCommission, levelCommission },
      partsPayout: bill.vendorPartsEarning || 0
    },
    admin: { marginGross, gstOnMargin: marginGst, includesCommission }
  };
};

const S = {
  page: 'padding:34px 38px;height:268mm;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;position:relative;',
  label: 'font-size:9.5px;font-weight:700;color:#111;margin-bottom:3px;',
  value: 'font-size:9.5px;color:#333;line-height:1.45;word-break:break-word;',
  rule: 'border-bottom:1px solid #dcdcdc;margin:7px 0 11px 0;',
  sectionHead: 'font-size:10px;font-weight:700;color:#111;letter-spacing:0.4px;margin-bottom:14px;',
  band: 'background:#f1f1f1;padding:9px 12px;',
  bandText: 'font-size:10.5px;font-weight:700;color:#111;',
  ledgerLabel: 'font-size:9.5px;color:#333;padding:13px 0 0 0;vertical-align:top;',
  ledgerValue: 'font-size:9.5px;color:#111;padding:13px 0 0 0;text-align:right;vertical-align:top;white-space:nowrap;',
  words: 'font-size:8px;color:#8a8a8a;line-height:1.35;text-align:right;padding-top:2px;white-space:normal;'
};

const field = (label, value) => `
  <div>
    <div style="${S.label}">${escapeHtml(label)}</div>
    <div style="${S.value}">${value || '&nbsp;'}</div>
    <div style="${S.rule}"></div>
  </div>`;

const ledgerRow = (label, amount, { words = false, prefix = 'Rs. ' } = {}) => `
  <tr>
    <td style="${S.ledgerLabel}">${escapeHtml(label)}</td>
    <td style="${S.ledgerValue}">
      ${prefix}${money(amount)}
      ${words ? `<div style="${S.words}">(${numberToWords(amount)})</div>` : ''}
    </td>
  </tr>`;

const taxRows = (split, ratePercent) => {
  if (split.isInterState) {
    return ledgerRow(`IGST @${ratePercent}%`, split.igst, { words: true });
  }
  const half = ratePercent / 2;
  return ledgerRow(`CGST @${half}%`, split.cgst, { words: true })
    + ledgerRow(`SGST @${half}%`, split.sgst, { words: true });
};

const documentBody = ({ customer, supplier, item, split, ratePercent, discount }) => `
  <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
    <tr>
      <td style="width:47%;vertical-align:top;padding-right:34px;">
        ${field('Customer Name', escapeHtml(customer.name))}
        ${field('Invoice no.', escapeHtml(customer.invoiceNumber))}
        ${field('Delivery Address', escapeHtml(customer.address))}
        ${field('Invoice Date', escapeHtml(customer.date))}
        ${field('State Name & Code', escapeHtml(customer.state))}
        ${field('Place of Supply', escapeHtml(customer.placeOfSupply))}
        ${customer.gstin ? field('Customer GSTIN', escapeHtml(customer.gstin)) : ''}
      </td>
      <td style="width:53%;vertical-align:top;padding-left:34px;">
        <div style="${S.sectionHead}">DELIVERY SERVICE PROVIDER</div>
        ${field('Business GSTIN', escapeHtml(supplier.gstin))}
        ${field('Business Name', escapeHtml(supplier.name))}
        ${field('Address', escapeHtml(supplier.address))}
        ${field('State Name & Code', escapeHtml(supplier.state))}
      </td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;margin-top:22px;">
    <tr>
      <td style="${S.band}"><span style="${S.bandText}">Items</span></td>
      <td style="${S.band}text-align:right;"><span style="${S.bandText}">Taxable Value</span></td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;table-layout:fixed;margin-top:16px;">
    <tr>
      <td style="width:44%;vertical-align:top;padding:13px 12px 0 12px;">
        ${Array.isArray(item.items) && item.items.length > 0
          ? item.items.map((it) => `
            <div style="margin-bottom:7px;">
              <div style="font-size:9.5px;font-weight:700;color:#111;line-height:1.35;">
                ${escapeHtml(it.title)}${Number(it.quantity) > 1 ? ` <span style="font-weight:400;color:#666;">&times; ${Number(it.quantity)}</span>` : ''}
              </div>
            </div>`).join('')
          : `<div style="font-size:10px;font-weight:700;color:#111;line-height:1.4;">${escapeHtml(item.title)}${Number(item.quantity) > 1 ? ` <span style="font-weight:400;color:#666;">&times; ${Number(item.quantity)}</span>` : ''}</div>`}
        <div style="font-size:9px;color:#555;margin-top:4px;">SAC: ${escapeHtml(item.sac)}</div>
      </td>
      <td style="width:56%;vertical-align:top;padding-right:12px;">
        <table style="width:100%;border-collapse:collapse;table-layout:fixed;">
          <colgroup><col style="width:52%;" /><col style="width:48%;" /></colgroup>
          ${ledgerRow('Gross Amount', split.taxable + discount)}
          ${ledgerRow('Discount', discount, { prefix: '- Rs. ' })}
          ${ledgerRow('Taxable Value', split.taxable, { words: true })}
          ${taxRows(split, ratePercent)}
        </table>
      </td>
    </tr>
  </table>

  <table style="width:100%;border-collapse:collapse;margin-top:26px;">
    <tr>
      <td style="${S.band}"><span style="${S.bandText}">TOTAL AMOUNT</span></td>
      <td style="${S.band}text-align:right;"><span style="${S.bandText}">Rs. ${money(split.total)}</span></td>
    </tr>
  </table>`;

const signatureBlock = (name, imageSrc = '') => imageSrc ? `
  <div style="width:100%;text-align:right;">
    <img src="${imageSrc}" alt="Signature" style="display:block;margin-left:auto;max-height:60px;max-width:180px;object-fit:contain;" />
  </div>` : `
  <div style="text-align:right;">
    <div style="font-family:'Segoe Script','Brush Script MT',cursive;font-size:22px;color:#1a3fa0;line-height:1;">
      ${escapeHtml(name)}
    </div>
  </div>`;

/** The two-page tax invoice as HTML; `companyDetails` are the public settings of Home Services. */
export function invoiceHtml(booking, companyDetails = {}) {

  const grandTotal = round2(booking.bill?.grandTotal ?? booking.finalAmount ?? booking.totalAmount ?? 0);

  const platformRate = Number(companyDetails.platformGstPercentage) || 18;
  const partnerRate = round2(
    (Number(companyDetails.vendorCgstPercentage) || 2.5) + (Number(companyDetails.vendorSgstPercentage) || 2.5)
  );

  const customerState = booking.address?.state || '';
  const customerStateCode = getStateCode(customerState);
  const placeOfSupply = `${customerState} ${customerStateCode}`.trim();

  const companyState = companyDetails.companyState || '';
  const companyStateCode = getStateCode(companyState);

  const vendor = booking.vendorId || booking.assignedTo || {};
  const vendorState = vendor.address?.state || vendor.state || customerState;
  const vendorStateCode = getStateCode(vendorState);

  const platformInterState = Boolean(companyStateCode) && companyStateCode !== customerStateCode;

  const partnerInterState = Boolean(vendorStateCode) && vendorStateCode !== customerStateCode;

  const bill = booking?.bill || booking?.vendorBill;
  const derivedTb = deriveBreakdownFromBill({ ...booking, bill });

  let tb = booking.taxBreakdown;
  if (!tb) {
    tb = derivedTb;
  } else if (derivedTb) {
    const storedVendorBase = round2(tb.vendor?.totals?.base || 0);
    const billVendorBase = round2(derivedTb.vendor?.totals?.base || 0);
    if (billVendorBase > storedVendorBase) {
      tb = {
        ...tb,
        vendor: {
          ...tb.vendor,
          totals: {
            ...tb.vendor?.totals,
            base: billVendorBase,
            cgst: derivedTb.vendor.totals.cgst,
            sgst: derivedTb.vendor.totals.sgst,
            platformCommission: derivedTb.vendor.totals.platformCommission,
            levelCommission: derivedTb.vendor.totals.levelCommission
          },
          partsPayout: derivedTb.vendor.partsPayout ?? tb.vendor?.partsPayout
        }
      };
    }
    const storedAdminMargin = round2(tb.admin?.marginGross || 0);
    const billAdminMargin = round2(derivedTb.admin?.marginGross || 0);
    if (billAdminMargin > storedAdminMargin) {
      tb = {
        ...tb,
        admin: {
          ...tb.admin,
          marginGross: billAdminMargin,
          gstOnMargin: derivedTb.admin.gstOnMargin
        }
      };
    }
  }
  const gstAddedOnTop = tb?.rates?.gstIncluded === false;
  const gstIncluded = !gstAddedOnTop;

  const isInstantBooking = booking.bookingType === 'instant' && Number(booking.instantMarkupCharged) > 0;
  const instantMarkupTotal = isInstantBooking ? round2(Number(booking.instantMarkupCharged) || 0) : 0;
  const vendorInstantShare = isInstantBooking
    ? Math.min(instantMarkupTotal, round2(Number(companyDetails.instantBookingVendorShare) || 50))
    : 0;
  const adminInstantShare = isInstantBooking ? round2(instantMarkupTotal - vendorInstantShare) : 0;

  const platformDiscount = round2(
    (booking.promoDiscountAmount || 0) + (booking.voucherDiscountAmount || 0) + (booking.loyaltyDiscountAmount || 0)
  );

  let platformSplit;
  {
    let baseTaxable, baseTax, foldInstant = true;
    if (tb?.admin) {
      const gross = round2(tb.admin.marginGross);
      const gst = round2(tb.admin.gstOnMargin);
      baseTaxable = gstAddedOnTop ? gross : round2(gross - gst);
      baseTax = gst;
      foldInstant = false;
    } else {
      const fallback = splitInclusive(booking.adminCommission ?? grandTotal * 0.4, platformRate, platformInterState);
      baseTaxable = fallback.taxable;
      baseTax = fallback.tax;
    }
    const folded = foldInstant
      ? foldInExtra(baseTaxable, baseTax, adminInstantShare, platformRate, gstIncluded)
      : { taxable: baseTaxable, tax: baseTax };
    const afterDiscount = round2(Math.max(0, folded.taxable - platformDiscount));
    platformSplit = makeSplit({ taxable: afterDiscount, tax: folded.tax, isInterState: platformInterState });
  }

  let partnerSplit;
  {
    let baseTaxable, baseTax, baseCgst, baseSgst, foldInstant = true;
    if (tb?.vendor?.totals) {
      const { base, cgst, sgst } = tb.vendor.totals;
      const partsPayout = round2(tb.vendor.partsPayout || 0);
      const taxTotal = round2((cgst || 0) + (sgst || 0));
      const commissionOnPlatformInvoice = tb.admin?.includesCommission
        ? round2((tb.vendor.totals.platformCommission || 0) + (tb.vendor.totals.levelCommission || 0))
        : 0;
      const grossBase = round2(round2(base) + partsPayout - commissionOnPlatformInvoice);
      baseTaxable = gstAddedOnTop ? grossBase : round2(grossBase - taxTotal);
      baseTax = taxTotal;
      baseCgst = round2(cgst);
      baseSgst = round2(sgst);
      foldInstant = false;
    } else {
      const fallbackTotal = booking.vendorShare ?? round2(grandTotal - (booking.adminCommission ?? grandTotal * 0.4));
      const fallback = splitInclusive(fallbackTotal, partnerRate, partnerInterState);
      baseTaxable = fallback.taxable;
      baseTax = fallback.tax;
      baseCgst = fallback.cgst;
      baseSgst = fallback.sgst;
    }
    const folded = foldInstant
      ? foldInExtra(baseTaxable, baseTax, vendorInstantShare, partnerRate, gstIncluded)
      : { taxable: baseTaxable, tax: baseTax };
    const extraTax = round2(folded.tax - baseTax);
    const halfExtra = round2(extraTax / 2);
    partnerSplit = makeSplit({
      taxable: folded.taxable,
      tax: folded.tax,
      cgst: round2(baseCgst + halfExtra),
      sgst: round2(baseSgst + (extraTax - halfExtra)),
      isInterState: partnerInterState
    });
  }

  const addressLine = [
    booking.address?.addressLine1,
    booking.address?.addressLine2,
    booking.address?.city,
    customerState && customerStateCode ? `${customerState} ${booking.address?.pincode || ''}`.trim() : booking.address?.pincode,
    'India',
    booking.address?.landmark
  ].filter(Boolean).join(', ');

  const customerBase = {
    name: booking.userId?.name || 'Customer',
    address: addressLine,
    date: (() => {
      const d = new Date(booking.createdAt);
      if (Number.isNaN(d.getTime())) return '';
      return `${d.getDate()} ${d.toLocaleDateString('en-IN', { month: 'long' })}, ${d.getFullYear()}`;
    })(),
    state: placeOfSupply,
    placeOfSupply,
    gstin: booking.userGstNumber || ''
  };

  const companyName = companyDetails.companyName || '';
  const companyCity = companyDetails.companyCity || '';
  const addressLineHasCity = companyCity
    && new RegExp(`${companyCity.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i').test(String(companyDetails.companyAddress || '').trim());
  const companyAddressLines = [
    companyDetails.companyAddress,
    [addressLineHasCity ? '' : companyCity, companyDetails.companyState, companyDetails.companyPincode]
      .filter(Boolean).join(', ')
  ].filter(Boolean);

  const serviceName = booking.serviceName || 'Service';
  const platformSac = String(booking.categoryId?.platformSacCode || companyDetails.platformSacCode || '999799').trim();
  const partnerSac = String(booking.categoryId?.sacCode || companyDetails.sacCode || '998539').trim();
  const platformItemTitle = companyDetails.invoiceTitle || 'Convenience and Platform Fee';
  const partnerItemTitle = companyDetails.partnerInvoiceTitle || 'Service Charges';
  const platformInvoiceNo = `${companyDetails.invoicePrefix || 'INV'}${booking.bookingNumber || ''}`;
  const partnerInvoiceNo = `${companyDetails.partnerInvoicePrefix || 'PART'}${booking.bookingNumber || ''}`;
  const logoSrc = companyDetails.companyLogo || '';
  const signatureSrc = companyDetails.companySignature || '';

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;box-sizing:border-box;">
    <div style="${S.page}">
      <div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:26px;">
          <tr>
            <td style="vertical-align:top;width:60%;">
              ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" style="height:30px;display:block;margin-bottom:12px;" />` : ''}
              <div style="font-size:8px;color:#333;line-height:1.65;">
                <div>${escapeHtml(companyName)}</div>
                ${companyDetails.companyAddress ? '<div>Registered Office</div>' : ''}
                ${companyAddressLines.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}
                ${companyDetails.companyEmail ? `<div>Email: ${escapeHtml(companyDetails.companyEmail)}</div>` : ''}
                ${companyDetails.companyPhone ? `<div>Telephone: ${escapeHtml(companyDetails.companyPhone)}</div>` : ''}
                ${companyDetails.companyCIN ? `<div>CIN ${escapeHtml(companyDetails.companyCIN)}</div>` : ''}
                ${companyDetails.companyWebsite ? `<div>${escapeHtml(formatWebsite(companyDetails.companyWebsite))}</div>` : ''}
              </div>
            </td>
            <td style="vertical-align:top;text-align:right;">
              <div style="font-size:17px;font-weight:700;letter-spacing:0.3px;">TAX INVOICE</div>
            </td>
          </tr>
        </table>

        ${documentBody({
          customer: { ...customerBase, invoiceNumber: platformInvoiceNo },
          supplier: {
            gstin: companyDetails.companyGSTIN || '',
            name: companyName,
            address: companyAddressLines.join(', '),
            state: `${companyState} ${companyStateCode}`.trim()
          },
          item: { title: `${platformItemTitle} - ${serviceName}`, sac: platformSac },
          split: platformSplit,
          ratePercent: platformRate,
          discount: platformDiscount
        })}
      </div>

      <div style="display:flex;justify-content:space-between;align-items:flex-end;">
        <div style="font-size:8px;color:#111;">**Reverse Charge mechanism not applicable</div>
        <div>
          ${signatureBlock(companyName, signatureSrc)}
          <div style="text-align:right;font-size:8px;color:#333;margin-top:4px;">
            Signature of supplier/authorized representative
          </div>
        </div>
      </div>
    </div>

    <div style="page-break-before:always;"></div>
    <div style="${S.page}">
      <div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:26px;">
          <tr>
            <td style="vertical-align:top;width:52%;">
              ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" style="height:30px;display:block;margin-bottom:12px;" />` : ''}
              <div style="font-size:8px;color:#333;line-height:1.65;">
                ${companyAddressLines.map((l) => `<div>${escapeHtml(l)}</div>`).join('')}
                ${companyDetails.companyGSTIN ? `<div>GSTIN: ${escapeHtml(companyDetails.companyGSTIN)}</div>` : ''}
              </div>
            </td>
            <td style="vertical-align:top;text-align:right;">
              <div style="font-size:15px;font-weight:700;line-height:1.35;">
                TAX INVOICE/ORIGINAL TAX INVOICE<br/>(${escapeHtml(companyName.toUpperCase())} PARTNER INVOICE)
              </div>
            </td>
          </tr>
        </table>

        ${documentBody({
          customer: { ...customerBase, invoiceNumber: partnerInvoiceNo },
          supplier: {
            gstin: vendor.gstin || vendor.businessGst || '',
            name: vendor.businessName || vendor.name || 'Service Partner',
            address: vendor.address?.fullAddress
              || [vendor.address?.city, vendor.address?.state, 'India'].filter(Boolean).join(', ')
              || 'India',
            state: `${vendorState} ${vendorStateCode}`.trim()
          },
          item: (() => {
            const billServices = (bill?.services || []).filter(Boolean);
            const originalBookingQuantity = (() => {
              if (Array.isArray(booking.bookedItems) && booking.bookedItems.length > 0) {
                const sum = booking.bookedItems.reduce((acc, it) => acc + (Number(it.quantity) || 0), 0);
                if (sum > 0) return sum;
              }
              return Number(booking.quantity) || 1;
            })();

            if (billServices.length > 1) {
              return {
                items: billServices.map((s) => ({
                  title: s.isOriginal ? `${partnerItemTitle} - ${s.name}` : `Add-on - ${s.name}`,
                  quantity: s.isOriginal ? (Number(s.quantity) > 1 ? Number(s.quantity) : originalBookingQuantity) : (Number(s.quantity) || 1)
                })),
                sac: partnerSac
              };
            }
            return {
              title: `${partnerItemTitle} - ${serviceName}`,
              quantity: originalBookingQuantity,
              sac: partnerSac
            };
          })(),
          split: partnerSplit,
          ratePercent: partnerRate,
          discount: 0
        })}
      </div>

      <div>
        ${signatureBlock(companyName, signatureSrc)}
        <div style="text-align:right;font-size:8px;color:#333;margin-top:4px;">
          Signature of supplier/authorized representative
        </div>
        <div style="font-size:7px;color:#444;line-height:1.6;margin-top:14px;border-top:1px solid #e5e5e5;padding-top:8px;">
          <div>*Under reverse charge applicability</div>
          <div>*1. This invoice is issued on behalf of the Service Provider. ${escapeHtml(companyName)} acts in the capacity of an Electronic Commerce operator as per Section 9(5) of the CGST Act, 2017.</div>
          <div>*2. This invoice has been signed by ${escapeHtml(companyName)} for limited purposes of complying with as Electronic Commerce Operator.</div>
        </div>
      </div>
    </div>

  </div>`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8" /><style>@page { size: A4; margin: 8mm; } body { margin: 0; }</style></head><body>${html}</body></html>`;
}
