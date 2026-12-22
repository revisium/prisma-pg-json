import type { JsonFilter, JsonPathInput, QueryBuilderOptions } from '../../index';
import type { TestFieldConfig, UserRow } from '../dsl/query-case';

type Where = NonNullable<QueryBuilderOptions<TestFieldConfig>['where']>;
type OrderBy = NonNullable<QueryBuilderOptions<TestFieldConfig>['orderBy']>;

export type JsonOperators = Omit<JsonFilter, 'path'>;

export const corpusRows: UserRow[] = [
  {
    id: '1',
    name: 'Alice',
    age: 30,
    isActive: true,
    data: {
      role: 'admin',
      n: 1,
      tags: ['a', 'b'],
      items: [
        { price: 10, status: 'new' },
        { price: 30, status: 'old' },
      ],
      user: { profile: { name: 'Al', age: 5 } },
      flag: true,
      nul: null,
      title: 'Hello World',
      history: [{ action: 'x' }, { action: 'last-one' }],
      priorities: [3, 1],
    },
  },
  {
    id: '2',
    name: 'bob',
    age: 25,
    isActive: true,
    data: {
      role: 'user',
      n: 2,
      tags: ['c'],
      items: [{ price: 5, status: 'new' }],
      user: { profile: { name: 'Bo', age: 7 } },
      flag: false,
      title: 'hello there',
      history: [{ action: 'y' }],
      priorities: [1],
    },
  },
  {
    id: '3',
    name: 'Carol',
    age: null,
    isActive: true,
    data: {
      role: 'User',
      n: 3.5,
      tags: [],
      items: [],
      user: { profile: { name: 'ca' } },
      nul: 1,
      title: 'Other',
      history: [],
      priorities: [],
    },
  },
  {
    id: '4',
    name: 'dave',
    age: 41,
    isActive: true,
    data: {
      n: '4',
      tags: ['a', 'c', 'd'],
      items: [{ price: 100, status: 'old' }, { price: 1 }, { price: 50, status: 'new' }],
      title: 'world of hello',
      priorities: [2, 2, 9],
    },
  },
  { id: '5', name: 'Eve', age: 30, isActive: true, data: {} },
];

export const corpusPaths: JsonPathInput[] = [
  'role',
  'n',
  'user.profile',
  'user.profile.name',
  ['user', 'profile', 'age'],
  'tags',
  'tags[0]',
  'tags[-1]',
  ['tags', '0'],
  ['tags', '-1'],
  ['tags', 0],
  ['tags', -1],
  'tags[*]',
  ['tags', '*'],
  'items',
  'items[0]',
  'items[0].price',
  ['items', 0, 'status'],
  'items[*].price',
  'items[*].status',
  ['items', '*', 'price'],
  'items[-1].status',
  ['history', -1, 'action'],
  'priorities',
  ['priorities', 0],
  '$.role',
  '$.items[0].price',
  '$.items[*].status',
  '$.tags[last]',
  'title',
  'flag',
  'nul',
  'missing',
  'missing.deep',
  'items[-1]',
  'items[last]',
  ['items', -1],
  'items[*]',
  ['items', '*'],
  ['user.profile.name'],
  ['user', 'profile.age'],
  ['"user.profile"', 'name'],
  ['tags[0]'],
  ['items[0].price'],
  ['items[-1].status'],
  ['items[*].status'],
  ['items[*]', 'price'],
];

