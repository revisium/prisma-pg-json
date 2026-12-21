import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { configurePrisma } from '../../prisma-adapter';
import { buildQuery } from '../../query-builder';
import type { JsonFilter } from '../../types';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, statement_timeout: 4000 }),
});

beforeAll(async () => {
  configurePrisma(Prisma);
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const LISTED_ROLES = Array.from({ length: 9000 }, (_, index) => `role-${index + 1}`);

describe('large JSON membership lists on PostgreSQL', () => {
  const fixture = Prisma.sql`WITH records AS (
    SELECT id, jsonb_build_object('role', 'role-' || id) AS data
    FROM generate_series(1, 20000) AS id
  )`;

  async function selectIds(filter: Omit<JsonFilter, 'path'>): Promise<number[]> {
    const query = buildQuery({
      tableName: 'records',
      fields: ['id'],
      fieldConfig: { id: 'number', data: 'json' },
      where: { data: { path: 'role', ...filter } },
      orderBy: { id: 'asc' },
      take: 10000,
    });
    const rows = await prisma.$queryRaw<{ id: number }[]>(Prisma.sql`${fixture} SELECT * FROM (${query}) AS page`);
    return rows.map(({ id }) => id);
  }

  it('selects exactly the rows listed by a 9000-value in filter', async () => {
    expect(await selectIds({ in: LISTED_ROLES })).toEqual(
      Array.from({ length: 9000 }, (_, index) => index + 1),
    );
  });

  it('excludes exactly the rows listed by a 9000-value notIn filter', async () => {
    expect(await selectIds({ notIn: LISTED_ROLES })).toEqual(
      Array.from({ length: 10000 }, (_, index) => index + 9001),
    );
  });
});
