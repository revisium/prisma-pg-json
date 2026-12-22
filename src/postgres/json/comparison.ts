import { Prisma, PrismaSql } from '../../prisma-adapter';
import {
  addressesFixedPosition,
  addressesObjectKeys,
  addressesSingleValue,
  describeJsonPathSegments,
  type JsonPathSegment,
} from '../../paths/json-path';
import {
  isJsonObjectOperand,
  nestJsonComparisonValue,
} from '../../where/json/comparison-description';
import { toTextSegments } from '../json-path';
import {
  generateJsonPathExistsWithParam,
  generateJsonPathLikeRegex,
  treatMissingValueAsNoMatch,
} from '../jsonpath-expressions';
import { generateAddressedValue, matchAnySelectedValue, matchPathValue } from './selected-values';
import { generateJsonbValue, getComparisonOperator, escapeRegex } from './utils';

function exactPattern(value: string): string {
  return `^${escapeRegex(value)}$`;
}

function generateObjectEquality(
  fieldRef: PrismaSql,
  jsonPath: string,
  segments: JsonPathSegment[],
  value: object,
): PrismaSql {
  if (addressesObjectKeys(segments)) {
    return generateIndexableContainment(fieldRef, segments, value);
  }

  const containsOperand = (selected: PrismaSql) =>
    Prisma.sql`${selected} @> ${generateJsonbValue(value)}`;

  if (addressesSingleValue(segments)) {
    const containment = containsOperand(generateAddressedValue(fieldRef, segments));
    return treatMissingValueAsNoMatch(fieldRef, containment);
  }
  return matchAnySelectedValue(fieldRef, jsonPath, containsOperand);
}

// Containment on the whole column can use a GIN index.
function generateIndexableContainment(
  fieldRef: PrismaSql,
  segments: JsonPathSegment[],
  value: object,
): PrismaSql {
  const nestedValue = nestJsonComparisonValue(toTextSegments(segments), value);
  return Prisma.sql`${fieldRef} @> ${JSON.stringify(nestedValue)}::jsonb`;
}

function generateEquality(
  fieldRef: PrismaSql,
  jsonPath: string,
  value: unknown,
  isInsensitive: boolean,
): PrismaSql {
  const segments = describeJsonPathSegments(jsonPath);

  if (isJsonObjectOperand(value)) {
    return generateObjectEquality(fieldRef, jsonPath, segments, value);
  }
  if (isInsensitive && typeof value === 'string') {
    return generateJsonPathLikeRegex(fieldRef, jsonPath, exactPattern(value), true);
  }
  if (addressesFixedPosition(segments)) {
    return Prisma.sql`${generateAddressedValue(fieldRef, segments)} = ${generateJsonbValue(value)}`;
  }
  if (Array.isArray(value)) {
    return matchPathValue(
      fieldRef,
      jsonPath,
      (selected) => Prisma.sql`${selected} = ${generateJsonbValue(value)}`,
    );
  }
  return generateScalarComparison(fieldRef, jsonPath, 'equals', value);
}

function generateInequality(
  fieldRef: PrismaSql,
  jsonPath: string,
  value: unknown,
  isInsensitive: boolean,
): PrismaSql {
  return matchPathValue(fieldRef, jsonPath, (selected) =>
    generateValueInequality(selected, value, isInsensitive),
  );
}

function generateValueInequality(
  selected: PrismaSql,
  value: unknown,
  isInsensitive: boolean,
): PrismaSql {
  if (isJsonObjectOperand(value)) {
    return Prisma.sql`NOT (${selected} @> ${generateJsonbValue(value)})`;
  }
  if (isInsensitive && typeof value === 'string') {
    return Prisma.sql`NOT ${generateJsonPathLikeRegex(selected, '$', exactPattern(value), true)}`;
  }
  return Prisma.sql`${selected} != ${generateJsonbValue(value)}`;
}

function generateScalarComparison(
  fieldRef: PrismaSql,
  jsonPath: string,
  operator: string,
  value: unknown,
): PrismaSql {
  const jsonbValue = generateJsonbValue(value);
  const condition = `${jsonPath} ? (@ ${getComparisonOperator(operator)} $val)`;

  return generateJsonPathExistsWithParam(fieldRef, condition, jsonbValue);
}

export function generateJsonPathCondition(
  fieldRef: PrismaSql,
  jsonPath: string,
  operator: string,
  value: unknown,
  isInsensitive: boolean,
): PrismaSql {
  switch (operator) {
    case 'equals':
      return generateEquality(fieldRef, jsonPath, value, isInsensitive);
    case 'not':
      return generateInequality(fieldRef, jsonPath, value, isInsensitive);
    default:
      return generateScalarComparison(fieldRef, jsonPath, operator, value);
  }
}
