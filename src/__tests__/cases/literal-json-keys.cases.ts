import type { JsonFilter, JsonOrderByInput } from '../../index';
import { fieldConfig, type QueryCase } from '../dsl/query-case';

const query = {
  tableName: 'users',
  tableAlias: 'u',
  fields: ['id'],
  fieldConfig,
  orderBy: { id: 'asc' },
} satisfies QueryCase['query'];

const LITERAL_KEYS = [
  'my key',
  'a"b',
  'a\\b',
  'line\nbreak',
  'n ? (@ > 1)',
  '**',
  'n*',
  '$',
  'price$',
  'size()',
  'ключ',
  '99999999999',
];

const KEYS_WRITTEN_QUOTED = ['$.n', 'n.n', 'items[*]', ''];

const literalKeyPaths = [
  ...LITERAL_KEYS.map((key) => ({ key, path: [key] })),
  ...KEYS_WRITTEN_QUOTED.map((key) => ({ key, path: [JSON.stringify(key)] })),
];

const literalKeyFilters: Array<{ operator: string; filter: Omit<JsonFilter, 'path'>; value: unknown }> = [
  { operator: 'equals', filter: { equals: 5 }, value: 5 },
  { operator: 'gt', filter: { gt: 4 }, value: 5 },
  { operator: 'in', filter: { in: [5, 6] }, value: 5 },
  { operator: 'string_contains', filter: { string_contains: 'arg' }, value: 'target' },
  { operator: 'array_contains', filter: { array_contains: [5] }, value: [4, 5] },
  { operator: 'object equals', filter: { equals: { x: 1 } }, value: { x: 1 } },
  { operator: 'search', filter: { search: 'target' }, value: 'target' },
];

const literalFilterCases = literalKeyPaths.flatMap(({ key, path }) =>
  literalKeyFilters.map(
    ({ operator, filter, value }): QueryCase => ({
      name: `JSON ${operator} addresses only the literal key ${JSON.stringify(key)}`,
      rows: [
        { id: 'literal', data: { [key]: value } as never },
        { id: 'other', data: { n: value, items: [value], nested: { n: value } } as never },
      ],
      query: { ...query, where: { data: { path, ...filter } } },
      expected: { rows: [{ id: 'literal' }] },
    }),
  ),
);

const literalOrders: Array<{
  name: string;
  order: Omit<JsonOrderByInput, 'path'>;
  low: unknown;
  high: unknown;
}> = [
  { name: 'value', order: { type: 'int' }, low: 1, high: 2 },
  { name: 'first element', order: { type: 'int', aggregation: 'first' }, low: [1, 9], high: [2, 0] },
  { name: 'last element', order: { type: 'int', aggregation: 'last' }, low: [9, 1], high: [0, 2] },
  { name: 'max element', order: { type: 'int', aggregation: 'max' }, low: [1, 1], high: [0, 2] },
];

const literalOrderCases = literalKeyPaths.flatMap(({ key, path }) =>
  literalOrders.map(
    ({ name, order, low, high }): QueryCase => ({
      name: `JSON ordering by ${name} addresses the literal key ${JSON.stringify(key)}`,
      rows: [
        { id: 'high', data: { [key]: high } as never },
        { id: 'low', data: { [key]: low } as never },
      ],
      query: { ...query, orderBy: { data: { path, direction: 'asc', ...order } } },
      expected: { rows: [{ id: 'low' }, { id: 'high' }] },
    }),
  ),
);

const wildcardMemberOrderCases = (['first', 'last', 'max'] as const).map(
  (aggregation): QueryCase => ({
    name: `JSON ordering by ${aggregation} addresses a literal key inside array elements`,
    rows: [
      { id: 'high', data: { items: [{ 'a [*] b': 2 }] } },
      { id: 'low', data: { items: [{ 'a [*] b': 1 }] } },
    ],
    query: {
      ...query,
      orderBy: {
        data: { path: ['items', '*', '"a [*] b"'], type: 'int', direction: 'asc', aggregation },
      },
    },
    expected: { rows: [{ id: 'low' }, { id: 'high' }] },
  }),
);

const stringPaths: Array<{ path: string; matching: object }> = [
  { path: 'my key', matching: { 'my key': 5 } },
  { path: '$.my key', matching: { 'my key': 5 } },
  { path: '$.profile.my key', matching: { profile: { 'my key': 5 } } },
  { path: '$.n ? (@ > 1)', matching: { 'n ? (@ > 1)': 5 } },
  { path: '$.**', matching: { '**': 5 } },
  { path: '$."profile.data".n', matching: { 'profile.data': { n: 5 } } },
  { path: String.raw`$."a\"b"`, matching: { 'a"b': 5 } },
  { path: '$."last"', matching: { last: 5 } },
  { path: '$.items[ 0 ]', matching: { items: [5] } },
  { path: '$.items[-1]', matching: { items: [1, 5] } },
];

const stringPathCases = stringPaths.flatMap(({ path, matching }) =>
  [{ equals: 5 }, { gt: 4 }].map(
    (filter): QueryCase => ({
      name: `JSON string path ${path} with ${JSON.stringify(filter)}`,
      rows: [
        { id: 'literal', data: matching },
        { id: 'other', data: { n: 5, other: { n: 5 } } },
      ],
      query: { ...query, where: { data: { path, ...filter } } },
      expected: { rows: [{ id: 'literal' }] },
    }),
  ),
);

const integerSegmentCases = [
  { index: 0, ids: ['first', 'only'] },
  { index: -1, ids: ['last', 'only'] },
].flatMap(({ index, ids }) =>
  [index, String(index)].flatMap((segment) =>
    [{ equals: 'x' }, { string_contains: 'x' }].map(
      (filter): QueryCase => ({
        name: `JSON path ${JSON.stringify(['tags', segment])} with ${JSON.stringify(filter)}`,
        rows: [
          { id: 'first', data: { tags: ['x', 'y'] } },
          { id: 'last', data: { tags: ['y', 'x'] } },
          { id: 'only', data: { tags: ['x'] } },
          { id: 'none', data: { tags: ['y'] } },
        ],
        query: { ...query, where: { data: { path: ['tags', segment], ...filter } } },
        expected: { rows: ids.map((id) => ({ id })) },
      }),
    ),
  ),
);

export const literalJsonKeyCases: QueryCase[] = [
  ...integerSegmentCases,
  ...literalFilterCases,
  ...literalOrderCases,
  ...wildcardMemberOrderCases,
  ...stringPathCases,
];
