// The arithmetic and the request of a Home Services booking (web Checkout/index.jsx). The server
// prices the booking again; these numbers are what the customer is shown first.
import { idOf } from "../../components/services/ui";

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const unitPrice = (l) => Number(l.unitPrice ?? l.price / (l.serviceCount || 1)) || 0;
const paid = (l) => unitPrice(l) * (l.serviceCount || 1);
const listed = (l) => Math.max(Number(l.originalPrice) || 0, unitPrice(l)) * (l.serviceCount || 1);
const titleOf = (l) => l.categoryTitle || l.category || "Other";
const keyOf = (l) => idOf(l.categoryId) || titleOf(l);

export const settingsOf = (res, zoneId) => {
  const s = res?.settings || {};
  const u = res?.user || {};
  const zones = (s.instantBookingZoneIds || []).map(String);
  return {
    instantOn: (s.isInstantBookingEnabled ?? true) && (!zones.length || zones.includes(String(zoneId))),
    instantFee: Number(s.instantBookingMarkup ?? 99),
    windowHours: Number(s.instantBookingWindowHours) > 0 ? Number(s.instantBookingWindowHours) : 4,
    gst: Number(s.serviceGstPercentage) || 18,
    commission: Number(s.commissionPercentage) || 20,
    slotsStartTime: s.slotsStartTime || "09:00 AM",
    slotsEndTime: s.slotsEndTime || "09:00 PM",
    slotIntervalGap: s.slotIntervalGap || 60,
    searchMinutes: Math.max(1, Math.round((s.waveDuration || 60) / 60)),
    points: Number(u.loyaltyPoints) || 0,
    pointValue: Number(s.loyaltyPointsRedemptionRate) || 1,
    wallet: Number(u.wallet?.balance) || 0,
    walletPercent: s.maxWalletUsagePercentage === undefined ? 30 : Number(s.maxWalletUsagePercentage),
    penalty: Math.max(0, Number(u.wallet?.penalty) || 0),
    addresses: u.addresses || [],
    name: u.name,
    phone: u.phone,
  };
};

const packageIn = (l) => {
  const name = l.dynamicFields?.find((f) => f.name === "Selected Package")?.value || l.title;
  return l.serviceId?.packages?.find((p) => p.title === name);
};

export function computeBill(items, { cfg, instant, promo, usePoints, wallet = 0, payAtHome }) {
  const groups = [];
  items.forEach((l) => {
    let g = groups.find((x) => x.key === keyOf(l));
    if (!g) {
      g = { key: keyOf(l), title: titleOf(l), items: [], listed: 0, paid: 0, min: Number(l.categoryId?.minCartAmount) || 0, fee: Number(l.categoryId?.minCartServiceCharge) || 0 };
      groups.push(g);
    }
    g.items.push(l);
    g.listed += listed(l);
    g.paid += paid(l);
  });
  groups.forEach((g) => { g.minCharge = g.min > 0 && g.paid < g.min ? g.fee : 0; });
  const itemTotal = groups.reduce((n, g) => n + g.paid, 0);
  const listTotal = groups.reduce((n, g) => n + g.listed, 0);
  const promoOff = Number(promo?.discountAmount) || 0;
  const instantFee = instant && cfg.instantOn ? cfg.instantFee * Math.max(1, groups.length) : 0;
  const minCharge = round2(groups.reduce((n, g) => n + g.minCharge, 0));
  const beforePoints = Math.max(0, itemTotal - promoOff + instantFee + minCharge);
  const points = usePoints ? Math.min(cfg.points, Math.ceil(beforePoints / cfg.pointValue)) : 0;
  const afterPoints = Math.max(0, beforePoints - points * cfg.pointValue);
  const walletCap = round2(afterPoints * (cfg.walletPercent / 100));
  const walletMax = Math.min(cfg.wallet, walletCap);
  const walletOff = Math.max(0, Math.min(Number(wallet) || 0, walletMax));
  const total = round2(Math.max(0, afterPoints - walletOff) + cfg.penalty);

  // "Pay at home" can ask for part of the price online first.
  const advance = items.reduce((n, l) => n + (Number(l.codAdvanceAmount || l.serviceId?.codAdvanceAmount || packageIn(l)?.codAdvanceAmount) || 0) * (l.serviceCount || 1), 0);
  const codAllowed = items.every((l) => l.codEnabled !== false && (l.serviceId?.packages ? packageIn(l)?.codEnabled !== false : l.serviceId?.codEnabled !== false));
  const codNow = round2(Math.max(0, advance - walletOff));
  const codLater = round2(Math.max(0, Math.max(0, afterPoints + cfg.penalty - advance) - Math.max(0, walletOff - advance)));
  return {
    groups, itemTotal, listTotal, savings: round2(Math.max(0, listTotal - itemTotal)), promoOff, instantFee, minCharge,
    points, pointsOff: points * cfg.pointValue, walletCap, walletMax, walletOff, total, codAllowed, codNow, codLater,
    payNow: payAtHome ? codNow : total,
  };
}

