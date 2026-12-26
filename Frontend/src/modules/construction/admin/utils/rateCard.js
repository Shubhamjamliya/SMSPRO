const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Can this work item be split without anyone typing a price? Only when its rate without material is known. */
export const canSplit = (item) => item?.costType === "composite" && item.labourRate != null;

/**
 * Split one work item into its material and its labour. With both rates on the rate card the halves
 * price themselves and still add up to the line's own rate; otherwise both are left for the office,
 * with the old rate as a reminder.
 */
export const splitIntoHalves = (line, item, suppliedBy) => {
  const known = canSplit(item) && line.rate !== "" && Number(line.rate) >= item.labourRate;
  const half = { ...line, itemId: known ? line.itemId : null, splitFrom: known ? undefined : line.rate };
  return [
    { ...half, costType: "material", description: `${line.description} – material`, suppliedBy, rate: known ? String(round2(Number(line.rate) - item.labourRate)) : "" },
    { ...half, costType: "labour", description: `${line.description} – labour`, suppliedBy: "contractor", rate: known ? String(item.labourRate) : "" },
  ];
};

/** The allowed range for a line, the same rule the server checks (bandFor in quotation.service.js). */
export const bandFor = (item, costType) => {
  if (!item) return null;
  if (item.costType !== "composite" || !["labour", "material"].includes(costType)) return item;
  if (item.labourRate == null) return null;
  if (costType === "labour") return { minRate: item.labourMinRate, maxRate: item.labourMaxRate };
  const rest = (all, labour) => (all != null && labour != null ? round2(all - labour) : null);
  return { minRate: rest(item.minRate, item.labourMinRate), maxRate: rest(item.maxRate, item.labourMaxRate) };
};

// ---------------------------------------------------------------- Reading a rate list

/** CSV as Excel writes it: quoted cells may hold commas, line breaks and doubled quotes. Tabs work too. */
export const parseTable = (text) => {
  const source = String(text || "").replace(/^\uFEFF/, "");
  const separator = (source.split("\n", 1)[0].match(/\t/g) || []).length > 2 ? "\t" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === separator) { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((v) => v.replace(/\s+/g, " ").trim())).filter((r) => r.some(Boolean));
};

const COLUMNS = {
  group: /stage|category|group/i,
  name: /work item|service|item/i,
  unit: /unit/i,
  withoutMin: /without.*(min|low)/i,
  withoutMax: /without.*(max|high)/i,
  withMin: /^with\b(?!out).*(min|low)/i,
  withMax: /^with\b(?!out).*(max|high)/i,
};

const UNITS = { "cubic ft": "cu.ft", "sq. ft": "sq.ft", "sq ft": "sq.ft", "running ft": "running ft", kg: "kg" };
const unitOf = (text) => {
  const unit = text.replace(/^per\s+/i, "").replace(/\.$/, "").toLowerCase();
  return UNITS[unit] || unit;
};

/**
 * A rate list with a heading row, wherever that row is: title lines above it are skipped.
 * Hindi in brackets moves to the description, because the quotation PDF can only print English.
 */
export const readRateList = (text) => {
  const table = parseTable(text);
  const head = table.findIndex((r) => Object.values(COLUMNS).every((rx) => r.some((cell) => rx.test(cell))));
  if (head < 0) {
    throw new Error("The heading row was not found. It needs: Stage or Category, Work Item, Unit, Without Material Min and Max, With Material Min and Max.");
  }
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, rx]) => [key, table[head].findIndex((cell) => rx.test(cell))]));
  const number = (cell) => (cell || "").replace(/[₹,\s]/g, "");
  return table.slice(head + 1).filter((r) => r[at.name]).map((r) => {
    const hindi = [...r[at.name].matchAll(/\(([^()]*[\u0900-\u097F][^()]*)\)/g)].map((m) => m[1].trim());
    return {
      group: r[at.group] || "",
      name: r[at.name].replace(/\s*\([^()]*[\u0900-\u097F][^()]*\)/g, "").trim(),
      description: hindi.join(", "),
      unit: unitOf(r[at.unit] || ""),
      withoutMin: number(r[at.withoutMin]),
      withoutMax: number(r[at.withoutMax]),
      withMin: number(r[at.withMin]),
      withMax: number(r[at.withMax]),
    };
  });
};

const RECIPE_COLUMNS = {
  item: /work item|item/i, name: /^material/i, category: /category/i, unit: /^unit/i, quantity: /quantity|qty/i, rate: /price|rate/i,
};

/** Recipes as a list: one row per material, with the work item it belongs to on every row. */
export const readRecipes = (text) => {
  const table = parseTable(text);
  const head = table.findIndex((r) => Object.values(RECIPE_COLUMNS).every((rx) => r.some((cell) => rx.test(cell))));
  if (head < 0) throw new Error("The heading row was not found. It needs: Work Item, Material, Category, Unit, Quantity, Usual Price.");
  const at = Object.fromEntries(Object.entries(RECIPE_COLUMNS).map(([key, rx]) => [key, table[head].findIndex((cell) => rx.test(cell))]));
  return table.slice(head + 1).filter((r) => r[at.item] && r[at.name]).map((r) => Object.fromEntries(
    Object.entries(at).map(([key, index]) => [key, ["quantity", "rate"].includes(key) ? (r[index] || "").replace(/[₹,\s]/g, "") : r[index] || ""]),
  ));
};

/** What the materials in one unit of work cost at their usual prices. */
export const recipeCost = (recipe) => round2((recipe || []).reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.rate) || 0), 0));
