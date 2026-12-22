import 'dotenv/config';
import { Prisma } from '@prisma/client';
import { buildSubSchemaOrderBy, configurePrisma } from '../../../index';
import { createTestClient, selectFromUsers } from '../../dsl/execute-query';

const COLUMNS = Prisma.sql`id text, data jsonb`;

type DocumentWith = (value: string) => object;

const nested: DocumentWith = (city) => ({ address: { city } });
const dotted: DocumentWith = (value) => ({ 'address.city': value });
const inFirstElement: DocumentWith = (name) => ({ items: [{ name }, { name: 'm' }] });
const inLastElement: DocumentWith = (name) => ({ items: [{ name: 'm' }, { name }] });

describe('sub-schema ORDER BY reads data paths like WHERE', () => {
  const prisma = createTestClient();

  beforeAll(async () => {
    configurePrisma(Prisma);
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function sortIds(path: string | string[], documentWith: DocumentWith): Promise<string[]> {
    const rows = [
      { id: 'high', data: documentWith('z') },
      { id: 'low', data: documentWith('a') },
    ];
    const orderBy = buildSubSchemaOrderBy([{ data: { path, order: 'asc' } }]);
    const sorted = await prisma.$queryRaw<Array<{ id: string }>>(
      selectFromUsers(rows, COLUMNS, Prisma.sql`SELECT id FROM "users" ${orderBy}`),
    );
    return sorted.map(({ id }) => id);
  }

  it.each<[string | string[], DocumentWith]>([
    ['address.city', nested],
    [['address', 'city'], nested],
    [['address.city'], nested],
    ['"address.city"', dotted],
    [['"address.city"'], dotted],
    ['items[0].name', inFirstElement],
    [['items[0].name'], inFirstElement],
    [['items', '0', 'name'], inFirstElement],
    ['items[-1].name', inLastElement],
    [['items[-1]', 'name'], inLastElement],
  ])('sorts by the value at %j', async (path, documentWith) => {
    expect(await sortIds(path, documentWith)).toEqual(['low', 'high']);
  });
});
