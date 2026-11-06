const { isMethodAllowed } = require('../validators/method');
const { createUserScopeHandler } = require('../middleware/user-scope');
const { listDocuments } = require('./list');

/**
 * Setup nested routes for model references. Each nested route answers through
 * the same listing path as GET /api/resource, so it gets the same guards and,
 * for a user-scoped resource, the same user scope (SEC-104, SEC-105).
 * @param {Object} fastify - Fastify instance
 * @param {Object} model - Mongoose model
 * @param {String} prefix - API prefix
 * @param {Array} referenceFields - Reference fields
 * @param {Object} options - Route options
 * @param {Object} options.methods - Allowed methods per model
 * @param {Array} options.userScoped - Array of user-scoped resource names
 */
function setupNestedRoutes(fastify, model, prefix, referenceFields, options = {}) {
  const { methods = {}, userScoped = [] } = options;
  const modelName = model.collection.name;

  // Only setup nested routes if GET is allowed
  if (!isMethodAllowed(modelName, 'GET', methods)) {
    return;
  }

  // The same user scope as the plain routes of this model
  const userScopeHandler = createUserScopeHandler(model, modelName, userScoped);

  // Get searchable fields from schema
  const searchableFields = Object.keys(model.schema.paths).filter(
    path => model.schema.paths[path].instance === 'String'
  );

  // Setup nested routes for each reference field
  referenceFields.forEach(refField => {
    const refModel = model.schema.paths[refField].options.ref.toLowerCase();
    const nestedRoute = `${prefix}/${refModel}/:refId/${model.collection.name}`;

    // GET /api/user/:refId/posts (the ref model name, lower-cased)
    fastify.get(nestedRoute, {
      preHandler: userScopeHandler || undefined,
      handler: (request, reply) => listDocuments(model, request, reply, {
        searchableFields,
        referenceFields,
        userScoped: Boolean(userScopeHandler),
        fixed: { [refField]: model.schema.paths[refField].cast(request.params.refId) }
      })
    });
  });
}

module.exports = { setupNestedRoutes };
