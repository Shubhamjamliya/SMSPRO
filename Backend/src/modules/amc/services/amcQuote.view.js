// Pure read-models of an AMC quotation. No imports, so the booking engine can use them without a cycle.
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** What the office sees: every line with its price, how it was priced, and the totals. */
export const toAdminQuote = (doc) => {
  const q = doc.amcQuote;
  if (!q || q.status === 'none') return null;
  return {
    status: q.status,
    serviceTypeName: q.serviceTypeName,
    tier: q.tier,
    totalVisits: q.totalVisits,
    durationMonths: q.durationMonths,
    lines: (q.lines || []).map((l) => ({
      _id: String(l._id),
      spaceType: l.spaceType,
      label: l.label,
      lengthFt: l.lengthFt,
      widthFt: l.widthFt,
      areaSqft: l.areaSqft,
      quantity: l.quantity,
      pricing: l.pricing,
      baseAreaSqft: l.baseAreaSqft,
      basePrice: l.basePrice,
      extraRatePerSqft: l.extraRatePerSqft,
      unitPrice: l.unitPrice,
      priceOverridden: l.priceOverridden,
      amount: l.amount,
      note: l.note,
    })),
    subtotal: q.subtotal,
    discount: q.discount,
    total: q.total,
    advancePercent: q.advancePercent,
    advanceAmount: q.advanceAmount,
    contractorNote: q.contractorNote || '',
    submittedAt: q.submittedAt,
    approvedAt: q.approvedAt,
    contractStatus: doc.contract?.status || 'none',
    // Once a project exists (the contractor confirmed) the quotation is a running contract and cannot be cancelled here.
    hasProject: Boolean(doc.projectId) || doc.contract?.contractorConfirmation?.status === 'accepted',
    cancelReason: doc.contract?.status === 'cancelled' ? (doc.contract.responseNote || '') : '',
  };
};

/** The approved quotation as the customer reads it, with what is paid up front and what follows. */
export const toCustomerQuote = (doc) => {
  const q = doc.amcQuote;
  if (!q || q.status !== 'approved') return null;
  return {
    serviceTypeName: q.serviceTypeName,
    tier: q.tier,
    totalVisits: q.totalVisits,
    durationMonths: q.durationMonths,
    lines: (q.lines || []).map((l) => ({
      spaceType: l.spaceType,
      label: l.label,
      lengthFt: l.lengthFt,
      widthFt: l.widthFt,
      areaSqft: l.areaSqft,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      amount: l.amount,
    })),
    subtotal: q.subtotal,
    discount: q.discount,
    total: q.total,
    advancePercent: q.advancePercent,
    advanceAmount: q.advanceAmount,
    balanceAmount: round2(q.total - q.advanceAmount),
  };
};
