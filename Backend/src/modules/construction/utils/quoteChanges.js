/**
 * What changed between the quotation the customer last saw and the one replacing it.
 * Pure, so it can be checked without a database.
 */
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const clean = (value) => String(value || '').trim();

/** Lines are matched by rate-card item (or wording); repeats of one item are added together. */
const byItem = (lines = []) => {
  const map = new Map();
  for (const line of lines) {
    const key = [String(line.itemId || ''), clean(line.group), clean(line.description)].join('|').toLowerCase();
    const seen = map.get(key);
    if (seen) {
      seen.quantity = round2(seen.quantity + Number(line.quantity));
      seen.amount = line.amount == null ? null : round2(seen.amount + Number(line.amount));
    } else {
      map.set(key, {
        description: clean(line.description),
        specification: clean(line.specification),
        unit: clean(line.unit),
        quantity: Number(line.quantity),
        // Null = company material whose price this reader is not shown.
        rate: line.rate == null ? null : Number(line.rate),
        amount: line.amount == null ? null : Number(line.amount),
        suppliedBy: line.suppliedBy || 'contractor',
      });
    }
  }
  return map;
};

const LINE_FIELDS = ['quantity', 'rate', 'amount', 'unit', 'specification'];

const diffLines = (before, after) => {
  const from = byItem(before);
  const to = byItem(after);
  return {
    added: [...to].filter(([key]) => !from.has(key)).map(([, line]) => line),
    removed: [...from].filter(([key]) => !to.has(key)).map(([, line]) => line),
    changed: [...to]
      .filter(([key, line]) => from.has(key) && LINE_FIELDS.some((f) => from.get(key)[f] !== line[f]))
      .map(([key, line]) => ({ description: line.description, from: from.get(key), to: line })),
    supplier: [...to]
      .filter(([key, line]) => from.has(key) && from.get(key).suppliedBy !== line.suppliedBy)
      .map(([key, line]) => ({ description: line.description, from: from.get(key).suppliedBy, to: line.suppliedBy })),
  };
};

/** Terms of the offer compared one for one. An older revision that never recorded one is skipped. */
const FIELDS = [
  ['advanceAmount', 'Advance', 'money'],
  ['durationDays', 'Duration', 'days'],
  ['discountPercent', 'Discount', 'percent'],
  ['contingencyPercent', 'Contingency', 'percent'],
  ['gstPercent', 'GST', 'percent'],
];

const diffStages = (before = [], after = []) => {
  const from = new Map(before.map((s) => [clean(s.name), Number(s.percentage)]));
  const to = new Map(after.map((s) => [clean(s.name), Number(s.percentage)]));
  return [...new Set([...from.keys(), ...to.keys()])]
    .filter((name) => from.get(name) !== to.get(name))
    .map((name) => ({ name, from: from.get(name) ?? null, to: to.get(name) ?? null }));
};

const diffList = (before = [], after = []) => ({
  added: after.filter((item) => !before.includes(item)),
  removed: before.filter((item) => !after.includes(item)),
});

export const diffQuotes = (previous, next) => {
  if (!previous) return null;
  // A lump sum has no lines, so there is nothing to compare item by item.
  const itemised = Boolean(previous.lineItems?.length && next.lineItems?.length);
  return {
    previousNumber: previous.number || '',
    priceFrom: round2(previous.price),
    priceTo: round2(next.price),
    itemised,
    lines: itemised ? diffLines(previous.lineItems, next.lineItems) : { added: [], removed: [], changed: [], supplier: [] },
    fields: FIELDS
      // A lump sum carries no discount, contingency or GST, so switching to or from one is not a change in them.
      .filter(([key, , kind]) => (kind !== 'percent' || itemised)
        && previous[key] != null && next[key] != null && Number(previous[key]) !== Number(next[key]))
      .map(([key, label, kind]) => ({ label, kind, from: Number(previous[key]), to: Number(next[key]) })),
    stages: previous.stages?.length && next.stages?.length ? diffStages(previous.stages, next.stages) : [],
    inclusions: diffList(previous.inclusions, next.inclusions),
    exclusions: diffList(previous.exclusions, next.exclusions),
    scopeChanged: clean(previous.scope) !== clean(next.scope),
    termsChanged: clean(previous.terms) !== clean(next.terms),
  };
};
