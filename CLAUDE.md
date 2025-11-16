# CLAUDE.md - AI Assistant Guide for Fast CRUD API

## Project Overview

**Fast CRUD API** is a lightweight Fastify plugin that automatically generates RESTful CRUD APIs for MongoDB/Mongoose models. This is an NPM package published as `@ferjssilva/fast-crud-api`.

### Key Characteristics
- **Type**: Fastify plugin (using fastify-plugin)
- **Purpose**: Automatic CRUD API generation
- **Database**: MongoDB via Mongoose
- **Version**: 0.1.2
- **Test Coverage**: 100%
- **License**: ISC

## Codebase Structure

```
fast-crud-api/
├── index.js                    # Entry point - re-exports src/index.js
├── src/
│   ├── index.js               # Main plugin module, orchestrates everything
│   ├── routes/
│   │   ├── crud.js            # Basic CRUD route handlers (GET, POST, PUT, DELETE)
│   │   └── nested.js          # Nested/relationship route handlers
│   ├── middleware/
│   │   └── error-handler.js   # Global error handling for MongoDB/validation errors
│   ├── validators/
│   │   └── method.js          # HTTP method permission validation
│   └── utils/
│       ├── document.js        # MongoDB document transformation utilities
│       └── query.js           # Query building with filters, pagination, search
├── tests/                     # Mirror structure of src/ for tests
│   ├── routes/
│   ├── middleware/
│   ├── validators/
│   └── utils/
├── package.json
├── jest.config.js
└── README.md
```

## Architecture & Design Patterns

### Plugin Architecture
The project uses **Fastify plugin pattern** with `fastify-plugin` wrapper to ensure proper encapsulation and dependency injection.

**Main Flow** (src/index.js):
1. Error handler setup (global)
2. Loop through provided Mongoose models
3. For each model:
   - Setup basic CRUD routes
   - Extract reference fields from schema
   - Setup nested routes for relationships

### Module Responsibilities

#### 1. **src/index.js** - Main Orchestrator
- Entry point for the Fastify plugin
- Accepts configuration: `models`, `prefix`, `methods`
- Coordinates error handler, CRUD routes, and nested routes setup
- **Key function**: `createRoutes(fastify, options)`

#### 2. **src/routes/crud.js** - CRUD Operations
- **Responsibility**: Generate 5 standard REST endpoints per model
- **Routes Generated**:
  - `GET /api/:model` - List with pagination, filtering, search
  - `GET /api/:model/:id` - Get single resource
  - `POST /api/:model` - Create resource
  - `PUT /api/:model/:id` - Update resource
  - `DELETE /api/:model/:id` - Delete resource
- **Smart Features**:
  - Automatically detects searchable fields (String type fields)
  - Automatically detects reference fields for population
  - Applies method restrictions via `isMethodAllowed`
- **Key function**: `setupCrudRoutes(fastify, model, baseRoute, options)`

#### 3. **src/routes/nested.js** - Relationship Routes
- **Responsibility**: Generate nested routes for model relationships
- **Example**: If Post has `userId` reference, generates `GET /api/users/:userId/posts`
- **Behavior**: Only creates routes if parent model has GET method enabled
- **Key function**: `setupNestedRoutes(fastify, model, prefix, referenceFields, options)`

#### 4. **src/middleware/error-handler.js** - Error Handling
- **Responsibility**: Convert MongoDB/Mongoose errors to clean JSON responses
- **Handles**:
  - `ValidationError` (400) - Mongoose validation failures
  - `CastError` (400) - Invalid ObjectId format
  - `11000` duplicate key (409) - Unique constraint violations
  - Generic errors (500)
- **Key function**: `setupErrorHandler(fastify)`

#### 5. **src/validators/method.js** - Permission Validation
- **Responsibility**: Check if HTTP method is allowed for a specific model
- **Logic**: Case-insensitive model name matching against `methods` config
- **Returns**: Boolean indicating if method is permitted
- **Key function**: `isMethodAllowed(modelName, method, allowedMethods)`

#### 6. **src/utils/query.js** - Query Builder
- **Responsibility**: Build Mongoose queries with advanced features
- **Features**:
  - Pagination (page, limit, skip)
  - Sorting (default: `{ _id: -1 }`)
  - Text search with regex across multiple fields
  - Population of referenced documents