export const corpusOperators: JsonOperators[] = [
  { equals: 'admin' },
  { equals: 'new' },
  { equals: 1 },
  { equals: 10 },
  { equals: 'a' },
  { equals: null },
  { equals: true },
  { equals: { name: 'Al', age: 5 } },
  { equals: 'USER', mode: 'insensitive' },
  { not: 'admin' },
  { not: 1 },
  { not: null },
  { not: { name: 'Al', age: 5 } },
  { not: 'user', mode: 'insensitive' },
  { gt: 1 },
  { gt: 'a' },
  { gte: 10 },
  { lt: 3 },
  { lte: 'b' },
  { string_contains: 'e' },
  { string_contains: '.' },
  { string_contains: 'HELLO', mode: 'insensitive' },
  { string_starts_with: 'a' },
  { string_starts_with: 'N', mode: 'insensitive' },
  { string_ends_with: 'd' },
  { in: ['admin', 'user'] },
  { in: [1, 2, 10] },
  { in: ['a', null] },
  { in: [] },
  { in: ['USER'], mode: 'insensitive' },
  { in: [{ price: 5, status: 'new' }] },
  { notIn: ['admin'] },
  { notIn: [1, 'new'] },
  { notIn: [null] },
  { notIn: [true] },
  { array_contains: ['a'] },
  { array_contains: ['a', 'c'] },
  { array_contains: [{ status: 'new' }] },
  { array_contains: [10] },
  { array_starts_with: 'a' },
  { array_starts_with: { price: 10, status: 'new' } },
  { array_ends_with: 'b' },
  { array_ends_with: 9 },
  { search: 'hello' },
  { search: 'hel', searchType: 'prefix' },
  { search: 'hello world', searchType: 'phrase' },
  { equals: { price: 10, status: 'new' } },
  { not: { price: 10, status: 'new' } },
  { notIn: [{ price: 5, status: 'new' }] },
  { equals: ['a', 'b'] },
  { not: ['a', 'b'] },
  { in: [['a', 'b']] },
  { notIn: [['a', 'b']] },
  { equals: { name: 'Al' } },
  { not: { name: 'Al' } },
  { in: [{ name: 'Al' }] },
  { notIn: [{ name: 'Al' }] },
  { equals: { status: 'new' } },
  { not: { status: 'new' } },
  { in: [{ status: 'new' }] },
  { notIn: [{ status: 'new' }] },
];

export const corpusFilters: Where[] = [
  { name: 'bob' },
  { name: { contains: 'o' } },
  { name: { contains: '_' } },
  { name: { contains: '%' } },
  { name: { contains: 'A', mode: 'insensitive' } },
  { name: { startsWith: 'C' } },
  { name: { endsWith: 'e' } },
  { name: { endsWith: 'E', mode: 'insensitive' } },
  { name: { in: ['bob', 'Eve'] } },
  { name: { in: ['BOB'], mode: 'insensitive' } },
  { name: { notIn: ['bob'] } },
  { name: { not: 'bob' } },
  { name: { not: { contains: 'a' } } },
  { name: { gt: 'C' } },
  { name: { search: 'bob' } },
  { age: 30 },
  { age: { gt: 25, lte: 41 } },
  { age: { in: [25, 41] } },
  { age: { not: 30 } },
  { age: { notIn: [30] } },
  { isActive: true },
  { isActive: { not: true } },
  { OR: [{ name: 'bob' }, { age: 30 }] },
  { NOT: { name: 'bob' } },
  { NOT: [{ name: 'bob' }, { age: 30 }] },
  { AND: [{ age: { gte: 30 } }, { data: { path: 'role', equals: 'admin' } }] },
  { data: { path: [], equals: {} } },
  { data: { path: '', search: 'hello' } },
  { data: { path: [], search: 'admin', searchIn: 'values' } },
];

export const corpusOrders: OrderBy[] = [
  { name: 'asc' },
  { age: 'desc' },
  [{ age: 'asc' }, { name: 'desc' }],
  { data: { path: 'n', type: 'float', direction: 'desc' } },
  { data: { path: 'role', direction: 'asc' } },
  { data: { path: 'user.profile.age', type: 'int' } },
  { data: { path: ['user', 'profile', 'name'] } },
  { data: { path: 'items[*].price', type: 'float', aggregation: 'min' } },
  { data: { path: 'items[*].price', type: 'float', aggregation: 'max', direction: 'desc' } },
  { data: { path: 'items[*].price', type: 'float', aggregation: 'avg' } },
  { data: { path: 'items[*].price', type: 'int', aggregation: 'first' } },
  { data: { path: 'items[*].price', type: 'int', aggregation: 'last' } },
  { data: { path: 'priorities', type: 'int', aggregation: 'first' } },
  { data: { path: 'priorities', type: 'int', aggregation: 'last' } },
  { data: { path: 'priorities', type: 'float', aggregation: 'max' } },
  { data: { path: 'tags', aggregation: 'min' } },
  { data: { path: 'tags[0]' } },
  { data: { path: ['tags', 0] } },
  { data: { path: ['tags', -1], direction: 'desc' } },
  { data: { path: 'items[0].price', type: 'int' } },
  { data: { path: '$.n', type: 'float' } },
  { data: { path: 'flag', type: 'boolean' } },
  { data: { path: ['user.profile.age'], type: 'int' } },
  { data: { path: ['items[0].price'], type: 'int' } },
  { data: { path: ['items[*].price'], type: 'float', aggregation: 'min' } },
];