/** Item total, taxes and extras of one category, as its breakdown sheet lists them. */
export function breakdown(group, cfg, { instantFee = 0, promo }) {
  const taxable = group.listed / (1 + cfg.gst / 100);
  const item = round2(taxable - taxable * (cfg.commission / 100));
  const taxes = round2(group.listed - item);
  const off = promo?.categoryTitle === group.title ? Number(promo.discountAmount) || 0 : 0;
  return { item, taxes, instantFee, minCharge: group.minCharge, off, code: promo?.code, total: round2(group.listed + instantFee + group.minCharge - off) };
}

const serviceIdOf = (l) => idOf(l.serviceId);
const variantsOf = (items) => items.flatMap((l) => (l.selectedVariants || []).filter((v) => v?.variantId).map((v) => ({ serviceId: serviceIdOf(l), variantId: String(v.variantId) })));

export const promoRequest = (code, items, bill, address) => ({
  code,
  serviceId: serviceIdOf(items[0]),
  serviceIds: items.map(serviceIdOf).filter(Boolean),
  lineVariants: variantsOf(items),
  basePrice: bill.itemTotal,
  quantity: items[0].serviceCount || 1,
  lat: address?.lat ?? undefined,
  lng: address?.lng ?? undefined,
  ...(bill.groups.length > 1 && {
    categoryGroups: bill.groups.map((g) => ({
      categoryTitle: g.title,
      basePrice: g.listed,
      serviceIds: g.items.map(serviceIdOf).filter(Boolean),
      lineVariants: variantsOf(g.items),
      quantity: g.items.reduce((n, l) => n + (l.serviceCount || 1), 0),
    })),
  }),
});

export function bookingRequest({ items, bill, cfg, address, instant, date, slot, payAtHome, usePoints, promo, gstin }) {
  const first = items[0];
  const hours = `${cfg.windowHours} hour${cfg.windowHours === 1 ? "" : "s"}`;
  return {
    bookingType: instant ? "instant" : "scheduled",
    serviceId: serviceIdOf(first),
    address: {
      type: address.type || "home",
      addressLine1: address.addressLine1,
      addressLine2: address.addressLine2 || "",
      city: address.city || "City",
      state: address.state || "State",
      pincode: address.pincode || address.addressLine1.match(/\b\d{6}\b/)?.[0] || "000000",
      landmark: address.landmark || "",
      lat: address.lat ?? null,
      lng: address.lng ?? null,
    },
    scheduledDate: (instant ? new Date() : date).toISOString(),
    scheduledTime: instant ? "ASAP" : slot.label,
    timeSlot: instant ? { start: "Now", end: hours } : { start: slot.value, end: slot.end },
    paymentMethod: payAtHome ? "pay_at_home" : bill.total === 0 ? "plan_benefit" : "online",
    amount: bill.payNow,
    redeemLoyaltyPoints: usePoints,
    applyWallet: bill.walletOff > 0,
    walletAmountRequested: bill.walletOff,
    basePrice: bill.listTotal,
    discount: bill.savings,
    tax: 0,
    visitationFee: 0,
    promoCode: promo?.source === "promo" ? promo.code : null,
    voucherCode: promo?.source === "voucher" ? promo.code : null,
    serviceCategory: first.categoryTitle || first.category || "General",
    categoryIcon: first.categoryIcon || first.icon || null,
    brandName: first.sectionTitle || "",
    brandIcon: first.sectionIcon || null,
    isConsultation: first.isConsultation || false,
    selectedConsultantProducts: first.selectedConsultantProducts || [],
    customerUploadedImages: first.customerUploadedImages || [],
    userGstNumber: gstin || null,
    dynamicFields: (first.dynamicFields || []).map((d) => ({ fieldId: d.fieldId || null, name: d.name, label: d.label, value: d.value })),
    bookedItems: items.map((l) => ({
      brandName: l.sectionTitle || "",
      brandIcon: l.sectionIcon || null,
      serviceId: serviceIdOf(l),
      categoryId: idOf(l.categoryId) || null,
      categoryTitle: l.categoryTitle || l.category || "",
      selectedVariants: l.selectedVariants || [],
      card: {
        title: l.card?.title || l.title,
        subtitle: l.card?.subtitle || l.description || "",
        price: l.card?.price || l.price || 0,
        originalPrice: l.card?.originalPrice || l.originalPrice || null,
        duration: l.card?.duration || "",
        description: l.card?.description || l.description || "",
        imageUrl: l.card?.imageUrl || l.icon || "",
        features: l.card?.features || [],
      },
      quantity: l.serviceCount || 1,
    })),
  };
}
