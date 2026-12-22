import { Prisma, PrismaSql } from '../../prisma-adapter';
import { addressesFixedPosition, describeJsonPathSegments } from '../../paths/json-path';
import { assertJsonListSize, canCompareAsSet } from '../../where/json/list-description';
import { toTextSegments } from '../json-path';
import { generateJsonPathCondition } from './comparison';

type MembershipOperator = 'in' | 'notIn';

export function generateJsonMembership(
  fieldRef: PrismaSql,
  jsonPath: string,
  operator: MembershipOperator,
  values: unknown[],
  isInsensitive: boolean,
): PrismaSql {
  const segments = describeJsonPathSegments(jsonPath);
  if (addressesFixedPosition(segments) && canCompareAsSet(values, isInsensitive)) {
    return generateSetComparison(fieldRef, toTextSegments(segments), operator, values);
  }

  assertJsonListSize(values, operator);
  return generateValueComparisons(fieldRef, jsonPath, operator, values, isInsensitive);
}

function generateSetComparison(
  fieldRef: PrismaSql,
  pathSegments: string[],
  operator: MembershipOperator,
  values: unknown[],
): PrismaSql {
  const pathExpression = Prisma.sql`(${fieldRef}#>${pathSegments}::text[])`;
  const jsonValues = values.map((value) => JSON.stringify(value));

  if (operator === 'in') {
    return Prisma.sql`${pathExpression} = ANY(${jsonValues}::text[]::jsonb[])`;
  }
  return Prisma.sql`${pathExpression} != ALL(${jsonValues}::text[]::jsonb[])`;
}

function generateValueComparisons(
  fieldRef: PrismaSql,
  jsonPath: string,
  operator: MembershipOperator,
  values: unknown[],
  isInsensitive: boolean,
): PrismaSql {
  const comparison = operator === 'in' ? 'equals' : 'not';
  const separator = operator === 'in' ? ' OR ' : ' AND ';
  const conditions = values.map((value) =>
    generateJsonPathCondition(fieldRef, jsonPath, comparison, value, isInsensitive),
  );

  return Prisma.sql`(${Prisma.join(conditions, separator)})`;
}
