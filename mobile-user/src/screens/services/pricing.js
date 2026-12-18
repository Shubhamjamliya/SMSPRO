// Price of a service from its duration and the admin's pricing rules (web PremiumServiceDetailPage).
const num = (v) => Number(v) || 0;

/** Plain arithmetic only: + - * / and brackets. Returns null when the text is not a sum. */
function calculate(text) {
  const tokens = text.match(/\d*\.?\d+|[-+*/()]/g) || [];
  let i = 0;
  const factor = () => {
    const t = tokens[i++];
    if (t === "-") return -factor();
    if (t === "+") return factor();
    if (t === "(") {
      const v = sum();
      i += 1;
      return v;
    }
    return parseFloat(t);
  };
  const product = () => {
    let v = factor();
    while (tokens[i] === "*" || tokens[i] === "/") v = tokens[i++] === "*" ? v * factor() : v / factor();
    return v;
  };
  function sum() {
    let v = product();
    while (tokens[i] === "+" || tokens[i] === "-") v = tokens[i++] === "+" ? v + product() : v - product();
    return v;
  }
  const value = sum();
  return Number.isFinite(value) && i >= tokens.length ? value : null;
}

const matches = (rule, answer) => {
  if (rule.operator === "equals") return String(answer).toLowerCase() === String(rule.value).toLowerCase();
  if (rule.operator === "greater_than") return parseFloat(answer) > parseFloat(rule.value);
  if (rule.operator === "less_than") return parseFloat(answer) < parseFloat(rule.value);
  return false;
};

export function applyRules(basePrice, rules, answers) {
  let price = basePrice;
  const formula = rules.find((r) => r.ruleType === "formula")?.formulaString;
  if (formula) {
    const vars = { basePrice, ...answers };
    const filled = formula.replace(/[A-Za-z_]\w*/g, (name) => `(${parseFloat(vars[name]) || 0})`);
    price = calculate(filled) ?? price;
  }
  rules.filter((r) => r.ruleType === "conditional").forEach((rule) => {
    const answer = answers[rule.fieldName];
    if (answer === undefined || !matches(rule, answer)) return;
    const by = num(rule.modifierValue);
    if (rule.priceModifierType === "add") price += by;
    else if (rule.priceModifierType === "multiply") price *= by;
    else if (rule.priceModifierType === "fixed") price = by;
  });
  return Math.max(0, price);
}

export const durationPrice = (service, minutes) => {
  const min = num(service.minimumMinutes) || 30;
  const base = num(service.basePrice || service.price);
  return minutes <= min ? base : base + num(service.pricePerMinute) * ((minutes - min) / 10);
};

export function durationOptions(service) {
  const min = num(service.minimumMinutes) || 30;
  const step = num(service.durationIntervalMinutes);
  const max = num(service.maxDurationMinutes);
  const options = [min];
  if (step > 0) {
    const cap = Math.max(max || 240, min);
    for (let m = (Math.floor(min / step) + 1) * step; m <= cap && options.length < 60; m += step) options.push(m);
  } else {
    options.push(...[45, 60, 90, 120, 150, 180, 240].filter((m) => m > min && (!max || m <= max)));
  }
  return options;
}

export const durationText = (mins) => {
  if (mins < 60) return `${mins} Mins`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest ? `${hours} Hr ${rest} Min` : `${hours} Hour${hours > 1 ? "s" : ""}`;
};
