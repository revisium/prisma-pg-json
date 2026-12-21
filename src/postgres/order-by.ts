import { Prisma, PrismaSql } from '../prisma-adapter';
import {
  FieldConfig,
  GenerateOrderByParams,
  JsonOrderByInput,
  OrderByConditions,
  OrderByPart,
} from '../types';
import { describeJsonPathSegments, type JsonPathSegment } from '../paths/json-path';
import { renderJsonPath, toTextSegments } from './json-path';
import { quoteIdentifier } from './identifiers';
import { resolveFieldType } from '../utils/field-config';
import {
  describeJsonOrder,
  describeOrderBy,
  validateScalarDirection,
} from '../orderBy/order-description';
import { validateQueryInput } from '../utils/query-validation';
import { validateSqlIdentifier } from '../sub-schema/validation';

export function compileOrderByParts<TConfig extends FieldConfig = FieldConfig>(
  params: GenerateOrderByParams<TConfig>,
): OrderByPart[] {
  const { tableAlias, orderBy, fieldConfig } = params;
  validateQueryInput(orderBy);
  validateSqlIdentifier(tableAlias, 'tableAlias');
  if (!orderBy) {
    return [];
  }
  return processOrderByParts(orderBy, fieldConfig, tableAlias);
}

function processOrderByParts<TConfig extends FieldConfig>(
  orderBy: OrderByConditions<TConfig> | OrderByConditions<TConfig>[],
  fieldConfig: TConfig,
  tableAlias: string,
): OrderByPart[] {
  const parts: OrderByPart[] = [];

  for (const { fieldName, orderValue } of describeOrderBy(orderBy)) {
    const part = processFieldOrderBy(tableAlias, fieldName, orderValue, fieldConfig);
    if (part) {
      parts.push(part);
    }
  }

  return parts;
}

export function compileOrderByClauses<TConfig extends FieldConfig = FieldConfig>(
  params: GenerateOrderByParams<TConfig>,
): PrismaSql | null {
  const parts = compileOrderByParts(params);

  if (parts.length === 0) {
    return null;
  }

  const orderClauses = parts.map(
    (part) => Prisma.sql`${part.expression} ${Prisma.raw(part.direction)}`,
  );

  return Prisma.join(orderClauses, ', ');
}

export function compileOrderBy<TConfig extends FieldConfig = FieldConfig>(
  params: GenerateOrderByParams<TConfig>,
): PrismaSql | null {
  const clauses = compileOrderByClauses(params);

  if (!clauses) {
    return null;
  }

  return Prisma.sql`ORDER BY ${clauses}`;
}

function processFieldOrderBy(
  tableAlias: string,
  fieldName: string,
  orderValue: unknown,
  fieldConfig: FieldConfig,
): OrderByPart | null {
  const fieldType = resolveFieldType(fieldName, fieldConfig);
  if (typeof orderValue === 'string') {
    return processStringOrder(tableAlias, fieldName, orderValue);
  }
  if (typeof orderValue === 'object' && orderValue && fieldType === 'json') {
    return processJsonOrder(tableAlias, fieldName, orderValue as JsonOrderByInput);
  }
  return null;
}

function processStringOrder(
  tableAlias: string,
  fieldName: string,
  orderValue: string,
): OrderByPart | null {
  const validDirection = validateScalarDirection(orderValue);
  if (!validDirection) {
    return null;
  }
  const fieldRef = Prisma.sql`${Prisma.raw(tableAlias)}.${quoteIdentifier(fieldName)}`;
  const direction = validDirection.toUpperCase() as 'ASC' | 'DESC';
  return { expression: fieldRef, direction, fieldName, isJson: false };
}

function processJsonOrder(
  tableAlias: string,
  fieldName: string,
  jsonOrder: JsonOrderByInput,
): OrderByPart | null {
  const fieldRef = Prisma.sql`${Prisma.raw(tableAlias)}.${quoteIdentifier(fieldName)}`;
  const result = processJsonFieldParts(fieldRef, jsonOrder);
  if (!result) {
    return null;
  }
  return {
    expression: result.expression,
    direction: result.direction,
    fieldName,
    isJson: true,
    jsonConfig: jsonOrder,
  };
}

