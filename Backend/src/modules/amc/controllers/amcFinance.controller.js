import { sendResponse } from '../../../utils/response.js';
import { ValidationError } from '../../../core/auth/errors.js';
import * as finance from '../services/amcFinance.service.js';
import { wrap } from './amc.controller.js';

const date = (value, label) => {
  if (!value) return null;
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) throw new ValidationError(`${label} is not a valid date`);
  return d;
};

const range = (query) => {
  const from = date(query.from, 'From date');
  const to = date(query.to, 'To date');
  if (from && to && from > to) throw new ValidationError('The "from" date is after the "to" date');
  return { from, to };
};

export const financeSummaryController = wrap(async (req, res) => sendResponse(
  res, 200, 'AMC finance', await finance.getFinanceSummary(range(req.query)),
));

export const financeTransactionsController = wrap(async (req, res) => {
  const { kind = '', source = '', search = '' } = req.query;
  if (kind && !finance.FINANCE_KINDS.includes(kind)) throw new ValidationError('Unknown transaction type');
  if (source && !finance.FINANCE_SOURCES[source]) throw new ValidationError('Unknown source');
  return sendResponse(res, 200, 'AMC transactions', await finance.listFinanceTransactions({
    ...range(req.query),
    kind,
    source,
    search: String(search).slice(0, 80),
    page: Math.max(1, Math.floor(Number(req.query.page)) || 1),
    // The export asks for everything at once; 5000 rows is the most one request returns.
    limit: Math.min(5000, Math.max(1, Math.floor(Number(req.query.limit)) || 20)),
  }));
});
