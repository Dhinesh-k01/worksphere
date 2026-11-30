import { PaginationOptions, SortOrder } from '../types/pagination.types.js';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export const parsePaginationQuery = (
  query: Record<string, unknown>,
  allowedSortFields: string[] = ['createdAt', 'updatedAt'],
  defaultSortBy = 'createdAt'
): PaginationOptions => {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : DEFAULT_PAGE;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), MAX_LIMIT)
      : DEFAULT_LIMIT;

  const requestedSortBy = typeof query.sortBy === 'string' ? query.sortBy.trim() : '';
  const sortBy = allowedSortFields.includes(requestedSortBy) ? requestedSortBy : defaultSortBy;

  const sortOrder: SortOrder =
    query.sortOrder === 'asc' || query.sortOrder === 'desc' ? query.sortOrder : 'desc';

  const search =
    typeof query.search === 'string' && query.search.trim().length > 0
      ? query.search.trim()
      : undefined;

  return { page, limit, sortBy, sortOrder, search };
};