- **Key function**: `buildQuery(model, filters, options)`

#### 7. **src/utils/document.js** - Document Transformation
- **Responsibility**: Convert MongoDB documents to clean API responses
- **Transformations**:
  - Rename `_id` to `id`
  - Remove `__v` (version key)
  - Convert ObjectId values to strings
- **Key function**: `transformDocument(doc)`

## Development Workflows

### Testing
```bash
# Run all tests
npm test

# Run with coverage report
npm run test:coverage

# Watch mode for development
npm run test:watch
```

**Testing Philosophy**:
- 100% code coverage requirement
- Tests mirror src/ structure in tests/ directory
- Use Jest with node environment
- Test files named `*.test.js`

### Code Quality
```bash
# Lint source code
npm run lint
```

### Publishing
- Package is scoped: `@ferjssilva/fast-crud-api`
- Public access configured in package.json
- Peer dependencies: fastify >= 4.0.0, mongoose >= 6.0.0

## Code Conventions

### 1. **Naming Conventions**
- **Files**: kebab-case (e.g., `error-handler.js`)
- **Functions**: camelCase (e.g., `setupCrudRoutes`)
- **Constants**: UPPER_SNAKE_CASE (if needed)
- **Model names**: Use `model.collection.name` (plural form)

### 2. **Function Signatures**
All major functions follow this pattern:
```javascript
/**
 * Clear JSDoc description
 * @param {Type} paramName - Description
 * @returns {Type} Description
 */
function functionName(params) {
  // Implementation
}
```

### 3. **Error Handling**
- Never throw raw errors
- Always use structured error responses:
  ```javascript
  {
    error: 'ErrorType',
    message: 'Human-readable message',
    details: [] // Optional, for validation errors
  }
  ```

### 4. **Module Exports**
- Use explicit named exports: `module.exports = { functionName }`
- Avoid default exports

### 5. **Route Structure**
- All routes use async/await (no callbacks)
- Routes return data directly (Fastify serializes)
- Use `reply.code()` for non-200 status codes
- Return early pattern for error cases

### 6. **Query Parameters**
Standard query parameters across all list endpoints:
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 10)
- `sort` - JSON string, e.g., `{"createdAt":-1}`
- `search` - Text search term
- `populate` - Field(s) to populate (string or array)
- Any other params treated as filters

## Important Implementation Details

### 1. **Method Validation Logic**
The `isMethodAllowed` function has specific behavior:
- Returns `false` if `allowedMethods` is `null` or `undefined`
- Returns `false` if model not found in `allowedMethods`
- Returns `false` if model's allowed methods array is `null` or empty
- Case-insensitive model name matching

**Recent Update (v0.1.2)**: Fixed validation to properly handle `null` or empty `allowedMethods` arrays.

### 2. **Reference Field Handling**
- Automatically detected from Mongoose schema using `options.ref`
- In filters, reference field values are cast to ObjectId
- Population is opt-in via `populate` query parameter

### 3. **Search Implementation**
- Only searches String type fields
- Uses MongoDB `$regex` with case-insensitive flag
- Combines search with OR conditions across all searchable fields

### 4. **Document Transformation**
Always transform documents before sending to client:
```javascript
return transformDocument(doc);           // Single document
return data.map(doc => transformDocument(doc));  // Array
```

### 5. **Pagination Response**
List endpoints always return:
```javascript
{
  data: [...],
  pagination: {
    total: 100,
    page: 1,
    limit: 10,
    pages: 10
  }
}
```

## Common Tasks for AI Assistants

### Adding a New Utility Function
1. Create in appropriate `src/utils/*.js` file
2. Add JSDoc documentation
3. Export as named export
4. Create corresponding test in `tests/utils/*.test.js`
5. Ensure 100% coverage

### Adding a New Route Type
1. Consider if it belongs in `crud.js` or `nested.js`
2. Check method permissions using `isMethodAllowed`
3. Use `buildQuery` for list operations
4. Use `transformDocument` for responses
5. Handle errors appropriately
6. Add tests

### Modifying Validation Logic
1. Update `src/validators/method.js`
2. Consider backward compatibility
3. Update all tests in `tests/validators/method.test.js`
4. Update version in package.json if breaking change

