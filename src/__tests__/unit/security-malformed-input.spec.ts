import { Prisma } from '@prisma/client';
import { configurePrisma } from '../../prisma-adapter';
import { generateWhere } from '../../query-builder';
import { generateOrderByClauses } from '../../orderBy';
import type { OrderByConditions, WhereConditionsTyped } from '../../types';

configurePrisma(Prisma);

const fieldConfig = { name: 'string', data: 'json' } as const;

function failure(action: () => unknown): { type: unknown; message: string } {
  try {
    action();
  } catch (error) {
    return { type: (error as Error).constructor, message: (error as Error).message };
  }
  throw new Error('Expected the input to be rejected');
}

const PATH_MESSAGE = 'JSON path requires a string or an array of strings and integers';

describe('malformed filters are rejected with a descriptive error', () => {
  it.each<[string, unknown, string]>([
    ['insensitive in with numbers', { name: { in: [1, 2], mode: 'insensitive' } }, 'in requires string values'],
    ['insensitive notIn with null', { name: { notIn: ['a', null], mode: 'insensitive' } }, 'notIn requires string values'],
    ['numeric JSON path', { data: { path: 5, equals: 1 } }, PATH_MESSAGE],
    ['missing JSON path', { data: { equals: 1 } }, PATH_MESSAGE],
    ...[1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53, true, null, undefined, {}, ['a']].map(
      (segment): [string, unknown, string] => [
        `JSON path array with the segment ${String(segment)}`,
        { data: { path: ['items', segment], equals: 1 } },
        PATH_MESSAGE,
      ],
    ),
    ['sparse JSON path array', { data: { path: new Array(1), equals: 1 } }, PATH_MESSAGE],
    ['JSON filter given as a string', { data: 'admin' }, 'JSON filter for field data requires an object'],
    ['JSON filter given as an array', { data: ['admin'] }, 'JSON filter for field data requires an object'],
    ['null inside NOT', { NOT: [null] }, 'NOT requires filter objects'],
    ['undefined inside NOT', { NOT: [{ name: 'a' }, undefined] }, 'NOT requires filter objects'],
  ])('%s', (_name, where, message) => {
    const compile = () =>
      generateWhere({ where: where as WhereConditionsTyped<typeof fieldConfig>, fieldConfig, tableAlias: 't' });

    expect(failure(compile)).toEqual({ type: Error, message });
  });

  it.each([5, ['items', 0.5]])('rejects JSON sort path %j', (path) => {
    const orderBy = { data: { path } } as unknown as OrderByConditions<typeof fieldConfig>;
    const compile = () => generateOrderByClauses({ orderBy, fieldConfig, tableAlias: 't' });

    expect(failure(compile)).toEqual({ type: Error, message: PATH_MESSAGE });
  });
});
