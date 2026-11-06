const { transformDocument } = require('../utils/document');
const { buildQuery, buildCountFilter } = require('../utils/query');
const { sanitizeFilter, sanitizeSort, clampLimit } = require('../utils/sanitize');

const sameId = (a, b) => String(a) === String(b);

/**
 * The one listing path: the plain list route and every nested route answer
 * through it, so each guard applies to all of them (SEC-104, SEC-105).
 *
 * - client filters lose operator and dotted keys; reference fields are cast;
 * - an invalid sort answers 400; the page size is capped;
 * - the search term is escaped, and the count uses the same search as the page;
 * - a user-scoped resource fails closed without request.userId (401), lists
 *   only the caller's documents, and a route fixed on another user answers an
 *   empty page.
 *
 * @param {Object} model - Mongoose model
 * @param {Object} request - Fastify request
 * @param {Object} reply - Fastify reply
 * @param {Object} options - Listing options
 * @param {Array} options.searchableFields - String fields the search looks in
 * @param {Array} options.referenceFields - Fields whose values are cast to ids
 * @param {Boolean} options.userScoped - Whether the resource belongs to users
 * @param {Object} options.fixed - Filter the route itself sets (a nested route's reference)
 * @returns {Promise<Object|undefined>} The page, or undefined when the reply was sent
 */
async function listDocuments(model, request, reply, options = {}) {
  const { searchableFields = [], referenceFields = [], userScoped = false, fixed = {} } = options;

  // Defense in depth: the preHandler checks too, but the listing fails closed on its own.
  if (userScoped && !request.userId) {
    reply.code(401).send({
      error: 'Unauthorized',
      message: 'Authentication required'
    });
    return;
  }

  const {
    page = 1,
    limit = 10,
    sort,
    search,
    populate,
    ...rawFilters
  } = request.query;

  // Strip Mongo operator-injection vectors ($ne, $where, dotted paths)
  // from client-supplied filters before they reach the query.
  const filters = sanitizeFilter(rawFilters);

  // Convert string values to ObjectId for reference fields
  referenceFields.forEach(field => {
    if (filters[field]) {
      filters[field] = model.schema.paths[field].cast(filters[field]);
    }
  });

  // What the route fixes wins over what the client sent.
  Object.assign(filters, fixed);

  // Defensive sort parsing: invalid JSON answers 400, not a 500.
  let sortQuery;
  try {
    sortQuery = sanitizeSort(sort);
  } catch (err) {
    reply.code(400).send({
      error: 'BadRequest',
      message: 'Invalid sort parameter: must be valid JSON'
    });
    return;
  }

  const safeLimit = clampLimit(limit);
  const safePage = Math.max(parseInt(page, 10) || 1, 1);

  if (userScoped) {
    // A route fixed on someone else (/user/:refId/<resource>) shows nothing of theirs.
    if (fixed.userId !== undefined && !sameId(fixed.userId, request.userId)) {
      return {
        data: [],
        pagination: { total: 0, page: safePage, limit: safeLimit, pages: 0 }
      };
    }
    // The owner filter wins over anything the client or the route put there.
    filters.userId = request.userId;
  }

  const query = buildQuery(model, filters, {
    page: safePage,
    limit: safeLimit,
    sort: sortQuery,
    search,
    searchFields: searchableFields,
    populate
  });

  const [data, total] = await Promise.all([
    query.exec(),
    model.countDocuments(buildCountFilter(filters, { search, searchFields: searchableFields }))
  ]);

  return {
    data: data.map(doc => transformDocument(doc)),
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      pages: Math.ceil(total / safeLimit)
    }
  };
}

module.exports = { listDocuments };
