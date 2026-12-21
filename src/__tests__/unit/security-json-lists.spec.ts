import { Prisma } from '@prisma/client';
import { configurePrisma, generateWhere, MAX_JSON_LIST_VALUES, type JsonFilter } from '../../index';

configurePrisma(Prisma);

const compile = (filter: JsonFilter) =>
  generateWhere({ where: { data: filter }, fieldConfig: { data: 'json' }, tableAlias: 't' });

const OVER_LIMIT = MAX_JSON_LIST_VALUES + 1;
const strings = (length: number) => Array.from({ length }, (_, index) => `v${index}`);

describe('JSON membership lists', () => {
  it('exports the limit', () => {
    expect(MAX_JSON_LIST_VALUES).toBe(100);
  });

  it.each([
    ['in', '= ANY'],
    ['notIn', '!= ALL'],
  ] as const)('compiles primitive %s to one comparison with one bound list', (operator, comparison) => {
    const query = compile({ path: 'role', [operator]: ['a"b', 1.5, true, null] });

    expect(query.sql).toBe(`(t."data"#>?::text[]) ${comparison}(?::text[]::jsonb[])`);
    expect(query.values).toEqual([['role'], [String.raw`"a\"b"`, '1.5', 'true', 'null']]);
  });

  it.each(['in', 'notIn'] as const)('binds two parameters for a 9000-value %s', (operator) => {
    expect(compile({ path: 'role', [operator]: strings(9000) }).values).toHaveLength(2);
  });

  const limitedFilters: Array<[string, (length: number) => JsonFilter]> = [
    ['in on a wildcard path', (length) => ({ path: 'tags[*]', in: strings(length) })],
    ['notIn on a last path', (length) => ({ path: 'tags[-1]', notIn: strings(length) })],
    ['insensitive in', (length) => ({ path: 'role', in: strings(length), mode: 'insensitive' })],
    ['in with an object', (length) => ({ path: 'role', in: [{ a: 1 }, ...strings(length - 1)] })],
    ['notIn with an array', (length) => ({ path: 'role', notIn: [[1], ...strings(length - 1)] })],
    ['array_contains', (length) => ({ path: 'tags', array_contains: strings(length) })],
  ];

  it.each(limitedFilters)('accepts %s at the limit', (_name, filter) => {
    expect(() => compile(filter(MAX_JSON_LIST_VALUES))).not.toThrow();
  });

  it.each(limitedFilters)('rejects %s above the limit', (_name, filter) => {
    expect(() => compile(filter(OVER_LIMIT))).toThrow(/accepts at most 100 values.*got 101/);
  });
});