function processJsonFieldParts(
  fieldRef: PrismaSql,
  jsonOrder: JsonOrderByInput,
): { expression: PrismaSql; direction: 'ASC' | 'DESC' } | null {
  const segments = describeJsonPathSegments(jsonOrder.path);
  const description = describeJsonOrder(jsonOrder);
  if (!description) {
    return null;
  }

  if (description.aggregation) {
    return {
      expression: buildAggregationExpression(
        fieldRef,
        segments,
        description.type,
        description.aggregation,
      ),
      direction: description.direction,
    };
  }

  const jsonPathExpression = Prisma.sql`${fieldRef}#>>${toTextSegments(segments)}::text[]`;
  const typedExpression = Prisma.sql`(${jsonPathExpression})::${Prisma.raw(description.type)}`;

  return { expression: typedExpression, direction: description.direction };
}

function buildAggregationExpression(
  fieldRef: PrismaSql,
  segments: JsonPathSegment[],
  type: string,
  aggregation: string,
): PrismaSql {
  if (aggregation === 'first' || aggregation === 'last') {
    return castJsonEndpoint(fieldRef, renderJsonPath(selectEndpoint(segments, aggregation)), type);
  }

  const { arraySegments, elementSegments } = splitAtWildcard(segments);
  const elemAccess = elementSegments.length
    ? Prisma.sql`elem#>>${toTextSegments(elementSegments)}::text[]`
    : Prisma.sql`elem#>>'{}'`;

  return Prisma.sql`(
      SELECT ${Prisma.raw(aggregation.toUpperCase())}((${elemAccess})::${Prisma.raw(type)})
      FROM jsonb_array_elements((${fieldRef}#>${toTextSegments(arraySegments)}::text[])::jsonb) AS elem
    )`;
}

function isWildcard(segment: JsonPathSegment): boolean {
  return segment.kind === 'wildcard';
}

function selectEndpoint(
  segments: JsonPathSegment[],
  aggregation: 'first' | 'last',
): JsonPathSegment[] {
  const endpoint: JsonPathSegment =
    aggregation === 'first' ? { kind: 'index', index: '0' } : { kind: 'last' };
  const wildcardIndex = segments.findIndex(isWildcard);
  if (wildcardIndex === -1) {
    return [...segments, endpoint];
  }
  return [...segments.slice(0, wildcardIndex), endpoint, ...segments.slice(wildcardIndex + 1)];
}

function splitAtWildcard(segments: JsonPathSegment[]): {
  arraySegments: JsonPathSegment[];
  elementSegments: JsonPathSegment[];
} {
  const wildcardIndex = segments.findIndex(isWildcard);
  if (wildcardIndex === -1) {
    return { arraySegments: segments, elementSegments: [] };
  }

  const afterWildcard = segments.slice(wildcardIndex + 1);
  const nextWildcardIndex = afterWildcard.findIndex(isWildcard);
  return {
    arraySegments: segments.slice(0, wildcardIndex),
    elementSegments:
      nextWildcardIndex === -1 ? afterWildcard : afterWildcard.slice(0, nextWildcardIndex),
  };
}

function castJsonEndpoint(fieldRef: PrismaSql, jsonPath: string, type: string): PrismaSql {
  const value = Prisma.sql`jsonb_path_query_first(${fieldRef}, ${jsonPath}::jsonpath)`;
  if (type === 'int') {
    // Retain JSON number rounding while also accepting integer strings.
    return Prisma.sql`CASE WHEN jsonb_typeof(${value}) = 'number'
      THEN (${value})::int ELSE (${value}#>>'{}')::int END`;
  }
  return Prisma.sql`(${value}#>>'{}')::${Prisma.raw(type)}`;
}
