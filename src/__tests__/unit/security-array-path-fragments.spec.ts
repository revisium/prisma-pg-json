import { Prisma } from '@prisma/client';
import { configurePrisma } from '../../prisma-adapter';
import { generateWhere } from '../../query-builder';
import { generateOrderByClauses } from '../../orderBy';
import type { JsonFilter } from '../../types';

configurePrisma(Prisma);

const fieldConfig = { data: 'json' } as const;

function compileWhere(filter: JsonFilter) {
  return generateWhere({ where: { data: filter }, fieldConfig, tableAlias: 't' });
}

function compileOrder(path: JsonFilter['path']) {
  return generateOrderByClauses({ orderBy: { data: { path } }, fieldConfig, tableAlias: 't' })!;
}

const injections: Array<{ path: string[]; jsonPath: string; keys: string[] }> = [
  { path: ['a ? (@ > 1)'], jsonPath: '$."a ? (@ > 1)"', keys: ['a ? (@ > 1)'] },
  { path: ['a.b ? (@ == 1)'], jsonPath: '$.a."b ? (@ == 1)"', keys: ['a', 'b ? (@ == 1)'] },
  { path: ['a[?(@>1)]'], jsonPath: '$.a."?(@>1)"', keys: ['a', '?(@>1)'] },
  { path: ['a[0 to last]'], jsonPath: '$.a."0 to last"', keys: ['a', '0 to last'] },
  { path: ['a.**'], jsonPath: '$.a."**"', keys: ['a', '**'] },
  { path: ['a.size()'], jsonPath: '$.a."size()"', keys: ['a', 'size()'] },
  {
    path: ["x'}') OR '1'='1"],
    jsonPath: `$."x'}') OR '1'='1"`,
    keys: ["x'}') OR '1'='1"],
  },
  {
    path: ["a.x'}') OR '1'='1"],
    jsonPath: `$.a."x'}') OR '1'='1"`,
    keys: ['a', "x'}') OR '1'='1"],
  },
  { path: ['a"].b'], jsonPath: String.raw`$."a\"]".b`, keys: ['a"]', 'b'] },
  {
    path: ['"a\\" ? (@ > 1)".b'],
    jsonPath: String.raw`$."a\" ? (@ > 1)".b`,
    keys: ['a" ? (@ > 1)', 'b'],
  },
];

describe('fragments inside array path elements cannot inject jsonpath or SQL', () => {
  it.each(injections)('$path is quoted in the bound jsonpath', ({ path, jsonPath }) => {
    const where = compileWhere({ path, gt: 1 });

    expect(where.values[0]).toBe(`${jsonPath} ? (@ > $val)`);
    expect(where.text).toBe(compileWhere({ path: ['plain'], gt: 1 }).text);
  });

  it.each(injections)('$path is bound as text keys for lookups and sorting', ({ path, keys }) => {
    const where = compileWhere({ path, equals: 1 });
    const order = compileOrder(path);

    expect(where.values[0]).toEqual(keys);
    expect(where.text).toBe(compileWhere({ path: ['plain'], equals: 1 }).text);
    expect(order.values).toEqual([keys]);
    expect(order.text).toBe(compileOrder(['plain']).text);
  });

  it.each<[JsonFilter['path'], string]>([
    [['a..b'], 'Invalid path'],
    ['a..b', 'Invalid path'],
    [['a', 'b..c'], 'Invalid path'],
    [['a"..".b'], 'Invalid path'],
    [['a['], 'Unclosed bracket in JSON path'],
    [['a', ''], 'JSON path cannot be empty'],
    [[''], 'No operators in filter support empty path operations'],
    ['', 'No operators in filter support empty path operations'],
  ])('filter path %j is rejected', (path, message) => {
    expect(() => compileWhere({ path, gt: 1 })).toThrow(message);
  });

  it.each([[['']], ['']])('sort path %j is rejected', (path) => {
    expect(() => compileOrder(path)).toThrow('JSON path cannot be empty');
  });
});
