/** The sums behind supplier orders. Pure: no database. */
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
/** Quantities keep three decimals: 2.375 tonnes. */
export const round3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;

const DEAD = ['rejected', 'cancelled'];

export const orderTotals = ({ items, transportCharge = 0, gstPercent = 0 }) => {
  const priced = items.map((i) => ({ ...i, amount: round2(i.quantity * i.buyRate) }));
  const subtotal = round2(priced.reduce((s, i) => s + i.amount, 0));
  const gstAmount = round2(((subtotal + transportCharge) * gstPercent) / 100);
  return { items: priced, subtotal, gstAmount, total: round2(subtotal + transportCharge + gstAmount) };
};

/** What an order covers of a line: what usefully arrived once delivered, what was ordered before that. */
const covers = (order, item) => (order.status === 'delivered' ? Number(item.received) || 0 : item.quantity);

/** Needed, ordered, received and still to order, for every line of the job. */
export const lineProgress = (lines, orders, { excludeOrderId = null } = {}) => lines.map((line) => {
  let ordered = 0;
  let received = 0;
  for (const order of orders) {
    if (DEAD.includes(order.status) || String(order._id) === String(excludeOrderId || '')) continue;
    for (const item of order.items) {
      if (item.line !== line.line) continue;
      ordered += covers(order, item);
      if (order.status === 'delivered') received += Number(item.received) || 0;
    }
  }
  return {
    ...line,
    ordered: round3(ordered),
    received: round3(received),
    remaining: Math.max(0, round3(line.quantity - ordered)),
  };
});

/** What the supplier is owed, before GST: goods that never arrived or came damaged are not paid for. */
export const netCost = (order) => {
  if (DEAD.includes(order.status)) return 0;
  const goods = order.items.reduce((s, i) => s + covers(order, i) * i.buyRate, 0);
  return round2(goods + (order.transportCharge || 0));
};

export const payableOf = (order) => {
  const net = netCost(order);
  return round2(net + (net * (order.gstPercent || 0)) / 100);
};

export const paidOf = (order) => round2((order.payments || [])
  .filter((p) => !p.voidedAt)
  .reduce((s, p) => s + p.amount, 0));

export const paymentState = (order) => {
  const payable = payableOf(order);
  const paid = paidOf(order);
  return {
    payable,
    paid,
    due: Math.max(0, round2(payable - paid)),
    /** Paid ahead and then short-delivered, or cancelled after paying: the supplier owes it back. */
    toRecover: Math.max(0, round2(paid - payable)),
    state: paid <= 0 ? 'unpaid' : paid + 0.005 >= payable ? 'paid' : 'part_paid',
  };
};

/**
 * What the customer owes on a material booking. `advanceDue` is what must still come in before
 * orders go to suppliers; the percentage was copied onto the quotation when it was sent.
 */
export const bookingMoney = (request) => {
  const total = round2(request.quotation?.grandTotal);
  const paid = round2((request.payments || []).filter((p) => !p.voidedAt).reduce((s, p) => s + p.amount, 0));
  const advance = round2((total * (request.quotation?.advancePercent || 0)) / 100);
  return { total, paid, due: Math.max(0, round2(total - paid)), advance, advanceDue: Math.max(0, round2(advance - paid)) };
};
