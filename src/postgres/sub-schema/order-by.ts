import { Prisma, PrismaSql } from '../../prisma-adapter';
import type { SubSchemaOrderByItem } from '../../sub-schema/types';
import {
  describeSubSchemaOrderItem,
  isSubSchemaOrderByParams,
  SubSchemaOrderByParamsShape,
} from '../../sub-schema/order-description';
import type { SubSchemaOrderDescription } from '../../sub-schema/order-description';
import { validateSqlIdentifier } from '../../sub-schema/validation';
import { validateQueryInput } from '../../utils/query-validation';
import { addressesObjectKeys, describeJsonPathSegments } from '../../paths/json-path';
import { toTextSegments } from '../json-path';
import { getColumnRef } from './helpers';

export function compileSubSchemaOrderBy(
  params?: SubSchemaOrderByItem[] | SubSchemaOrderByParamsShape,
): PrismaSql {
  validateQueryInput(params);
  if (!params) {
    return Prisma.empty;
  }

  if (isSubSchemaOrderByParams(params)) {
    const { orderBy, tableAlias, rowTableAlias } = params;
    if (tableAlias) validateSqlIdentifier(tableAlias, 'tableAlias');
    if (rowTableAlias) validateSqlIdentifier(rowTableAlias, 'rowTableAlias');
    if (!orderBy || orderBy.length === 0) return Prisma.empty;
    return compileSubSchemaOrderByClause(orderBy, tableAlias, rowTableAlias);
  }

  if (params.length === 0) return Prisma.empty;
  return compileSubSchemaOrderByClause(params);
}

export function compileSubSchemaOrderByClause(
  orderBy: SubSchemaOrderByItem[],
  tableAlias?: string,
  rowTableAlias?: string,
): PrismaSql {
  const orderParts = orderBy.flatMap((item) => {
    const parts: PrismaSql[] = [];
    for (const description of describeSubSchemaOrderItem(item)) {
      parts.push(...buildOrderByDescription(description, tableAlias, rowTableAlias));
    }
    return parts;
  });

  if (orderParts.length === 0) {
    return Prisma.empty;
  }

  return Prisma.sql`ORDER BY ${Prisma.join(orderParts, ', ')}`;
}

function buildOrderByDescription(
  description: SubSchemaOrderDescription,
  tableAlias?: string,
  rowTableAlias?: string,
): PrismaSql[] {
  if (description.kind === 'direction') {
    const columnAlias = description.column === 'createdAt' ? rowTableAlias : tableAlias;
    return [
      Prisma.sql`${getColumnRef(description.column, columnAlias)} ${directionSql(description.readDirection())}`,
    ];
  }

  const jsonPath = buildDataOrderByPath(description.readData()!.path, tableAlias);
  const nulls = description.readData()!.nulls === 'first'
    ? Prisma.sql`NULLS FIRST`
    : Prisma.sql`NULLS LAST`;
  return [Prisma.sql`${jsonPath} ${directionSql(description.readData()!.order)} ${nulls}`];
}

function directionSql(dir: 'asc' | 'desc' | undefined): PrismaSql {
  return dir === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
}

function buildDataOrderByPath(path: string | string[], tableAlias?: string): PrismaSql {
  const segments = describeJsonPathSegments(path);
  const textSegments = toTextSegments(segments);
  const dataRef = getColumnRef('data', tableAlias);

  if (addressesObjectKeys(segments)) {
    return buildObjectKeyAccess(dataRef, textSegments);
  }
  return Prisma.sql`${dataRef}#>>${textSegments}::text[]`;
}

function buildObjectKeyAccess(dataRef: PrismaSql, keys: string[]): PrismaSql {
  const parent = keys
    .slice(0, -1)
    .reduce((result, key) => Prisma.sql`${result}->${key}`, dataRef);
  return Prisma.sql`${parent}->>${keys.at(-1)}`;
}
