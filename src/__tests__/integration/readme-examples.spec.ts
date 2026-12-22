import 'dotenv/config';
import { Prisma } from '@prisma/client';
import {
  arrayToJsonPath,
  buildQuery,
  buildSubSchemaQuery,
  configurePrisma,
  parseJsonPath,
  validateJsonPath,
  type FieldConfig,
  type OrderByConditions,
  type SubSchemaOrderByItem,
  type SubSchemaQueryParams,
  type SubSchemaWhereInput,
  type WhereConditionsTyped,
} from '../../index';
import { createTestClient, selectFromUsers } from '../dsl/execute-query';
import {
  callExamples,
  clauseCounts,
  clauseExamples,
  documentedPaths,
  documentedSubSchemaPaths,
  operatorExamples,
} from '../dsl/readme-examples';

const fieldConfig: FieldConfig = {
  id: 'string',
  name: 'string',
  email: 'string',
  status: 'string',
  age: 'number',
  priority: 'number',
  isActive: 'boolean',
  isDeleted: 'boolean',
  createdAt: 'date',
  data: 'json',
  metadata: 'json',
};

const USER_COLUMNS = Prisma.sql`
  id text, name text, email text, status text, age integer, priority integer,
  "isActive" boolean, "isDeleted" boolean, "createdAt" timestamptz, data jsonb, metadata jsonb
`;

const describedUser = {
  id: 'described',
  name: 'John',
  email: 'john@example.com',
  status: 'active',
  age: 30,
  priority: 5,
  isActive: true,
  isDeleted: false,
  createdAt: '2024-06-01T00:00:00Z',
  data: { priority: 1 },
  metadata: {
    role: 'admin',
    score: 10,
    settings: { theme: 'dark' },
    user: { preferences: { language: 'en' } },
    username: 'Anton',
    tags: [{ name: 'important javascript' }],
    items: [{ status: 'active', price: 100 }],
    history: [{ action: 'created', timestamp: '2024-06-01T00:00:00Z' }],
    reviews: [{ rating: 5, verified: true }],
    title: 'PostgreSQL database',
    content: 'machine learning improves database performance',
    article: { body: 'artificial intelligence' },
    description: 'the runner runs quickly',
    text: 'about full-text search',
    data: 'some text',
    stats: { score: 42 },
    flags: { beta: true },
    published: true,
    rating: 4,
    timestamps: { lastActivity: '2024-06-01T00:00:00Z' },
    priorities: [1, 2],
    ratings: [{ value: 4.5 }],
    scores: [1, 2],
  },
};
const emptyUser = { id: 'blank', data: {}, metadata: {} };

const file = { status: 'uploaded', type: 'image' };
const characterData = {
  avatar: file,
  profile: { photo: file },
  gallery: [file],
  items: [{ image: file }],
};

const EXAMPLE_REJECTED_BY_LIBRARY = '{"metadata":{"path":["reviews"],"array_contains":{"rating":5,"verified":true}}}';

describe('README examples', () => {
  const prisma = createTestClient();

  beforeAll(async () => {
    configurePrisma(Prisma);
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function findUsers(options: { where?: object; orderBy?: object[] }): Promise<string[]> {
    const query = buildQuery({
      tableName: 'users',
      fields: ['id'],
      fieldConfig,
      where: options.where as WhereConditionsTyped<FieldConfig>,
      orderBy: options.orderBy as OrderByConditions[],
    });
    const rows = await prisma.$queryRaw<Array<{ id: string }>>(
      selectFromUsers([describedUser, emptyUser], USER_COLUMNS, query),
    );
    return rows.map(({ id }) => id);
  }

  async function findCharacterFiles(
    path: string,
    clauses: Pick<SubSchemaQueryParams, 'where' | 'orderBy'> = {},
  ): Promise<string[]> {
    const query = buildSubSchemaQuery({
      tables: [{ tableId: 'characters', tableVersionId: 'ver_123', paths: [{ path }] }],
      take: 50,
      skip: 0,
      ...clauses,
    });
    const rows = await prisma.$queryRaw<Array<{ rowId: string }>>(Prisma.sql`
      WITH "Row" AS (
        SELECT 'hero'::text AS id, 'row_1'::text AS "versionId", now() AS "createdAt",
          ${JSON.stringify(characterData)}::jsonb AS data
      ), "_RowToTable" AS (
        SELECT 'row_1'::text AS "A", 'ver_123'::text AS "B"
      )
      SELECT * FROM (${query}) AS files
    `);
    return rows.map(({ rowId }) => rowId);
  }

  function directionOf(order: object): 'asc' | 'desc' {
    const [value] = Object.values(order) as Array<'asc' | 'desc' | { direction: 'asc' | 'desc' }>;
    return typeof value === 'string' ? value : value.direction;
  }

  const supportedExamples = clauseExamples.filter(
    ({ value }) => JSON.stringify(value) !== EXAMPLE_REJECTED_BY_LIBRARY,
  );
  const examplesOf = (api: string, clause: string) =>
    supportedExamples.filter((example) => example.api === api && example.clause === clause);

  it('every where and orderBy in the code blocks is extracted', () => {
    expect(clauseCounts.extracted).toBe(clauseCounts.written);
  });

  it.each(examplesOf('query', 'where'))('$name finds the user it describes', async ({ value }) => {
    expect(await findUsers({ where: value })).toEqual(['described']);
  });

  it.each(operatorExamples)('$name is accepted', async ({ value }) => {
    await expect(findUsers({ where: value })).resolves.toBeDefined();
  });

  it.each(examplesOf('query', 'orderBy'))('$name sorts by the value', async ({ value }) => {
    const direction = directionOf(value);
    const missingValueLast = ['described', 'blank'];
    const missingValueFirst = ['blank', 'described'];

    expect(await findUsers({ orderBy: [value, { id: direction }] })).toEqual(
      direction === 'asc' ? missingValueLast : missingValueFirst,
    );
  });

  it.each(examplesOf('subSchema', 'where'))('$name finds the file it describes', async ({ value }) => {
    expect(await findCharacterFiles('avatar', { where: value as SubSchemaWhereInput })).toEqual([
      'hero',
    ]);
  });

  it.each(examplesOf('subSchema', 'orderBy'))('$name is accepted', async ({ value }) => {
    expect(
      await findCharacterFiles('avatar', { orderBy: [value as SubSchemaOrderByItem] }),
    ).toEqual(['hero']);
  });

  it.each(documentedPaths.map((path) => ({ path, name: JSON.stringify(path) })))(
    'path form $name is accepted',
    async ({ path }) => {
      expect(await findUsers({ where: { metadata: { path, equals: 'absent' } } })).toEqual([]);
    },
  );

  it.each([[['items', 0]], ['items[0]'], [['items', -1]], ['items[-1]'], [['tags', '*', 'name']]])(
    'path form %j is documented',
    (path) => {
      expect(documentedPaths).toContainEqual(path);
    },
  );

  it.each(documentedSubSchemaPaths)('sub-schema path %s finds its item', async (path) => {
    expect(await findCharacterFiles(path)).toEqual(['hero']);
  });

  it.each(callExamples)('$name returns the documented result', ({ functionName, args, expected }) => {
    const functions: Record<string, (...input: never[]) => unknown> = {
      parseJsonPath,
      arrayToJsonPath,
      validateJsonPath,
    };
    expect(functions[functionName](...(args as never[]))).toEqual(expected);
  });
});
