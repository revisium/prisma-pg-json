import { Prisma } from '@prisma/client';
import { configurePrisma } from '../../prisma-adapter';
import { generateWhere } from '../../query-builder';
import { generateOrderByClauses } from '../../orderBy';
import { validateJsonPath, parseJsonPath } from '../../utils/parseJsonPath';
import type { JsonFilter, JsonOrderByInput } from '../../types';

configurePrisma(Prisma);

const fieldConfig = { data: 'json' } as const;

function boundJsonPath(path: JsonFilter['path']): unknown {
  const filter = { path, gt: 1 };
  return generateWhere({ where: { data: filter }, fieldConfig, tableAlias: 't' }).values[0];
}

function orderValues(order: JsonOrderByInput): unknown[] {
  return generateOrderByClauses({ orderBy: { data: order }, fieldConfig, tableAlias: 't' })!.values;
}

describe('JSON path keys are quoted in the bound jsonpath', () => {
  it.each<[JsonFilter['path'], string]>([
    [['profile', 'name_1'], '$.profile.name_1'],
    [['items', '0', '*', 'last', '-1'], '$.items[0][*][last][last]'],
    [['n ? (@ > 1)'], '$."n ? (@ > 1)"'],
    [['**'], '$."**"'],
    [['my key'], '$."my key"'],
    [['a"b\\c'], String.raw`$."a\"b\\c"`],
    [['tab\tkey\u0001'], String.raw`$."tab\tkey\u0001"`],
    [['"a.b"'], '$."a.b"'],
    [['007'], '$."007"'],
    [['1a'], '$."1a"'],
    [['ключ'], '$."ключ"'],
    ['$.a.b[*]', '$.a.b[*]'],
    ['$.n ? (@ > 1)', '$."n ? (@ > 1)"'],
    ['$.a.**', '$.a."**"'],
    ['$.a-b.c', '$."a-b".c'],
    ['$.items[0 to 5]', '$.items."0 to 5"'],
    ['$."last"."*"."0"', '$."last"."*"."0"'],
    ['"unclosed.key', '$."\\"unclosed".key'],
  ])('renders %j as %s', (path, jsonPath) => {
    expect(boundJsonPath(path)).toBe(`${jsonPath} ? (@ > $val)`);
  });

  it('binds decoded keys as text segments for direct lookups', () => {
    const where = generateWhere({
      where: { data: { path: String.raw`$."a.b"."c\"d"[0]`, equals: 1 } },
      fieldConfig,
      tableAlias: 't',
    });

    expect(where.values[0]).toEqual(['a.b', 'c"d', '0']);
  });

  it('binds decoded keys as text segments for sorting', () => {
    expect(orderValues({ path: ['"a.b"', '-1'] })).toEqual([['a.b', '-1']]);
  });

  it('keeps wildcard-looking keys out of aggregation wildcards', () => {
    expect(orderValues({ path: ['"a[*]b"', '*', '"c[*]"'], aggregation: 'max' })).toEqual([
      ['c[*]'],
      ['a[*]b'],
    ]);
  });

  it.each([0, 3, -1, 99999999999])('treats the integer segment %d like its string form', (index) => {
    expect(boundJsonPath(['tags', index])).toBe(boundJsonPath(['tags', String(index)]));
    expect(orderValues({ path: ['tags', index] })).toEqual(
      orderValues({ path: ['tags', String(index)] }),
    );
  });

  it('rejects unsupported negative integer segments', () => {
    expect(() => boundJsonPath(['tags', -2])).toThrow('Negative index -2 is not supported yet');
  });

  it('rejects a prefixed path without segments', () => {
    expect(() => boundJsonPath('$.')).toThrow('JSON path cannot be empty');
  });

  it('rejects a quoted key with an invalid escape', () => {
    expect(() => boundJsonPath(String.raw`$."a\qb"`)).toThrow('Invalid quoted key in JSON path');
  });

  it('parses and validates quoted keys through the public utilities', () => {
    expect(parseJsonPath('$."a[0].b".c')).toEqual(['a[0].b', 'c']);
    expect(validateJsonPath('$."a[0].b".c')).toEqual({ isValid: true });
  });
});
