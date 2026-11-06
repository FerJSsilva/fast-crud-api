/**
 * Build query with filters and apply pagination, sorting, search and population
 * @param {Object} model - Mongoose model
 * @param {Object} filters - Query filters
 * @param {Object} options - Query options
 * @param {Number} options.page - Page number
 * @param {Number} options.limit - Items per page
 * @param {Object} options.sort - Sort criteria
 * @param {String} options.search - Search term
 * @param {Array} options.searchFields - Fields to search in
 * @param {String|Array} options.populate - Fields to populate
 * @returns {Object} Mongoose query
 */
const { escapeRegExp } = require('./sanitize');

/**
 * The $or conditions of a text search, or null when there is nothing to search.
 * The term is escaped so it matches literally and cannot trigger ReDoS.
 * @param {String} search - Search term
 * @param {Array} searchFields - Fields to search in
 * @returns {Array|null} One case-insensitive condition per field
 */
function buildSearchConditions(search, searchFields = []) {
  if (!search || searchFields.length === 0) return null;
  const safeSearch = escapeRegExp(search);
  return searchFields.map(field => ({
    [field]: { $regex: safeSearch, $options: 'i' }
  }));
}

/**
 * The filter a listing counts with: the same filters plus the same search the
 * page itself uses, so total and pages describe what the search found.
 * @param {Object} filters - Query filters
 * @param {Object} options - The search of the listing
 * @param {String} options.search - Search term
 * @param {Array} options.searchFields - Fields to search in
 * @returns {Object} Filter for countDocuments
 */
function buildCountFilter(filters = {}, { search, searchFields = [] } = {}) {
  const conditions = buildSearchConditions(search, searchFields);
  return conditions ? { ...filters, $or: conditions } : filters;
}

function buildQuery(model, filters = {}, options = {}) {
  const {
    page = 1,
    limit = 10,
    sort = { _id: -1 },
    search,
    searchFields = [],
    populate
  } = options;

  let query = model.find(filters);

  // Apply text search if provided (the term is escaped: see buildSearchConditions)
  const searchConditions = buildSearchConditions(search, searchFields);
  if (searchConditions) {
    query = query.or(searchConditions);
  }

  // Apply population
  if (populate) {
    const populateFields = Array.isArray(populate) ? populate : [populate];
    populateFields.forEach(field => {
      query = query.populate(field);
    });
  }

  // Apply sorting and pagination
  query = query
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit);

  return query;
}

module.exports = { buildQuery, buildSearchConditions, buildCountFilter };
