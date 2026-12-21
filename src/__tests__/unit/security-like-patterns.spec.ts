import { Prisma } from '@prisma/client';
import { configurePrisma } from '../../prisma-adapter';
import { generateStringFilter } from '../../where/string';
import type { StringFilter } from '../../types';

configurePrisma(Prisma);

describe('LIKE wildcards in user values are escaped', () => {
  it.each<[StringFilter, string]>([
    [{ contains: '50%_\\' }, String.raw`%50\%\_\\%`],
    [{ startsWith: '%' }, String.raw`\%%`],
    [{ endsWith: '_' }, String.raw`%\_`],
    [{ contains: '%', mode: 'insensitive' }, String.raw`%\%%`],
  ])('binds %j as %s', (filter, pattern) => {
    expect(generateStringFilter(Prisma.sql`name`, filter).values).toEqual([pattern]);
  });

  it('keeps the coercion of non-string values reaching the string fallback', () => {
    const filter = { contains: 5 } as unknown as StringFilter;
    expect(generateStringFilter(Prisma.sql`name`, filter).values).toEqual(['%5%']);
  });
});