export const equivalentPaths: Array<{ path: JsonPathInput; spellings: JsonPathInput[] }> = [
  { path: 'role', spellings: [['role'], '$.role'] },
  {
    path: 'user.profile.age',
    spellings: [
      ['user', 'profile', 'age'],
      '$.user.profile.age',
      ['user.profile.age'],
      ['user.profile', 'age'],
      ['user', 'profile.age'],
      ['$.user.profile.age'],
    ],
  },
  { path: 'tags[0]', spellings: [['tags', 0], ['tags', '0'], '$.tags[0]', ['tags[0]']] },
  {
    path: 'tags[-1]',
    spellings: [
      ['tags', -1],
      ['tags', '-1'],
      ['tags', 'last'],
      'tags[last]',
      '$.tags[-1]',
      '$.tags[last]',
      ['tags[-1]'],
    ],
  },
  { path: 'tags[*]', spellings: [['tags', '*'], '$.tags[*]', ['tags[*]']] },
  {
    path: 'items[0].price',
    spellings: [
      ['items', 0, 'price'],
      ['items', '0', 'price'],
      '$.items[0].price',
      ['items[0].price'],
      ['items[0]', 'price'],
    ],
  },
  {
    path: 'items[-1].status',
    spellings: [
      ['items', -1, 'status'],
      ['items', '-1', 'status'],
      '$.items[-1].status',
      ['items[-1].status'],
      ['items[last]', 'status'],
    ],
  },
  {
    path: 'items[*].status',
    spellings: [
      ['items', '*', 'status'],
      '$.items[*].status',
      ['items[*].status'],
      ['items[*]', 'status'],
    ],
  },
  { path: 'items[-1]', spellings: [['items', -1], 'items[last]', '$.items[last]'] },
  { path: 'items[*]', spellings: [['items', '*'], '$.items[*]'] },
];

interface AnnotatedResult {
  status: 'questionable' | 'documented';
  reason: string;
  operators: JsonOperators[];
  paths: JsonPathInput[];
}

const CONTAINMENT_REASON =
  'compares by containment, although the README calls "equals" an exact match';

const ELEMENTS_REASON = 'applies to the elements of an array';

const annotatedResults: AnnotatedResult[] = [
  {
    status: 'questionable',
    reason: CONTAINMENT_REASON,
    operators: [
      { equals: { name: 'Al' } },
      { not: { name: 'Al' } },
      { in: [{ name: 'Al' }] },
      { notIn: [{ name: 'Al' }] },
    ],
    paths: ['user.profile'],
  },
  {
    status: 'questionable',
    reason: CONTAINMENT_REASON,
    operators: [
      { equals: { status: 'new' } },
      { not: { status: 'new' } },
      { in: [{ status: 'new' }] },
      { notIn: [{ status: 'new' }] },
    ],
    paths: ['items[0]', 'items[-1]', 'items[last]', ['items', -1], 'items[*]', ['items', '*']],
  },
  {
    status: 'documented',
    reason: ELEMENTS_REASON,
    operators: [{ gt: 'a' }, { lte: 'b' }, { string_starts_with: 'a' }, { string_ends_with: 'd' }],
    paths: ['tags'],
  },
  {
    status: 'documented',
    reason: ELEMENTS_REASON,
    operators: [{ gt: 1 }, { lt: 3 }],
    paths: ['priorities'],
  },
];

function includesValue(candidates: unknown[], value: unknown): boolean {
  return candidates.some((candidate) => JSON.stringify(candidate) === JSON.stringify(value));
}

export function annotationOf(path: JsonPathInput, operators: JsonOperators): string | undefined {
  const annotated = annotatedResults.find(
    (result) => includesValue(result.paths, path) && includesValue(result.operators, operators),
  );
  return annotated && `${annotated.status}: ${annotated.reason}`;
}
