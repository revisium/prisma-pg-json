import type { JsonFilter, JsonPathInput } from '../../index';
import { fieldConfig, type QueryCase, type UserRow } from '../dsl/query-case';

const query = {
  tableName: 'users',
  tableAlias: 'u',
  fields: ['id'],
  fieldConfig,
  orderBy: { id: 'asc' },
} satisfies QueryCase['query'];

interface Address {
  paths: JsonPathInput[];
  documentWith: (value: string) => NonNullable<UserRow['data']>;
}

const singleValueAddresses: Address[] = [
  {
    paths: ['address.city', ['address.city'], ['address', 'city'], ['$.address.city']],
    documentWith: (city) => ({ address: { city } }),
  },
  {
    paths: ['a.b.c', ['a.b.c'], ['a.b', 'c'], ['a', 'b.c'], ['$.a', 'b.c'], [' a.b.c ']],
    documentWith: (c) => ({ a: { b: { c } } }),
  },
  {
    paths: ['items[0].name', ['items[0].name'], ['items[0]', 'name'], ['items', 0, 'name']],
    documentWith: (name) => ({ items: [{ name }, { name: 'other' }] }),
  },
  {
    paths: ['items[-1].name', ['items[-1].name'], ['items[last]', 'name'], ['items', -1, 'name']],
    documentWith: (name) => ({ items: [{ name: 'other' }, { name }] }),
  },
  {
    paths: ['a[b]', ['a[b]'], ['a', '.b'], ['a.', 'b']],
    documentWith: (b) => ({ a: { b } }),
  },
  {
    paths: ['a.', ['a.'], ['.a'], ['a']],
    documentWith: (a) => ({ a }),
  },
  {
    paths: ['[0]', ['[0]'], [0], ['$[0]']],
    documentWith: (first) => [first, 'other'],
  },
  {
    paths: ['"a.b"', ['"a.b"'], ['$."a.b"']],
    documentWith: (value) => ({ 'a.b': value }),
  },
  {
    paths: ['"a.b".c', ['"a.b".c'], ['"a.b"', 'c']],
    documentWith: (c) => ({ 'a.b': { c } }),
  },
  {
    paths: [['"a..b"'], '"a..b"', ['$."a..b"']],
    documentWith: (value) => ({ 'a..b': value }),
  },
  {
    paths: [['"last"'], '"last"'],
    documentWith: (last) => ({ last }),
  },
];

const anyElementAddress: Address = {
  paths: ['items[*].name', ['items[*].name'], ['items[*]', 'name'], ['items', '*', 'name']],
  documentWith: (name) => ({ items: [{ name: 'other' }, { name }] }),
};

const scalarFilters: Array<Omit<JsonFilter, 'path'>> = [
  { equals: 'target' },
  { in: ['target'] },
  { string_contains: 'arg' },
];

const unrelatedRows: UserRow[] = [
  { id: 'literal text', data: { 'address.city': 'target', 'items[0].name': 'target' } },
  { id: 'top level', data: { name: 'target', b: 'target', c: 'target' } },
];

function filterCase(
  { paths, documentWith }: Address,
  filter: Omit<JsonFilter, 'path'>,
): QueryCase[] {
  return paths.map((path) => ({
    name: `JSON path ${JSON.stringify(path)} selects its value with ${JSON.stringify(filter)}`,
    rows: [
      { id: 'match', data: documentWith('target') },
      { id: 'mismatch', data: documentWith('another') },
      ...unrelatedRows,
    ],
    query: { ...query, where: { data: { path, ...filter } } },
    expected: { rows: [{ id: 'match' }] },
  }));
}

const filterCases = [
  ...singleValueAddresses.flatMap((address) =>
    [...scalarFilters, { search: 'target' }].flatMap((filter) => filterCase(address, filter)),
  ),
  ...scalarFilters.flatMap((filter) => filterCase(anyElementAddress, filter)),
];

const orderCases = singleValueAddresses.flatMap(({ paths, documentWith }) =>
  paths.map(
    (path): QueryCase => ({
      name: `JSON ordering reads its value at path ${JSON.stringify(path)}`,
      rows: [
        { id: 'a-high', data: documentWith('z') },
        { id: 'b-low', data: documentWith('a') },
      ],
      query: { ...query, orderBy: { data: { path, direction: 'asc' } } },
      expected: { rows: [{ id: 'b-low' }, { id: 'a-high' }] },
    }),
  ),
);

const aggregationCases = (['min', 'max', 'first', 'last'] as const).flatMap((aggregation) =>
  anyElementAddress.paths.map(
    (path): QueryCase => ({
      name: `JSON ordering by ${aggregation} reads elements at path ${JSON.stringify(path)}`,
      rows: [
        { id: 'a-high', data: { items: [{ name: 'y' }, { name: 'z' }] } },
        { id: 'b-low', data: { items: [{ name: 'a' }, { name: 'b' }] } },
      ],
      query: { ...query, orderBy: { data: { path, direction: 'asc', aggregation } } },
      expected: { rows: [{ id: 'b-low' }, { id: 'a-high' }] },
    }),
  ),
);

const wholeDocumentCases = [[''], '', []].map(
  (path): QueryCase => ({
    name: `JSON path ${JSON.stringify(path)} searches the whole document`,
    rows: [
      { id: 'nested', data: { a: { b: 'target' } } },
      { id: 'other', data: { a: 'other' } },
    ],
    query: { ...query, where: { data: { path, search: 'target' } } },
    expected: { rows: [{ id: 'nested' }] },
  }),
);

const injectedFragments: Array<{ path: string[]; literal: NonNullable<UserRow['data']> }> = [
  { path: ['a ? (@ > 1)'], literal: { 'a ? (@ > 1)': 5 } },
  { path: ['a.b ? (@ == 1)'], literal: { a: { 'b ? (@ == 1)': 5 } } },
  { path: ['a[?(@>1)]'], literal: { a: { '?(@>1)': 5 } } },
  { path: ['a.**'], literal: { a: { '**': 5 } } },
  { path: ["x'}') OR '1'='1"], literal: { "x'}') OR '1'='1": 5 } },
  { path: ["x.y'}') OR '1'='1"], literal: { x: { "y'}') OR '1'='1": 5 } } },
  { path: ['a"].b'], literal: { 'a"]': { b: 5 } } },
];

const injectionCases = injectedFragments.flatMap(({ path, literal }) =>
  [{ equals: 5 }, { gt: 4 }, { in: [5] }].map(
    (filter): QueryCase => ({
      name: `JSON path fragment ${JSON.stringify(path)} stays literal with ${JSON.stringify(filter)}`,
      rows: [
        { id: 'literal', data: literal },
        { id: 'scalar', data: { a: 5, x: 5 } },
        { id: 'nested', data: { a: { b: 5, c: 5 }, x: { y: 5 } } },
      ],
      query: { ...query, where: { data: { path, ...filter } } },
      expected: { rows: [{ id: 'literal' }] },
    }),
  ),
);

export const arrayPathFragmentCases: QueryCase[] = [
  ...filterCases,
  ...orderCases,
  ...aggregationCases,
  ...wholeDocumentCases,
  ...injectionCases,
];
