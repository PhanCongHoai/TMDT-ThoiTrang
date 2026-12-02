const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

/**
 * Parse page, limit, and offset from query/filter objects.
 * Defaults to page = 1 and limit = 10 to prevent overloading DB/UI.
 */
function parsePagination(input = {}, defaultLimit = DEFAULT_PAGE_SIZE, maxLimit = MAX_PAGE_SIZE) {
  const page = Math.max(1, parseInt(input?.page, 10) || 1);
  const parsedLimit = parseInt(input?.limit, 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
    ? Math.min(maxLimit, parsedLimit)
    : defaultLimit;
  return {
    page,
    limit,
    offset: (page - 1) * limit
  };
}

/**
 * Build standardized pagination metadata object.
 */
function buildPaginationMeta(total, page, limit) {
  const totalCount = Math.max(0, Number(total) || 0);
  return {
    total: totalCount,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalCount / limit))
  };
}

module.exports = {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  parsePagination,
  buildPaginationMeta
};
