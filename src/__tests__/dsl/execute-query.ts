import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { buildQuery, type PrismaSql } from '../../index';
import type { QueryCase } from './query-case';

const RAW_QUERY_FAILED = 'P2010';

export type QueryInput = Pick<QueryCase, 'rows' | 'query'>;

export function createTestClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 3000,
    }),
  });
}

const USER_COLUMNS = Prisma.sql`
  id text, name text, age integer, "isActive" boolean, "createdAt" timestamptz, data jsonb
`;

// The CTE shadows any physical users table; fixtures and queries are SELECT-only.
export function selectFromUsers(rows: object[], columns: Prisma.Sql, query: PrismaSql): Prisma.Sql {
  return Prisma.sql`
    WITH "users" AS (
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS fixture(${columns})
    )
    ${query}
  `;
}

export function executeQuery<TRow = unknown>(
  prisma: PrismaClient,
  { rows, query }: QueryInput,
): Promise<TRow[]> {
  return prisma.$queryRaw<TRow[]>(selectFromUsers(rows, USER_COLUMNS, buildQuery(query)));
}

function isDatabaseRejection(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === RAW_QUERY_FAILED;
}

function isRejectedByLibrary({ query }: QueryInput): boolean {
  try {
    buildQuery(query);
    return false;
  } catch {
    return true;
  }
}

export async function describeOutcome(prisma: PrismaClient, input: QueryInput): Promise<string> {
  if (isRejectedByLibrary(input)) {
    return 'library error';
  }

  try {
    const rows = await executeQuery<{ id: string }>(prisma, input);
    return rows.length > 0 ? rows.map(({ id }) => id).join(', ') : 'no rows';
  } catch (error) {
    if (isDatabaseRejection(error)) {
      return 'database error';
    }
    throw error;
  }
}
