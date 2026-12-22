import 'dotenv/config';
import { Prisma } from '@prisma/client';
import { configurePrisma, type JsonPathInput } from '../../index';
import {
  corpusFilters,
  corpusOperators,
  corpusOrders,
  corpusPaths,
  corpusRows,
  equivalentPaths,
  questionAbout,
} from '../cases/result-corpus.cases';
import { createTestClient, describeOutcome } from '../dsl/execute-query';
import { fieldConfig, type QueryCase } from '../dsl/query-case';

type CorpusQuery = Pick<QueryCase['query'], 'where' | 'orderBy'>;

describe('result corpus: PostgreSQL results', () => {
  const prisma = createTestClient();

  beforeAll(async () => {
    configurePrisma(Prisma);
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  function outcomeOf({ where, orderBy = [] }: CorpusQuery): Promise<string> {
    return describeOutcome(prisma, {
      rows: corpusRows,
      query: {
        tableName: 'users',
        tableAlias: 'u',
        fields: ['id'],
        fieldConfig,
        where,
        orderBy: [orderBy, { id: 'asc' as const }].flat(),
      },
    });
  }

  async function outcomesByInput<TInput>(
    inputs: TInput[],
    toQuery: (input: TInput) => CorpusQuery,
  ): Promise<string[]> {
    return Promise.all(
      inputs.map(async (input) => `${JSON.stringify(input)} => ${await outcomeOf(toQuery(input))}`),
    );
  }

  function filterOutcomes(path: JsonPathInput): Promise<string[]> {
    return outcomesByInput(corpusOperators, (operators) => ({
      where: { data: { path, ...operators } },
    }));
  }

  async function annotatedFilterOutcomes(path: JsonPathInput): Promise<string[]> {
    const outcomes = await filterOutcomes(path);
    return outcomes.map((outcome, index) => {
      const question = questionAbout(path, corpusOperators[index]);
      return question ? `${outcome} (questionable: ${question})` : outcome;
    });
  }

  function orderOutcomes(path: JsonPathInput): Promise<string[]> {
    return outcomesByInput(['asc', 'desc'] as const, (direction) => ({
      orderBy: { data: { path, direction } },
    }));
  }

  const paths = corpusPaths.map((path) => ({ path, name: JSON.stringify(path) }));

  it.each(paths)('JSON operators at path $name', async ({ path }) => {
    expect((await annotatedFilterOutcomes(path)).join('\n')).toMatchSnapshot();
  });

  it('scalar and logical filters', async () => {
    const outcomes = await outcomesByInput(corpusFilters, (where) => ({ where }));

    expect(outcomes.join('\n')).toMatchSnapshot();
  });

  it('orderings', async () => {
    const outcomes = await outcomesByInput(corpusOrders, (orderBy) => ({ orderBy }));

    expect(outcomes.join('\n')).toMatchSnapshot();
  });

  const spellings = equivalentPaths.flatMap(({ path, spellings }) =>
    spellings.map((spelling) => ({
      path,
      spelling,
      name: `${JSON.stringify(spelling)} is equivalent to ${JSON.stringify(path)}`,
    })),
  );

  it.each(spellings)('path $name in filters', async ({ path, spelling }) => {
    expect(await filterOutcomes(spelling)).toEqual(await filterOutcomes(path));
  });

  it.each(spellings)('path $name in ordering', async ({ path, spelling }) => {
    expect(await orderOutcomes(spelling)).toEqual(await orderOutcomes(path));
  });
});
