import type { JsonFilter, JsonPathInput } from '../../index';
import { fieldConfig, type QueryCase, type UserRow } from '../dsl/query-case';

type JsonOperators = Omit<JsonFilter, 'path'>;

interface Check {
  path: JsonPathInput;
  filter: JsonOperators;
  ids: string[];
}

function describeChecks(behavior: string, rows: UserRow[], checks: Check[]): QueryCase[] {
  return checks.map(({ path, filter, ids }) => ({
    name: `JSON ${behavior}: ${JSON.stringify({ path, ...filter })}`,
    rows,
    query: {
      tableName: 'users',
      tableAlias: 'u',
      fields: ['id'],
      fieldConfig,
      orderBy: { id: 'asc' },
      where: { data: { path, ...filter } },
    },
    expected: { rows: ids.map((id) => ({ id })) },
  }));
}

const LAST_ITEM_PATHS: JsonPathInput[] = ['items[-1]', 'items[last]', ['items', -1]];
const ANY_ITEM_PATHS: JsonPathInput[] = ['items[*]', ['items', '*']];
const cheap = { price: 5, status: 'new' };
const costly = { price: 90, status: 'old' };

const objectRows: UserRow[] = [
  { id: 'cheap-costly', data: { items: [cheap, costly] } },
  { id: 'costly-cheap', data: { items: [costly, cheap] } },
  { id: 'empty', data: { items: [] } },
  { id: 'missing', data: {} },
  { id: 'only-cheap', data: { items: [cheap] } },
];

const objectAtFirstPosition: Check[] = [
  { filter: { equals: cheap }, ids: ['cheap-costly', 'only-cheap'] },
  { filter: { in: [cheap] }, ids: ['cheap-costly', 'only-cheap'] },
  { filter: { in: [cheap, costly] }, ids: ['cheap-costly', 'costly-cheap', 'only-cheap'] },
  { filter: { not: cheap }, ids: ['costly-cheap'] },
  { filter: { notIn: [cheap] }, ids: ['costly-cheap'] },
  { filter: { notIn: [cheap, costly] }, ids: [] },
].map((check) => ({ path: 'items[0]', ...check }));

const objectAtLastPosition: Check[] = LAST_ITEM_PATHS.flatMap((path) => [
  { path, filter: { equals: cheap }, ids: ['costly-cheap', 'only-cheap'] },
  { path, filter: { in: [cheap] }, ids: ['costly-cheap', 'only-cheap'] },
  { path, filter: { not: cheap }, ids: ['cheap-costly'] },
  { path, filter: { notIn: [cheap] }, ids: ['cheap-costly'] },
]);

const objectAtAnyPosition: Check[] = ANY_ITEM_PATHS.flatMap((path) => [
  { path, filter: { equals: costly }, ids: ['cheap-costly', 'costly-cheap'] },
  { path, filter: { in: [costly] }, ids: ['cheap-costly', 'costly-cheap'] },
  { path, filter: { not: cheap }, ids: ['cheap-costly', 'costly-cheap'] },
  { path, filter: { notIn: [cheap] }, ids: ['cheap-costly', 'costly-cheap'] },
]);

const nestedObjectRows: UserRow[] = [
  { id: 'match', data: { groups: [{ owner: { name: 'Al' } }] } },
  { id: 'missing', data: { groups: [{}] } },
  { id: 'other', data: { groups: [{ owner: { name: 'Bo' } }] } },
];

const objectBelowPosition: Check[] = (
  ['groups[0].owner', 'groups[-1].owner', 'groups[*].owner'] as const
).flatMap((path) => [
  { path, filter: { equals: { name: 'Al' } }, ids: ['match'] },
  { path, filter: { not: { name: 'Al' } }, ids: ['other'] },
]);

const arrayRows: UserRow[] = [
  { id: 'match', data: { matrix: [[1, 2]] } },
  { id: 'missing', data: { matrix: [] } },
  { id: 'other', data: { matrix: [[2, 1]] } },
];

const arrayAtPosition: Check[] = (['matrix[0]', 'matrix[-1]', 'matrix[*]'] as const).flatMap(
  (path) => [
    { path, filter: { equals: [1, 2] }, ids: ['match'] },
    { path, filter: { in: [[1, 2]] }, ids: ['match'] },
    { path, filter: { not: [1, 2] }, ids: ['other'] },
    { path, filter: { notIn: [[1, 2]] }, ids: ['other'] },
  ],
);

const typedRows: UserRow[] = [
  { id: 'boolean', data: { tags: [true] } },
  { id: 'empty', data: { tags: [] } },
  { id: 'missing', data: {} },
  { id: 'null', data: { tags: [null] } },
  { id: 'number', data: { tags: [1] } },
  { id: 'object', data: { tags: [{ a: 1 }] } },
  { id: 'text', data: { tags: ['1'] } },
];

