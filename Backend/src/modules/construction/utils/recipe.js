/**
 * What a piece of work is made of: turning "1,000 sq.ft of roof slab" into bags of cement and kilos of
 * steel. Pure: no database.
 */
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Sold whole: nobody delivers 12.3 bags. */
const WHOLE = /^(bags?|nos?\.?|pcs?|pieces?|bricks?|doors?|sets?|units?|tanks?|frames?)$/i;
const sellable = (quantity, unit) => (WHOLE.test(String(unit).trim())
  // Rounded first, so that 12.000000001 bags stays 12.
  ? Math.ceil(round2(quantity))
  : round2(quantity));

/** The materials for one line of work, unrounded, with the office's allowance for waste. */
export const needsFor = (recipe, quantity, wastagePercent = 0) => (recipe || []).map((r) => ({
  name: r.name,
  category: r.category || '',
  unit: r.unit,
  quantity: r.quantity * quantity * (1 + wastagePercent / 100),
  rate: r.rate,
}));

/** The same material from several lines becomes one entry, rounded only once it is all added up. */
export const addUpNeeds = (needs) => {
  const byKey = new Map();
  for (const need of needs) {
    const key = `${need.name}|${need.unit}`.toLowerCase();
    const seen = byKey.get(key);
    if (seen) {
      seen.quantity += need.quantity;
      seen.sell += need.sell || 0;
    } else byKey.set(key, { ...need, sell: need.sell || 0 });
  }
  return [...byKey.values()].map((n) => ({ ...n, quantity: sellable(n.quantity, n.unit), sell: round2(n.sell) }));
};

/** What someone has to buy for these lines: real materials where a recipe is known, the line itself otherwise. */
export const shoppingList = (lines) => [
  ...addUpNeeds(lines.flatMap((l) => l.needs || [])).map(({ name, unit, quantity }) => ({ description: name, specification: '', unit, quantity })),
  ...lines.filter((l) => !l.needs?.length).map((l) => ({
    description: l.description, specification: l.specification || '', unit: l.unit || '', quantity: l.quantity,
  })),
];
