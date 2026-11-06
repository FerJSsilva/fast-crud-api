const { listDocuments } = require('../../src/routes/list');
const { transformDocument } = require('../../src/utils/document');
const { buildQuery, buildCountFilter } = require('../../src/utils/query');

// Mock external modules
jest.mock('../../src/utils/document');
jest.mock('../../src/utils/query');

describe('Listing path shared by the list and nested routes', () => {
  let modelMock;
  let reply;

  beforeEach(() => {
    jest.clearAllMocks();

    transformDocument.mockImplementation(doc => ({ id: doc._id, ...doc }));
    buildQuery.mockReturnValue({
      exec: jest.fn().mockResolvedValue([{ _id: 'doc-1', title: 'One' }])
    });
    // the count filter is what the real helper returns: filters plus the search
    buildCountFilter.mockImplementation((filters, { search }) => (search ? { ...filters, searched: search } : filters));

    modelMock = {
      schema: {
        paths: {
          userId: { options: { ref: 'User' }, cast: jest.fn(id => `cast-${id}`) },
          title: { instance: 'String' }
        }
      },
      countDocuments: jest.fn().mockResolvedValue(1)
    };

    reply = {
      code: jest.fn().mockReturnThis(),
      send: jest.fn().mockReturnThis()
    };
  });

  test('should list with the defaults when no options are given', async () => {
    const result = await listDocuments(modelMock, { query: {} }, reply);

    expect(buildQuery).toHaveBeenCalledWith(modelMock, {}, {
      page: 1,
      limit: 10,
      sort: { _id: -1 },
      search: undefined,
      searchFields: [],
      populate: undefined
    });
    expect(result).toEqual({
      data: [{ id: 'doc-1', _id: 'doc-1', title: 'One' }],
      pagination: { total: 1, page: 1, limit: 10, pages: 1 }
    });
  });

  test('should count with the same search the page uses', async () => {
    modelMock.countDocuments.mockResolvedValue(3);

    const result = await listDocuments(modelMock, { query: { search: 'atlas', status: 'open' } }, reply, {
      searchableFields: ['title']
    });

    expect(buildCountFilter).toHaveBeenCalledWith({ status: 'open' }, { search: 'atlas', searchFields: ['title'] });
    expect(modelMock.countDocuments).toHaveBeenCalledWith({ status: 'open', searched: 'atlas' });
    expect(result.pagination.total).toBe(3);
  });

  test('should let the route fix a filter over what the client sent', async () => {
    await listDocuments(modelMock, { query: { author: 'client-value' } }, reply, {
      fixed: { author: 'route-value' }
    });

    const [, filters] = buildQuery.mock.calls[0];
    expect(filters).toEqual({ author: 'route-value' });
  });

  test('should cast reference fields the client filters by, and leave the others', async () => {
    await listDocuments(modelMock, { query: { userId: 'abc', title: 'x' } }, reply, {
      referenceFields: ['userId', 'categoryId']
    });

    const [, filters] = buildQuery.mock.calls[0];
    expect(filters).toEqual({ userId: 'cast-abc', title: 'x' });
  });

  test('should answer 400 for an invalid sort and query nothing', async () => {
    const result = await listDocuments(modelMock, { query: { sort: '{oops' } }, reply);

    expect(result).toBeUndefined();
    expect(reply.code).toHaveBeenCalledWith(400);
    expect(buildQuery).not.toHaveBeenCalled();
  });

  test('should fall back to page 1 for a page that does not parse', async () => {
    const result = await listDocuments(modelMock, { query: { page: 'abc' } }, reply);

    expect(result.pagination.page).toBe(1);
  });

  describe('user-scoped resources', () => {
    test('should fail closed with 401 when the caller is unknown', async () => {
      const result = await listDocuments(modelMock, { query: {} }, reply, { userScoped: true });

      expect(result).toBeUndefined();
      expect(reply.code).toHaveBeenCalledWith(401);
      expect(reply.send).toHaveBeenCalledWith({ error: 'Unauthorized', message: 'Authentication required' });
      expect(buildQuery).not.toHaveBeenCalled();
    });

    test('should list only the caller\'s documents, whatever the client sent', async () => {
      await listDocuments(modelMock, { userId: 'me', query: { userId: 'someone-else' } }, reply, { userScoped: true });

      const [, filters] = buildQuery.mock.calls[0];
      expect(filters.userId).toBe('me');
      expect(modelMock.countDocuments).toHaveBeenCalledWith(expect.objectContaining({ userId: 'me' }));
    });

    test('should answer an empty page on a route fixed on another user, without querying', async () => {
      const result = await listDocuments(modelMock, { userId: 'me', query: { limit: '5' } }, reply, {
        userScoped: true,
        fixed: { userId: 'someone-else' }
      });

      expect(result).toEqual({ data: [], pagination: { total: 0, page: 1, limit: 5, pages: 0 } });
      expect(buildQuery).not.toHaveBeenCalled();
      expect(modelMock.countDocuments).not.toHaveBeenCalled();
    });

    test('should list normally on a route fixed on the caller', async () => {
      await listDocuments(modelMock, { userId: 'me', query: {} }, reply, {
        userScoped: true,
        fixed: { userId: 'me' }
      });

      const [, filters] = buildQuery.mock.calls[0];
      expect(filters).toEqual({ userId: 'me' });
    });
  });
});
