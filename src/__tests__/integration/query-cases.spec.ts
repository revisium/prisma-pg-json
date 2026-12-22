import 'dotenv/config';
import { Prisma } from '@prisma/client';
import { buildQuery, configurePrisma } from '../../index';
import { createTestClient, executeQuery } from '../dsl/execute-query';
import { allQueryCases, unsupportedQueryCases } from '../dsl/all-cases';

describe('query cases: PostgreSQL results', () => {
  const prisma = createTestClient();

  beforeAll(async () => {
    configurePrisma(Prisma);
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each(allQueryCases)('$name', async (scenario) => {
    expect(await executeQuery(prisma, scenario)).toEqual(scenario.expected.rows);
  });

  it.each(unsupportedQueryCases)('unsupported combination: $name', (scenario) => {
    expect(() => buildQuery(scenario.query)).toThrow(
      'No operators in filter support empty path operations',
    );
  });
});