const TAG_PATHS: JsonPathInput[] = [
  'tags[0]',
  'tags[-1]',
  'tags[last]',
  ['tags', -1],
  'tags[*]',
  ['tags', '*'],
];

const otherTypeIsNotEqual: Check[] = TAG_PATHS.flatMap((path) => [
  { path, filter: { not: 1 }, ids: ['boolean', 'null', 'object', 'text'] },
  { path, filter: { not: null }, ids: ['boolean', 'number', 'object', 'text'] },
  { path, filter: { notIn: [1, true] }, ids: ['null', 'object', 'text'] },
  { path, filter: { notIn: ['1'] }, ids: ['boolean', 'null', 'number', 'object'] },
]);

const missingRows: UserRow[] = [
  { id: 'match', data: { value: 'Al', list: ['Al'] } },
  { id: 'missing', data: {} },
  { id: 'null', data: { value: null, list: [null] } },
  { id: 'object', data: { value: { name: 'Al' }, list: [{ name: 'Al' }] } },
  { id: 'other', data: { value: 'Bo', list: ['Bo'] } },
];

const missingIsNeverUnequal: Check[] = (['value', 'list[0]', 'list[-1]', 'list[*]'] as const).flatMap(
  (path) => [
    { path, filter: { not: 'Al' }, ids: ['null', 'object', 'other'] },
    { path, filter: { notIn: ['Al'] }, ids: ['null', 'object', 'other'] },
    {
      path,
      filter: { not: 'AL', mode: 'insensitive' as const },
      ids: ['null', 'object', 'other'],
    },
    {
      path,
      filter: { notIn: ['AL', 'BO'], mode: 'insensitive' as const },
      ids: ['null', 'object'],
    },
    { path, filter: { not: { name: 'Al' } }, ids: ['match', 'null', 'other'] },
    { path, filter: { notIn: [{ name: 'Al' }] }, ids: ['match', 'null', 'other'] },
  ],
);

const insensitiveAnyElement: Check[] = [
  { path: 'tags[*]', filter: { not: 'A', mode: 'insensitive' }, ids: ['mixed', 'other'] },
];

const insensitiveAnyRows: UserRow[] = [
  { id: 'mixed', data: { tags: ['a', 'b'] } },
  { id: 'none', data: { tags: ['a', 'A'] } },
  { id: 'other', data: { tags: ['b'] } },
];

const containerRows: UserRow[] = [
  { id: 'array', data: { value: ['a', 'b'], list: [['a', 'b']] } },
  { id: 'missing', data: {} },
  { id: 'text', data: { value: 'a', list: ['a'] } },
];

const arrayOperatorsNeedArrays: Check[] = (
  ['value', 'list[0]', 'list[-1]', 'list[*]'] as const
).flatMap((path) => [
  { path, filter: { array_contains: ['a'] }, ids: ['array'] },
  { path, filter: { array_contains: ['A'], mode: 'insensitive' as const }, ids: ['array'] },
  { path, filter: { array_starts_with: 'a' }, ids: ['array'] },
  { path, filter: { array_starts_with: 'A', mode: 'insensitive' as const }, ids: ['array'] },
  { path, filter: { array_ends_with: 'b' }, ids: ['array'] },
]);

const flatObjectAtKeyPath: Check[] = [
  { path: 'value', filter: { array_contains: [{ role: 'admin' }] }, ids: ['array'] },
];

const flatObjectRows: UserRow[] = [
  { id: 'array', data: { value: [{ role: 'admin' }] } },
  { id: 'lone-object', data: { value: { role: 'admin' } } },
];

const singleValueRows: UserRow[] = [
  { id: 'array', data: { list: [['x', 'a']] } },
  { id: 'object', data: { list: [{ role: 'admin', profile: { rank: 1 } }] } },
  { id: 'objects', data: { list: [[{ role: 'admin', profile: { rank: 1 } }]] } },
  { id: 'text', data: { list: ['a'] } },
];

const arrayOperandsNeedArrays: Check[] = (['list[0]', 'list[-1]', 'list[*]'] as const).flatMap(
  (path) => [
    { path, filter: { array_ends_with: 'a' }, ids: ['array'] },
    { path, filter: { array_contains: [{ role: 'admin' }] }, ids: ['objects'] },
    { path, filter: { array_contains: [{ profile: { rank: 1 } }] }, ids: ['objects'] },
  ],
);

const nestedArrayRows: UserRow[] = [
  { id: 'elements', data: { items: [{ tags: ['a', 'b'] }] } },
  { id: 'mixed', data: { items: [{ tags: 'a' }, { tags: ['b'] }] } },
  { id: 'object', data: { items: { tags: ['a', 'b'] } } },
  { id: 'text', data: { items: { tags: 'a' } } },
];

const arraysInsideElements: Check[] = [
  { array_contains: ['a'] },
  { array_contains: ['A'], mode: 'insensitive' as const },
  { array_starts_with: 'a' },
].map((filter) => ({ path: 'items.tags', filter, ids: ['elements', 'object'] }));

