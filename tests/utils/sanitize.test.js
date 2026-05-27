const {
  sanitizeFilter,
  sanitizeSort,
  escapeRegExp,
  clampLimit
} = require('../../src/utils/sanitize');

describe('Sanitize Utilities', () => {
  describe('sanitizeFilter', () => {
    test('keeps plain fields untouched', () => {
      expect(sanitizeFilter({ name: 'John', age: '25' })).toEqual({
        name: 'John',
        age: '25'
      });
    });

    test('drops keys starting with $ (operator injection)', () => {
      expect(sanitizeFilter({ role: { $ne: 'admin' } })).toEqual({ role: {} });
      expect(sanitizeFilter({ $where: 'sleep(1000)' })).toEqual({});
    });

    test('drops keys containing a dot (path traversal)', () => {
      expect(sanitizeFilter({ 'a.b': 1, ok: 2 })).toEqual({ ok: 2 });
    });

    test('sanitizes nested objects recursively', () => {
      expect(sanitizeFilter({ a: { $gt: 1, keep: 2 } })).toEqual({
        a: { keep: 2 }
      });
    });

    test('sanitizes arrays element by element', () => {
      expect(sanitizeFilter([{ $ne: 1 }, { ok: 2 }])).toEqual([{}, { ok: 2 }]);
    });

    test('passes primitives through unchanged', () => {
      expect(sanitizeFilter('hello')).toBe('hello');
      expect(sanitizeFilter(42)).toBe(42);
      expect(sanitizeFilter(null)).toBeNull();
    });
  });

  describe('sanitizeSort', () => {
    test('returns fallback when sort is empty', () => {
      expect(sanitizeSort()).toEqual({ _id: -1 });
      expect(sanitizeSort('')).toEqual({ _id: -1 });
    });

    test('respects a custom fallback', () => {
      expect(sanitizeSort(null, { name: 1 })).toEqual({ name: 1 });
    });

    test('parses a valid sort and coerces direction to 1/-1', () => {
      expect(sanitizeSort('{"createdAt":-1,"name":1}')).toEqual({
        createdAt: -1,
        name: 1
      });
    });

    test('coerces string directions and unknown values to 1', () => {
      expect(sanitizeSort('{"a":"-1","b":"asc"}')).toEqual({ a: -1, b: 1 });
    });

    test('drops operator and dotted sort keys', () => {
      expect(sanitizeSort('{"$where":1,"a.b":-1,"ok":-1}')).toEqual({ ok: -1 });
    });

    test('falls back when nothing valid remains', () => {
      expect(sanitizeSort('{"$where":1}')).toEqual({ _id: -1 });
    });

    test('falls back when parsed value is not a plain object', () => {
      expect(sanitizeSort('[1,2,3]')).toEqual({ _id: -1 });
      expect(sanitizeSort('"a string"')).toEqual({ _id: -1 });
    });

    test('throws SyntaxError on invalid JSON', () => {
      expect(() => sanitizeSort('not json')).toThrow(SyntaxError);
    });
  });

  describe('escapeRegExp', () => {
    test('escapes regex metacharacters', () => {
      expect(escapeRegExp('a+b')).toBe('a\\+b');
      expect(escapeRegExp('(a+)+$')).toBe('\\(a\\+\\)\\+\\$');
    });

    test('leaves plain text unchanged', () => {
      expect(escapeRegExp('test query')).toBe('test query');
    });

    test('coerces non-string input to string', () => {
      expect(escapeRegExp(123)).toBe('123');
    });
  });

  describe('clampLimit', () => {
    test('returns the value when within bounds', () => {
      expect(clampLimit('25')).toBe(25);
    });

    test('caps at the hard maximum', () => {
      expect(clampLimit('999999')).toBe(100);
      expect(clampLimit('999999', 50)).toBe(50);
    });

    test('uses fallback for missing or invalid input', () => {
      expect(clampLimit(undefined)).toBe(10);
      expect(clampLimit('abc')).toBe(10);
      expect(clampLimit('0')).toBe(10);
      expect(clampLimit('-5')).toBe(10);
    });

    test('respects a custom fallback', () => {
      expect(clampLimit(undefined, 100, 20)).toBe(20);
    });
  });
});