### Fixing Bugs
1. Write a failing test first
2. Implement fix
3. Ensure all tests pass
4. Verify 100% coverage maintained
5. Update version appropriately (patch for bugs)

## Testing Guidelines

### Test Structure
```javascript
describe('Component/Module Name', () => {
  describe('functionName', () => {
    it('should handle specific case', () => {
      // Arrange
      // Act
      // Assert
    });
  });
});
```

### Coverage Requirements
- **Lines**: 100%
- **Functions**: 100%
- **Branches**: 100%
- **Statements**: 100%

### Mocking
When testing:
- Mock Mongoose models
- Mock Fastify instance
- Mock request/reply objects
- Test both success and error paths

## Version History Context

### Recent Changes (v0.1.2)
- Updated method validation logic
- Now properly handles `null` or empty `allowedMethods` arrays
- Fixed edge cases where methods were incorrectly allowed

### Version Pattern
- **Patch** (0.1.x): Bug fixes, no breaking changes
- **Minor** (0.x.0): New features, backward compatible
- **Major** (x.0.0): Breaking changes

## Dependencies

### Runtime Dependencies
- `fastify-plugin@^5.0.1` - Fastify plugin wrapper

### Peer Dependencies
- `fastify@>=4.0.0` - Web framework
- `mongoose@>=6.0.0` - MongoDB ODM

### Dev Dependencies
- `jest@^29.7.0` - Testing framework

## Best Practices for AI Assistants

### DO:
1. Always read existing tests before modifying code
2. Maintain 100% test coverage
3. Use existing utility functions (don't reinvent)
4. Follow the established patterns in crud.js/nested.js
5. Transform documents before returning to client
6. Handle errors using the error handler
7. Add JSDoc comments to all functions
8. Check method permissions before creating routes

### DON'T:
1. Break the modular structure
2. Add dependencies without careful consideration
3. Skip tests or reduce coverage
4. Mix concerns (keep utils, routes, validators separate)
5. Return raw MongoDB documents
6. Expose internal MongoDB details (_id, __v)
7. Add breaking changes without major version bump
8. Skip error handling

## Debugging Tips

### Common Issues
1. **Routes not created**: Check `isMethodAllowed` returns true
2. **ObjectId casting errors**: Ensure reference fields are properly detected
3. **Population not working**: Verify field has `ref` in schema
4. **Search not working**: Check fields are String type
5. **Tests failing**: Verify mocks match expected function signatures

### Useful Patterns
```javascript
// Check what routes are registered
console.log(fastify.printRoutes());

// Debug query building
const query = buildQuery(model, filters, options);
console.log(query.getQuery());

// Verify schema detection
console.log(model.schema.paths);
```

## File Modification Checklist

When modifying code, verify:
- [ ] Tests updated and passing
- [ ] Coverage still 100%
- [ ] JSDoc comments added/updated
- [ ] No new dependencies added (or justified if needed)
- [ ] Error handling in place
- [ ] Follows existing code style
- [ ] No breaking changes (or version bumped accordingly)
- [ ] README.md updated if user-facing changes

## Configuration Reference

### Plugin Options
```javascript
{
  models: [],        // Required: Array of Mongoose models
  prefix: '/api',    // Optional: API route prefix (default: '/api')
  methods: {         // Optional: Method restrictions
    users: ['GET', 'POST'],  // Allow only these methods
    posts: ['GET']           // Model name matches collection name
  }
}
```

### Method Restriction Behavior
- If `methods` not provided: No routes created
- If model not in `methods`: No routes for that model
- If model has empty/null array: No routes for that model
- Methods are: `GET`, `POST`, `PUT`, `DELETE`

## Future Considerations

When extending this library, consider:
- Schema validation (JSON Schema support)
- Custom hooks (pre/post route execution)
- Authentication/authorization integration
- Rate limiting
- Caching strategies
- WebSocket support for real-time updates
- GraphQL alternative
- Soft deletes
- Audit logging
- Field-level permissions

## Summary

This is a well-architected, modular Fastify plugin with excellent test coverage. The code is clean, follows consistent patterns, and is designed for extensibility. When working with this codebase, prioritize maintaining the high quality standards, comprehensive testing, and clear separation of concerns that characterize the current implementation.
