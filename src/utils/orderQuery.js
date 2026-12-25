const { parsePositiveInteger } = require('./validators');

const ORDER_STATUSES = ['pending', 'paid', 'failed'];
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function invalid(message) {
  return { error: 'VALIDATION_ERROR', message };
}

/**
 * Validate the member order list query.
 * Returns { status, page, limit }, or { error, message } when a value is not allowed.
 * Omitted parameters use defaults; a limit above MAX_LIMIT is capped, not rejected.
 */
function parseOrderListQuery({ status, page = DEFAULT_PAGE, limit = DEFAULT_LIMIT }) {
  if (status !== undefined && !ORDER_STATUSES.includes(status)) {
    return invalid(`status 必須為 ${ORDER_STATUSES.join('、')} 其中之一`);
  }

  // SQLite cannot bind an OFFSET beyond 64-bit, so unsafe integers are rejected here
  const parsedPage = parsePositiveInteger(page);
  if (!Number.isSafeInteger(parsedPage)) {
    return invalid('page 必須為正整數');
  }

  const parsedLimit = parsePositiveInteger(limit);
  if (parsedLimit === null) {
    return invalid('limit 必須為正整數');
  }

  return { status, page: parsedPage, limit: Math.min(parsedLimit, MAX_LIMIT) };
}

module.exports = { parseOrderListQuery };
