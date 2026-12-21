import type { JsonFilter } from '../../index';
import { fieldConfig, type QueryCase } from '../dsl/query-case';

const checks: Array<{ name: string; filter: Omit<JsonFilter, 'path'>; ids: string[] }> = [
  { name: 'in matches mixed primitives by JSON type', filter: { in: ['1', true] }, ids: ['text', 'true'] },
  { name: 'in with null matches explicit null only', filter: { in: [null] }, ids: ['null'] },
  { name: 'in compares numbers by value', filter: { in: [1.0, 2.5] }, ids: ['decimal', 'number'] },
  { name: 'in keeps quotes and commas literal', filter: { in: ['a","b', '{x}'] }, ids: ['quoted'] },
  {
    name: 'notIn keeps explicit null and skips the absent key',
    filter: { notIn: ['1', 1, 2.5, true] },
    ids: ['null', 'quoted'],
  },
  {
    name: 'notIn with null skips explicit null and the absent key',
    filter: { notIn: [null, 1] },
    ids: ['decimal', 'quoted', 'text', 'true'],
  },
  { name: 'in with NaN never matches null', filter: { in: [Number.NaN] }, ids: [] },
];

export const jsonMembershipCases: QueryCase[] = checks.map(({ name, filter, ids }) => ({
  name: `JSON ${name}`,
  rows: [
    { id: 'number', data: { value: 1 } },
    { id: 'decimal', data: { value: 2.5 } },
    { id: 'text', data: { value: '1' } },
    { id: 'true', data: { value: true } },
    { id: 'null', data: { value: null } },
    { id: 'quoted', data: { value: 'a","b' } },
    { id: 'missing', data: {} },
  ],
  query: {
    tableName: 'users',
    tableAlias: 'u',
    fields: ['id'],
    fieldConfig,
    orderBy: { id: 'asc' },
    where: { data: { path: 'value', ...filter } },
  },
  expected: { rows: ids.map((id) => ({ id })) },
}));