const scalarRows: UserRow[] = [
  { id: 'array', data: { value: ['a', 5], list: [['a', 5]] } },
  { id: 'number', data: { value: 5, list: [5] } },
  { id: 'text', data: { value: 'a', list: ['a'] } },
];

const scalarOperatorsReachElements: Check[] = (['value', 'list[0]', 'list[-1]'] as const).flatMap(
  (path) => [
    { path, filter: { gt: 4 }, ids: ['array', 'number'] },
    { path, filter: { gte: 5 }, ids: ['array', 'number'] },
    { path, filter: { lt: 'b' }, ids: ['array', 'text'] },
    { path, filter: { lte: 'a' }, ids: ['array', 'text'] },
    { path, filter: { string_contains: 'a' }, ids: ['array', 'text'] },
    { path, filter: { string_starts_with: 'a' }, ids: ['array', 'text'] },
    { path, filter: { string_ends_with: 'a' }, ids: ['array', 'text'] },
    { path, filter: { equals: 'A', mode: 'insensitive' as const }, ids: ['array', 'text'] },
    { path, filter: { in: ['A'], mode: 'insensitive' as const }, ids: ['array', 'text'] },
    { path, filter: { not: 'A', mode: 'insensitive' as const }, ids: ['number'] },
  ],
);

const memberRows: UserRow[] = [
  { id: 'array', data: { items: [{ price: 1 }, { price: 9, status: 'new' }] } },
  { id: 'cheap', data: { items: [{ price: 1 }] } },
  { id: 'object', data: { items: { price: 9, status: 'new' } } },
];

const memberOfArrayElements: Check[] = [
  { path: 'items.price', filter: { gt: 5 }, ids: ['array', 'object'] },
  { path: 'items.status', filter: { string_contains: 'ne' }, ids: ['array', 'object'] },
  { path: 'items[0].price', filter: { gt: 5 }, ids: ['object'] },
  { path: 'items[-1].price', filter: { gt: 5 }, ids: ['array', 'object'] },
];

const missingUnderNot: QueryCase[] = [
  { equals: cheap },
  { gt: 4 },
  { string_contains: 'a' },
  { array_contains: ['a'] },
].map((filter) => ({
  name: `JSON negated positive filter keeps rows without the value: ${JSON.stringify(filter)}`,
  rows: [{ id: 'missing', data: {} }],
  query: {
    tableName: 'users',
    fields: ['id'],
    fieldConfig,
    where: { NOT: { data: { path: 'items[0]', ...filter } } },
  },
  expected: { rows: [{ id: 'missing' }] },
}));

const nullColumnUnderNot: QueryCase[] = (['value', 'items[0]', 'items[-1]', 'items[*]'] as const).flatMap(
  (path) =>
    [
      { equals: 'a' },
      { equals: 'a', mode: 'insensitive' as const },
      { equals: cheap },
      { not: 1 },
      { not: 'a', mode: 'insensitive' as const },
      { gt: 4 },
      { string_contains: 'a' },
      { array_contains: ['a'] },
      { array_starts_with: 'a' },
    ].map((filter) => ({
      name: `JSON negated filter skips a NULL column: ${JSON.stringify({ path, ...filter })}`,
      rows: [{ id: 'null', data: null }],
      query: {
        tableName: 'users',
        fields: ['id'],
        fieldConfig,
        where: { NOT: { data: { path, ...filter } } },
      },
      expected: { rows: [] },
    })),
);

export const jsonFilterConsistencyCases: QueryCase[] = [
  ...describeChecks('object operand at the first position', objectRows, objectAtFirstPosition),
  ...describeChecks('object operand at the last position', objectRows, objectAtLastPosition),
  ...describeChecks('object operand at any position', objectRows, objectAtAnyPosition),
  ...describeChecks('object operand below a position', nestedObjectRows, objectBelowPosition),
  ...describeChecks('array operand at a position', arrayRows, arrayAtPosition),
  ...describeChecks('value of another type is not equal', typedRows, otherTypeIsNotEqual),
  ...describeChecks('missing value never matches', missingRows, missingIsNeverUnequal),
  ...describeChecks('insensitive not', insensitiveAnyRows, insensitiveAnyElement),
  ...describeChecks('array operator needs an array', containerRows, arrayOperatorsNeedArrays),
  ...describeChecks('array operator skips a single value', singleValueRows, arrayOperandsNeedArrays),
  ...describeChecks('flat object containment needs an array', flatObjectRows, flatObjectAtKeyPath),
  ...describeChecks('array operator reaches arrays inside elements', nestedArrayRows, arraysInsideElements),
  ...describeChecks('scalar operator applies to array elements', scalarRows, scalarOperatorsReachElements),
  ...describeChecks('scalar operator reaches members of array elements', memberRows, memberOfArrayElements),
  ...missingUnderNot,
  ...nullColumnUnderNot,
];
