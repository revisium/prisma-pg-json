import type { StringFilter } from '../../index';
import { fieldConfig, type QueryCase } from '../dsl/query-case';

const checks: Array<{ name: string; filter: StringFilter; ids: string[] }> = [
  { name: 'startsWith percent', filter: { startsWith: '%' }, ids: ['percent'] },
  { name: 'startsWith text absent from every row', filter: { startsWith: '%z' }, ids: [] },
  { name: 'endsWith percent', filter: { endsWith: '%' }, ids: ['percent'] },
  { name: 'contains underscore', filter: { contains: '_ob' }, ids: ['underscore'] },
  { name: 'contains backslash', filter: { contains: '\\' }, ids: ['backslash'] },
  { name: 'contains escaped wildcard text', filter: { contains: '\\%' }, ids: [] },
];

export const literalStringPatternCases: QueryCase[] = checks.flatMap(({ name, filter, ids }) =>
  (['default', 'insensitive'] as const).map((mode) => ({
    name: `string ${name} is literal in ${mode} mode`,
    rows: [
      { id: 'plain', name: 'bob' },
      { id: 'percent', name: '%x%' },
      { id: 'underscore', name: 'b_ob' },
      { id: 'backslash', name: 'c:\\dir' },
    ],
    query: {
      tableName: 'users',
      tableAlias: 'u',
      fields: ['id'],
      fieldConfig,
      orderBy: { id: 'asc' as const },
      where: { name: { ...filter, mode } },
    },
    expected: { rows: ids.map((id) => ({ id })) },
  })),
);
