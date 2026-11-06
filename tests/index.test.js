const { setupErrorHandler } = require('../src/middleware/error-handler');
const { setupCrudRoutes } = require('../src/routes/crud');
const { setupNestedRoutes } = require('../src/routes/nested');

// The plugin entry point, with the route builders mocked: it must wire every
// model to its CRUD routes and its nested routes under the same options.
jest.mock('../src/middleware/error-handler');
jest.mock('../src/routes/crud');
jest.mock('../src/routes/nested');

describe('Plugin entry point', () => {
  const plugin = require('../index');
  const fastifyMock = {};
  const posts = { collection: { name: 'posts' } };
  const habits = { collection: { name: 'user-habits' } };

  beforeEach(() => {
    jest.clearAllMocks();
    setupCrudRoutes.mockReturnValue({ referenceFields: ['author'] });
  });

  test('the package root exports the plugin from src', () => {
    expect(plugin).toBe(require('../src/index'));
  });

  test('wires each model to its routes, passing the user scope to the nested routes too', async () => {
    const methods = { posts: ['GET'], 'user-habits': ['GET'] };
    await plugin(fastifyMock, { models: [posts, habits], prefix: '/v1', methods, userScoped: ['user-habits'] });

    expect(setupErrorHandler).toHaveBeenCalledWith(fastifyMock);
    expect(setupCrudRoutes).toHaveBeenCalledWith(fastifyMock, posts, '/v1/posts', { methods, userScoped: ['user-habits'] });
    expect(setupCrudRoutes).toHaveBeenCalledWith(fastifyMock, habits, '/v1/user-habits', { methods, userScoped: ['user-habits'] });
    expect(setupNestedRoutes).toHaveBeenCalledWith(fastifyMock, habits, '/v1', ['author'], { methods, userScoped: ['user-habits'] });
  });

  test('uses /api, no methods and no user scope by default', async () => {
    await plugin(fastifyMock, { models: [posts] });

    expect(setupCrudRoutes).toHaveBeenCalledWith(fastifyMock, posts, '/api/posts', { methods: {}, userScoped: [] });
    expect(setupNestedRoutes).toHaveBeenCalledWith(fastifyMock, posts, '/api', ['author'], { methods: {}, userScoped: [] });
  });
});
